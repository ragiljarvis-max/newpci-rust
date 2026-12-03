/* NEWPCI views/appio.js — mesin import/export per app (Fase 5).
 * Port semantik modul acuan/js/<app>/<app>-database-{import,export}-*.js untuk
 * keluarga app pabrik (appfact). API yang dipakai appfact.js (cfg = konfigurasi
 * view penuh; cfg.io = skema io per app):
 *   AppIO.importCSV(text, cfg)        → {records, readRows, kind:'csv'}
 *   AppIO.importJSON(text, cfg)       → {records, readRows, kind:'json'}
 *   AppIO.importExcel(buf, cfg)       → {records, readRows, kind:'excel'}
 *       deteksi otomatis: JSON / .xlsx (ZIP 'PK', jalur SOH/SheetJS dengan
 *       cfg.io.excel {excelRange, excelMap}) / .xls HTML-table (parser tabel
 *       mandiri) / CSV datar — dua-protokol seperti acuan.
 *   AppIO.mergeInto(current, recs, cfg) → {sync, added, replaced}
 *       merge acuan: cocok uid || io.matchKey (mis. 'no') → gabung field
 *       {...lama, ...baru} dengan uid LAMA (REPLACE via store.Sync); tidak
 *       ketemu → record baru. sync = tabel utama utuh (lama terurut + baru).
 *   AppIO.exportCSV(rows, cfg, s, e)   → {name, kind:'csv', rows, text}
 *   AppIO.exportJSON(rows, cfg, s, e)  → {name, kind:'json', rows, text}
 *   AppIO.exportExcelHTML(rows, cfg, s, e) → {name, kind:'excel', rows, text}
 *   AppIO.exportExcelXML(rows, cfg, s, e)  → {name, kind:'excel', rows, text}
 *   AppIO.exportPDF(rows, cfg, s, e)   → {name, kind:'pdf', rows, buf}
 *   AppIO.download(payload)            — Blob + <a download> (browser saja)
 *
 * Semantik port acuan:
 *  - import CSV: BOM strip, CRLF normalize, tokenizer kutip ganda, header
 *    baris 1, resolveKey fuzzy (<app>-fuzzy.js: alias lowercase persis →
 *    systemKey case-insensitive → header apa adanya), stabilisasi numerik
 *    ('no'/'qty' dst via io.numericKeys), uid pola acuan
 *    <PREFIX>-<Date.now()+i>-<rand4>, baris uid-saja dilewati.
 *  - import Excel SOH (cfg.io.excel): XLSX.read + sheet_to_json header:1 pada
 *    baris excelRange, peta excelMap header→kunci kanonik tabel, konversi
 *    tanggal serial Excel (45690 → 2025-02-02) untuk kunci tanggal.
 *  - export CSV: header = kunci record PERTAMA, SEMUA sel dikutip penuh
 *    ("..." escape ""), pemisah \n (port export-csv acuan).
 *  - export Excel: HTML <table> .xls (adjsp family) atau SpreadsheetML
 *    Workbook (SOH family), nama forensik <xlsPrefix>_<PERIODE>_[stamp].xls.
 *  - export JSON: JSON.stringify(rows, null, 4) persis acuan.
 *  - export PDF: jsPDF + autotable (vendor offline) landscape, judul +
 *    kolom tabel-config + footer (port export-pdf MTSP/MTM/interorg).
 *  - nama forensik (generateForensicFilename acuan):
 *    <PREFIX>_DATA_<PERIODE>_<dd-MMM-yyyy_HH-MM-SS>.<ext>;
 *    PERIODE = MONTH_YEAR | MONTH_1-TO-MONTH_2 | FULL (csv/json/pdf) |
 *    FULL_DB (excel).
 * Tanpa CDN/dependency runtime baru — vendor xlsx & jspdf offline sejak Fase 4.
 */
(function () {
  'use strict';

  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var FULL_MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

  function pad(n) { return String(n).padStart(2, '0'); }

  // ── resolveKey port acuan (<app>-fuzzy.js) ──
  function resolveKey(header, io) {
    if (header == null || header === '') return '';
    var fuzzy = io && io.fuzzy, systemKeys = (io && io.systemKeys) || [];
    var normalized = String(header).trim().toLowerCase();
    if (fuzzy) {
      var keys = Object.keys(fuzzy);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === normalized) return fuzzy[keys[i]];
      }
    }
    for (var j = 0; j < systemKeys.length; j++) {
      if (String(systemKeys[j]).toLowerCase() === normalized) return systemKeys[j];
    }
    return String(header);
  }

  // ── tokenizer kutip ganda port verbatim acuan (import-csv) ──
  function tokenize(line) {
    var result = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i], next = line[i + 1];
      if (c === '"') {
        if (inQ && next === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (c === ',' && !inQ) { result.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    result.push(cur.trim());
    return result;
  }

  function stripBOM(raw) {
    return String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  // ── baris CSV→records port acuan parseCSV(): header baris 1, resolveKey,
  //    stabilisasi numerik, uid pola <PREFIX>-<Date.now()+i>-<rand4> ──
  function linesToRecords(lines, cfg) {
    var io = cfg.io || {};
    if (lines.length < 2) return [];
    var headers = tokenize(lines[0]).map(function (h) { return h.replace(/^"|"$/g, '').trim(); });
    var records = [];
    for (var i = 1; i < lines.length; i++) {
      var cells = tokenize(lines[i]);
      if (cells.length === 1 && cells[0] === '') continue;
      var obj = {};
      headers.forEach(function (header, index) {
        var targetKey = resolveKey(header, io);
        if (!targetKey) return;
        var value = cells[index] !== undefined ? cells[index] : '';
        value = value.replace(/^"|"$/g, '').trim();
        if ((io.numericKeys || []).indexOf(targetKey) >= 0) {
          value = value === '' ? 0 : Number(value.replace(/[^0-9.-]+/g, ''));
        }
        obj[targetKey] = value;
      });
      if (!obj.uid || obj.uid === 'undefined' || obj.uid === '') {
        obj.uid = cfg.uidPrefix + '-' + (Date.now() + i) + '-' +
          Math.random().toString(36).slice(2, 6).toUpperCase();
      }
      if (Object.keys(obj).length > 1) records.push(obj); // baris uid-saja dilewati (acuan)
    }
    return records;
  }

  // ── parser tabel HTML mandiri (port hasil DOMParser acuan "Dual-Protocol"):
  //    <tr>/<td>/<th> + decode entitas — browser & harness Node tanpa DOM ──
  function decodeEntities(s) {
    return String(s)
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");
  }
  function parseHTMLTable(raw) {
    var text = stripBOM(raw);
    var rows = [];
    var trRe = /<tr[\s\S]*?<\/tr>/gi, tdRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
    var m;
    while ((m = trRe.exec(text)) !== null) {
      var row = [], c;
      tdRe.lastIndex = 0;
      while ((c = tdRe.exec(m[0])) !== null) {
        row.push(decodeEntities(c[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim());
      }
      if (row.length) rows.push(row);
    }
    return rows;
  }
  function htmlTableToRecords(rows, cfg) {
    var io = cfg.io || {};
    if (rows.length < 2) return [];
    var headers = rows[0].map(function (h) { return h.toLowerCase(); });
    var records = [];
    for (var i = 1; i < rows.length; i++) {
      var cells = rows[i];
      var obj = {};
      headers.forEach(function (header, index) {
        var targetKey = resolveKey(header, io);
        if (!targetKey) return;
        var value = cells[index] !== undefined ? cells[index] : '';
        if ((io.numericKeys || []).indexOf(targetKey) >= 0) {
          value = value === '' ? 0 : Number(value.replace(/[^0-9.-]+/g, ''));
        }
        obj[targetKey] = value;
      });
      if (!obj.uid || obj.uid === 'undefined' || obj.uid === '') {
        obj.uid = cfg.uidPrefix + '-' + (Date.now() + i) + '-' +
          Math.random().toString(36).slice(2, 6).toUpperCase();
      }
      if (Object.keys(obj).length > 1) records.push(obj);
    }
    return records;
  }

  // ── konversi tanggal serial Excel (port MTSP/interorg: 45690 → 2025-02-02) ──
  function serialToISO(v) {
    if (typeof v === 'number' || (!isNaN(v) && String(v).trim() !== '')) {
      var n = Number(v);
      if (n > 20000) {
        var d = new Date(Math.round((n - 25569) * 86400 * 1000));
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      }
    }
    return null;
  }
  function isDateKey(key, io) {
    if ((io.dateKeys || []).indexOf(key) >= 0) return true;
    return /^date$/i.test(key) || /^tgl/i.test(key); // konvensi kunci tanggal suite
  }

  // sanitasi uid + stabilisasi numerik (jalur excel/json)
  function finalize(records, cfg, startIdx) {
    var io = cfg.io || {};
    records.forEach(function (r, i) {
      if (!r.uid || r.uid === 'undefined' || r.uid === '') {
        r.uid = cfg.uidPrefix + '-' + (Date.now() + (startIdx || 0) + i) + '-' +
          Math.random().toString(36).slice(2, 6).toUpperCase();
      }
      (io.numericKeys || []).forEach(function (k) {
        if (r[k] === undefined) return;
        var s = String(r[k]).trim();
        r[k] = s === '' ? 0 : Number(s.replace(/[^0-9.-]+/g, ''));
      });
    });
    return records;
  }

  // ── IMPORT per jalur ──
  function importCSV(text, cfg) {
    var lines = stripBOM(text).split('\n').filter(function (l) { return l.trim() !== ''; });
    var records = linesToRecords(lines, cfg);
    return { records: records, readRows: lines.length ? lines.length - 1 : 0, kind: 'csv' };
  }
  function importJSON(text, cfg) {
    var parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      if (parsed && Array.isArray(parsed.records)) parsed = parsed.records; // payload export-json acuan
      else throw new Error('JSON bukan array record.');
    }
    var records = finalize(parsed.map(function (r) { return Object.assign({}, r); }), cfg, 0);
    return { records: records, readRows: parsed.length, kind: 'json' };
  }
  // jalur SOH/SheetJS (cfg.io.excel: excelRange + excelMap) — port import-excel
  // MTSP/MTM (range tetap acuan + peta header + tanggal serial)
  function importXLSXBuf(buf, cfg) {
    var io = cfg.io || {};
    var ex = io.excel || {};
    if (typeof XLSX === 'undefined') throw new Error('Library vendor XLSX (SheetJS) tidak termuat.');
    var wb = XLSX.read(buf, { type: 'array' });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var matrix = XLSX.utils.sheet_to_json(ws, { header: 1, range: ex.excelRange || 0, defval: '' });
    var head = (matrix[0] || []).map(function (h) { return String(h).trim(); });
    var records = [];
    for (var i = 1; i < matrix.length; i++) {
      var row = matrix[i] || [];
      var empty = row.every(function (c) { return c == null || String(c).trim() === ''; });
      if (empty) continue;
      var obj = {};
      head.forEach(function (h, j) {
        var key = (ex.excelMap || {})[h];
        if (!key) return;
        var v = row[j] == null ? '' : row[j];
        if (isDateKey(key, io)) {
          var iso = serialToISO(v);
          if (iso) v = iso;
        }
        obj[key] = typeof v === 'object' ? JSON.stringify(v) : String(v).trim();
      });
      if (Object.keys(obj).length) records.push(obj);
    }
    return records;
  }
  function importExcel(buf, cfg) {
    // input string (hook harness / payload HTML .xls) → jalur teks langsung
    if (typeof buf === 'string') {
      if (stripBOM(buf).trim()[0] === '[' || stripBOM(buf).trim()[0] === '{') {
        var j0 = importJSON(buf, cfg);
        j0.kind = 'excel';
        return j0;
      }
      if (/<tr/i.test(buf) && /<t[d]/i.test(buf)) {
        var hr0 = htmlTableToRecords(parseHTMLTable(buf), cfg);
        return { records: hr0, readRows: hr0.length, kind: 'excel' };
      }
      var cr0 = importCSV(buf, cfg);
      cr0.kind = 'excel';
      return cr0;
    }
    var bytes = new Uint8Array(buf);
    // 1) JSON teks (diawali { atau [ setelah BOM) → jalur JSON
    var head = '';
    for (var i = 0; i < Math.min(bytes.length, 64); i++) head += String.fromCharCode(bytes[i]);
    var trimmed = head.replace(/^\uFEFF/, '').trim();
    if (trimmed[0] === '[' || trimmed[0] === '{') {
      var j = importJSON(new TextDecoder('utf-8').decode(buf), cfg);
      j.kind = 'excel'; // masuk lewat picker excel — laporkan apa adanya
      return j;
    }
    // 2) ZIP magic 'PK' → .xlsx (jalur SOH/SheetJS, cfg.io.excel)
    if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4B) {
      var xr = importXLSXBuf(buf, cfg);
      finalize(xr, cfg, 0);
      return { records: xr, readRows: xr.length, kind: 'excel' };
    }
    // 3) teks: HTML table (.xls "Dual-Protocol" acuan) atau CSV datar (fallback)
    var text = new TextDecoder('utf-8').decode(buf);
    if (/<tr/i.test(text) && /<t[d]/i.test(text)) {
      var hr = htmlTableToRecords(parseHTMLTable(text), cfg);
      return { records: hr, readRows: hr.length, kind: 'excel' };
    }
    var cr = importCSV(text, cfg);
    cr.kind = 'excel';
    return cr;
  }

  // ── merge acuan: cocok uid || io.matchKey → gabung field dgn uid LAMA;
  //    tidak ketemu → record baru. sync = tabel utama utuh (lama terurut). ──
  function mergeInto(current, incoming, cfg) {
    var mk = (cfg && cfg.io && cfg.io.matchKey) || null;
    var added = 0, replaced = 0;
    var index = {}, keys = [];
    function keyOf(r) {
      return mk && r[mk] != null && r[mk] !== '' ? 'k:' + r[mk] : 'u:' + r.uid;
    }
    current.forEach(function (r) {
      var k = keyOf(r);
      if (index[k] === undefined) { index[k] = r; keys.push(k); }
      index['u:' + r.uid] = r;
    });
    var news = [];
    incoming.forEach(function (rec) {
      var hit = index[keyOf(rec)] || index['u:' + rec.uid] || null;
      if (hit) {
        var m = Object.assign({}, hit, rec);
        m.uid = hit.uid; // uid lama dipertahankan (REPLACE tempat yang sama)
        index[keyOf(hit)] = m;
        index['u:' + m.uid] = m;
        replaced++;
      } else {
        news.push(rec);
        added++;
      }
    });
    var sync = keys.map(function (k) { return index[k]; });
    news.forEach(function (r) { sync.push(r); });
    return { sync: sync, added: added, replaced: replaced };
  }

  // ── filter rentang tanggal (db-start-date/db-end-date acuan, inklusif) ──
  function inRange(rows, dateKey, start, end) {
    if (!start && !end) return rows;
    return rows.filter(function (r) {
      var v = String(r[dateKey] == null ? '' : r[dateKey]);
      if (!v) return false;
      if (start && v < start) return false;
      if (end && v > end) return false;
      return true;
    });
  }

  // ── nama forensik acuan ──
  function periodLabel(start, end) {
    if (!start || !end) return 'FULL';
    var ds = new Date(start), de = new Date(end);
    if (isNaN(ds) || isNaN(de)) return 'FULL';
    var s = FULL_MONTHS[ds.getMonth()] + '_' + ds.getFullYear();
    var e = FULL_MONTHS[de.getMonth()] + '_' + de.getFullYear();
    return s === e ? s : s + '-TO-' + e;
  }
  function stampDash() {
    var d = new Date();
    return pad(d.getDate()) + '-' + MONTHS[d.getMonth()] + '-' + d.getFullYear() +
      '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds());
  }
  function stampXls() {
    var d = new Date();
    return pad(d.getDate()) + MONTHS[d.getMonth()] + d.getFullYear() +
      '_' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }
  function prefixOf(cfg) {
    return (cfg.io && cfg.io.exportPrefix) || String(cfg.table || 'DATA').toUpperCase();
  }
  function nameCSV(cfg, start, end) {
    return prefixOf(cfg) + '_DATA_' + periodLabel(start, end) + '_' + stampDash() + '.csv';
  }
  function nameJSON(cfg, start, end) {
    return prefixOf(cfg) + '_DATA_' + periodLabel(start, end) + '_' + stampDash() + '.json';
  }
  function nameXLS(cfg, start, end) {
    var pre = (cfg.io && cfg.io.exportPrefixXls) || (prefixOf(cfg) + 'DISI_DMP');
    var period = (!start || !end) ? 'FULL_DB' : periodLabel(start, end);
    return pre + '_' + period + '_[' + stampXls() + '].xls';
  }
  function namePDF(cfg, start, end) {
    return nameCSV(cfg, start, end).replace(/\.csv$/, '.pdf');
  }

  function escXML(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // kunci terurut stabil: kunci record pertama + kunci lain urut kemunculan
  function orderedKeys(rows) {
    var keys = [], seen = {};
    rows.forEach(function (r) {
      Object.keys(r).forEach(function (k) { if (!seen[k]) { seen[k] = 1; keys.push(k); } });
    });
    return keys;
  }

  // CSV port acuan export-csv: header = kunci record PERTAMA, semua sel
  // dikutip penuh, pemisah \n tanpa ekor.
  function exportCSV(rows, cfg, start, end) {
    if (!rows || !rows.length) return null;
    var keys = orderedKeys(rows);
    var lines = [keys.join(',')];
    rows.forEach(function (r) {
      lines.push(keys.map(function (k) {
        var s = r[k] == null ? '' : (typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(r[k]));
        return '"' + s.replace(/"/g, '""') + '"';
      }).join(','));
    });
    return { name: nameCSV(cfg, start, end), kind: 'csv', rows: rows.length, text: lines.join('\n') };
  }

  // JSON port acuan export-json: indent 4.
  function exportJSON(rows, cfg, start, end) {
    if (!rows || !rows.length) return null;
    return { name: nameJSON(cfg, start, end), kind: 'json', rows: rows.length,
             text: JSON.stringify(rows, null, 4) };
  }

  // Excel protokol HTML <table> (adjsp family): header berlatar aksen tema,
  // sel ter-escape; berkas .xls mime vnd.ms-excel.
  function exportExcelHTML(rows, cfg, start, end) {
    if (!rows || !rows.length) return null;
    var keys = orderedKeys(rows);
    var accent = '#002366';
    try {
      accent = (getComputedStyle(document.body).getPropertyValue('--accent') || '').trim() || accent;
    } catch (e) { /* harness Node: warna default */ }
    var html = '<html><head><meta charset="utf-8"><style>' +
      'th{background:' + accent + ';color:#fff;font-weight:bold;padding:6px;border:1px solid #ccc}' +
      'td{padding:4px 6px;border:1px solid #ddd}</style></head><body>' +
      '<table><thead><tr>' +
      keys.map(function (k) { return '<th>' + escXML(k) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' + keys.map(function (k) {
          var v = r[k] == null ? '' : (typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(r[k]));
          return '<td>' + escXML(v) + '</td>';
        }).join('') + '</tr>';
      }).join('') +
      '</tbody></table></body></html>';
    return { name: nameXLS(cfg, start, end), kind: 'excel', rows: rows.length, text: html };
  }

  // Excel protokol SpreadsheetML (SOH family): Workbook + header berstyle +
  // data String (port buildXmlWorkbook/exportDataToExcel acuan).
  function exportExcelXML(rows, cfg, start, end) {
    if (!rows || !rows.length) return null;
    var keys = orderedKeys(rows);
    var xml = '<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n' +
      ' xmlns:o="urn:schemas-microsoft-com:office:office"\n' +
      ' xmlns:x="urn:schemas-microsoft-com:office:excel">\n' +
      '<Styles>\n' +
      ' <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/>' +
      '<Interior ss:Color="#002366" ss:Pattern="Solid"/></Style>\n' +
      ' <Style ss:ID="Title"><Font ss:Bold="1" ss:Size="12"/></Style>\n' +
      '</Styles>\n' +
      '<Worksheet ss:Name="' + escXML(prefixOf(cfg).slice(0, 28)) + '">\n<Table>\n' +
      '<Row ss:Height="20"><Cell ss:MergeAcross="' + Math.max(0, keys.length - 1) +
      '" ss:StyleID="Title"><Data ss:Type="String">' + escXML(cfg.title || cfg.table) + '</Data></Cell></Row>\n' +
      '<Row ss:Height="18">' + keys.map(function (k) {
        return '<Cell ss:StyleID="Header"><Data ss:Type="String">' + escXML(k) + '</Data></Cell>';
      }).join('') + '</Row>\n';
    rows.forEach(function (r) {
      xml += '<Row>' + keys.map(function (k) {
        var v = r[k] == null ? '' : (typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(r[k]));
        return '<Cell><Data ss:Type="String">' + escXML(v) + '</Data></Cell>';
      }).join('') + '</Row>\n';
    });
    xml += '</Table>\n</Worksheet>\n</Workbook>\n';
    return { name: nameXLS(cfg, start, end), kind: 'excel', rows: rows.length, text: xml };
  }

  // PDF port acuan export-pdf (MTSP/MTM/interorg): jsPDF landscape + autotable
  // (head = label kolom tabel-config, body = baris terfilter) + footer cetak.
  function exportPDF(rows, cfg, start, end, opts) {
    if (!rows || !rows.length) return null;
    var o = opts || {};
    var ctor = null;
    if (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF) ctor = window.jspdf.jsPDF;
    else if (typeof window !== 'undefined' && window.jsPDF) ctor = window.jsPDF;
    if (!ctor) throw new Error('Library vendor jsPDF tidak termuat.');
    var orientation = (o.orientation === 'portrait') ? 'portrait' : 'landscape';
    var doc = new ctor({ orientation: orientation, unit: 'mm', format: 'a4' });
    var W = doc.internal.pageSize.getWidth();
    doc.setFontSize(14); doc.setFont('helvetica', 'bold');
    doc.text(cfg.title || cfg.table, 12, 12);
    doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    doc.text('NEWPCI-go — ' + rows.length + ' baris', W - 12, 12, { align: 'right' });
    var cols = (cfg.columns || []).filter(function (c) { return c.key !== 'uid'; });
    var head = cols.length ? cols.map(function (c) { return c.label; }) : orderedKeys(rows);
    var keys = cols.length ? cols.map(function (c) { return c.key; }) : head;
    var body = rows.map(function (r) {
      return keys.map(function (k) {
        var v = r[k];
        return v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
      });
    });
    doc.autoTable({
      head: [head], body: body, startY: 18,
      styles: { fontSize: 7, cellPadding: 1.5, overflow: 'linebreak' },
      headStyles: { fillColor: [0, 35, 102], textColor: 255 },
      margin: { left: 8, right: 8 }
    });
    doc.setFontSize(7);
    doc.text('Dicetak ' + stampDash() + ' | ' + rows.length + ' baris', 12,
      doc.internal.pageSize.getHeight() - 6);
    return { name: namePDF(cfg, start, end), kind: 'pdf', rows: rows.length,
             buf: doc.output('arraybuffer') };
  }

  function download(payload) {
    var a = document.createElement('a');
    var blob;
    if (payload.buf) blob = new Blob([payload.buf], { type: 'application/pdf' });
    else {
      var name = payload.name || '';
      var mime = /\.json$/i.test(name) ? 'application/json;charset=utf-8;'
        : /\.csv$/i.test(name) ? 'text/csv;charset=utf-8;'
        : 'application/vnd.ms-excel';
      blob = new Blob([payload.text], { type: mime });
    }
    a.href = URL.createObjectURL(blob);
    a.download = payload.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Epson RAW (fixed-width TXT) — port pola acuan export-raw: header judul,
  // divider, kolom rata, footer, pemisah halaman fisik (form-feed). Setia lebar
  // kertas dot-matrix (default 80 kolom). Teks murni siap dikirim ke printer ESC/P2.
  function padR(s, n) { s = String(s == null ? '' : s); return s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length); }
  function padL(s, n) { s = String(s == null ? '' : s); return s.length >= n ? s.slice(0, n) : ' '.repeat(n - s.length) + s; }
  function centerTxt(s, n) { s = String(s == null ? '' : s); if (s.length >= n) return s.slice(0, n); var l = Math.floor((n - s.length) / 2); return ' '.repeat(l) + s + ' '.repeat(n - s.length - l); }
  function divider(c, n) { return String(c || '-').repeat(n); }
  function exportRaw(rows, cfg, start, end, opts) {
    if (!rows || !rows.length) return null;
    var o = opts || {};
    var COLS = o.columns || 80;
    var eol = o.eol || '\r\n';
    var cols = (cfg.columns || []).filter(function (c) { return c.key !== 'uid'; });
    if (!cols.length) {
      var seen = {}; rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (k !== 'uid') seen[k] = 1; }); });
      cols = Object.keys(seen).map(function (k) { return { key: k, label: k }; });
    }
    // lebar kolom proporsional, min 6
    var total = cols.length, w = Math.max(6, Math.floor((COLS - (total + 1)) / total));
    var head = cols.map(function (c) { return padR(c.label, w); }).join(' ');
    var title = cfg.title || cfg.table;
    var pages = [], cur = [], lineCount = 0, pageRows = 0;
    var MAXROW = o.rowsPerPage || 40;
    function header() {
      var half = Math.floor(COLS / 2);
      return [centerTxt(title, COLS), divider('=', COLS), padR('SUB IO: DEFAULT', COLS), head, divider('-', COLS)];
    }
    var h = header(); cur = h.slice(); lineCount = h.length;
    rows.forEach(function (r) {
      if (pageRows >= MAXROW) {
        pages.push(cur); cur = header(); pageRows = 0;
      }
      var line = cols.map(function (c) {
        var v = r[c.key]; v = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
        var num = /\b(Balance|Qty|No)\b/i.test(c.key) || c.type === 'number';
        return num ? padL(v, w) : padR(v, w);
      }).join(' ');
      cur.push(line); pageRows++;
    });
    pages.push(cur);
    var footer = 'Dicetak ' + stampDash() + ' | ' + rows.length + ' baris';
    var body = pages.map(function (pg, i) {
      pg = pg.slice();
      pg.push(divider('=', COLS));
      pg.push(centerTxt('Hal ' + (i + 1) + ' dari ' + pages.length + ' | ' + footer, COLS));
      return pg.join(eol);
    }).join('\f');
    return { name: nameRaw(cfg, start, end), kind: 'raw', rows: rows.length, text: body };
  }
  function nameRaw(cfg, start, end) {
    var base = cfg.exportPrefix || (cfg.table + '_');
    return base + 'raw_' + stampDash() + '.txt';
  }

  window.AppIO = {
    resolveKey: resolveKey,
    tokenize: tokenize,
    stripBOM: stripBOM,
    parseHTMLTable: parseHTMLTable,
    serialToISO: serialToISO,
    importCSV: importCSV,
    importJSON: importJSON,
    importExcel: importExcel,
    finalize: finalize,
    mergeInto: mergeInto,
    inRange: inRange,
    exportCSV: exportCSV,
    exportJSON: exportJSON,
    exportExcelHTML: exportExcelHTML,
    exportExcelXML: exportExcelXML,
    exportPDF: exportPDF,
    exportRaw: exportRaw,
    download: download,
    periodLabel: periodLabel
  };
})();
