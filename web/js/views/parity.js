/* NEWPCI views/parity.js — modul paritas Fase 4 (port semangat acuan).
 * Dipakai pcionhandmould & pcidetailtransaction: fuzzy key resolver (port
 * <app>-fuzzy.js), import CSV/Excel/JSON (port -database-import-*.js), export
 * CSV/Excel/JSON/PDF/RAW (port -database-export-*.js), vertical popup detail
 * baris (port -table-vertical-popup.js). Data via API generik server.
 * Library vendor offline: web/vendor/{xlsx.full.min.js, jspdf.umd.min.js,
 * jspdf.plugin.autotable.min.js} — TANPA CDN.
 */
(function () {
  'use strict';

  // ── FUZZY: alias defaults port verbatim dari -fuzzy.js acuan ──
  var FUZZY_DEFAULTS = {
    pcionhandmould: {
      'item code': 'ItemCode', 'item desc': 'ItemDesc', 'brand': 'Brand',
      'lot no': 'LotNo', 'qty': 'Qty', 'uom': 'UOM', 'subinventory': 'Subinventory',
      'locator': 'Locator', 'tag no': 'TagNo', 'system id': 'uid'
    },
    pcidetailtransaction: {
      'uid': 'UID', '_uid': 'UID', 'no': 'No',
      'transaction date': 'TransactionDate', 'date': 'TransactionDate',
      'transaction type': 'TransactionType', 'type': 'TransactionType',
      'document no': 'TransactionNumber', 'documentno': 'TransactionNumber',
      'document no.': 'TransactionNumber', 'transaction number': 'TransactionNumber',
      'item code': 'ItemCode', 'item': 'ItemCode',
      'item name': 'ItemName', 'item description': 'ItemName',
      'itemdesc': 'ItemName', 'description': 'ItemName',
      'warehouse': 'Location', 'subinventory': 'Location', 'location': 'Location',
      'sub io': 'SubIo', 'lot number': 'LotNumber', 'tagno': 'LotNumber', 'tag no': 'LotNumber',
      'uom': 'Uom', 'unit': 'Uom',
      'balance': 'BegBalance', 'stock balance': 'BegBalance', 'beg. balance': 'BegBalance',
      'gross qty received': 'GrossQtyReceived',
      'qty received': 'QtyReceived', 'qty': 'QtyReceived', 'quantity': 'QtyReceived',
      'qty issuing': 'QtyIssuing', 'end balance': 'EndBalance',
      'vendor / reference': 'VendorReference', 'ref ou': 'RefOU', 'ref io': 'RefIO'
    }
  };

  // systemKeys port -fuzzy.js acuan (urutan = urutan kolom acuan)
  var SYSTEM_KEYS = {
    pcionhandmould: ['uid', 'no', 'ItemCode', 'ItemDesc', 'Brand', 'LotNo', 'Qty', 'UOM', 'Subinventory', 'Locator', 'TagNo'],
    pcidetailtransaction: ['ItemCode', 'ItemName', 'SubIo', 'Location', 'LotNumber', 'Uom',
      'BegBalance', 'GrossQtyReceived', 'QtyReceived', 'QtyIssuing', 'TransactionDate',
      'TransactionNumber', 'EndBalance', 'VendorReference', 'RefOU', 'RefIO',
      'TransactionType', 'UID', 'No']
  };

  function aliasesOf(app) {
    var stored = null;
    try { stored = JSON.parse(localStorage.getItem('pci-' + app + '-fuzzy-map')); } catch (e) { stored = null; }
    var def = FUZZY_DEFAULTS[app] || {};
    // port acuan init(): defaults hanya ditulis saat storage kosong; peta tersimpan
    // adalah peta utuh (penghapusan alias default tetap permanen).
    if (stored && typeof stored === 'object') {
      var m0 = {};
      Object.keys(stored).forEach(function (k) { m0[k] = stored[k]; });
      return m0;
    }
    var m = {};
    Object.keys(def).forEach(function (k) { m[k] = def[k]; });
    return m;
  }

  // resolveKey port acuan: (1) alias lowercase persis; (2) strip [spasi_.-] →
  // cocokkan systemKey lowercase; (3) kembalikan header apa adanya.
  function resolveKey(header, aliases, systemKeys) {
    if (header == null || header === '') return '';
    var normalized = String(header).trim().toLowerCase();
    if (aliases.hasOwnProperty(normalized)) return aliases[normalized];
    var stripped = normalized.replace(/[\s_.-]+/g, '');
    for (var i = 0; i < systemKeys.length; i++) {
      if (systemKeys[i].toLowerCase() === stripped) return systemKeys[i];
    }
    return String(header);
  }

  // ── CSV parser: delimiter auto (, atau ;), dukung kutip ganda ──
  function parseCSV(text) {
    var t = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var delim = ',';
    var first = (t.split('\n')[0] || '');
    if (first.indexOf(';') > -1 && first.indexOf(',') === -1) delim = ';';
    var rows = [], row = [], cur = '', inQ = false;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (inQ) {
        if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
        else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    row.push(cur); rows.push(row);
    return rows.filter(function (r) { return r.length > 1 || (r[0] != null && r[0] !== ''); });
  }

  function isKnown(cell, aliases, systemKeys) {
    if (cell == null || cell === '') return false;
    return systemKeys.indexOf(resolveKey(cell, aliases, systemKeys)) >= 0;
  }

  // wildcardMatch — port verbatim acuan (pcionhandmould-table.js): pola dipecah
  // pada * % spasi → SEMUA token harus muncul di teks (omni-directional).
  function wildcardMatch(text, pattern) {
    if (!pattern) return true;
    if (text === null || text === undefined) return false;
    var textStr = String(text).toLowerCase();
    var patternStr = String(pattern).toLowerCase();
    var parts = patternStr.split(/[*%\s]+/).filter(function (p) { return p.trim().length > 0; });
    if (parts.length === 0) return true;
    return parts.every(function (part) { return textStr.indexOf(part) >= 0; });
  }

  // baris header = baris pertama (sejak minRow) dengan ≥2 sel yang dikenali
  // sebagai kunci sistem (untuk template acuan detailtransaction yang header-nya
  // di baris ke-19, deteksi ini mendarat di baris yang sama).
  function findHeaderRow(matrix, aliases, systemKeys, minRow) {
    for (var i = (minRow || 0); i < Math.min(matrix.length, 40); i++) {
      var hits = 0;
      (matrix[i] || []).forEach(function (c) { if (isKnown(c, aliases, systemKeys)) hits++; });
      if (hits >= 2) return i;
    }
    return 0;
  }

  // matrix (array of array) → records dengan kunci sistem
  function matrixToRecords(matrix, aliases, systemKeys, headerRow) {
    var head = (matrix[headerRow] || []).map(function (c) { return resolveKey(c, aliases, systemKeys); });
    var recs = [], unmapped = 0;
    for (var i = headerRow + 1; i < matrix.length; i++) {
      var row = matrix[i] || [];
      var blank = row.every(function (c) { return c == null || String(c).trim() === ''; });
      if (blank) continue;
      var rec = {}, known = 0;
      row.forEach(function (c, j) {
        var k = head[j];
        if (!k) return;
        var v = (c == null) ? '' : (typeof c === 'object' ? JSON.stringify(c) : c);
        rec[k] = v;
        if (systemKeys.indexOf(k) >= 0 && String(v).trim() !== '') known++;
      });
      if (known === 0) { unmapped++; continue; } // baris tak dikenali — dilewati & dilaporkan
      recs.push(rec);
    }
    return { records: recs, unmapped: unmapped };
  }

  // ── IMPORT: kind = 'csv' | 'excel' | 'json'; data = string | ArrayBuffer | array ──
  function importData(kind, data, app, uidPrefix) {
    var aliases = aliasesOf(app);
    var systemKeys = SYSTEM_KEYS[app] || [];
    var matrix = null, obj = null, out;
    if (kind === 'csv') {
      matrix = parseCSV(data);
    } else if (kind === 'excel') {
      if (typeof XLSX === 'undefined') throw new Error('Library vendor XLSX (SheetJS) tidak termuat.');
      var wb = XLSX.read(data, { type: 'array' });
      var ws = wb.Sheets[wb.SheetNames[0]];
      matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }); // port acuan sheet_to_json(header:1)
    } else if (kind === 'json') {
      var parsed = typeof data === 'string' ? JSON.parse(data) : data;
      if (!Array.isArray(parsed)) {
        if (parsed && Array.isArray(parsed.records)) parsed = parsed.records; // payload export-json acuan
        else throw new Error('JSON bukan array record.');
      }
      obj = parsed;
    } else throw new Error('Jenis import tidak dikenal: ' + kind);

    if (obj) {
      // JSON: kunci object dipetakan lewat resolver juga (semangat fuzzy acuan)
      out = { records: [], unmapped: 0, headerRow: 0 };
      obj.forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        var rec = {};
        Object.keys(r).forEach(function (k) { rec[resolveKey(k, aliases, systemKeys)] = r[k]; });
        out.records.push(rec);
      });
    } else {
      // acuan onhandmould: template SOH melewati baris 1–3 (scan mulai index 3)
      var minRow = (kind === 'excel' && app === 'pcionhandmould') ? 3 : 0;
      var hr = findHeaderRow(matrix, aliases, systemKeys, minRow);
      out = matrixToRecords(matrix, aliases, systemKeys, hr);
      out.headerRow = hr;
    }
    // SANITIZATION GATEWAY (port acuan): record tanpa uid → uid pola acuan
    var uk = systemKeys.indexOf('uid') >= 0 ? 'uid' : (systemKeys.indexOf('UID') >= 0 ? 'UID' : null);
    var now = Date.now();
    out.records.forEach(function (r) {
      if (uk && (r[uk] == null || String(r[uk]).trim() === '')) {
        r[uk] = uidPrefix + '-' + now + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      }
    });
    if (app === 'pcionhandmould') {
      // port acuan -database-import-csv.js: stabilisasi numerik kolom no & Qty
      out.records.forEach(function (r) {
        ['no', 'Qty'].forEach(function (k) {
          if (r[k] === undefined) return;
          var s = String(r[k]).trim();
          r[k] = s === '' ? 0 : Number(s.replace(/[^0-9.-]+/g, ''));
        });
      });
    }
    out.report = {
      kind: kind,
      readRows: obj ? obj.length : Math.max(0, matrix.length - 1 - (out.headerRow || 0)),
      mappedRows: out.records.length,
      unmappedRows: out.unmapped || 0
    };
    return out;
  }

  // ── timestamp nama file ala acuan: <tabel>_<YYYY-MM-DD_HHMM> ──
  function stamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
  }

  function download(content, name, mime) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ── EXPORT: hasil selalu {name, …payload} agar bisa diuji terurai ──
  function exportCSV(rows, cols, table) {
    var keys = cols.map(function (c) { return c.key; });
    var seen = {}; keys.forEach(function (k) { seen[k] = 1; });
    rows.forEach(function (r) {
      Object.keys(r).forEach(function (k) { if (!seen[k]) { seen[k] = 1; keys.push(k); } });
    });
    var esc = function (v) {
      var s = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
      if (/[",\n\r;]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    var lines = [keys.join(',')];
    rows.forEach(function (r) { lines.push(keys.map(function (k) { return esc(r[k]); }).join(',')); });
    var text = lines.join('\r\n') + '\r\n';
    var name = table + '_' + stamp() + '.csv';
    download(text, name, 'text/csv;charset=utf-8');
    return { name: name, text: text, rows: rows.length, cols: keys };
  }

  function exportExcel(rows, cols, sheetName, table) {
    if (typeof XLSX === 'undefined') throw new Error('Library vendor XLSX (SheetJS) tidak termuat.');
    var aoa = [cols.map(function (c) { return c.label; })].concat(
      rows.map(function (r) { return cols.map(function (c) { return r[c.key] == null ? '' : r[c.key]; }); }));
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, String(sheetName || table).slice(0, 31));
    var ab = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    var name = table + '_' + stamp() + '.xlsx';
    download(new Blob([ab], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
    return { name: name, bytes: ab, rows: rows.length, cols: cols.length };
  }

  function exportJSON(rows, app, table) {
    // semangat acuan export-json: payload metadata + records verbatim
    var payload = { app: app, table: table, generatedAt: new Date().toISOString(), count: rows.length, records: rows };
    var text = JSON.stringify(payload, null, 2);
    var name = table + '_' + stamp() + '.json';
    download(text, name, 'application/json');
    return { name: name, text: text, rows: rows.length };
  }

  function exportPDF(rows, cols, title, table) {
    var Ctor = null;
    if (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF) Ctor = window.jspdf.jsPDF;
    else if (typeof window !== 'undefined' && window.jsPDF) Ctor = window.jsPDF;
    if (!Ctor) throw new Error('Library vendor jsPDF tidak termuat.');
    var doc = new Ctor({ orientation: cols.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    doc.setFontSize(12);
    doc.text(title || table, 40, 32);
    doc.autoTable({
      startY: 44,
      head: [cols.map(function (c) { return c.label; })],
      body: rows.map(function (r) {
        return cols.map(function (c) {
          var v = r[c.key];
          return v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
        });
      }),
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [26, 27, 38] }
    });
    var ab = doc.output('arraybuffer');
    var name = table + '_' + stamp() + '.pdf';
    download(new Blob([ab], { type: 'application/pdf' }), name);
    return { name: name, bytes: ab, rows: rows.length, cols: cols.length };
  }

  // RAW = fixed-width plain text (port semangat pcidetailtransaction-database-export-raw.js)
  function exportRAW(rows, cols, table) {
    var widths = cols.map(function (c) {
      var w = String(c.label).length;
      rows.forEach(function (r) {
        var v = r[c.key] == null ? '' : String(typeof r[c.key] === 'object' ? JSON.stringify(r[c.key]) : r[c.key]);
        if (v.length > w) w = v.length;
      });
      return Math.min(Math.max(w + 2, 8), 42);
    });
    var pad = function (s, w) {
      s = s == null ? '' : String(s);
      return s.length >= w ? s.slice(0, w) : s + ' '.repeat(w - s.length);
    };
    var lines = [cols.map(function (c, i) { return pad(c.label, widths[i]); }).join('')];
    lines.push(widths.map(function (w) { return '-'.repeat(w); }).join(''));
    rows.forEach(function (r) {
      lines.push(cols.map(function (c, i) {
        var v = r[c.key] == null ? '' : String(typeof r[c.key] === 'object' ? JSON.stringify(r[c.key]) : r[c.key]).replace(/\s+/g, ' ');
        return pad(v, widths[i]);
      }).join(''));
    });
    var text = lines.join('\n') + '\n';
    var name = table + '_' + stamp() + '.txt';
    download(text, name, 'text/plain;charset=utf-8');
    return { name: name, text: text, rows: rows.length, cols: cols.length };
  }

  // ── vertical popup (port -table-vertical-popup.js: Forensic Inspector) ──
  // semua field vertikal, label = kolom cfg bila dikenal, kosong → N/A,
  // footer POINT-OF-INTEREST + tombol ekspor PDF satu record (bila cfg.recordPdf).
  function popupHTML(rec, cols, title, opts) {
    opts = opts || {};
    var colLabel = {};
    (cols || []).forEach(function (c) { colLabel[c.key] = c.label; });
    var rows = Object.keys(rec).map(function (k) {
      var v = rec[k];
      if (Array.isArray(v)) v = v.join(', ');
      var s = (v === undefined || v === null || v === '') ? 'N/A' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
      return '<div class="pv-row"><div class="pv-k">' + U.esc(colLabel[k] || k) + '</div>' +
        '<div class="pv-v">' + U.esc(s) + '</div></div>';
    }).join('');
    var btn = opts.recordPdf ? '<button class="btn ghost" id="pv-pdf">' + U.icon('download') + ' Ekspor PDF record ini</button>' : '';
    return '<div class="pv-card" role="dialog" aria-label="Detail record">' +
      '<div class="pv-head"><b>' + U.esc(title || 'Forensic Inspector') + '</b>' +
      '<button class="btn ghost icon" id="pv-close" title="Tutup">' + U.icon('x') + '</button></div>' +
      '<div class="pv-body">' + rows + '</div>' +
      '<div class="pv-foot"><span>POINT-OF-INTEREST: <b>' + U.esc(rec.uid || rec.UID || 'UNKNOWN') + '</b></span>' + btn + '</div></div>';
  }

  function showPopup(rec, cols, title, opts) {
    opts = opts || {};
    var ov = document.createElement('div');
    ov.className = 'pv-overlay';
    ov.innerHTML = popupHTML(rec, cols, title, opts);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    var x = ov.querySelector('#pv-close');
    if (x) x.addEventListener('click', function () { ov.remove(); });
    var pd = ov.querySelector('#pv-pdf');
    if (pd) pd.addEventListener('click', function () {
      try { opts.recordPdf(rec); } catch (e) { U.toast('Gagal ekspor PDF record: ' + e.message, 'err'); }
    });
    document.body.appendChild(ov);
    return ov;
  }

  // ── PABRIK VIEW PARITAS — pcionhandmould & pcidetailtransaction (Fase 4) ──
  // cfg: {id, title, table, appName, uidPrefix, uidKey, cols, sort, imports, exports, fuzzyHint}
  // ── Fase 33: helper Trash / Recycle Bin (localStorage, port acuan trash) ──
  function trashKeyOf(appName) { return 'pci-' + appName + '-db-trash'; }
  function getTrashRows(appName) { try { return JSON.parse(localStorage.getItem(trashKeyOf(appName)) || '[]'); } catch (e) { return []; } }
  function setTrashRows(appName, a) { try { localStorage.setItem(trashKeyOf(appName), JSON.stringify(a)); } catch (e) {} }
  function restoreFromTrash(appName, uids, cb) {
    var t = getTrashRows(appName);
    var toRestore = t.filter(function (r) { return uids.indexOf(r.uid || r._uid) >= 0; });
    setTrashRows(appName, t.filter(function (r) { return uids.indexOf(r.uid || r._uid) < 0; }));
    if (toRestore.length) API.sync('pcidetailtransaction', toRestore).then(function () { if (cb) cb(); }).catch(function (e) { U.toast('Gagal restore: ' + (e && e.message ? e.message : e), 'err'); });
    else if (cb) cb();
  }

  // ── Fase 33: popup Trash / Recycle Bin (restore/purge, port acuan openTrashPopup) ──
  function openTrashPopup(appName, onDone) {
    var t = getTrashRows(appName);
    var host = document.createElement('div'); host.id = 'trash-ov';
    host.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px';
    var items = t.length ? t.map(function (r, i) {
      var name = r.ItemName || r.Name || r.uid || 'record';
      return '<div style="display:flex;align-items:center;gap:10px;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.06)">' +
        '<input type="checkbox" data-tr uid="' + U.esc(r.uid || '') + '" style="flex:none">' +
        '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + U.esc(name) + '</span></div>';
    }).join('') : '<div style="text-align:center;padding:50px;opacity:.4;font-weight:bold">[ TRASH KOSONG ]</div>';
    host.innerHTML = '<div class="card" style="width:min(560px,96vw);max-height:84vh;display:flex;flex-direction:column">' +
      '<div class="card-h"><h3 class="card-t">Trash — ' + U.n0(t.length) + ' record</h3><button class="btn icon ghost" data-tr-x>' + U.icon('x', 16) + '</button></div>' +
      '<div class="card-b" style="overflow:auto;flex:1;min-height:0">' +
        '<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">' +
          '<button class="btn sm" data-tr-restore>Restore Terpilih</button>' +
          '<button class="btn sm" data-tr-restoreall>Restore Semua</button>' +
          '<button class="btn sm danger" data-tr-purge>Purge Terpilih</button>' +
          '<button class="btn sm danger" data-tr-purgeall>Purge Semua</button>' +
        '</div>' + items + '</div></div>';
    document.body.appendChild(host);
    host.querySelector('[data-tr-x]').onclick = function () { host.remove(); };
    host.addEventListener('click', function (e) { if (e.target === host) host.remove(); });
    function sel() { return [].slice.call(host.querySelectorAll('[data-tr]:checked')).map(function (i) { return i.getAttribute('data-uid'); }); }
    function restore(uids) { restoreFromTrash(appName, uids, function () { U.toast('Record di-restore.', 'ok'); host.remove(); if (onDone) onDone(); }); }
    function purge(uids) {
      if (!window.confirm('Hapus PERMANEN ' + uids.length + ' record dari Trash? Tidak bisa dibatalkan.')) return;
      setTrashRows(appName, getTrashRows(appName).filter(function (r) { return uids.indexOf(r.uid || '') < 0; }));
      U.toast('Record di-purge permanen.', 'ok'); host.remove(); if (onDone) onDone();
    }
    host.querySelector('[data-tr-restore]').onclick = function () { var s = sel(); if (!s.length) return U.toast('Pilih dulu.', 'err'); restore(s); };
    host.querySelector('[data-tr-restoreall]').onclick = function () { if (!t.length) return; restore(t.map(function (r) { return r.uid || ''; })); };
    host.querySelector('[data-tr-purge]').onclick = function () { var s = sel(); if (!s.length) return U.toast('Pilih dulu.', 'err'); purge(s); };
    host.querySelector('[data-tr-purgeall]').onclick = function () { if (!t.length) return; purge(t.map(function (r) { return r.uid || ''; })); };
  }

  function makeView(cfg) {
    var UIDK = cfg.uidKey || 'uid';
    var PAGESIZE = 200;
    var state = { q: '', data: [], page: 1,
                  sort: cfg.sort ? { key: cfg.sort.key, dir: cfg.sort.dir } : null,
                  colq: {}, _key: null, _rows: [], lastExport: null, lastImport: null,
                  // Fase 23: PK filter (sector), OMNI-WC, sembunyi ref "()" (port acuan-table.js)
                  pkFilter: localStorage.getItem('pci-' + cfg.appName + '-pkfilter') || 'ALL',
                  omniWc: localStorage.getItem('pci-' + cfg.appName + '-aggressive-wc') === 'true',
                  hideRefS: localStorage.getItem('pci-' + cfg.appName + '-hide-n') === 'true',
                  // Fase 24: set Lot/Tag yang dicoret (port acuan strikedTags)
                  striked: (function () { try { return JSON.parse(localStorage.getItem('pci-' + cfg.appName + '-striked-tags') || '[]'); } catch (e) { return []; } })(),
                  // Fase 25: baris terpilih + group Location yang dilipat (port acuan)
                  selected: [],
                  collapsedG: (function () { try { return JSON.parse(localStorage.getItem('pci-' + cfg.appName + '-grp-collapse') || '[]'); } catch (e) { return []; } })(),
                  // Fase 32: mode editor (edit sel inline, port acuan toggleEditMode)
                  editMode: false,
                  // Fase 41: mode onhand-mould (port acuan concat/strike/copy/eliminate/AUM)
                  concat: localStorage.getItem('pci-' + cfg.appName + '-concat') === 'true',
                  strikeMode: localStorage.getItem('pci-' + cfg.appName + '-strike-mode') === 'true',
                  copyMode: localStorage.getItem('pci-' + cfg.appName + '-copy-mode') === 'true',
                  eliminateMode: localStorage.getItem('pci-' + cfg.appName + '-eliminate-mode') === 'true',
                  aumOnly: localStorage.getItem('pci-' + cfg.appName + '-aum') === 'true',
                  eliminated: (function () { try { return JSON.parse(localStorage.getItem('pci-' + cfg.appName + '-eliminated-uids') || '[]'); } catch (e) { return []; } })() };

    function table() { return cfg.table; }

    function refresh(cb) {
      return API.list(table()).then(function (rows) {
        state.data = rows || [];
        state.page = 1;
        if (cb) cb();
      });
    }

    // sort lokal: numerik bila keduanya angka, selain itu string; uid pengikat.
    // Hasil filter+sort ter-cache per (q|colq|n|sort) — pindah halaman tidak
    // pernah menyortir ulang 53.142 baris.
    function sortRows(rows, s) {
      // Fase 25: saat groupSector aktif, acuan sort strict Location → ItemName → kolom dinamis
      var strict = !!cfg.groupSector;
      var cmpStrict = function (a, b) {
        var la = String(a.Location != null ? a.Location : (a.Loc != null ? a.Loc : '')).trim();
        var lb = String(b.Location != null ? b.Location : (b.Loc != null ? b.Loc : '')).trim();
        if (la !== lb) return la > lb ? 1 : -1;
        var ia = String(a.ItemName != null ? a.ItemName : (a.ItemCode != null ? a.ItemCode : '')).trim();
        var ib = String(b.ItemName != null ? b.ItemName : (b.ItemCode != null ? b.ItemCode : '')).trim();
        if (ia !== ib) return ia > ib ? 1 : -1;
        return 0;
      };
      return rows.slice().sort(function (a, b) {
        if (strict) {
          var sc = cmpStrict(a, b);
          if (sc !== 0) return sc;
        }
        var va = a[s.key], vb = b[s.key];
        var na = (va == null || va === '') ? NaN : Number(va);
        var nb = (vb == null || vb === '') ? NaN : Number(vb);
        var c;
        if (!isNaN(na) && !isNaN(nb)) c = na === nb ? 0 : (na < nb ? -1 : 1);
        else c = String(va == null ? '' : va).localeCompare(String(vb == null ? '' : vb), 'id', { numeric: true });
        if (c === 0) c = String(a.uid || '').localeCompare(String(b.uid || ''));
        return s.dir === 'desc' ? -c : c;
      });
    }

    // cari FUZZY (semangat -fuzzy.js): "alias=nilai" → filter kolom target alias
    // (alias boleh multi-kata, nilai = sisa string); token polos → wildcard global.
    function fuzzyTokens() {
      var aliases = aliasesOf(cfg.appName);
      var systemKeys = SYSTEM_KEYS[cfg.appName] || [];
      var toks = [];
      var q = state.q.trim();
      var m = q.match(/^([\s\S]*?)\b([A-Za-z][A-Za-z ._-]{0,24})=([\s\S]+)$/);
      if (m) {
        var key = resolveKey(m[2].trim(), aliases, systemKeys);
        if (systemKeys.indexOf(key) >= 0 || key === 'uid' || key === 'UID') {
          m[1].trim().split(/\s+/).filter(Boolean).forEach(function (t) {
            toks.push({ key: null, val: t.toLowerCase(), fuzzy: false });
          });
          toks.push({ key: key, val: m[3].trim().toLowerCase(), fuzzy: true });
          return toks;
        }
      }
      q.split(/\s+/).filter(Boolean).forEach(function (t) {
        toks.push({ key: null, val: t.toLowerCase(), fuzzy: false });
      });
      return toks;
    }

    function filterRows() {
      var skey = state.q + '|' + JSON.stringify(state.colq) + '|' + state.data.length + '|' +
        (state.sort ? state.sort.key + ':' + state.sort.dir : '-') + '|' +
        (state.pkFilter || 'ALL') + '|' + (state.omniWc ? 1 : 0) + '|' + (state.hideRefS ? 1 : 0) + '|' +
        // Fase 41: concat/AUM/eliminate ikut cache key agar hasil konsisten
        (state.concat ? 1 : 0) + '|' + (state.aumOnly ? 1 : 0) + '|' + state.eliminated.length;
      if (state._key === skey) return state._rows;
      var toks = fuzzyTokens();
      var colKeys = Object.keys(state.colq).filter(function (k) { return state.colq[k]; });
      // Fase 23: PK (sector) diambil dari awal Location; hide "()" = VendorReference persis "()"
      var pk = state.pkFilter || 'ALL';
      var hideRefS = state.hideRefS;
      // Fase 41: set uid tereliminasi (port acuan eliminatedUids)
      var elimSet = {}; state.eliminated.forEach(function (u) { elimSet[u] = 1; });
      var out = state.data.filter(function (r) {
        // PK Filter (port acuan): Location diawali pk (kecuali ALL)
        if (pk !== 'ALL') {
          var locv = String(r.Location != null ? r.Location : (r.Loc != null ? r.Loc : '')).trim();
          if (locv.indexOf(pk) !== 0) return false;
        }
        // HIDE "()" REFS (port acuan): buang baris Vendor/Ref persis "()"
        if (hideRefS && String(r.VendorReference != null ? r.VendorReference : '').trim() === '()') return false;
        // Fase 41: AUM FILTER (port acuan) — hanya baris ItemCode mengandung 'AUM'
        if (state.aumOnly && String(r.ItemCode == null ? '' : r.ItemCode).indexOf('AUM') < 0) return false;
        // Fase 41: ELIMINATE (port acuan) — buang baris yang uid-nya sudah dieliminasi
        if (elimSet[r[UIDK]]) return false;
        for (var i = 0; i < toks.length; i++) {
          var t = toks[i];
          if (t.fuzzy) {
            if (String(r[t.key] == null ? '' : r[t.key]).toLowerCase().indexOf(t.val) < 0) return false;
          } else {
            // cari global acuan: gabung semua nilai lalu wildcardMatch
            var combined = Object.keys(r).map(function (k) { return r[k] == null ? '' : r[k]; }).join(' ');
            if (!wildcardMatch(combined, t.val)) return false;
          }
        }
        for (var j = 0; j < colKeys.length; j++) {
          var k2 = colKeys[j];
          // filter per kolom acuan: wildcardMatch (spasi = pemisah token, * bebas)
          if (!wildcardMatch(r[k2], state.colq[k2])) return false;
        }
        return true;
      });
      // Fase 41: CONCATENATE TAGS (port acuan) — gabung baris berbeda tag dgn kunci sama,
      // merge TagNo jadi set terurut. Kolom strikeKey menjadi array tag.
      if (state.concat && cfg.strikeKey) {
        var skey2 = cfg.strikeKey;
        var gkeys = cfg.concatGroupKeys || ['ItemCode', 'ItemDesc', 'Subinventory', 'Brand', 'Locator', 'LotNo', 'Qty'];
        var groups = {};
        var order = [];
        out.forEach(function (r) {
          var key = gkeys.map(function (g) { return String(r[g] == null ? '' : r[g]).trim(); }).join('|');
          var itemTags = String(r[skey2] == null ? '' : r[skey2]).split(/\s+/).filter(function (t) { return t.trim(); });
          if (!groups[key]) {
            var cp = {}; for (var kk in r) { if (Object.prototype.hasOwnProperty.call(r, kk)) cp[kk] = r[kk]; }
            cp._tagSet = {}; itemTags.forEach(function (t) { cp._tagSet[t] = 1; });
            groups[key] = cp; order.push(key);
          } else {
            itemTags.forEach(function (t) { groups[key]._tagSet[t] = 1; });
          }
        });
        out = order.map(function (key) {
          var g = groups[key];
          g[skey2] = Object.keys(g._tagSet).sort();
          delete g._tagSet;
          return g;
        });
      }
      if (state.sort) out = sortRows(out, state.sort);
      state._key = skey; state._rows = out;
      return out;
    }

    function totalPages(n) { return Math.max(1, Math.ceil(n / PAGESIZE)); }
    function pageSlice(rows) {
      var tp = totalPages(rows.length);
      if (state.page > tp) state.page = tp;
      if (state.page < 1) state.page = 1;
      return rows.slice((state.page - 1) * PAGESIZE, state.page * PAGESIZE);
    }

    function pagerHTML(total) {
      var tp = totalPages(total);
      var start = total ? (state.page - 1) * PAGESIZE + 1 : 0;
      var end = Math.min(total, state.page * PAGESIZE);
      var b = function (act, lbl, dis) {
        return '<button class="btn ghost icon" data-page="' + act + '"' + (dis ? ' disabled' : '') + '>' + lbl + '</button>';
      };
      return '<div class="row" style="margin-bottom:10px;flex-wrap:wrap" id="t-pager">' +
        b('first', '&laquo;', state.page <= 1) + b('prev', '&lsaquo;', state.page <= 1) +
        '<span class="badge" id="t-page-info">Hal. ' + U.n0(state.page) + ' / ' + U.n0(tp) + '</span>' +
        b('next', '&rsaquo;', state.page >= tp) + b('last', '&raquo;', state.page >= tp) +
        '<input class="input" id="t-jump" type="number" min="1" max="' + tp + '" value="' + state.page + '" style="max-width:96px" title="Nomor halaman" aria-label="Nomor halaman">' +
        '<button class="btn" id="t-go">Lompat</button>' +
        '<span class="badge" id="t-range">Menampilkan ' + U.n0(start) + '&ndash;' + U.n0(end) + ' dari ' + U.n0(total) + '</span></div>';
    }

    function impReportHTML() {
      var r = state.lastImport;
      if (!r) return '';
      var extra = '';
      if (r.added != null) extra += ', baru ' + U.n0(r.added) + ', timpa ' + U.n0(r.updated || 0);
      if (r.skippedRows != null) extra += ', dilewati ' + U.n0(r.skippedRows);
      return '<div class="row" id="imp-report" style="margin:0 0 10px;flex-wrap:wrap">' +
        '<span class="badge">Import ' + U.esc(r.kind) + ' &mdash; baris terbaca ' + U.n0(r.readRows || 0) +
        ', masuk ' + U.n0(r.mappedRows || 0) + ', tak dikenali ' + U.n0(r.unmappedRows || 0) + extra + '</span></div>';
    }

    function cellVal(v) {
      if (v == null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    }

    // Fase 27: formatQty — port acuan-table.js formatQty (buang koma CSV, angka
    // diberi pemisah ribuan lokal, maks 6 desimal; kecil/non-angka tak diubah).
    function formatQty(val) {
      if (val === undefined || val === null || val === '') return '-';
      var num = parseFloat(String(val).replace(/,/g, ''));
      if (isNaN(num)) return val;
      if (num !== 0 && Math.abs(num) < 0.001) return String(num);
      return num.toLocaleString('id-ID', { maximumFractionDigits: 6 });
    }

    // Fase 23: toolbar sektor (port acuan-table.js) — hanya muncul bila kolom
    // Location & VendorReference ada (pcidetailtransaction). PK = token awal Location.
    function sectorBarHTML() {
      var colKeys = (cfg.cols || []).map(function (c) { return c.key; });
      var hasLoc = colKeys.indexOf('Location') >= 0;
      var hasRef = colKeys.indexOf('VendorReference') >= 0;
      if (!hasLoc && !hasRef) return '';
      var html = '<div class="tb-group sectbar">';
      // PK Filter (sector) — dari awal Location (token pertama sebelum spasi)
      if (hasLoc) {
        var pkSet = {};
        state.data.forEach(function (r) {
          var loc = String(r.Location != null ? r.Location : '').trim();
          if (!loc) return;
          var pk = loc.split('-')[0];
          if (pk) pkSet[pk] = true;
        });
        var pks = Object.keys(pkSet).sort();
        if (pks.length) {
          html += '<select class="input" id="t-pk" title="Filter sektor (PK) berdasarkan awal Location" style="width:auto;font-size:12px">' +
            '<option value="ALL">Semua Sektor</option>' +
            pks.map(function (pk) { return '<option value="' + U.esc(pk) + '"' + (state.pkFilter === pk ? ' selected' : '') + '>' + U.esc(pk) + '</option>'; }).join('') +
            '</select>';
        }
      }
      // OMNI-WC toggle
      html += '<button class="btn sm ghost" id="t-omni" title="Wildcard agresif: pencarian substring tanpa *">' +
        'OMNI-WC: ' + (state.omniWc ? 'ON' : 'OFF') + '</button>';
      // HIDE "()" REFS toggle
      if (hasRef) {
        html += '<button class="btn sm ghost" id="t-hiderefs" title="Sembunyikan baris dengan Vendor/Ref berisi ()">' +
          (state.hideRefS ? 'TAMPILKAN "()" REFS' : 'SEMBUNYI "()" REFS') + '</button>';
      }
      // Fase 26: batch ops saat seleksi tersedia (groupSector/strikedTags aktif)
      if (cfg.groupSector || cfg.strikedTags) {
        html += '<button class="btn sm ghost" id="t-batchstrike" title="Coret Lot/Tag seluruh baris terpilih">Coret Terpilih (' + U.n0(state.selected.length) + ')</button>';
        html += '<button class="btn sm ghost" id="t-clearsel" title="Kosongkan seleksi baris">Bersihkan Seleksi</button>';
      }
      // Fase 27: reset semua filter (port acuan resetAllFilters)
      html += '<button class="btn sm ghost" id="t-reset" title="Reset semua filter (cari, kolom, sektor, refs)">Reset Filter</button>';
      // Fase 32: toggle mode editor (port acuan toggleEditMode)
      html += '<button class="btn sm ghost" id="t-edit" title="Mode editor: klik sel untuk edit langsung ke database">' +
        (state.editMode ? 'EDITOR: ON' : 'EDITOR: OFF') + '</button>';
      // Fase 33: hapus terpilih → trash + buka trash (port acuan deleteRows/trash)
      if (cfg.groupSector) {
        html += '<button class="btn sm ghost" id="t-del" title="Hapus baris terpilih (pindah ke Trash)">Hapus Terpilih (' + U.n0(state.selected.length) + ')</button>';
        html += '<button class="btn sm ghost" id="t-trash" title="Buka Trash (restore/purge)">' + U.icon('trash', 14) + ' Trash</button>';
      }
      html += '</div>';
      return html;
    }

    function tableHTML() {
      var all = filterRows();
      var rows = pageSlice(all);
      var total = all.length;
      // Fase 6: label import per-format + tombol ekspor per-format (chipped)
      // → dua dropdown: "Import" (buka file picker format terkait) dan "Ekspor".
      var impItems = (cfg.imports || []).map(function (k) {
        return { id: k, label: 'Import ' + k.toUpperCase(), icon: 'upload' };
      });
      var expItems = (cfg.exports || []).map(function (k) {
        return { id: k, label: 'Ekspor ' + k.toUpperCase(), icon: 'download' };
      });
      var hiddenInputs = (cfg.imports || []).map(function (k) {
        return '<input type="file" id="imp-' + k + '" accept="' + (k === 'excel' ? '.xlsx,.xls' : '.' + k) + '" style="display:none">';
      }).join('');
      var toolbar = '<div class="toolbar" id="t-tools">' +
          '<div class="tb-group">' +
          '<input class="input" id="t-q" placeholder="Cari / fuzzy (' + U.esc(cfg.fuzzyHint || 'kunci=nilai') + ')…" value="' + U.esc(state.q) + '" style="width:280px">' +
          '<button class="btn icon ghost" id="t-refresh" title="Muat ulang">' + U.icon('refresh', 16) + '</button>' +
          '</div>' +
          '<span class="badge tb-count" id="t-count">' + U.n0(total) + ' record</span>' +
          '<span class="tb-spacer"></span>' +
          sectorBarHTML() +
          // Fase 41: mode onhand-mould (port acuan concat/AUM/strike/copy/eliminate) — di
          // toolbar utama (BUKAN sectorBarHTML, yg early-return utk onhand tanpa Location/Ref).
          // Mode strike/copy/eliminate saling eksklusif.
          (cfg.onhandModes
            ? // Fase 43: SEMUA mode onhand + adjustor digabung dlm 1 DROPDOWN (bukan chipped
              // memenuhi toolbar). Isi: toggle CONCAT/AUM/CORET/COPY/ELIMINATE + slider
              // Tag/Baris + Font Tag. Mode strike/copy/eliminate saling eksklusif.
              '<div class="menu onhand-menu" id="t-onhandmenu-wrap">' +
                '<button class="btn ghost" id="t-onhandmenu" aria-haspopup="menu" aria-expanded="false">' +
                  U.icon('settings-2', 16) + 'Mode & Tampilan Tag<span class="chev ico">' + U.icon('chevron-down', 14) + '</span>' +
                '</button>' +
                '<div class="menu-pop onhand-pop" hidden>' +
                  '<div class="onh-sech">Mode Tampilan</div>' +
                  '<label class="onh-row"><span>Gabung Tag (Concat)</span><input type="checkbox" id="t-concat"' + (state.concat ? ' checked' : '') + '></label>' +
                  '<label class="onh-row"><span>Hanya AUM</span><input type="checkbox" id="t-aum"' + (state.aumOnly ? ' checked' : '') + '></label>' +
                  '<div class="onh-sech">Mode Klik Tag <span class="muted">(saling eksklusif)</span></div>' +
                  '<label class="onh-row"><span>Coret (strike)</span><input type="checkbox" id="t-strikemode"' + (state.strikeMode ? ' checked' : '') + '></label>' +
                  '<label class="onh-row"><span>Salin (copy)</span><input type="checkbox" id="t-copymode"' + (state.copyMode ? ' checked' : '') + '></label>' +
                  '<label class="onh-row"><span>Eliminasi baris</span><input type="checkbox" id="t-elimmode"' + (state.eliminateMode ? ' checked' : '') + '></label>' +
                  '<div class="onh-sech">MAX TAG ADJUSTOR</div>' +
                  '<label class="onh-row onh-slider"><span>Tag / Baris</span>' +
                    '<input type="range" id="t-tagsperrow" min="1" max="12" step="1" value="' + (cfg.tagsPerRow || 4) + '">' +
                    '<b id="t-tagsperrow-v">' + (cfg.tagsPerRow || 4) + '</b></label>' +
                  '<label class="onh-row onh-slider"><span>Font Tag</span>' +
                    '<input type="range" id="t-tagfont" min="8" max="24" step="1" value="' + (cfg.tagFont || 11) + '">' +
                    '<b id="t-tagfont-v">' + (cfg.tagFont || 11) + '</b>px</label>' +
                  '<div class="onh-note">Tag/Baris: chip wrap ke bawah bila lebih dari ini (ikut export PDF/Excel). Font Tag: ukuran huruf No Tag.</div>' +
                '</div>' +
              '</div>'
            : '') +
        '</div>' + impReportHTML() + pagerHTML(total);
      if (!rows.length) return toolbar + '<div class="empty">Tidak ada record yang cocok.</div>';
      var VC = visibleCols();
      // Fase 25: kolom counter + SEL di depan (port acuan) saat groupSector aktif.
      // Fase 41: juga saat mode onhand (freeze kolom counter/checkbox sticky kiri).
      var grp = !!cfg.groupSector || !!cfg.onhandModes;
      // Fase 29: resize kolom (port acuan initResize/setColumnWidth) — persist localStorage
      var cw = colWidths();
      var head = '<tr>' +
        (grp ? '<th class="th-cnt" title="#"></th><th class="th-sel" title="Pilih"></th>' : '') +
        VC.map(function (c) {
        var ind = (state.sort && state.sort.key === c.key) ? (state.sort.dir === 'asc' ? ' ▲' : ' ▼') : '';
        var wst = cw[c.key] ? 'width:' + cw[c.key] + 'px;' : '';
        return '<th data-sort="' + U.esc(c.key) + '" title="Klik untuk urutkan" style="cursor:pointer;' + wst + 'position:relative">' + U.esc(c.label) + ind +
          '<span class="col-rz" data-rz="' + U.esc(c.key) + '" title="Tarik untuk ubah lebar"></span></th>';
      }).join('') + '</tr>';
      var frow = '<tr class="colq-row">' +
        (grp ? '<td></td><td></td>' : '') +
        VC.map(function (c) {
        return '<td><input class="input colq" data-colq="' + U.esc(c.key) + '" value="' + U.esc(state.colq[c.key] || '') + '" placeholder="filter…" style="max-width:120px;font-size:11px"></td>';
      }).join('') + '</tr>';
      // Fase 25: sisipkan header SECTOR (collapsible + select-group) tiap ganti Location
      var span = VC.length + (grp ? 2 : 0);
      var lastG = null, lineNo = 0;
      var body = '';
      rows.forEach(function (r) {
        var uid = r[UIDK] || '';
        if (grp) {
          // Fase 41: kolom group configurable (onhand pakai Subinventory sbg SEKTOR,
          // pcidetailtransaction pakai Location) — port acuan groupLabel = Subinventory||Sub.
          var gk = cfg.groupKey || 'Location';
          var g = String(r[gk] != null ? r[gk] : (r.Location != null ? r.Location : 'N/A')).trim() || 'N/A';
          if (g !== lastG) {
            lineNo = 0;
            lastG = g;
            var gRows = rows.filter(function (x) { return (String(x[gk] != null ? x[gk] : (x.Location != null ? x.Location : 'N/A')).trim() || 'N/A') === g; });
            var allSel = gRows.every(function (x) { return state.selected.indexOf(x[UIDK] || '') >= 0; });
            var col = state.collapsedG.indexOf(g) >= 0;
            body += '<tr class="grp-h" data-grp="' + U.esc(g) + '"><td colspan="' + span + '">' +
              '<div class="grp-in">' +
              '<input type="checkbox" class="grp-sel"' + (allSel ? ' checked' : '') + ' data-grpsel="' + U.esc(g) + '" title="Pilih seluruh sektor">' +
              '<span class="grp-t" data-grptoggle="' + U.esc(g) + '">SEKTOR: ' + U.esc(g) + ' [' + U.n0(gRows.length) + '] ' + (col ? '▼' : '▲') + '</span>' +
              '</div></td></tr>';
          }
          if (state.collapsedG.indexOf(g) >= 0) return;  // group dilipat → lewati baris
          lineNo++;
        }
        var sel = state.selected.indexOf(uid) >= 0;
        body += '<tr data-uid="' + U.esc(uid) + '" class="pv-click' + (sel ? ' row-sel' : '') + '" title="Klik untuk detail">' +
          (grp ? '<td class="td-cnt">' + lineNo + '</td><td class="td-sel"><input type="checkbox" class="row-sel-cb"' + (sel ? ' checked' : '') + ' data-rowsel="' + U.esc(uid) + '"></td>' : '') +
          VC.map(function (c) {
            var v = r[c.key];
            if (c.type === 'date') return '<td>' + U.esc(U.fmtDate(v)) + '</td>';
            // Fase 27: sel qty diformat formatQty (pemisah ribuan, port acuan)
            if (cfg.qtyFooterKeys && cfg.qtyFooterKeys.indexOf(c.key) >= 0) return '<td>' + U.esc(formatQty(v)) + '</td>';
            // Fase 24/40: kolom Lot/Tag dirender sebagai chip yang bisa dicoret (port acuan).
            // Fase 41: kolom tag configurable via cfg.strikeKey (pcionhandmould pakai 'TagNo',
            // pcidetailtransaction 'LotNumber'). Saat concatenate aktif, v sudah array tag.
            if (cfg.strikedTags && c.key === (cfg.strikeKey || 'LotNumber')) {
              var tagArr = Array.isArray(v) ? v : String(v == null ? '' : v).split(/\s+/).filter(function (t) { return t.trim(); });
              if (!tagArr.length) return '<td>' + U.esc(cellVal(v)) + '</td>';
              // Fase 42: MAX TAG ADJUSTOR — pecah tagArr jadi baris-baris dgn maks cfg.tagsPerRow
              // tag/baris. Tiap chunk = 1 div .tagchips (block) → chip wrap KE BAWAH deterministik,
              // bukan memanjang kesamping saat 20+ tag.
              // Fase 43 FIX: font-size diapply LANGSUNG ke tiap .tagchip (inline), karena CSS
              // `.tagchip{font:11px/1.5 monospace}` MENIMPA font-size inherit dari container —
              // dulu slider Font Tag cuma mengubah badge COUNT (.tagcount tak punya font shorthand).
              // COUNT (.tagcount) TIDAK ikut — tetap ukuran fix.
              var per = parseInt(cfg.tagsPerRow, 10); if (!(per >= 1)) per = 4;
              var chipHtml = '';
              // Fase 41: badge COUNT jumlah tag saat concatenate aktif (port acuan renderTags).
              if (state.concat && tagArr.length) {
                chipHtml += '<div class="tagcount">COUNT: ' + tagArr.length + '</div>';
              }
              for (var ti = 0; ti < tagArr.length; ti += per) {
                var chunk2 = tagArr.slice(ti, ti + per);
                // Fase 43: font-size chip via CSS var --tagfont (di-set di documentElement), BUKAN
                // inline — agar slider Font Tag update LIVE tanpa rerender (yang menutup dropdown).
                chipHtml += '<div class="tagchips">' + chunk2.map(function (t) {
                  var on = state.striked.indexOf(t) >= 0;
                  var cur = state.strikeMode ? ' strike' : (state.copyMode ? ' copy' : '');
                  return '<span class="tagchip' + (on ? ' struck' : '') + cur + '" data-strike="' + U.esc(t) + '" title="' +
                    (state.strikeMode ? 'Klik untuk coret/lepas' : (state.copyMode ? 'Klik untuk salin tag' : 'Klik untuk coret/lepas')) +
                    '">' + U.esc(t) + '</span>';
                }).join('') + '</div>';
              }
              return '<td class="td-tag">' + chipHtml + '</td>';
            }
            // Fase 32: sel biasa jadi contenteditable saat Editor ON (port acuan edit mode)
            if (state.editMode) {
              return '<td class="td-edit" contenteditable="true" data-edituid="' + U.esc(uid) + '" data-editkey="' + U.esc(c.key) + '" title="Edit lalu Enter/blur untuk simpan">' + U.esc(cellVal(v)) + '</td>';
            }
            return '<td>' + U.esc(cellVal(v)) + '</td>';
          }).join('') + '</tr>';
      });
      // Fase 22: footer TOTAL QTY (port acuan-table.js) — total Qty Terima & Qty Issuing
      // atas SELURUH baris terfilter, hanya tampil bila kolom qty ada di config.
      var qtyKeys = (cfg.qtyFooterKeys || ['QtyReceived', 'QtyIssuing']);
      var hasQty1 = VC.some(function (c) { return c.key === qtyKeys[0]; });
      var hasQty2 = VC.some(function (c) { return c.key === qtyKeys[1]; });
      var qtyFooter = '';
      if (hasQty1 || hasQty2) {
        var t1 = 0, t2 = 0;
        all.forEach(function (r) {
          if (hasQty1) t1 += parseFloat(String(r[qtyKeys[0]]).replace(/[^\d.-]/g, '')) || 0;
          if (hasQty2) t2 += parseFloat(String(r[qtyKeys[1]]).replace(/[^\d.-]/g, '')) || 0;
        });
        qtyFooter = '<div class="tbl-total">';
        if (hasQty1) qtyFooter += '<div class="tt-item"><span class="tt-lbl">Total ' + U.esc(qtyKeys[0]) + ':</span><span class="tt-val">' + U.n2(t1) + '</span></div>';
        if (hasQty2) qtyFooter += '<div class="tt-item"><span class="tt-lbl">Total ' + U.esc(qtyKeys[1]) + ':</span><span class="tt-val">' + U.n2(t2) + '</span></div>';
        qtyFooter += '</div>';
      }
      return toolbar +
        '<div class="tbl-wrap"><table class="tbl"><thead>' + head + '</thead>' +
        '<tbody>' + frow + body + '</tbody></table></div>' + qtyFooter;
    }

    // ── IMPORT UI (browser): FileReader → importData → sync → laporan ──
    // applyImport — inti import (parser + sinkron + laporan); dipanggil UI
    // (FileReader) dan harness uji (payload langsung: text | Uint8Array).
    function applyImport(kind, payload) {
      var res;
      if (kind === 'excel' && cfg.appName === 'pcidetailtransaction' && window.ParitySDI) {
        // detailtransaction excel → port dua-lintasan acuan (header baris 19,
        // resolusi End Balance, agregator blok, dedup okuren) — bukan parser generik.
        res = ParitySDI.importDetailTxExcel(payload, state.data.slice(), cfg.uidPrefix);
      } else {
        res = importData(kind, payload, cfg.appName, cfg.uidPrefix);
      }
      var recs = res.records;
      if (!recs.length) return Promise.reject(new Error('Import gagal: tidak ada baris valid terdeteksi.'));
      var chunks = [];
      for (var i = 0; i < recs.length; i += 500) chunks.push(recs.slice(i, i + 500));
      var op = chunks.reduce(function (p, ch) {
        return p.then(function () { return API.sync(table(), ch); });
      }, Promise.resolve());
      return op.then(function () {
        state.lastImport = res.report;
        U.toast('Import ' + kind.toUpperCase() + ': ' + U.n0(recs.length) + ' record masuk.', 'ok');
        return refresh(renderAll).then(function () { return res; });
      });
    }

    function doImport(kind, file) {
      var reader = new FileReader();
      reader.onload = function () {
        var payload = (kind === 'excel') ? new Uint8Array(reader.result) : reader.result;
        applyImport(kind, payload).catch(function (e) {
          U.toast('Gagal mengimpor ' + kind.toUpperCase() + ': ' + e.message, 'err');
        });
      };
      if (kind === 'excel') reader.readAsArrayBuffer(file);
      else reader.readAsText(file);
    }

    // ── EXPORT UI: seluruh data tabel utama (semantik acuan db-main utuh) ──
    // exportKind — inti ekspor; mengembalikan {name, ...payload} (dipakai harness).
    function exportKind(kind) {
      var rows = state.data;
      if (!rows.length) throw new Error('Tidak ada data untuk diekspor.');
      var res;
      if (cfg.appName === 'pcionhandmould' && window.ParitySDI) {
        // port acuan -database-export-{csv,excel,json,pdf}.js (nama forensik acuan)
        if (kind === 'csv') res = ParitySDI.onhandCSV(rows);
        else if (kind === 'excel') res = ParitySDI.onhandExcel(rows);
        else if (kind === 'json') res = ParitySDI.onhandJSON(rows);
        else if (kind === 'pdf') res = ParitySDI.onhandPDF(rows);
        else throw new Error('Ekspor tidak dikenal: ' + kind);
      } else if (cfg.appName === 'pcidetailtransaction' && window.ParitySDI) {
        // port acuan -database-export-{excel,pdf,raw}.js (SpreadsheetML, SDI, 132 kolom)
        if (kind === 'excel') res = ParitySDI.detailExcel(rows);
        else if (kind === 'pdf') res = ParitySDI.detailPDF(rows);
        else if (kind === 'raw') res = ParitySDI.detailRAW(rows);
        else throw new Error('Ekspor tidak dikenal: ' + kind);
      } else if (kind === 'csv') res = exportCSV(rows, cfg.cols, table());
      else if (kind === 'excel') res = exportExcel(rows, cfg.cols, cfg.title, table());
      else if (kind === 'json') res = exportJSON(rows, cfg.appName, table());
      else if (kind === 'pdf') res = exportPDF(rows, cfg.cols, cfg.title, table());
      else if (kind === 'raw') res = exportRAW(rows, cfg.cols, table());
      else throw new Error('Ekspor tidak dikenal: ' + kind);
      state.lastExport = res;
      return res;
    }

    function doExport(kind) {
      try {
        var res = exportKind(kind);
        U.toast('Ekspor ' + kind.toUpperCase() + ': ' + res.name + ' (' + U.n0(state.data.length) + ' baris)', 'ok');
        var host = U.$('#t-view');
        if (host) { host.innerHTML = tableHTML(); wire(); }
      } catch (e) { U.toast('Gagal ekspor: ' + e.message, 'err'); }
    }

    // ── FUZZY REGISTRY (port -fuzzy.js): peta alias → kunci sistem, disimpan
    // di localStorage 'pci-<app>-fuzzy-map' — kunci yang sama dengan acuan. ──
    function fuzzyMap() { return aliasesOf(cfg.appName); }
    function fuzzySave(map) {
      try { localStorage.setItem('pci-' + cfg.appName + '-fuzzy-map', JSON.stringify(map)); } catch (e) {}
    }
    function fuzzyAdd(alias, target) {
      alias = String(alias || '').trim().toLowerCase();
      if (!alias || !target) return false;
      var m = fuzzyMap(); m[alias] = target; fuzzySave(m); return true;
    }
    function fuzzyDelete(alias) {
      var m = fuzzyMap(); delete m[alias]; fuzzySave(m);
    }
    function fuzzyBackupJSON() { return JSON.stringify(fuzzyMap(), null, 2); }
    function fuzzyBackupCSV() {
      var m = fuzzyMap(), out = ['Alias,SystemKey'];
      Object.keys(m).forEach(function (a) { out.push('"' + a.replace(/"/g, '""') + '","' + m[a] + '"'); });
      return out.join('\n') + '\n';
    }
    function fuzzyLoad(text, fmt) {
      var m = fuzzyMap(), added = 0;
      if (fmt === 'json') {
        var obj = JSON.parse(text);
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('JSON bukan objek peta alias.');
        Object.keys(obj).forEach(function (k) { if (!m[k]) { m[k] = String(obj[k]); added++; } });
      } else {
        parseCSV(String(text)).forEach(function (cells, i) {
          if (i === 0) return; // lewati header Alias,SystemKey
          var alias = String(cells[0] || '').replace(/^"|"$/g, '').trim();
          var target = String(cells[1] || '').replace(/^"|"$/g, '').trim();
          if (alias && target && !m[alias]) { m[alias] = target; added++; }
        });
      }
      fuzzySave(m);
      return { added: added };
    }
    function fuzzyHTML() {
      var m = fuzzyMap();
      var keys = (SYSTEM_KEYS[cfg.appName] || []).map(function (k) {
        return '<option value="' + U.esc(k) + '">' + U.esc(k.toUpperCase()) + '</option>';
      }).join('');
      var rows = Object.keys(m).map(function (a) {
        return '<div class="pv-row" style="grid-template-columns:1fr auto"><div><b>' + U.esc(a.toUpperCase()) +
          '</b> &rarr; <span style="color:var(--accent)">' + U.esc(m[a]) + '</span></div>' +
          '<button class="btn icon ghost" data-fdel="' + U.esc(a) + '" title="Hapus pemetaan">' + U.icon('trash', 14) + '</button></div>';
      }).join('');
      return '<div class="row" style="flex-wrap:wrap;margin-bottom:10px">' +
        '<input class="input" id="fz-alias" placeholder="Alias (mis. item code)" style="max-width:200px">' +
        '<select class="input" id="fz-key" style="max-width:220px">' + keys + '</select>' +
        '<button class="btn" id="fz-add">' + U.icon('plus') + ' Daftarkan</button>' +
        '<span style="flex:1"></span>' +
        '<button class="btn ghost" id="fz-bjson">' + U.icon('download') + ' Backup JSON</button>' +
        '<button class="btn ghost" id="fz-bcsv">' + U.icon('download') + ' Backup CSV</button>' +
        '<label class="btn ghost" style="cursor:pointer">' + U.icon('upload') + ' Muat' +
        '<input type="file" id="fz-load" accept=".json,.csv" style="display:none"></label>' +
        '<span class="badge" id="fz-count">' + U.n0(Object.keys(m).length) + ' pemetaan</span></div>' +
        '<div id="fz-list">' + (rows || '<div class="empty">Registry kosong.</div>') + '</div>';
    }
    function renderFuzzy() {
      var host = U.$('#fz-body');
      if (host) host.innerHTML = fuzzyHTML();
      wireFuzzy();
    }
    function wireFuzzy() {
      var add = U.$('#fz-add');
      if (add) add.onclick = function () {
        var al = U.$('#fz-alias'), ky = U.$('#fz-key');
        if (!fuzzyAdd(al.value, ky.value)) { U.toast('Alias wajib diisi.', 'err'); return; }
        U.toast('Pemetaan terdaftar: ' + al.value.trim().toLowerCase() + ' → ' + ky.value, 'ok');
        renderFuzzy();
      };
      U.$$('[data-fdel]').forEach(function (b) {
        b.onclick = function () {
          if (!window.confirm('Hapus pemetaan "' + b.getAttribute('data-fdel') + '"?')) return;
          fuzzyDelete(b.getAttribute('data-fdel'));
          renderFuzzy();
        };
      });
      var bj = U.$('#fz-bjson');
      if (bj) bj.onclick = function () { download(fuzzyBackupJSON(), cfg.table + '_fuzzy.json', 'application/json'); };
      var bc = U.$('#fz-bcsv');
      if (bc) bc.onclick = function () { download(fuzzyBackupCSV(), cfg.table + '_fuzzy.csv', 'text/csv;charset=utf-8'); };
      var lf = U.$('#fz-load');
      if (lf) lf.onchange = function () {
        if (!lf.files || !lf.files[0]) return;
        var f = lf.files[0];
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var fmt = /\.json$/i.test(f.name) ? 'json' : 'csv';
            var r = fuzzyLoad(String(reader.result), fmt);
            U.toast('Peta dimuat: ' + r.added + ' pemetaan baru.', 'ok');
            renderFuzzy();
          } catch (e) { U.toast('Gagal memuat peta: ' + e.message, 'err'); }
        };
        reader.readAsText(f);
      };
    }

    // ── PDF PREVIEW PANE (port pola #pci-pdf-preview-pane acuan): tabel gaya PDF
    // dari data TERFILTER saat ini; tombol tutup + lanjut ekspor PDF. ──
    function formatQty(val) {
      if (val === undefined || val === null || val === '') return '-';
      var num = parseFloat(val);
      if (isNaN(num)) return val;
      if (num !== 0 && Math.abs(num) < 0.001) return num.toString();
      return num.toLocaleString(undefined, { maximumFractionDigits: 6 });
    }
    function pdfPreviewHTML() {
      var rows = filterRows();
      var qk = cfg.previewQtyKeys || [];
      var head = '<tr>' + cfg.cols.map(function (c) {
        return '<th' + (qk.indexOf(c.key) >= 0 ? ' class="pdfp-num"' : '') + '>' + U.esc(c.label) + '</th>';
      }).join('') + '</tr>';
      var body = rows.map(function (r) {
        return '<tr>' + cfg.cols.map(function (c) {
          var v = r[c.key];
          var s = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
          if (qk.indexOf(c.key) >= 0 && s !== '') s = formatQty(s);
          return '<td' + (qk.indexOf(c.key) >= 0 ? ' class="pdfp-num"' : '') + '>' + U.esc(s) + '</td>';
        }).join('') + '</tr>';
      }).join('');
      return '<div class="pdfp-title">' + U.esc(cfg.title) + ' — Pratinjau PDF (' + U.n0(rows.length) + ' baris terfilter)</div>' +
        '<div class="pdfp-tblwrap"><table class="tbl pdfp-tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
    }
    function openPdfPreview() {
      closePdfPreview();
      state.pdfpOpen = true;
      var pane = document.createElement('div');
      pane.className = 'pdfp-pane';
      pane.innerHTML = '<div class="pdfp-head"><b>Pratinjau PDF</b><span style="flex:1"></span>' +
        '<button class="btn ghost" id="pdfp-export">' + U.icon('download') + ' Ekspor PDF</button>' +
        '<button class="btn ghost icon" id="pdfp-close" title="Tutup">' + U.icon('x') + '</button></div>' +
        '<div class="pdfp-body" id="pdfp-body">' + pdfPreviewHTML() + '</div>';
      document.body.appendChild(pane);
      var x = pane.querySelector('#pdfp-close');
      if (x) x.addEventListener('click', closePdfPreview);
      var ex = pane.querySelector('#pdfp-export');
      if (ex) ex.addEventListener('click', function () { doExport('pdf'); });
      state.pdfpEl = pane;
      return pane;
    }
    function closePdfPreview() {
      state.pdfpOpen = false;
      if (state.pdfpEl) { state.pdfpEl.remove(); state.pdfpEl = null; }
    }

    // ── SECTION DATABASE (Fase 10) — setia acuan: P.01 Data Extraction
    // (Excel/PDF/Raw seluruh DB), P.02 Data Ingestion (Import), P.03 Danger Zone
    // (Wipe seluruh DB, 3x y/n). Untuk view paritas (pcidetailtransaction dll).
    // Fase 36: helper class card section — default COLLAPSED (baca persistensi per id).
    function secCls(key) { return 'card' + (U.secCollapsed(key) ? ' collapsed' : ''); }
    function dbEnabled() { return !!cfg.dbSection; }
    function dbBtns() {
      // Fase 43 FIX: pcionhandmould tak punya cfg.io — pakai cfg.exports (csv/excel/json/pdf).
      // Dulu fallback ['excel','pdf','raw'] memunculkan Epson RAW (khas detailtransaction) + PDF
      // popup Sub-IO/locator yang salah pola utk onhand.
      var ex = (cfg.io && cfg.io.exports) ? cfg.io.exports : (cfg.exports || ['excel', 'pdf']);
      var isOnhand = cfg.appName === 'pcionhandmould';
      var s = '';
      if (ex.indexOf('csv') >= 0) s += '<button class="btn" data-db-ex="csv">' + U.icon('download', 15) + ' CSV</button>';
      if (ex.indexOf('excel') >= 0) s += '<button class="btn" data-db-ex="excel">' + U.icon('download', 15) + ' Excel</button>';
      if (ex.indexOf('json') >= 0) s += '<button class="btn" data-db-ex="json">' + U.icon('download', 15) + ' JSON</button>';
      if (ex.indexOf('pdf') >= 0) {
        // onhand: PDF pola picking-list, TANPA popup opsi Sub-IO/locator (detailtransaction).
        s += '<button class="btn" data-db-ex="pdf">' + U.icon('file-text', 15) + ' PDF' + (isOnhand ? '' : ' (opsi)') + '</button>';
      }
      if (ex.indexOf('raw') >= 0) {
        s += '<button class="btn" data-db-ex="raw">' + U.icon('printer', 15) + ' Epson RAW (opsi)</button>';
        // Fase 39: tombol Test Print RAW — cetak hanya 2 baris item utk uji printer.
        s += '<button class="btn ghost" data-db-testprint>' + U.icon('printer', 15) + ' Test Print RAW (2 baris)</button>';
      }
      return s;
    }
    function dbSectionHTML() {
      if (!dbEnabled()) return '';
      var im = cfg.io && cfg.io.imports ? cfg.io.imports : ['excel'];
      var ingest = '';
      if (im.length) {
        ingest = '<div class="db-pane"><div class="db-pane-h">P.02 // DATA INGESTION</div>' +
          '<div class="db-btns"><button class="btn" data-db-import>' + U.icon('upload', 15) + ' Import Excel/CSV/JSON</button>' +
          '<input type="file" data-db-file accept=".xlsx,.xls,.csv,.json" style="display:none"></div>' +
          '<div class="db-note">Baris dengan uid sama diperbarui, sisanya ditambah (dedup uid).</div></div>';
      }
      return '<section class="' + secCls(cfg.id + '-db') + '" id="' + cfg.id + '-db-card" data-sec="' + cfg.id + '-db">' +
        '<div class="card-h" data-sec-toggle="' + cfg.id + '-db"><h3>' + U.icon('database') + ' DB Protocols</h3>' +
          '<span class="card-sub">Ekspor / impor / bersihkan seluruh database</span>' +
          '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
        '<div class="card-b">' +
          '<div class="db-pane"><div class="db-pane-h">P.01 // DATA EXTRACTION</div>' +
            '<div class="db-btns">' + dbBtns() + '</div>' +
            '<div class="db-note">Ekspor SELURUH isi database ' + U.esc(cfg.table) + ' (' + U.n0(state.data.length) + ' baris) — mengabaikan filter/pencarian.</div></div>' +
          ingest +
          '<div class="db-pane db-danger"><div class="db-pane-h">P.03 // DANGER ZONE</div>' +
            '<div class="db-btns"><button class="btn danger" data-db-wipe style="width:100%;justify-content:center">' + U.icon('trash', 15) + ' WIPE ENTIRE DATABASE</button></div>' +
            '<div class="db-note">Menghapus permanen SELURUH record database ini. Butuh 3× konfirmasi.</div></div>' +
        '</div></section>';
    }
    function wireDbSection() {
      if (!dbEnabled()) return;
      var card = U.$('#' + cfg.id + '-db-card'); if (!card) return;
      U.$$('[data-db-ex]', card).forEach(function (b) {
        var kind = b.getAttribute('data-db-ex');
        // Fase 44: onhand PDF punya POPUP OPSI SENDIRI (openOnhandPdfPopup) — jumlah tag/baris,
        // border, margin, dsb (bukan popup Sub-IO/locator khas detailtransaction). detailtransaction
        // tetap buka popup detail. RAW tetap popup RAW.
        var isOnhand = cfg.appName === 'pcionhandmould';
        b.onclick = function () {
          // Fase 45: onhand PDF & Excel sama-sama buka popup opsi (openOnhandExportPopup) — ikut
          // aturan concatenate tag + opsi sejajar acuan. detailtransaction tetap popup detail.
          if (kind === 'pdf' && isOnhand) openOnhandExportPopup('pdf');
          else if (kind === 'excel' && isOnhand) openOnhandExportPopup('excel');
          else if (kind === 'pdf') openDbPdfPopup();
          else if (kind === 'raw') openDbRawPopup();
          else doDbExport(kind);
        };
      });
      var tp = U.$('[data-db-testprint]', card);
      if (tp) tp.onclick = doTestPrint;
      var ib = U.$('[data-db-import]', card), fi = U.$('[data-db-file]', card);
      if (ib && fi) {
        ib.onclick = function () { fi.click(); };
        fi.onchange = function () {
          if (!fi.files || !fi.files[0]) return;
          var f = fi.files[0], kind = /\.json$/i.test(f.name) ? 'json' : (/\.csv$/i.test(f.name) ? 'csv' : 'excel');
          doImport(kind, f); fi.value = '';
        };
      }
      var wp = U.$('[data-db-wipe]', card);
      if (wp) wp.onclick = doWipeDb;
    }
    function doDbExport(kind, opts) {
      try {
        var rows = state.data;
        if (!rows.length) { U.toast('Tidak ada data untuk diekspor.', 'err'); return; }
        var res;
        // Fase 43 FIX: pcionhandmould punya POLA SENDIRI (ITEM DETAILS + TAG NO picking-list),
        // BUKAN pola detailtransaction (saldo Awal/In/Out/Akhir). Route builder sesuai app —
        // dulu doDbExport selalu detailPDF/Excel/RAW → PDF onhand salah niru detailtransaction.
        var isOnhand = cfg.appName === 'pcionhandmould' && window.ParitySDI;
        if (isOnhand) {
          // Fase 45: onhand Excel ikut opsi popup + concat (port acuan export-excel) — bukan lagi
          // SpreadsheetML tanpa parameter.
          if (kind === 'excel') res = ParitySDI.onhandExcel(rows, opts);
          // Fase 44: onhand PDF meneruskan opts popup (tagsPerRow, border, margin, dsb).
          else if (kind === 'pdf') res = ParitySDI.onhandPDF(rows, opts);
          else if (kind === 'csv') res = ParitySDI.onhandCSV(rows);
          else if (kind === 'json') res = ParitySDI.onhandJSON(rows);
          else res = exportKind(kind);
        }
        else if (kind === 'excel') res = ParitySDI.detailExcel(rows);
        else if (kind === 'pdf') res = ParitySDI.detailPDF(rows, opts);
        else if (kind === 'raw') res = ParitySDI.detailRAW(rows, opts);
        else res = exportKind(kind);
        state.lastExport = res;
        U.toast('Ekspor ' + kind.toUpperCase() + ': ' + res.name + ' (' + U.n0(res.rows != null ? res.rows : rows.length) + ' baris)', 'ok');
      } catch (e) { U.toast('Gagal ekspor: ' + e.message, 'err'); }
    }
    // ── Fase 40: TEST PRINT RAW — CETAK LANGSUNG 2 baris ke printer (dialog pilih printer),
    // bukan sekadar unduh .txt. Memakai printRAW dgn limitRows=2 agar hemat kertas. ──
    function doTestPrint() {
      try {
        var rows = state.data;
        if (!rows.length) { U.toast('Tidak ada data untuk test print.', 'err'); return; }
        var res = ParitySDI.printRAW(rows, { limitRows: 2 });
        U.toast('Test Print dikirim ke printer: 2 baris, ' + (res.pages || 1) + ' hal. (pilih printer di dialog)', 'ok');
      } catch (e) { U.toast('Gagal test print: ' + e.message, 'err'); }
    }
    // ── Fase 44/45: POPUP OPSI EKSPOR ONHAND (PDF & Excel) — port acuan pcionhandmould-database-export-pdf.js.
    // Opsi disesuaikan utk onhand (bukan Sub-IO/locator khas detailtransaction): jumlah Tag/Baris
    // (tagsPerRow), jarak antar tag (tagSpacing), border (solid/dashed/none), margin, kertas,
    // orientasi, ukuran+jenis font, jarak vertikal, tampilkan locator di header tag, GABUNG TAG (concat).
    // Fase 45: kind='pdf'|'excel' — Excel ikut opsi + aturan concat (port acuan export-excel). ──
    function openOnhandExportPopup(kind) {
      if (typeof document === 'undefined') return;
      var esc = U.esc;
      var isPdf = kind !== 'excel';
      var label = isPdf ? 'PDF' : 'Excel';
      // muat setting tersimpan (persist antar ekspor)
      var sv = {};
      try { sv = JSON.parse(localStorage.getItem('pci-pcionhandmould-pdfset') || '{}'); } catch (e) { sv = {}; }
      var ov = document.createElement('div');
      ov.className = 'pdfp-ov';
      // Fase 46: daftar Lokasi (Subinventory) & Ukuran (Dimension) utk chip filter — port acuan.
      var flists = { whs: [], dims: [] };
      try {
        if (window.ParitySDI && ParitySDI.onhandFilterLists) flists = ParitySDI.onhandFilterLists(state.data);
      } catch (e) {}
      var savedWh = sv.selectedWarehouses, savedDim = sv.selectedDimensions;
      var whChecked = function (w) { return !savedWh || !savedWh.length || savedWh.indexOf(w) !== -1; };
      var dimChecked = function (d) { return !savedDim || !savedDim.length || savedDim.indexOf(d) !== -1; };
      // Fase 47: item checkbox vertikal di dalam dropdown (bukan chip inline kecil).
      var chipHtml = function (arr, cls, checkedFn) {
        return arr.map(function (v) {
          return '<label class="onh-item"><input type="checkbox" class="' + cls + '" value="' + esc(v) + '"' + (checkedFn(v) ? ' checked' : '') + '> <span>' + esc(v) + '</span></label>';
        }).join('');
      };
      ov.innerHTML =
        '<div class="pdfp pdfp2" role="dialog" aria-modal="true" aria-label="Opsi Ekspor ' + label + ' OnHand">' +
          '<div class="pdfp-h"><b>Ekspor ' + label + ' OnHand — ' + esc(cfg.title) + '</b>' +
            '<span class="badge">' + U.n0(state.data.length) + ' baris</span>' +
            '<button class="btn icon ghost" data-onhp-x title="Tutup">' + U.icon('x', 16) + '</button></div>' +
          '<div class="pdfp-b">' +
            // Fase 47: FILTER Lokasi + Ukuran pakai DROPDOWN + CHECKBOX (bukan chip inline yang
            // kecil/tak terlihat). Tiap dropdown: Centang Semua / Kosongkan + badge jumlah terpilih.
            '<div class="pdfp-filters">' +
              '<div class="pdfp-ff">' +
                '<div class="pdfp-ff-h"><span>Lokasi (Subinventory)</span><b class="onh-fcount" data-onh-wh-count></b></div>' +
                '<div class="onh-dd" data-onh-dd="wh">' +
                  '<button type="button" class="onh-dd-btn" data-onh-ddbtn="wh"><span>Pilih Lokasi…</span>' + U.icon('chevron-down', 14) + '</button>' +
                  '<div class="onh-dd-panel">' +
                    '<div class="onh-dd-acts"><button type="button" class="onh-dd-all" data-onh-wh-all>Centang Semua</button>' +
                    '<button type="button" class="onh-dd-none" data-onh-wh-none>Kosongkan</button></div>' +
                    '<div class="onh-dd-list" data-onh-wh-list>' + (flists.whs.length ? chipHtml(flists.whs, 'onh-wh-cb', whChecked) : '<div class="onh-dd-empty">Tidak ada lokasi.</div>') + '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="pdfp-ff">' +
                '<div class="pdfp-ff-h"><span>Ukuran / Dimensi</span><b class="onh-fcount" data-onh-dim-count></b></div>' +
                '<div class="onh-dd" data-onh-dd="dim">' +
                  '<button type="button" class="onh-dd-btn" data-onh-ddbtn="dim"><span>Pilih Ukuran…</span>' + U.icon('chevron-down', 14) + '</button>' +
                  '<div class="onh-dd-panel">' +
                    '<div class="onh-dd-acts"><button type="button" class="onh-dd-all" data-onh-dim-all>Centang Semua</button>' +
                    '<button type="button" class="onh-dd-none" data-onh-dim-none>Kosongkan</button></div>' +
                    '<div class="onh-dd-list" data-onh-dim-list>' + (flists.dims.length ? chipHtml(flists.dims, 'onh-dim-cb', dimChecked) : '<div class="onh-dd-empty">Tidak ada dimensi.</div>') + '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="pdfp-note" style="margin:2px 0 8px">Hanya Lokasi &amp; Ukuran yang dicentang yang diekspor. Kosongkan semua = tanpa filter (semua).</div>' +
            '<div class="pdfp-sech">Layout Tag</div>' +
            '<label class="pdfp-row"><span>Jumlah Tag / Baris</span><input type="number" class="input" data-onh-tagsrow value="' + (sv.tagsPerRow || 1) + '" min="1" max="12" style="width:80px"></label>' +
            '<label class="pdfp-row"><span>Jarak Antar Tag (baris kosong)</span><input type="number" class="input" data-onh-tagspace value="' + (sv.tagSpacing != null ? sv.tagSpacing : 1) + '" min="0" max="5" step="1" style="width:80px"></label>' +
            '<label class="pdfp-row"><span>Jarak Vertikal Sel (%)</span><input type="range" data-onh-vspace min="20" max="300" step="10" value="' + (sv.verticalSpacing || 100) + '"> <b data-onh-vspace-v>' + (sv.verticalSpacing || 100) + '%</b></label>' +
            '<label class="pdfp-row" style="cursor:pointer"><span>Tampilkan Locator di Header Tag</span><input type="checkbox" data-onh-showloc' + (sv.showLocation ? ' checked' : '') + '></label>' +
            '<label class="pdfp-row" style="cursor:pointer"><span>Gabung Tag (Concat)</span><input type="checkbox" data-onh-concat' + (sv.concat ? ' checked' : '') + '></label>' +
            '<div class="pdfp-note" style="margin:2px 0 8px">Gabung Tag: baris dgn Kode+Nama+Locator+Qty sama digabung jadi 1, Tag No di-merge jadi daftar unik (sama dgn CONCAT di tabel).</div>' +
            '<div class="pdfp-sech">Kertas &amp; Margin</div>' +
            '<label class="pdfp-row"><span>Orientasi</span><select class="input" data-onh-orient>' +
              '<option value="landscape"' + (sv.orientation === 'landscape' || !sv.orientation ? ' selected' : '') + '>Landscape</option>' +
              '<option value="portrait"' + (sv.orientation === 'portrait' ? ' selected' : '') + '>Portrait</option></select></label>' +
            '<label class="pdfp-row"><span>Ukuran Kertas</span><select class="input" data-onh-paper>' +
              '<option value="a4"' + (sv.paper === 'a4' || !sv.paper ? ' selected' : '') + '>A4</option>' +
              '<option value="letter"' + (sv.paper === 'letter' ? ' selected' : '') + '>Letter</option>' +
              '<option value="legal"' + (sv.paper === 'legal' ? ' selected' : '') + '>Legal</option></select></label>' +
            '<label class="pdfp-row"><span>Margin (pt)</span><select class="input" data-onh-margin>' +
              '<option value="56"' + (sv.margin == 56 ? ' selected' : '') + '>Lebar (56)</option>' +
              '<option value="40"' + (sv.margin == 40 || sv.margin == null ? ' selected' : '') + '>Normal (40)</option>' +
              '<option value="24"' + (sv.margin == 24 ? ' selected' : '') + '>Sempit (24)</option></select></label>' +
            '<div class="pdfp-sech">Font &amp; Border</div>' +
            '<label class="pdfp-row"><span>Ukuran Font (pt)</span><input type="number" class="input" data-onh-fontsize value="' + (sv.fontSize || 8) + '" min="5" max="16" style="width:80px"></label>' +
            '<label class="pdfp-row"><span>Jenis Font</span><select class="input" data-onh-font>' +
              '<option value="courier"' + (sv.font === 'courier' || !sv.font ? ' selected' : '') + '>Courier</option>' +
              '<option value="helvetica"' + (sv.font === 'helvetica' ? ' selected' : '') + '>Helvetica</option>' +
              '<option value="times"' + (sv.font === 'times' ? ' selected' : '') + '>Times</option></select></label>' +
            '<label class="pdfp-row"><span>Gaya Border</span><select class="input" data-onh-border>' +
              '<option value="solid"' + (sv.borderStyle === 'solid' || !sv.borderStyle ? ' selected' : '') + '>Solid</option>' +
              '<option value="dashed"' + (sv.borderStyle === 'dashed' ? ' selected' : '') + '>Dashed (- - -)</option>' +
              '<option value="dashed2"' + (sv.borderStyle === 'dashed2' ? ' selected' : '') + '>Dashed 2 (-  -)</option>' +
              '<option value="dashed3"' + (sv.borderStyle === 'dashed3' ? ' selected' : '') + '>Dashed 3</option>' +
              '<option value="dashed4"' + (sv.borderStyle === 'dashed4' ? ' selected' : '') + '>Dashed 4</option>' +
              '<option value="none"' + (sv.borderStyle === 'none' ? ' selected' : '') + '>Tanpa Border</option></select></label>' +
            '<div class="pdfp-note">Ekspor SELURUH isi database (' + U.n0(state.data.length) + ' baris), pola picking-list per gudang. Pengaturan tersimpan utk ekspor berikutnya.</div>' +
          '</div>' +
          '<div class="pdfp-f"><button class="btn ghost" data-onh-cancel>Batal</button>' +
            '<button class="btn" data-onh-go>' + U.icon('download', 15) + ' Ekspor ' + label + '</button></div>' +
        '</div>';
      document.body.appendChild(ov);
      var close = function () {
        ov.remove();
        document.removeEventListener('keydown', onKey);
        // Fase 47: bersihkan listener klik-luar dropdown agar tak menumpuk antar buka popup.
        if (ov._outside) document.removeEventListener('click', ov._outside);
      };
      var onKey = function (e) { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      ov.querySelector('[data-onhp-x]').onclick = close;
      ov.querySelector('[data-onh-cancel]').onclick = close;
      var vs = ov.querySelector('[data-onh-vspace]'), vsv = ov.querySelector('[data-onh-vspace-v]');
      if (vs) vs.oninput = function () { vsv.textContent = vs.value + '%'; };
      // Fase 47: dropdown filter Lokasi & Ukuran — toggle buka/tutup + Centang Semua/Kosongkan + badge.
      var setChips = function (listSel, cls, on) {
        U.$$(listSel + ' .' + cls, ov).forEach(function (cb) { cb.checked = on; });
      };
      // badge = jumlah terpilih / total; label tombol ikut terpilih.
      var updCount = function (key, cls, countSel, btnSel, emptyLabel) {
        var listSel = '[data-onh-' + key + '-list]';
        var all = U.$$(listSel + ' .' + cls, ov);
        var sel = all.filter(function (cb) { return cb.checked; });
        var cEl = ov.querySelector(countSel);
        if (cEl) cEl.textContent = all.length ? (sel.length + '/' + all.length) : '';
        var btn = ov.querySelector(btnSel);
        if (btn) {
          var lbl = btn.querySelector('span');
          if (lbl) lbl.textContent = (!all.length || sel.length === all.length) ? emptyLabel
                    : (sel.length ? sel.length + ' dipilih' : emptyLabel);
        }
      };
      var refreshFilters = function () {
        updCount('wh', 'onh-wh-cb', '[data-onh-wh-count]', '[data-onh-ddbtn="wh"]', 'Semua Lokasi');
        updCount('dim', 'onh-dim-cb', '[data-onh-dim-count]', '[data-onh-ddbtn="dim"]', 'Semua Ukuran');
      };
      // toggle dropdown
      ['wh', 'dim'].forEach(function (k) {
        var btn = ov.querySelector('[data-onh-ddbtn="' + k + '"]');
        if (btn) btn.onclick = function (e) {
          e.stopPropagation();
          var dd = ov.querySelector('[data-onh-dd="' + k + '"]');
          var open = dd.classList.contains('open');
          U.$$('.onh-dd.open', ov).forEach(function (d) { d.classList.remove('open'); });
          if (!open) dd.classList.add('open');
        };
      });
      // klik luar menutup dropdown
      setTimeout(function () {
        document.addEventListener('click', ov._outside = function (e) {
          if (!e.target.closest || !e.target.closest('.onh-dd')) U.$$('.onh-dd.open', ov).forEach(function (d) { d.classList.remove('open'); });
        });
      }, 0);
      var wa = ov.querySelector('[data-onh-wh-all]'), wn = ov.querySelector('[data-onh-wh-none]');
      if (wa) wa.onclick = function (e) { e.preventDefault(); setChips('[data-onh-wh-list]', 'onh-wh-cb', true); refreshFilters(); };
      if (wn) wn.onclick = function (e) { e.preventDefault(); setChips('[data-onh-wh-list]', 'onh-wh-cb', false); refreshFilters(); };
      var da = ov.querySelector('[data-onh-dim-all]'), dn = ov.querySelector('[data-onh-dim-none]');
      if (da) da.onclick = function (e) { e.preventDefault(); setChips('[data-onh-dim-list]', 'onh-dim-cb', true); refreshFilters(); };
      if (dn) dn.onclick = function (e) { e.preventDefault(); setChips('[data-onh-dim-list]', 'onh-dim-cb', false); refreshFilters(); };
      // checkbox berubah → update badge
      U.$$('.onh-wh-cb, .onh-dim-cb', ov).forEach(function (cb) {
        cb.addEventListener('change', refreshFilters);
      });
      refreshFilters();
      ov.querySelector('[data-onh-go]').onclick = function () {
        var get = function (sel) { var el = ov.querySelector(sel); return el ? el.value : null; };
        var chk = function (sel) { var el = ov.querySelector(sel); return el ? el.checked : false; };
        var checkedVals = function (listSel, cls) {
          return U.$$(listSel + ' .' + cls, ov).filter(function (cb) { return cb.checked; })
                  .map(function (cb) { return cb.value; });
        };
        var selectedWarehouses = checkedVals('[data-onh-wh-list]', 'onh-wh-cb');
        var selectedDimensions = checkedVals('[data-onh-dim-list]', 'onh-dim-cb');
        var settings = {
          tagsPerRow: parseInt(get('[data-onh-tagsrow]'), 10) || 1,
          tagSpacing: parseInt(get('[data-onh-tagspace]'), 10) || 1,
          verticalSpacing: parseInt(get('[data-onh-vspace]'), 10) || 100,
          showLocation: chk('[data-onh-showloc]'),
          concat: chk('[data-onh-concat]'),
          orientation: get('[data-onh-orient]'),
          paper: get('[data-onh-paper]'),
          margin: parseInt(get('[data-onh-margin]'), 10) || 40,
          fontSize: parseInt(get('[data-onh-fontsize]'), 10) || 8,
          font: get('[data-onh-font]'),
          borderStyle: get('[data-onh-border]'),
          selectedWarehouses: selectedWarehouses,
          selectedDimensions: selectedDimensions
        };
        try { localStorage.setItem('pci-pcionhandmould-pdfset', JSON.stringify(settings)); } catch (e) {}
        close();
        doDbExport(isPdf ? 'pdf' : 'excel', settings);
      };
    }
    // ── Fase 39: POPUP OPSI RAW — mirip popup PDF, tapi opsi disesuaikan utk RAW
    // fixed-width 132 kolom (Epson/LX-300): Sub IO, locator, dan test print. ──
    function openDbRawPopup() {
      if (typeof document === 'undefined') return;
      var esc = U.esc;
      var subIoList = uniqVals(['SubIo', 'Sub IO', 'TransactionType', 'Transaction Type', 'Type', 'Subinventory', 'Warehouse']);
      var locList = uniqVals(['Location', 'Warehouse', 'Subinventory']);
      var ov = document.createElement('div');
      ov.className = 'pdfp-ov';
      ov.innerHTML =
        '<div class="pdfp pdfp2" role="dialog" aria-modal="true" aria-label="Opsi Ekspor RAW">' +
          '<div class="pdfp-h"><b>Ekspor Epson RAW — ' + esc(cfg.title) + '</b>' +
            '<span class="badge">' + U.n0(state.data.length) + ' baris</span>' +
            '<button class="btn icon ghost" data-rawp-x title="Tutup">' + U.icon('x', 16) + '</button></div>' +
          '<div class="pdfp-tabs">' +
            '<button class="pdfp-tab active" data-rtab="scope">Cakupan</button>' +
            '<button class="pdfp-tab" data-rtab="test">Test Print</button>' +
          '</div>' +
          '<div class="pdfp-b">' +
            '<div class="pdfp-tp active" data-rpane="scope">' +
              '<div class="pdfp-sech">Sub IO (kosong = semua)</div>' +
              (subIoList.length
                ? '<div class="pdfp-chklist">' + subIoList.map(function (v) {
                    return '<label class="pdfp-item"><input type="checkbox" data-rawp-subio value="' + esc(v) + '"> ' + esc(v) + '</label>';
                  }).join('') + '</div>' +
                  '<div class="pdfp-minibtns"><button class="btn ghost" data-rawp-subioall>Semua</button>' +
                  '<button class="btn ghost" data-rawp-subionone>Tidak ada</button></div>'
                : '<div class="muted" style="font-size:11px">Tidak ada kolom Sub IO.</div>') +
              '<div class="pdfp-sech">Locator (kosong = semua)</div>' +
              (locList.length
                ? '<div class="pdfp-chklist">' + locList.map(function (v) {
                    return '<label class="pdfp-item"><input type="checkbox" data-rawp-loc value="' + esc(v) + '"> ' + esc(v) + '</label>';
                  }).join('') + '</div>' +
                  '<div class="pdfp-minibtns"><button class="btn ghost" data-rawp-locall>Semua</button>' +
                  '<button class="btn ghost" data-rawp-locnone>Tidak ada</button></div>'
                : '<div class="muted" style="font-size:11px">Tidak ada kolom Locator.</div>') +
              '<div class="muted" style="font-size:11px">RAW = teks fixed-width 132 kolom (Epson/LX-300). ' +
              'Ekspor SELURUH database, mengabaikan filter/pencarian.</div>' +
            '</div>' +
            '<div class="pdfp-tp" data-rpane="test">' +
              '<div class="pdfp-sech">Test Print (uji printer)</div>' +
              '<label class="pdfp-row"><span>Jumlah baris</span><input type="number" class="input" data-rawp-testrows value="2" min="1" max="50" style="width:80px"></label>' +
              '<div class="muted" style="font-size:11px">Test print mengabaikan Sub IO/locator di atas — ' +
              'cetak <b>N baris pertama</b> saja agar hemat kertas saat menguji alignment printer.</div>' +
            '</div>' +
          '</div>' +
          '<div class="pdfp-f"><button class="btn ghost" data-rawp-cancel>Batal</button>' +
            '<button class="btn" data-rawp-test>' + U.icon('printer', 15) + ' Test Print (langsung)</button>' +
            '<button class="btn" data-rawp-print>' + U.icon('printer', 15) + ' Cetak Langsung</button>' +
            '<button class="btn ghost" data-rawp-go>' + U.icon('download', 15) + ' Unduh .txt</button></div>' +
        '</div>';
      document.body.appendChild(ov);
      var close = function () { if (ov.parentNode) ov.parentNode.removeChild(ov); };
      ov.querySelector('[data-rawp-x]').onclick = close;
      ov.querySelector('[data-rawp-cancel]').onclick = close;
      // tab switching
      ov.querySelectorAll('[data-rtab]').forEach(function (b) {
        b.onclick = function () {
          var t = b.getAttribute('data-rtab');
          ov.querySelectorAll('[data-rtab]').forEach(function (x) { x.classList.toggle('active', x === b); });
          ov.querySelectorAll('[data-rpane]').forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-rpane') === t); });
        };
      });
      // Fase 39b: guard null — bila tak ada kolom Sub IO/Locator, tombol All/None tak
      // dirender, jadi pasang handler hanya bila elemennya ada (hindari null.onclick).
      var q1 = function (sel) { return ov.querySelector(sel); };
      if (q1('[data-rawp-subioall]')) q1('[data-rawp-subioall]').onclick = function () {
        ov.querySelectorAll('[data-rawp-subio]').forEach(function (cb) { cb.checked = true; });
      };
      if (q1('[data-rawp-subionone]')) q1('[data-rawp-subionone]').onclick = function () {
        ov.querySelectorAll('[data-rawp-subio]').forEach(function (cb) { cb.checked = false; });
      };
      if (q1('[data-rawp-locall]')) q1('[data-rawp-locall]').onclick = function () {
        ov.querySelectorAll('[data-rawp-loc]').forEach(function (cb) { cb.checked = true; });
      };
      if (q1('[data-rawp-locnone]')) q1('[data-rawp-locnone]').onclick = function () {
        ov.querySelectorAll('[data-rawp-loc]').forEach(function (cb) { cb.checked = false; });
      };
      // Fase 40: Test Print = CETAK LANGSUNG N baris ke printer (dialog pilih printer),
      // bukan unduh .txt. Margin sempit paritas PDF.
      ov.querySelector('[data-rawp-test]').onclick = function () {
        var n = parseInt(ov.querySelector('[data-rawp-testrows]').value, 10);
        if (!(n > 0)) n = 2;
        try {
          var res = ParitySDI.printRAW(state.data, { limitRows: n });
          U.toast('Test Print dikirim ke printer: ' + n + ' baris, ' + (res.pages || 1) + ' hal. (pilih printer di dialog)', 'ok');
          close();
        } catch (e) { U.toast('Gagal test print: ' + e.message, 'err'); }
      };
      // Fase 40: Cetak Langsung = kirim SELURUH data (dgn filter Sub IO/Locator) ke printer.
      ov.querySelector('[data-rawp-print]').onclick = function () {
        var subIo = Array.prototype.map.call(ov.querySelectorAll('[data-rawp-subio]:checked'), function (c) { return c.value; });
        var loc = Array.prototype.map.call(ov.querySelectorAll('[data-rawp-loc]:checked'), function (c) { return c.value; });
        try {
          var res = ParitySDI.printRAW(state.data, { includeSubIo: subIo, includeLoc: loc });
          U.toast('Cetak dikirim ke printer: ' + U.n0(res.rows) + ' baris, ' + (res.pages || 1) + ' hal. (pilih printer di dialog)', 'ok');
          close();
        } catch (e) { U.toast('Gagal cetak: ' + e.message, 'err'); }
      };
      // Fase 40: Unduh .txt tetap tersedia (kompatibilitas / simpan arsip).
      ov.querySelector('[data-rawp-go]').onclick = function () {
        var subIo = Array.prototype.map.call(ov.querySelectorAll('[data-rawp-subio]:checked'), function (c) { return c.value; });
        var loc = Array.prototype.map.call(ov.querySelectorAll('[data-rawp-loc]:checked'), function (c) { return c.value; });
        try {
          var res = ParitySDI.detailRAW(state.data, { includeSubIo: subIo, includeLoc: loc });
          state.lastExport = res;
          U.toast('Unduh RAW: ' + res.name + ' (' + U.n0(res.rows) + ' baris, ' + (res.pages || 1) + ' hal.)', 'ok');
          close();
        } catch (e) { U.toast('Gagal ekspor: ' + e.message, 'err'); }
      };
    }
    function openDbPdfPopup() {
      if (typeof document === 'undefined') return;
      // Fase 17: daftar item unik (untuk include/exclude) — pakai ItemName/ItemCode
      var items = [], seen = {};
      state.data.forEach(function (r) {
        var it = String(getP(r, ['ItemName', 'Item Code', 'ItemCode', 'Description']) || '').trim();
        if (it && !seen[it]) { seen[it] = 1; items.push(it); }
      });
      items.sort();
      var esc = U.esc;
      // Fase 17c: daftar unik Sub IO & Locator (untuk tab Locators)
      var subIoList = uniqVals(['SubIo', 'Sub IO', 'TransactionType', 'Transaction Type', 'Type', 'Subinventory', 'Warehouse']);
      var locList = uniqVals(['Location', 'Warehouse', 'Subinventory']);
      // Fase 22: nama pekerja bawaan (sesuai daftar user)
      var DEFAULT_SIG_NAMES = ['Jaelani', 'Yusuf', 'Sukis', 'Gresia', 'Purwito', 'Dika', 'Adit', 'Ridwan', 'Helmi'];
      var ov = document.createElement('div');
      ov.className = 'pdfp-ov';
      ov.innerHTML =
        '<div class="pdfp pdfp2" role="dialog" aria-modal="true" aria-label="Opsi Ekspor PDF">' +
          '<div class="pdfp-h"><b>Ekspor PDF — ' + esc(cfg.title) + '</b>' +
            '<span class="badge">' + U.n0(state.data.length) + ' baris</span>' +
            '<button class="btn icon ghost" data-pdfp-x title="Tutup">' + U.icon('x', 16) + '</button></div>' +
          '<div class="pdfp-tabs">' +
            '<button class="pdfp-tab active" data-ptab="paper">Paper &amp; Border</button>' +
            '<button class="pdfp-tab" data-ptab="items">Items (Include/Exclude)</button>' +
            '<button class="pdfp-tab" data-ptab="sig">Signature</button>' +
            '<button class="pdfp-tab" data-ptab="loc">Locators</button>' +
            '<button class="pdfp-tab" data-ptab="tpl">Templates</button>' +
          '</div>' +
          '<div class="pdfp-b">' +
            // ── TAB: Paper & Border ──
            '<div class="pdfp-tp active" data-ppane="paper">' +
              '<label class="pdfp-row"><span>Orientasi</span><select class="input" data-pdfp-orient>' +
                '<option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>' +
              '<label class="pdfp-row"><span>Ukuran Kertas</span><select class="input" data-pdfp-paper>' +
                '<option value="letter">Letter</option><option value="a4">A4</option><option value="legal">Legal</option></select></label>' +
              '<label class="pdfp-row"><span>Gaya Border</span><select class="input" data-pdfp-border>' +
                '<option value="solid">Solid</option><option value="dashed">Dashed (- - -)</option>' +
                '<option value="dashed2">Dashed 2 (-  -)</option><option value="none">Tanpa Border</option></select></label>' +
              '<label class="pdfp-row"><span>Margin</span><select class="input" data-pdfp-margin>' +
                '<option value="normal">Normal</option><option value="narrow">Sempit</option><option value="wide">Lebar</option></select></label>' +
              '<label class="pdfp-row"><span>Ukuran Font</span><input type="number" class="input" data-pdfp-fontsize value="8" min="5" max="16" style="width:80px"></label>' +
              '<label class="pdfp-row"><span>Jenis Font</span><select class="input" data-pdfp-fonttype>' +
                '<option value="helvetica">Helvetica</option><option value="courier">Courier</option><option value="times">Times</option></select></label>' +
              // Fase 17b: rentang tanggal laporan (port tab paper acuan)
              '<div class="pdfp-sub"><b>Rentang Tanggal Laporan</b>' +
                '<label class="pdfp-item" style="cursor:pointer"><input type="radio" name="pdfp-datemode" value="auto" checked> <span>Otomatis dari data (waktu ekspor)</span></label>' +
                '<label class="pdfp-item" style="cursor:pointer"><input type="radio" name="pdfp-datemode" value="manual"> <span>Manual (pilih tanggal)</span></label>' +
                '<div data-pdfp-datemanager style="display:none;margin:6px 0 0 24px;gap:6px;align-items:center">' +
                  '<input type="date" class="input" data-pdfp-datestart style="width:auto"> <span class="muted">s/d</span> <input type="date" class="input" data-pdfp-dateend style="width:auto"></div>' +
                '<label class="pdfp-item" style="cursor:pointer"><input type="radio" name="pdfp-datemode" value="freetext"> <span>Teks Bebas (paksa teks header)</span></label>' +
                '<input type="text" class="input" data-pdfp-freetext placeholder="mis. 01-JAN s/d 05-JAN (2026)" style="display:none;margin:6px 0 0 24px;width:calc(100% - 24px)">' +
              '</div>' +
              '<div class="pdfp-note">Border, margin, dan font mengikuti pilihan di atas. Ekspor seluruh database (' + U.n0(state.data.length) + ' baris) kecuali difilter di tab Items.</div>' +
            '</div>' +
            // ── TAB: Items include/exclude ──
            '<div class="pdfp-tp" data-ppane="items">' +
              '<div class="muted" style="font-size:12px;margin-bottom:8px">Centang item yang <b>di-include</b>. Item tak dicentang tetap ikut kecuali dimasukkan ke daftar exclude. Kosong = semua.</div>' +
              '<label class="pdfp-row"><span>Cari item</span><input class="input" data-pdfp-itemsearch placeholder="filter daftar item…" style="flex:1"></label>' +
              '<div class="pdfp-sub"><b>Include Item</b> <span class="muted">(kosong = semua item)</span>' +
                '<div class="pdfp-itemlist" data-pdfp-inclist>' +
                  items.map(function (it) {
                    return '<label class="pdfp-item"><input type="checkbox" data-pdfp-inc value="' + esc(it) + '"> ' + esc(it) + '</label>';
                  }).join('') +
                  (items.length ? '' : '<div class="muted" style="font-size:12px">Tidak ada item.</div>') +
                '</div></div>' +
              '<div class="pdfp-sub"><b>Exclude Item (wildcard, satu per baris)</b>' +
                '<textarea class="input" data-pdfp-exclude rows="3" placeholder="*rework*&#10;*sample*" style="width:100%;font-family:monospace;font-size:12px"></textarea>' +
                '<div class="muted" style="font-size:11px">Pola <code>*</code> = wildcard. Baris mana pun yang cocok akan <b>dikeluarkan</b> dari PDF.</div></div>' +
              // Fase 20: filter Note (port tab wildcards acuan)
              '<div class="pdfp-sub"><b>Include Note (wildcard, satu per baris)</b>' +
                '<textarea class="input" data-pdfp-incnote rows="2" placeholder="*ok*&#10;*approved*" style="width:100%;font-family:monospace;font-size:12px"></textarea>' +
                '<div class="muted" style="font-size:11px">Kosong = semua note. Baris dengan note yang cocok (MANA PUN) akan <b>diikutkan</b>.</div></div>' +
              '<div class="pdfp-sub"><b>Exclude Note (wildcard, satu per baris)</b>' +
                '<textarea class="input" data-pdfp-excnote rows="2" placeholder="*sample*&#10;*trial*" style="width:100%;font-family:monospace;font-size:12px"></textarea>' +
                '<div class="muted" style="font-size:11px">Baris dengan note yang cocok akan <b>dikeluarkan</b> dari PDF.</div></div>' +
            '</div>' +
            // ── TAB: Signature ──
            '<div class="pdfp-tp" data-ppane="sig">' +
              '<label class="pdfp-row" style="cursor:pointer"><input type="checkbox" data-pdfp-sigenable> <span>Sertakan Kotak Tanda Tangan (halaman pertama)</span></label>' +
              '<div class="pdfp-sub"><b>Nama Pekerja</b> <span class="muted">(maks 12, satu per baris)</span>' +
                '<textarea class="input" data-pdfp-workers rows="9" style="width:100%;font-family:monospace;font-size:12px">' + DEFAULT_SIG_NAMES.map(esc).join('\n') + '</textarea>' +
                '<div class="db-btns" style="gap:6px;margin-top:6px"><button class="btn ghost sm" data-pdfp-sigreset>Reset ke nama bawaan</button></div>' +
                '<div class="muted" style="font-size:11px">Tiap nama mendapat garis tanda tangan di halaman pertama (2 nama per baris).</div></div>' +
            '</div>' +
            // ── TAB: Locators (Sub IO & Parent Locator) ──
            '<div class="pdfp-tp" data-ppane="loc">' +
              '<div class="muted" style="font-size:12px;margin-bottom:8px">Kosong = semua. Centang untuk membatasi PDF hanya pada Sub IO / Locator terpilih.</div>' +
              '<div class="pdfp-sub"><b>Sub IO</b> <span class="pdfp-allbtns">' +
                '<button class="btn ghost sm" data-pdfp-subioall>All</button>' +
                '<button class="btn ghost sm" data-pdfp-subionone>None</button></span>' +
                '<div class="pdfp-itemlist cols3" data-pdfp-subiolist>' +
                  subIoList.map(function (v) {
                    return '<label class="pdfp-item"><input type="checkbox" data-pdfp-subio value="' + esc(v) + '"> ' + esc(v) + '</label>';
                  }).join('') +
                  (subIoList.length ? '' : '<div class="muted" style="font-size:12px">Tidak ada Sub IO.</div>') +
                '</div></div>' +
              '<div class="pdfp-sub"><b>Locator</b> <span class="pdfp-allbtns">' +
                '<button class="btn ghost sm" data-pdfp-locall>All</button>' +
                '<button class="btn ghost sm" data-pdfp-locnone>None</button></span>' +
                '<div class="pdfp-itemlist cols3" data-pdfp-loclist>' +
                  locList.map(function (v) {
                    return '<label class="pdfp-item"><input type="checkbox" data-pdfp-loc value="' + esc(v) + '"> ' + esc(v) + '</label>';
                  }).join('') +
                  (locList.length ? '' : '<div class="muted" style="font-size:12px">Tidak ada Locator.</div>') +
                '</div></div>' +
            '</div>' +
            // ── TAB: Templates (preset konfigurasi, port tab-template acuan) ──
            '<div class="pdfp-tp" data-ppane="tpl">' +
              '<div class="muted" style="font-size:12px;margin-bottom:8px">Simpan pengaturan PDF saat ini sebagai preset (tersimpan di perangkat ini), lalu muat ulang kapan saja.</div>' +
              '<div class="db-btns" style="flex-wrap:wrap;gap:6px">' +
                '<select class="input" data-pdfp-tplselect style="flex:1;min-width:160px"><option value="">-- Pilih / Muat Template --</option></select>' +
                '<button class="btn ghost sm" data-pdfp-tplload>Muat</button>' +
                '<button class="btn ghost sm" data-pdfp-tplsave>Simpan</button>' +
                '<button class="btn ghost sm" data-pdfp-tpldel style="color:#e74c3c">Hapus</button>' +
              '</div>' +
              '<div class="db-btns" style="gap:6px">' +
                '<button class="btn ghost sm" data-pdfp-tplexport style="flex:1">Ekspor JSON</button>' +
                '<button class="btn ghost sm" data-pdfp-tplimport style="flex:1">Impor JSON</button>' +
                '<input type="file" data-pdfp-tplfile accept=".json" style="display:none">' +
              '</div>' +
              '<div class="db-note">Preset menyimpan: kertas, orientasi, border, margin, font, rentang tanggal, filter item/note, locator, dan signature.</div>' +
            '</div>' +
          '</div>' +
          '<div class="pdfp-f"><button class="btn ghost" data-pdfp-cancel>Batal</button>' +
            '<button class="btn" data-pdfp-go>' + U.icon('download', 15) + ' Ekspor PDF</button></div>' +
        '</div>';
      document.body.appendChild(ov);
      var close = function () { if (ov.parentNode) ov.parentNode.removeChild(ov); };
      ov.querySelector('[data-pdfp-x]').onclick = close;
      ov.querySelector('[data-pdfp-cancel]').onclick = close;
      // tab switching
      ov.querySelectorAll('[data-ptab]').forEach(function (b) {
        b.onclick = function () {
          var t = b.getAttribute('data-ptab');
          ov.querySelectorAll('[data-ptab]').forEach(function (x) { x.classList.toggle('active', x === b); });
          ov.querySelectorAll('[data-ppane]').forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-ppane') === t); });
        };
      });
      // pencarian item (filter daftar include)
      var incList = ov.querySelector('[data-pdfp-inclist]');
      ov.querySelector('[data-pdfp-itemsearch]').oninput = function (e) {
        var q = e.target.value.toLowerCase();
        incList.querySelectorAll('.pdfp-item').forEach(function (lab) {
          lab.style.display = lab.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
        });
      };
      // Fase 17b: toggle input rentang tanggal sesuai mode
      var dateMan = ov.querySelector('[data-pdfp-datemanager]');
      var dateFree = ov.querySelector('[data-pdfp-freetext]');
      ov.querySelectorAll('input[name="pdfp-datemode"]').forEach(function (rd) {
        rd.onchange = function () {
          dateMan.style.display = (rd.value === 'manual' && rd.checked) ? 'flex' : 'none';
          dateFree.style.display = (rd.value === 'freetext' && rd.checked) ? 'block' : 'none';
        };
      });
      // Fase 21: preset Templates (port tab-template acuan)
      var TPL_KEY = 'pci-pdf-templates-' + cfg.table;
      var tplSel = ov.querySelector('[data-pdfp-tplselect]');
      function loadTplDropdown() {
        var saved = {};
        try { saved = JSON.parse(localStorage.getItem(TPL_KEY) || '{}'); } catch (e) { saved = {}; }
        tplSel.innerHTML = '<option value="">-- Pilih / Muat Template --</option>';
        Object.keys(saved).forEach(function (name) {
          var opt = document.createElement('option'); opt.value = name; opt.textContent = name;
          tplSel.appendChild(opt);
        });
      }
      loadTplDropdown();
      function collectConfig() {
        return {
          orientation: ov.querySelector('[data-pdfp-orient]').value,
          paper: ov.querySelector('[data-pdfp-paper]').value,
          border: ov.querySelector('[data-pdfp-border]').value,
          margin: ov.querySelector('[data-pdfp-margin]').value,
          fontSize: ov.querySelector('[data-pdfp-fontsize]').value,
          fontType: ov.querySelector('[data-pdfp-fonttype]').value,
          dateMode: (ov.querySelector('input[name="pdfp-datemode"]:checked') || {}).value || 'auto',
          dateStart: ov.querySelector('[data-pdfp-datestart]').value,
          dateEnd: ov.querySelector('[data-pdfp-dateend]').value,
          dateFreetext: ov.querySelector('[data-pdfp-freetext]').value,
          includeItems: Array.prototype.map.call(ov.querySelectorAll('[data-pdfp-inc]:checked'), function (c) { return c.value; }),
          excludeItems: (ov.querySelector('[data-pdfp-exclude]').value || ''),
          includeNotes: (ov.querySelector('[data-pdfp-incnote]').value || ''),
          excludeNotes: (ov.querySelector('[data-pdfp-excnote]').value || ''),
          includeSubIo: Array.prototype.map.call(ov.querySelectorAll('[data-pdfp-subio]:checked'), function (c) { return c.value; }),
          includeLoc: Array.prototype.map.call(ov.querySelectorAll('[data-pdfp-loc]:checked'), function (c) { return c.value; }),
          sigEnable: ov.querySelector('[data-pdfp-sigenable]').checked,
          sigWorkers: (ov.querySelector('[data-pdfp-workers]').value || '')
        };
      }
      function applyConfig(c) {
        if (!c) return;
        ov.querySelector('[data-pdfp-orient]').value = c.orientation || 'landscape';
        ov.querySelector('[data-pdfp-paper]').value = c.paper || 'letter';
        ov.querySelector('[data-pdfp-border]').value = c.border || 'solid';
        ov.querySelector('[data-pdfp-margin]').value = c.margin || 'normal';
        ov.querySelector('[data-pdfp-fontsize]').value = c.fontSize || 8;
        ov.querySelector('[data-pdfp-fonttype]').value = c.fontType || 'helvetica';
        ov.querySelectorAll('input[name="pdfp-datemode"]').forEach(function (rd) {
          rd.checked = (rd.value === (c.dateMode || 'auto'));
        });
        ov.querySelector('[data-pdfp-datestart]').value = c.dateStart || '';
        ov.querySelector('[data-pdfp-dateend]').value = c.dateEnd || '';
        ov.querySelector('[data-pdfp-freetext]').value = c.dateFreetext || '';
        ov.querySelectorAll('[data-pdfp-inc]').forEach(function (cb) { cb.checked = (c.includeItems || []).indexOf(cb.value) >= 0; });
        ov.querySelector('[data-pdfp-exclude]').value = c.excludeItems || '';
        ov.querySelector('[data-pdfp-incnote]').value = c.includeNotes || '';
        ov.querySelector('[data-pdfp-excnote]').value = c.excludeNotes || '';
        ov.querySelectorAll('[data-pdfp-subio]').forEach(function (cb) { cb.checked = (c.includeSubIo || []).indexOf(cb.value) >= 0; });
        ov.querySelectorAll('[data-pdfp-loc]').forEach(function (cb) { cb.checked = (c.includeLoc || []).indexOf(cb.value) >= 0; });
        ov.querySelector('[data-pdfp-sigenable]').checked = !!c.sigEnable;
        ov.querySelector('[data-pdfp-workers]').value = c.sigWorkers || '';
        U.toast('Template dimuat.', 'ok');
      }
      ov.querySelector('[data-pdfp-tplsave]').onclick = function () {
        var name = window.prompt('Nama template:'); if (!name || !name.trim()) return;
        var saved = {}; try { saved = JSON.parse(localStorage.getItem(TPL_KEY) || '{}'); } catch (e) { saved = {}; }
        saved[name.trim()] = collectConfig();
        try { localStorage.setItem(TPL_KEY, JSON.stringify(saved)); loadTplDropdown(); tplSel.value = name.trim(); U.toast('Template "' + name.trim() + '" disimpan.', 'ok'); }
        catch (e) { U.toast('Gagal simpan template: ' + e.message, 'err'); }
      };
      ov.querySelector('[data-pdfp-tplload]').onclick = function () {
        var name = tplSel.value; if (!name) { U.toast('Pilih template dulu.', 'err'); return; }
        var saved = {}; try { saved = JSON.parse(localStorage.getItem(TPL_KEY) || '{}'); } catch (e) { saved = {}; }
        applyConfig(saved[name]);
      };
      ov.querySelector('[data-pdfp-tpldel]').onclick = function () {
        var name = tplSel.value; if (!name) { U.toast('Pilih template dulu.', 'err'); return; }
        if (!window.confirm('Hapus template "' + name + '"?')) return;
        var saved = {}; try { saved = JSON.parse(localStorage.getItem(TPL_KEY) || '{}'); } catch (e) { saved = {}; }
        delete saved[name];
        try { localStorage.setItem(TPL_KEY, JSON.stringify(saved)); loadTplDropdown(); U.toast('Template dihapus.', 'ok'); } catch (e) {}
      };
      ov.querySelector('[data-pdfp-tplexport]').onclick = function () {
        var saved = {}; try { saved = JSON.parse(localStorage.getItem(TPL_KEY) || '{}'); } catch (e) { saved = {}; }
        var blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'pdf-templates-' + cfg.table + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      };
      ov.querySelector('[data-pdfp-tplimport]').onclick = function () { ov.querySelector('[data-pdfp-tplfile]').click(); };
      ov.querySelector('[data-pdfp-tplfile]').onchange = function (e) {
        var f = e.target.files && e.target.files[0]; if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          try {
            var imported = JSON.parse(fr.result);
            var saved = {}; try { saved = JSON.parse(localStorage.getItem(TPL_KEY) || '{}'); } catch (er) { saved = {}; }
            Object.keys(imported).forEach(function (k) { saved[k] = imported[k]; });
            localStorage.setItem(TPL_KEY, JSON.stringify(saved)); loadTplDropdown();
            U.toast('Template diimpor (' + Object.keys(imported).length + ').', 'ok');
          } catch (er) { U.toast('File JSON tidak valid.', 'err'); }
        };
        fr.readAsText(f); e.target.value = '';
      };
      // Fase 22: All/None untuk Sub IO & Locator + reset nama signature
      ov.querySelector('[data-pdfp-subioall]').onclick = function () {
        ov.querySelectorAll('[data-pdfp-subio]').forEach(function (cb) { cb.checked = true; });
      };
      ov.querySelector('[data-pdfp-subionone]').onclick = function () {
        ov.querySelectorAll('[data-pdfp-subio]').forEach(function (cb) { cb.checked = false; });
      };
      ov.querySelector('[data-pdfp-locall]').onclick = function () {
        ov.querySelectorAll('[data-pdfp-loc]').forEach(function (cb) { cb.checked = true; });
      };
      ov.querySelector('[data-pdfp-locnone]').onclick = function () {
        ov.querySelectorAll('[data-pdfp-loc]').forEach(function (cb) { cb.checked = false; });
      };
      ov.querySelector('[data-pdfp-sigreset]').onclick = function () {
        ov.querySelector('[data-pdfp-workers]').value = DEFAULT_SIG_NAMES.join('\n');
        U.toast('Nama bawaan dipulihkan.', 'ok');
      };
      ov.querySelector('[data-pdfp-go]').onclick = function () {
        var dm = (ov.querySelector('input[name="pdfp-datemode"]:checked') || {}).value || 'auto';
        var opts = {
          orientation: ov.querySelector('[data-pdfp-orient]').value,
          paper: ov.querySelector('[data-pdfp-paper]').value,
          border: ov.querySelector('[data-pdfp-border]').value,
          margin: ov.querySelector('[data-pdfp-margin]').value,
          fontSize: ov.querySelector('[data-pdfp-fontsize]').value,
          fontType: ov.querySelector('[data-pdfp-fonttype]').value,
          title: cfg.title,
          dateMode: dm,
          dateStart: ov.querySelector('[data-pdfp-datestart]').value,
          dateEnd: ov.querySelector('[data-pdfp-dateend]').value,
          dateFreetext: ov.querySelector('[data-pdfp-freetext]').value,
          includeItems: Array.prototype.map.call(ov.querySelectorAll('[data-pdfp-inc]:checked'), function (c) { return c.value; }),
          excludeItems: (ov.querySelector('[data-pdfp-exclude]').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
          includeNotes: (ov.querySelector('[data-pdfp-incnote]').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
          excludeNotes: (ov.querySelector('[data-pdfp-excnote]').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
          includeSubIo: Array.prototype.map.call(ov.querySelectorAll('[data-pdfp-subio]:checked'), function (c) { return c.value; }),
          includeLoc: Array.prototype.map.call(ov.querySelectorAll('[data-pdfp-loc]:checked'), function (c) { return c.value; }),
          sigEnable: ov.querySelector('[data-pdfp-sigenable]').checked,
          sigWorkers: (ov.querySelector('[data-pdfp-workers]').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean)
        };
        close(); doDbExport('pdf', opts);
      };
      ov.querySelector('[data-pdfp-orient]').focus();
    }
    // Fase 17: ambil properti dengan kandidat nama (lokal, tak tergantung ParitySDI.getProp)
    function getP(r, keys) {
      for (var i = 0; i < keys.length; i++) { if (r[keys[i]] != null) return r[keys[i]]; }
      return '';
    }
    // Fase 17c: kumpulkan nilai unik (terurut) dari kandidat nama kolom
    function uniqVals(keys) {
      var seen = {}, out = [];
      state.data.forEach(function (r) {
        var v = String(getP(r, keys) || '').trim();
        if (v && !seen[v]) { seen[v] = 1; out.push(v); }
      });
      return out.sort();
    }
    function doWipeDb() {
      var n = state.data.length;
      if (!window.confirm('PERINGATAN [1/3] — Wipe seluruh database ' + cfg.title + '?\nSemua record (' + n + ') pada tabel ' + cfg.table + ' akan DIHAPUS permanen.')) return;
      if (!window.confirm('KONFIRMASI [2/3] — Yakin 100%?\nSeluruh data ' + cfg.table + ' akan hilang dan tidak dapat dikembalikan.')) return;
      if (!window.confirm('FINAL [3/3] — OK untuk MENGHAPUS SEMUA DATA ' + cfg.table + ' sekarang.\nIni tidak bisa dibatalkan.')) { U.toast('Wipe database dibatalkan.', 'ok'); return; }
      API.wipe(cfg.table).then(function () {
        U.toast('Database ' + cfg.table + ' dibersihkan.', 'ok');
        return refresh(renderAll);
      }).catch(function (e) { U.toast('Gagal wipe database: ' + e.message, 'err'); });
    }

    // ── SECTION GRAPHS (Fase 11) — port -graphs.js: agregasi per ItemCode,
    // hitung tag unik, bar chart CSS (tanpa canvas/CDN), pencarian + pemilih item.
    function graphsEnabled() { return !!cfg.graphs; }
    function gsAgg(rows) {
      var m = new Map();
      rows.forEach(function (r) {
        var code = r.ItemCode || 'UNKNOWN';
        if (!m.has(code)) m.set(code, { code: code, desc: r.ItemDesc || r.ItemName || '', tags: new Set() });
        var tags = String(r.TagNo || r.LotNumber || '').split(/\s+/).filter(function (t) { return t.trim(); });
        var it = m.get(code); tags.forEach(function (t) { it.tags.add(t); });
      });
      return Array.from(m.values()).sort(function (a, b) { return a.code.localeCompare(b.code); });
    }
    function gsState() {
      if (!state.gs) state.gs = { q: '', item: 'ALL' };
      return state.gs;
    }
    function graphsSectionHTML() {
      if (!graphsEnabled()) return '';
      var gs = gsState();
      var q = gs.q.toLowerCase();
      var agg = gsAgg(state.data).filter(function (it) {
        return !q || it.code.toLowerCase().indexOf(q) >= 0 || (it.desc || '').toLowerCase().indexOf(q) >= 0;
      });
      var max = 1; agg.forEach(function (it) { max = Math.max(max, it.tags.size); });
      var totalTags = 0; agg.forEach(function (it) { totalTags += it.tags.size; });
      var bars = agg.slice(0, 60).map(function (it) {
        var pct = Math.max((it.tags.size / max) * 100, it.tags.size > 0 ? 2 : 0);
        var sel = (gs.item === it.code) ? ' active' : '';
        return '<div class="gbar-row gsel' + sel + '" data-gs-item="' + U.esc(it.code) + '" title="' + U.esc(it.code + ' — ' + (it.desc || '') + ': ' + it.tags.size + ' tag') + '">' +
          '<span class="gbar-label">' + U.esc(it.code) + '</span>' +
          '<span class="gbar-track"><span class="gbar-fill" style="width:' + pct + '%"></span></span>' +
          '<span class="gbar-count">' + it.tags.size + '</span></div>';
      }).join('');
      var more = agg.length > 60 ? '<div class="db-note">Menampilkan 60 dari ' + agg.length + ' item (urut kode).</div>' : '';
      return '<section class="' + secCls(cfg.id + '-graphs') + '" id="' + cfg.id + '-graphs-card" data-sec="' + cfg.id + '-graphs">' +
        '<div class="card-h" data-sec-toggle="' + cfg.id + '-graphs"><h3>' + U.icon('chart-bar') + ' SOH Telemetry &amp; Tag Analytics</h3>' +
          '<span class="card-sub">distribusi tag per ItemCode (port -graphs.js)</span>' +
          '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
        '<div class="card-b">' +
          '<div class="db-btns" style="margin-bottom:10px">' +
            '<input type="search" class="input" id="gs-q" placeholder="Cari ItemCode / deskripsi…" value="' + U.esc(gs.q) + '" style="max-width:320px">' +
            '<span class="badge">' + agg.length + ' item · ' + totalTags + ' tag</span>' +
            (gs.item !== 'ALL' ? '<button class="btn ghost" data-gs-all>Tampilkan semua item</button>' : '') +
          '</div>' +
          (bars ? '<div class="graphs-body">' + bars + '</div>' : '<div class="empty">Tidak ada item cocok.</div>') +
          more +
        '</div></section>';
    }
    function wireGraphsSection() {
      if (!graphsEnabled()) return;
      var card = U.$('#' + cfg.id + '-graphs-card'); if (!card) return;
      var qi = U.$('#gs-q', card);
      if (qi) qi.oninput = function () { gsState().q = qi.value; var host = U.$('#' + cfg.id + '-graphs-card'); if (host) { host.outerHTML = graphsSectionHTML(); wireGraphsSection(); var nq = U.$('#gs-q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } } };
      U.$$('[data-gs-item]', card).forEach(function (b) {
        b.onclick = function () { gsState().item = (gsState().item === b.getAttribute('data-gs-item')) ? 'ALL' : b.getAttribute('data-gs-item'); renderGraphs(); };
      });
      var all = U.$('[data-gs-all]', card);
      if (all) all.onclick = function () { gsState().item = 'ALL'; renderGraphs(); };
    }
    function renderGraphs() {
      var host = U.$('#' + cfg.id + '-graphs-card');
      if (host) { host.outerHTML = graphsSectionHTML(); wireGraphsSection(); }
    }

    // ── SECTION TABLE_CONFIG (Fase 12) — port -table-config.js: sembunyi/tampil
    // kolom (persist localStorage 'pci-<table>-hidden-cols') + tampilkan-semua.
    function tcKey() { return 'pci-' + cfg.table + '-hidden-cols'; }
    function hiddenCols() {
      try { var a = JSON.parse(localStorage.getItem(tcKey()) || '[]'); return Array.isArray(a) ? a : []; }
      catch (e) { return []; }
    }
    function tcToggle(colKey) {
      var h = hiddenCols(), i = h.indexOf(colKey);
      if (i >= 0) h.splice(i, 1); else h.push(colKey);
      try { localStorage.setItem(tcKey(), JSON.stringify(h)); } catch (e) {}
    }
    function tcUnhideAll() { try { localStorage.setItem(tcKey(), '[]'); } catch (e) {} }
    // Fase 29: resize kolom (port acuan initResize/setColumnWidth) — persist localStorage
    function colWKey() { return 'pci-' + cfg.table + '-col-widths'; }
    function colWidths() {
      try { var o = JSON.parse(localStorage.getItem(colWKey()) || '{}'); return (o && typeof o === 'object') ? o : {}; }
      catch (e) { return {}; }
    }
    function setColWidth(key, w) {
      var o = colWidths(); o[key] = w;
      try { localStorage.setItem(colWKey(), JSON.stringify(o)); } catch (e) {}
    }
    function visibleCols() {
      var h = hiddenCols();
      return (cfg.cols || []).filter(function (c) { return h.indexOf(c.key) < 0; });
    }
    function tableConfigHTML() {
      if (!cfg.tableConfig) return '';
      var h = hiddenCols();
      var boxes = (cfg.cols || []).map(function (c) {
        var on = h.indexOf(c.key) < 0;
        return '<label class="tccol' + (on ? '' : ' off') + '" data-tc-col="' + U.esc(c.key) + '">' +
          '<input type="checkbox"' + (on ? ' checked' : '') + '> <span>' + U.esc(c.label) + '</span></label>';
      }).join('');
      var hiddenCount = h.length;
      var rh = tcRowHeight(), hc = tcHighContrast(), awc = tcAggrWc();
      return '<section class="' + secCls(cfg.id + '-tc') + '" id="' + cfg.id + '-tc-card" data-sec="' + cfg.id + '-tc">' +
        '<div class="card-h" data-sec-toggle="' + cfg.id + '-tc"><h3>' + U.icon('settings') + ' Table Config Ribbon</h3>' +
          '<span class="card-sub">' + (cfg.cols.length - hiddenCount) + '/' + cfg.cols.length + ' kolom tampil</span>' +
          '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
        '<div class="card-b">' +
          '<div class="db-btns" style="margin-bottom:10px">' +
            '<button class="btn ghost" data-tc-all>Tampilkan semua kolom</button>' +
            '<span class="badge">' + hiddenCount + ' kolom disembunyikan</span>' +
          '</div>' +
          '<div class="tccols">' + boxes + '</div>' +
          // ── Fase 17: Table Setting (port acuan: row-height / hc-headers / aggressive-wc) ──
          '<div class="db-note" style="margin-top:14px"><b>Table Setting</b> — tampilan & perilaku tabel (tersimpan di perangkat ini).</div>' +
          '<div class="tset">' +
            '<label class="tset-row"><span>Tinggi Baris</span>' +
              '<input type="range" data-tc-rowh min="26" max="70" step="2" value="' + rh + '">' +
              '<span class="badge" data-tc-rowh-val>' + rh + 'px</span></label>' +
            '<label class="tset-row" style="cursor:pointer"><input type="checkbox" data-tc-hc' + (hc ? ' checked' : '') + '> <span>Header Kontras Tinggi</span></label>' +
            '<label class="tset-row" style="cursor:pointer"><input type="checkbox" data-tc-awc' + (awc ? ' checked' : '') + '> <span>Pencarian Wildcard Agresif (tanpa <code>*</code> = substring)</span></label>' +
            '<label class="tset-row" style="cursor:pointer"><input type="checkbox" data-tc-vib' + (tcVibrant() ? ' checked' : '') + '> <span>Tabel Vibrant (warna sel selang-seli)</span></label>' +
            '<div class="db-btns" style="gap:6px">' +
              '<button class="btn ghost sm" data-tc-backup style="flex:1">Backup Config</button>' +
              '<button class="btn ghost sm" data-tc-restore style="flex:1">Restore Config</button>' +
              '<input type="file" data-tc-file accept=".json" style="display:none">' +
            '</div>' +
            '<button class="btn ghost" data-tc-reset>Reset pengaturan tabel</button>' +
            '<button class="btn ghost" data-tc-recycle style="flex:1;margin-top:8px">Recycle Layout</button>' +
          '</div>' +
          '<div class="db-note">Kolom disembunyikan tetap tersimpan (localStorage) dan diabaikan saat ekspor pratinjau tabel.</div>' +
        '</div></section>';
    }
    // Fase 17: setting tabel (persist localStorage) — port acuan table.js
    function tcRKey() { return 'pci-' + cfg.table + '-row-height'; }
    function tcHKey() { return 'pci-' + cfg.table + '-hc-headers'; }
    function tcWKey() { return 'pci-' + cfg.table + '-aggressive-wc'; }
    function tcRowHeight() {
      try { var v = parseInt(localStorage.getItem(tcRKey()), 10); return (v >= 26 && v <= 70) ? v : 45; } catch (e) { return 45; }
    }
    function tcHighContrast() { try { return localStorage.getItem(tcHKey()) === 'true'; } catch (e) { return false; } }
    function tcAggrWc() { try { return localStorage.getItem(tcWKey()) === 'true'; } catch (e) { return false; } }
    function tcVKey() { return 'pci-' + cfg.table + '-vibrant-table'; }
    function tcVibrant() { try { return localStorage.getItem(tcVKey()) === 'true'; } catch (e) { return false; } }
    // Fase 28: backup/restore config JSON (port acuan backupConfig/restoreConfig)
    function tcCfgObj() {
      return {
        hiddenCols: hiddenCols(),
        rowHeight: tcRowHeight(),
        highContrast: tcHighContrast(),
        aggressiveWc: tcAggrWc(),
        vibrant: tcVibrant()
      };
    }
    function applyTcCfg(c) {
      if (!c) return;
      try {
        localStorage.setItem(tcKey(), JSON.stringify(c.hiddenCols || []));
        if (c.rowHeight) localStorage.setItem(tcRKey(), String(c.rowHeight));
        localStorage.setItem(tcHKey(), String(!!c.highContrast));
        localStorage.setItem(tcWKey(), String(!!c.aggressiveWc));
        localStorage.setItem(tcVKey(), String(!!c.vibrant));
      } catch (e) {}
      applyTableSetting(); renderTableAndConfig();
      U.toast('Konfigurasi tabel dipulihkan.', 'ok');
    }
    function applyTableSetting() {
      var host = U.$('#t-view'); if (!host) return;
      var rh = tcRowHeight();
      host.style.setProperty('--rowh', rh + 'px');
      host.classList.toggle('t-hc', tcHighContrast());
      host.classList.toggle('t-vib', tcVibrant());
      // Fase 43: set CSS var --tagfont dari cfg saat render, agar chip tag langsung pakai
      // ukuran tersimpan (slider Font Tag mengubah var ini live tanpa rerender).
      if (cfg.tagFont) {
        try { document.documentElement.style.setProperty('--tagfont', cfg.tagFont + 'px'); } catch (e) {}
      }
    }
    function wireTableConfig() {
      if (!cfg.tableConfig) return;
      var card = U.$('#' + cfg.id + '-tc-card'); if (!card) return;
      U.$$('[data-tc-col]', card).forEach(function (lab) {
        var key = lab.getAttribute('data-tc-col');
        var cb = lab.querySelector('input[type=checkbox]');
        if (cb) cb.onchange = function () { tcToggle(key); renderTableAndConfig(); };
      });
      var all = U.$('[data-tc-all]', card);
      if (all) all.onclick = function () { tcUnhideAll(); renderTableAndConfig(); };
      // Fase 17: setting tabel
      var rh = U.$('[data-tc-rowh]', card);
      if (rh) rh.oninput = function () {
        try { localStorage.setItem(tcRKey(), rh.value); } catch (e) {}
        var v = U.$('[data-tc-rowh-val]', card); if (v) v.textContent = rh.value + 'px';
        applyTableSetting();
      };
      var hc = U.$('[data-tc-hc]', card);
      if (hc) hc.onchange = function () {
        try { localStorage.setItem(tcHKey(), String(hc.checked)); } catch (e) {}
        applyTableSetting();
      };
      var awc = U.$('[data-tc-awc]', card);
      if (awc) awc.onchange = function () {
        try { localStorage.setItem(tcWKey(), String(awc.checked)); } catch (e) {}
        U.toast('Pencarian wildcard agresif ' + (awc.checked ? 'aktif' : 'nonaktif') + '.', 'ok');
      };
      // Fase 28: vibrant + backup/restore config
      var vib = U.$('[data-tc-vib]', card);
      if (vib) vib.onchange = function () {
        try { localStorage.setItem(tcVKey(), String(vib.checked)); } catch (e) {}
        applyTableSetting();
        U.toast('Tabel vibrant ' + (vib.checked ? 'aktif' : 'nonaktif') + '.', 'ok');
      };
      var bk = U.$('[data-tc-backup]', card);
      if (bk) bk.onclick = function () {
        var blob = new Blob([JSON.stringify(tcCfgObj(), null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'table-config-' + cfg.table + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      };
      var rs = U.$('[data-tc-restore]', card);
      if (rs) rs.onclick = function () { U.$('[data-tc-file]', card).click(); };
      var fl = U.$('[data-tc-file]', card);
      if (fl) fl.onchange = function (e) {
        var f = e.target.files && e.target.files[0]; if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          try { applyTcCfg(JSON.parse(fr.result)); }
          catch (er) { U.toast('File JSON tidak valid.', 'err'); }
        };
        fr.readAsText(f); e.target.value = '';
      };
      var reset = U.$('[data-tc-reset]', card);
      if (reset) reset.onclick = function () {
        try { localStorage.removeItem(tcRKey()); localStorage.removeItem(tcHKey()); localStorage.removeItem(tcWKey()); } catch (e) {}
        renderTableAndConfig(); applyTableSetting();
        U.toast('Pengaturan tabel direset.', 'ok');
      };
      // Fase 34: Recycle Layout (reset lebar kolom + mode + row-height + theme, port acuan recycleLayout)
      var rcy = U.$('[data-tc-recycle]', card);
      if (rcy) rcy.onclick = function () {
        if (!window.confirm('Recycle Layout settings? (lebar kolom, mode editor/wildcard, tinggi baris, tema kembali ke default)')) return;
        var keys = [colWKey(), tcRKey(), tcHKey(), tcWKey(),
          'pci-' + cfg.appName + '-helicopter', 'pci-' + cfg.appName + '-table-theme',
          'pci-' + cfg.appName + '-hc-headers', 'pcihub-table-font-color'];
        keys.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
        renderTableAndConfig(); applyTableSetting();
        U.toast('Layout di-recycle ke default.', 'ok');
      };
      applyTableSetting();
    }
    function renderTableAndConfig() {
      var host = U.$('#t-view'); if (host) host.innerHTML = tableHTML();
      wire();
      var tc = U.$('#' + cfg.id + '-tc-card');
      if (tc) { tc.outerHTML = tableConfigHTML(); }
      wireTableConfig();
      // Fase 45 FIX: penggantian tc.outerHTML menggantikan kartu Table Config — handler toggle
      // (data-sec-toggle) ikut hilang sehingga section TAK BISA dicollapse setelah diexpand.
      // Re-bind semua toggle section setelah kartu diganti.
      U.wireSections(document);
    }

    function renderAll() {
      var host = U.$('#t-view');
      if (host) host.innerHTML = tableHTML();
      wire();
      renderGraphs();      // regenerate bars (jumlah tag bergantung data termuat)
      wireDbSection();     // refresh catatan jumlah baris DB
      wireTableConfig();
      renderFuzzy();
    }

    // Fase 41: salin teks tag ke clipboard (port acuan copyTagText) — navigator.clipboard
    // bila secure context, fallback textarea+execCommand. Beri umpan balik blink + toast.
    function copyTagText(text, el) {
      var done = function () {
        if (el) {
          var orig = el.style.background;
          el.style.transition = 'none'; el.style.background = 'var(--accent)';
          setTimeout(function () { el.style.transition = 'all .2s'; el.style.background = orig; }, 150);
        }
        U.toast('Tag disalin: ' + text, 'ok');
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
      } else fallbackCopy(text, done);
    }
    function fallbackCopy(text, done) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-999999px'; ta.style.top = '-999999px';
      document.body.appendChild(ta); ta.focus(); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      if (ok) done(); else U.toast('Gagal menyalin tag.', 'err');
    }

    function rerender() {
      var host = U.$('#t-view');
      if (!host) return;
      // Fase 42: preserve scroll — penggantian innerHTML mereset scrollLeft/scrollTop container
      // tabel (mode coret/copy/eliminate memicu rerender). Simpan dulu, pulihkan setelah wire.
      var wrap = host.querySelector('.tbl-wrap') || host;
      var sl = wrap.scrollLeft, st = wrap.scrollTop;
      host.innerHTML = tableHTML();
      wire();
      var nwrap = host.querySelector('.tbl-wrap') || host;
      if (nwrap) {
        nwrap.scrollLeft = sl;
        nwrap.scrollTop = st;
      }
    }

    function wire() {
      var q = U.$('#t-q');
      if (q) q.oninput = function () {
        state.q = q.value; state.page = 1;
        rerender();
        var nq = U.$('#t-q');
        if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
      };
      var rf = U.$('#t-refresh');
      if (rf) rf.onclick = function () { refresh(renderAll).then(function () { U.toast('Data dimuat ulang.', 'ok'); }); };
      // Fase 23: PK filter (sector), OMNI-WC, sembunyi "()" refs (port acuan-table.js)
      var pkSel = U.$('#t-pk');
      if (pkSel) pkSel.onchange = function () {
        state.pkFilter = pkSel.value; state.page = 1;
        try { localStorage.setItem('pci-' + cfg.appName + '-pkfilter', state.pkFilter); } catch (e) {}
        rerender();
      };
      var omni = U.$('#t-omni');
      if (omni) omni.onclick = function () {
        state.omniWc = !state.omniWc; state.page = 1;
        try { localStorage.setItem('pci-' + cfg.appName + '-aggressive-wc', state.omniWc ? 'true' : 'false'); } catch (e) {}
        rerender();
      };
      var hr = U.$('#t-hiderefs');
      if (hr) hr.onclick = function () {
        state.hideRefS = !state.hideRefS; state.page = 1;
        try { localStorage.setItem('pci-' + cfg.appName + '-hide-n', state.hideRefS ? 'true' : 'false'); } catch (e) {}
        rerender();
      };
      // Fase 43: wiring mode onhand-mould — kontrol kini CHECKBOX di dalam dropdown
      // "Mode & Tampilan Tag" (bukan tombol chipped). Strike/Copy/Eliminate saling eksklusif:
      // mengaktifkan satu mematikan lainnya + sinkronkan centang checkbox-nya.
      var persist = function (k, v) { try { localStorage.setItem('pci-' + cfg.appName + '-' + k, v ? 'true' : 'false'); } catch (e) {} };
      // helper sinkron centang checkbox mode eksklusif (setelah state berubah, sebelum rerender)
      var syncExclChecks = function () {
        var s = U.$('#t-strikemode'), c = U.$('#t-copymode'), e = U.$('#t-elimmode');
        if (s) s.checked = state.strikeMode;
        if (c) c.checked = state.copyMode;
        if (e) e.checked = state.eliminateMode;
      };
      var cbtn = U.$('#t-concat');
      if (cbtn) cbtn.onchange = function () {
        state.concat = cbtn.checked; state.page = 1;
        persist('concat', state.concat); rerender();
      };
      var abtn = U.$('#t-aum');
      if (abtn) abtn.onchange = function () {
        state.aumOnly = abtn.checked; state.page = 1;
        persist('aum', state.aumOnly); rerender();
      };
      var smode = U.$('#t-strikemode');
      if (smode) smode.onchange = function () {
        state.strikeMode = smode.checked;
        if (state.strikeMode) { state.copyMode = false; state.eliminateMode = false; persist('copy-mode', false); persist('eliminate-mode', false); }
        persist('strike-mode', state.strikeMode); syncExclChecks(); rerender();
      };
      var cpmode = U.$('#t-copymode');
      if (cpmode) cpmode.onchange = function () {
        state.copyMode = cpmode.checked;
        if (state.copyMode) { state.strikeMode = false; state.eliminateMode = false; persist('strike-mode', false); persist('eliminate-mode', false); }
        persist('copy-mode', state.copyMode); syncExclChecks(); rerender();
      };
      var elmode = U.$('#t-elimmode');
      if (elmode) elmode.onchange = function () {
        state.eliminateMode = elmode.checked;
        if (state.eliminateMode) { state.strikeMode = false; state.copyMode = false; persist('strike-mode', false); persist('copy-mode', false); }
        persist('eliminate-mode', state.eliminateMode); syncExclChecks(); rerender();
      };
      // Fase 43: dropdown "Mode & Tampilan Tag" — buka/tutup, tutup bila klik di luar.
      var omb = U.$('#t-onhandmenu');
      if (omb) {
        var omp = omb.parentNode ? omb.parentNode.querySelector('.onhand-pop') : null;
        if (omp) {
          omb.onclick = function (ev) {
            ev.stopPropagation();
            omp.hidden = !omp.hidden;
            omb.setAttribute('aria-expanded', omp.hidden ? 'false' : 'true');
          };
          document.addEventListener('click', function onDoc(ev) {
            var wrap = U.$('#t-onhandmenu-wrap');
            if (omp.hidden) return;
            if (wrap && !wrap.contains(ev.target)) { omp.hidden = true; omb.setAttribute('aria-expanded', 'false'); }
          });
        }
      }
      // Fase 42/43: MAX TAG ADJUSTOR — slider Tag/Baris + Font Tag.
      // Font Tag: update CSS var --tagfont LIVE di documentElement (TANPA rerender — rerender
      // mengganti #t-view dan MENUTUP dropdown). Persist ke localStorage.
      // Tag/Baris: update label saat 'input', rerender hanya saat 'change' (lepas) agar dropdown
      // tak ketutup di tengah drag; rerender mempertahankan scroll (Fase 42).
      var tf = U.$('#t-tagfont');
      if (tf) {
        tf.oninput = function () {
          cfg.tagFont = parseInt(tf.value, 10);
          try { document.documentElement.style.setProperty('--tagfont', cfg.tagFont + 'px'); } catch (e) {}
          try { localStorage.setItem('pci-' + cfg.appName + '-tag-font', String(cfg.tagFont)); } catch (e) {}
          var lbl2 = U.$('#t-tagfont-v'); if (lbl2) lbl2.textContent = cfg.tagFont;
        };
      }
      var tpr = U.$('#t-tagsperrow');
      if (tpr) {
        tpr.oninput = function () {
          cfg.tagsPerRow = parseInt(tpr.value, 10);
          try { localStorage.setItem('pci-' + cfg.appName + '-tagsperrow', String(cfg.tagsPerRow)); } catch (e) {}
          var lbl = U.$('#t-tagsperrow-v'); if (lbl) lbl.textContent = cfg.tagsPerRow;
        };
        tpr.onchange = function () { rerender(); };  // wrap ke bawah saat lepas drag
      }
      // Fase 24: klik chip Lot/Tag → coret/lepas (port acuan toggleTagStrike)
      U.$$('[data-strike]').forEach(function (chip) {
        chip.onclick = function (ev) {
          ev.stopPropagation();  // jangan buka popup detail baris
          var t = chip.getAttribute('data-strike');
          // Fase 41: COPY MODE — salin teks tag ke clipboard (port acuan copyTagText).
          if (state.copyMode) {
            copyTagText(t, chip);
            return;
          }
          // default & STRIKE MODE — coret/lepas tag (port acuan toggleTagStrike).
          var i = state.striked.indexOf(t);
          if (i >= 0) state.striked.splice(i, 1); else state.striked.push(t);
          try { localStorage.setItem('pci-' + cfg.appName + '-striked-tags', JSON.stringify(state.striked)); } catch (e) {}
          rerender();
        };
      });
      // Fase 41: ELIMINATE MODE ditangani di handler [data-uid].pv-click (lihat bawah) agar
      // tidak tertimpa — di sini cukup tandai baris utk umpan balik kursor.
      if (state.eliminateMode) {
        U.$$('#t-view tbody tr[data-uid]').forEach(function (tr) { tr.classList.add('row-elim'); });
      }
      // Fase 25: toggle lipat group SECTOR + pilih group/baris (port acuan)
      U.$$('[data-grptoggle]').forEach(function (el) {
        el.onclick = function (ev) {
          ev.stopPropagation();
          var g = el.getAttribute('data-grptoggle');
          var i = state.collapsedG.indexOf(g);
          if (i >= 0) state.collapsedG.splice(i, 1); else state.collapsedG.push(g);
          try { localStorage.setItem('pci-' + cfg.appName + '-grp-collapse', JSON.stringify(state.collapsedG)); } catch (e) {}
          rerender();
        };
      });
      U.$$('[data-grpsel]').forEach(function (cb) {
        cb.onclick = function (ev) { ev.stopPropagation(); };
        cb.onchange = function () {
          var g = cb.getAttribute('data-grpsel');
          var on = cb.checked;
          state.data.forEach(function (r) {
            var loc = String(r.Location != null ? r.Location : 'N/A').trim() || 'N/A';
            if (loc !== g) return;
            var id = r[UIDK] || '';
            var at = state.selected.indexOf(id);
            if (on && at < 0) state.selected.push(id);
            if (!on && at >= 0) state.selected.splice(at, 1);
          });
          rerender();
        };
      });
      U.$$('[data-rowsel]').forEach(function (cb) {
        cb.onclick = function (ev) { ev.stopPropagation(); };
        cb.onchange = function () {
          var id = cb.getAttribute('data-rowsel');
          var at = state.selected.indexOf(id);
          if (cb.checked && at < 0) state.selected.push(id);
          if (!cb.checked && at >= 0) state.selected.splice(at, 1);
          rerender();
        };
      });
      // Fase 26: batch coret tag baris terpilih + bersihkan seleksi (port acuan batchStrikeTags)
      var bs = U.$('#t-batchstrike');
      if (bs) bs.onclick = function () {
        if (!state.selected.length) { U.toast('Pilih baris dulu.', 'err'); return; }
        state.data.forEach(function (r) {
          if (state.selected.indexOf(r[UIDK] || '') < 0) return;
          String(r.LotNumber == null ? '' : r.LotNumber).split(/\s+/).forEach(function (t) {
            t = t.trim();
            if (t && state.striked.indexOf(t) < 0) state.striked.push(t);
          });
        });
        try { localStorage.setItem('pci-' + cfg.appName + '-striked-tags', JSON.stringify(state.striked)); } catch (e) {}
        state.selected = [];
        rerender();
        U.toast('Tag baris terpilih dicoret.', 'ok');
      };
      var cs = U.$('#t-clearsel');
      if (cs) cs.onclick = function () { state.selected = []; rerender(); };
      // Fase 29: drag tepi kolom untuk resize (port acuan initResize)
      U.$$('[data-rz]').forEach(function (h) {
        h.onmousedown = function (e) {
          e.stopPropagation(); e.preventDefault();
          var key = h.getAttribute('data-rz');
          var startX = e.pageX;
          var th = h.parentNode;
          var startW = th.offsetWidth;
          function onMove(mv) {
            var w = Math.max(startW + (mv.pageX - startX), 30);
            setColWidth(key, w);
            th.style.width = w + 'px';
          }
          function onUp() {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          }
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        };
      });
      // Fase 32: toggle Editor mode (port acuan toggleEditMode)
      var ed = U.$('#t-edit');
      if (ed) ed.onclick = function () {
        state.editMode = !state.editMode;
        rerender();
        U.toast('Mode editor ' + (state.editMode ? 'aktif — klik sel untuk edit.' : 'nonaktif.'), 'ok');
      };
      // Fase 32: simpan edit sel inline → sync ke DB (REPLACE by uid)
      function saveCell(td) {
        var uid = td.getAttribute('data-edituid');
        var key = td.getAttribute('data-editkey');
        var val = td.textContent;
        var rec = state.data.filter(function (x) { return (x[UIDK] || '') === uid; })[0];
        if (!rec) return;
        var old = rec[key] == null ? '' : String(rec[key]);
        if (old === val) return;  // tak berubah
        rec[key] = val;
        API.sync(table(), [rec]).then(function () {
          U.toast('Sel disimpan (' + key + ').', 'ok');
          state._key = null;  // invalidasi cache filter
        }).catch(function (e) {
          rec[key] = old;  // rollback
          td.textContent = old;
          U.toast('Gagal simpan: ' + (e && e.message ? e.message : e), 'err');
        });
      }
      U.$$('[data-edituid]').forEach(function (td) {
        td.addEventListener('click', function (ev) { ev.stopPropagation(); });  // jangan buka popup
        td.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); td.blur(); }
        });
        td.addEventListener('blur', function () { saveCell(td); });
      });
      // Fase 33: hapus terpilih → trash (localStorage, key per-app) + popup restore/purge
      function writeTrash(rows) { setTrashRows(cfg.appName, getTrashRows(cfg.appName).concat(rows)); }
      var del = U.$('#t-del');
      if (del) del.onclick = function () {
        if (!state.selected.length) { U.toast('Pilih baris dulu.', 'err'); return; }
        if (!window.confirm('Hapus ' + state.selected.length + ' record? (dipindah ke Trash, bisa di-restore)')) return;
        var rows = state.data.filter(function (x) { return state.selected.indexOf(x[UIDK] || '') >= 0; });
        writeTrash(rows);
        API.del(table(), state.selected.slice()).then(function () {
          state.selected = [];
          return refresh(function () { state._key = null; rerender(); });
        }).then(function () { U.toast('Record dipindah ke Trash.', 'ok'); })
          .catch(function (e) { U.toast('Gagal hapus: ' + (e && e.message ? e.message : e), 'err'); });
      };
      var tb = U.$('#t-trash');
      if (tb) tb.onclick = function () {
        openTrashPopup(cfg.appName, function () { state._key = null; refresh(function () { rerender(); }); });
      };
      // Fase 27: reset semua filter (port acuan resetAllFilters)
      var rst = U.$('#t-reset');
      if (rst) rst.onclick = function () {
        state.q = ''; state.colq = {}; state.page = 1;
        state.pkFilter = 'ALL'; state.hideRefS = false;
        try {
          localStorage.setItem('pci-' + cfg.appName + '-pkfilter', 'ALL');
          localStorage.setItem('pci-' + cfg.appName + '-hide-n', 'false');
        } catch (e) {}
        rerender();
        U.toast('Semua filter direset.', 'ok');
      };
      // Fase 17: Import/Ekspor per-format dipindah ke section Database (hapus redundansi).
      // doImport tetap dipakai oleh tombol Import Excel/CSV/JSON di panel Database.
      U.$$('[data-sort]').forEach(function (th) {
        th.onclick = function () {
          var key = th.getAttribute('data-sort');
          if (state.sort && state.sort.key === key) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
          else state.sort = { key: key, dir: 'asc' };
          state.page = 1;
          rerender();
        };
      });
      U.$$('.colq').forEach(function (inp) {
        inp.oninput = function () {
          state.colq[inp.getAttribute('data-colq')] = inp.value; state.page = 1;
          rerender();
        };
      });
      U.$$('[data-page]').forEach(function (b) {
        b.onclick = function () {
          var tp = totalPages(filterRows().length);
          var act = b.getAttribute('data-page');
          if (act === 'first') state.page = 1;
          else if (act === 'prev') state.page = state.page - 1;
          else if (act === 'next') state.page = state.page + 1;
          else if (act === 'last') state.page = tp;
          rerender();
        };
      });
      function doJump() {
        var inp = U.$('#t-jump');
        if (!inp) return;
        var n = parseInt(inp.value, 10);
        if (isNaN(n)) { U.toast('Nomor halaman tidak valid.', 'err'); return; }
        state.page = Math.min(Math.max(1, n), totalPages(filterRows().length));
        rerender();
      }
      var go = U.$('#t-go');
      if (go) go.onclick = doJump;
      var jump = U.$('#t-jump');
      if (jump) jump.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); doJump(); } };
      // vertical popup: klik baris → Forensic Inspector (semua field vertikal)
      U.$$('[data-uid].pv-click').forEach(function (tr) {
        tr.onclick = function (ev) {
          var uid = tr.getAttribute('data-uid');
          // Fase 41: ELIMINATE MODE — klik baris mengeliminasi (sembunyikan), bukan buka popup.
          if (state.eliminateMode) {
            if (ev && ev.target && ev.target.closest('[data-strike]')) return; // jangan ganggu chip tag
            if (uid && state.eliminated.indexOf(uid) < 0) {
              state.eliminated.push(uid);
              try { localStorage.setItem('pci-' + cfg.appName + '-eliminated-uids', JSON.stringify(state.eliminated)); } catch (e) {}
              U.toast('Baris dieliminasi. Total tersembunyi: ' + state.eliminated.length, 'ok');
              rerender();
            }
            return;
          }
          var rec = state.data.filter(function (r) { return String(r[UIDK]) === uid; })[0];
          if (rec) showPopup(rec, cfg.cols, cfg.title + ' — ' + uid, { recordPdf: cfg.recordPdf });
        };
        // Fase 41: tandai baris utk eliminate mode (kursor crosshair).
        if (state.eliminateMode) { tr.classList.add('row-elim'); tr.title = 'Klik untuk eliminasi (sembunyikan) baris ini'; }
      });
      var pp = U.$('#t-pdfprev');
      if (pp) pp.onclick = openPdfPreview;
    }

    return {
      cfg: cfg,
      state: state,
      refresh: refresh,
      filterRows: filterRows,
      tableHTML: tableHTML,
      totalPages: totalPages,
      pageSlice: pageSlice,
      rerender: rerender,
      applyImport: applyImport,   // harness: import payload langsung (text|Uint8Array)
      exportKind: exportKind,     // harness: ekspor → {name, ...payload}
      fuzzyMap: fuzzyMap,
      fuzzyAdd: fuzzyAdd,
      fuzzyDelete: fuzzyDelete,
      fuzzyBackupJSON: fuzzyBackupJSON,
      fuzzyBackupCSV: fuzzyBackupCSV,
      fuzzyLoad: fuzzyLoad,
      renderFuzzy: renderFuzzy,
      pdfPreviewHTML: pdfPreviewHTML,
      openPdfPreview: openPdfPreview,
      closePdfPreview: closePdfPreview,
      render: function (main) {
        main.innerHTML = '<h2 style="margin:4px 0 14px">' + U.esc(cfg.title) + '</h2>' +
          '<section class="card collapsed" data-sec="' + cfg.id + '-data"><div class="card-h" data-sec-toggle="' + cfg.id + '-data"><h3>' + U.icon('table') + ' Data</h3>' +
          '<span class="card-sub">import &middot; cari/fuzzy &middot; filter kolom &middot; sort &middot; ekspor</span>' +
          '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
          '<div class="card-b" id="t-view"></div></section>' +
          // Fase 43: Table Config Ribbon dipindah KE BAWAH section Data (berdekatan dgn tabel/data)
          // — dulu di bawah Graphs, jauh dr tabel. Berlaku semua apps dgn cfg.tableConfig.
          tableConfigHTML() +
          dbSectionHTML() +
          graphsSectionHTML() +
          '<section class="' + secCls(cfg.id + '-fuzzy') + '" id="' + cfg.id + '-fuzzy-card" data-sec="' + cfg.id + '-fuzzy">' +
          '<div class="card-h" data-sec-toggle="' + cfg.id + '-fuzzy"><h3>' + U.icon('target') + ' Fuzzy Mapping Manager</h3>' +
          '<span class="card-sub">peta alias header &rarr; kunci sistem (port -fuzzy.js)</span>' +
          '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
          '<div class="card-b" id="fz-body"></div></section>';
        refresh(renderAll).catch(function (e) {
          U.toast('Gagal memuat data ' + cfg.table + ': ' + e.message, 'err');
        });
        U.wireSections(document);
      }
    };
  }

  window.Parity = {
    FUZZY_DEFAULTS: FUZZY_DEFAULTS,
    SYSTEM_KEYS: SYSTEM_KEYS,
    aliasesOf: aliasesOf,
    resolveKey: resolveKey,
    wildcardMatch: wildcardMatch,
    parseCSV: parseCSV,
    importData: importData,
    exportCSV: exportCSV,
    exportExcel: exportExcel,
    exportJSON: exportJSON,
    exportPDF: exportPDF,
    exportRAW: exportRAW,
    popupHTML: popupHTML,
    showPopup: showPopup,
    makeView: makeView
  };
})();
