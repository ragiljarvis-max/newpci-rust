/* NEWPCI views/parity-sdi.js — ekspor & impor setia acuan (Fase 4).
 * Port perilaku persis modul acuan/js/<app>/<app>-database-export-*.js dan
 * -database-import-excel.js (detailtransaction), dilengkapi dari parity.js:
 *  - onhandmould : CSV (semua nilai dikutip), JSON (indent 4), Excel
 *    SpreadsheetML .xls per-gudang (kolom Item Details + Tag No), PDF
 *    landscape per-gudang (nama ONHANDMOULD_dd_MMM_yyyy.*).
 *  - detailtransaction : Excel SpreadsheetML .xls (nama forensik
 *    PCIDETAILTRANSACTIONDISI_DMP_...), PDF laporan SDI (NO/Item Name/AWAL/
 *    IN/OUT/AKHIR/Note, grup Sub IO, saldo berjalan), RAW fixed-width 132
 *    kolom (SDI_<rentang>.txt, CRLF, \f antar halaman).
 *  - import Excel detailtransaction: port dua-lintasan acuan (header baris 19,
 *    resolusi End Balance bottom-up, agregator transaksi, dedup okuren).
 * Tanpa CDN — memakai vendor lokal (XLSX hanya untuk import; ekspor Excel
 * mengikuti acuan: SpreadsheetML XML murni).
 */
(function () {
  'use strict';

  var MONTHS3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var MONTHS_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad2(n) { return String(n).padStart(2, '0'); }

  // Nama file forensik acuan: PCIONHANDMOULD_DATA_FULL_dd-MMM-yyyy_hh-mm-ss.<ext>
  function onhandForensicName(ext) {
    var d = new Date();
    return 'PCIONHANDMOULD_DATA_FULL_' + pad2(d.getDate()) + '-' + MONTHS3[d.getMonth()] + '-' +
      d.getFullYear() + '_' + pad2(d.getHours()) + '-' + pad2(d.getMinutes()) + '-' + pad2(d.getSeconds()) + '.' + ext;
  }

  // ONHANDMOULD_dd_MMM_yyyy.<ext> (port getFormattedDateFilename acuan)
  function onhandDatedName(ext) {
    var d = new Date();
    return 'ONHANDMOULD_' + pad2(d.getDate()) + '_' + MONTHS_TITLE[d.getMonth()].toUpperCase() + '_' + d.getFullYear() + '.' + ext;
  }

  // PCIDETAILTRANSACTIONDISI_DMP_FULL_DB_[ddMMMyyyy_hhmmss].<ext> (port acuan)
  function detailForensicName(ext) {
    var d = new Date();
    return 'PCIDETAILTRANSACTIONDISI_DMP_FULL_DB_[' + pad2(d.getDate()) + MONTHS3[d.getMonth()] + d.getFullYear() +
      '_' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()) + '].' + ext;
  }

  function fmtDateFile(d) { return pad2(d.getDate()) + '-' + MONTHS3[d.getMonth()] + '-' + d.getFullYear(); }
  function fmtDateFooter(d) { return fmtDateFile(d); }

  function download(data, name, mime) {
    if (typeof Blob === 'undefined' || typeof document === 'undefined') return; // harness Node: data tetap dikembalikan
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ── helper port acuan ──
  // pcidetailtransaction: extractItemDesc menggabung baris dengan spasi
  function itemDescJoin(text) {
    if (!text) return '';
    return String(text).split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; }).join(' ');
  }
  // pcionhandmould: extractItemDesc membuang baris pertama (ItemCode) bila >1 baris
  function itemDescOnhand(text) {
    if (!text) return '';
    var lines = String(text).split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; });
    if (lines.length > 1) lines.shift();
    return lines.join('\n');
  }
  function dimCategory(text) {
    if (!text) return 'OTHER';
    var up = String(text).toUpperCase();
    var type = '';
    var tm = up.match(/(?:^|[^A-Z])(LP|UP)(?:[^A-Z]|$)/);
    if (tm) type = tm[1];
    var dim = '';
    var dm = up.match(/(?:^|[^\d])(\d{2})\s*X\s*(\d{2})(?:[^\d]|$)/);
    if (dm) dim = dm[1] + 'X' + dm[2];
    else {
      var ddm = up.match(/(?:^|[^\d])(\d{2})\.\d{2}\s*X\s*(\d{2})\.\d{2}(?:[^\d]|$)/);
      if (ddm) dim = ddm[1] + 'X' + ddm[2];
    }
    if (!type && !dim) return 'OTHER';
    if (!type) return dim;
    if (!dim) return type;
    return type + ' ' + dim;
  }
  function dimWeights(cat) {
    var typeWeight = 2;
    if (cat.indexOf('LP') >= 0) typeWeight = 0;
    else if (cat.indexOf('UP') >= 0) typeWeight = 1;
    var sizeWeight = 0;
    var m = cat.match(/(\d{2})X(\d{2})/);
    if (m) sizeWeight = parseInt(m[1], 10) * 1000 + parseInt(m[2], 10);
    return { typeWeight: typeWeight, sizeWeight: sizeWeight };
  }
  function cmpDim(a, b) {
    var pa = dimWeights(a), pb = dimWeights(b);
    if (pa.typeWeight !== pb.typeWeight) return pa.typeWeight - pb.typeWeight;
    if (pa.sizeWeight !== pb.sizeWeight) return pa.sizeWeight - pb.sizeWeight;
    return a.localeCompare(b);
  }
  function fmtQtyPdf(v) {
    if (v === undefined || v === null || v === '') return '';
    var num = parseFloat(String(v).replace(/,/g, ''));
    if (isNaN(num)) return v;
    if (num !== 0 && Math.abs(num) < 0.001) return num.toString();
    return num.toLocaleString('en-US', { maximumFractionDigits: 6 });
  }
  function parentLocator(loc) {
    if (!loc || loc === '-') return 'UNKNOWN';
    loc = String(loc).trim();
    var m = loc.match(/^([A-Za-z0-9]+\.[A-Za-z]+)/);
    if (m) return m[1].toUpperCase();
    m = loc.match(/^[A-Za-z]+/);
    if (m) return m[0].toUpperCase();
    return loc;
  }
  function getProp(obj, keys) {
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  }
  function tagsOf(v) {
    if (!v) return [];
    return Array.isArray(v) ? v : String(v).split(/\s+/).filter(function (t) { return t.trim(); });
  }
  function xmlEsc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function headerTimestamp() {
    var d = new Date();
    return pad2(d.getDate()) + '-' + pad2(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  // ── SpreadsheetML (port buildXmlWorkbook acuan; semua sel String) ──
  function spreadsheetML(sheets) {
    var xml = '<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n';
    xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n' +
      ' xmlns:o="urn:schemas-microsoft-com:office:office"\n' +
      ' xmlns:x="urn:schemas-microsoft-com:office:excel"\n' +
      ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"\n' +
      ' xmlns:html="http://www.w3.org/TR/REC-html40">\n';
    xml += '<Styles>' +
      '<Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Top" ss:WrapText="1"/></Style>' +
      '<Style ss:ID="Header"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>' +
      '<Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/></Borders>' +
      '<Font ss:FontName="Courier New" ss:Size="8" ss:Bold="1"/><Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="DataCell"><Alignment ss:Vertical="Top" ss:WrapText="1"/>' +
      '<Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/></Borders>' +
      '<Font ss:FontName="Courier New" ss:Size="8"/><Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="Divider"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>' +
      '<Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>' +
      '<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/></Borders>' +
      '<Font ss:FontName="Courier New" ss:Size="8" ss:Bold="1"/><Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/></Style>' +
      '</Styles>\n';
    sheets.forEach(function (sh) {
      var safeName = String(sh.name || '').replace(/[:\\/?*[\]]/g, '').substring(0, 31);
      if (!safeName || !safeName.trim()) safeName = 'Unknown';
      xml += '<Worksheet ss:Name="' + xmlEsc(safeName) + '">\n<Table>\n';
      (sh.colWidths || []).forEach(function (w, i) {
        xml += '<Column ss:Index="' + (i + 1) + '" ss:Width="' + w + '" ss:AutoFitWidth="0"/>\n';
      });
      if (sh.headers && sh.headers.length) {
        // port headerRowXml acuan (Style Header)
        xml += '<Row ss:Height="20">' + sh.headers.map(function (h) {
          return '<Cell ss:StyleID="Header"><Data ss:Type="String">' + xmlEsc(h).replace(/\n/g, '&#10;') + '</Data></Cell>';
        }).join('') + '</Row>\n';
      }
      (sh.rows || []).forEach(function (r) {
        if (r.divider) {
          xml += '<Row ss:Height="16"><Cell ss:StyleID="Divider" ss:MergeAcross="' + (sh.headers.length - 1) +
            '"><Data ss:Type="String">' + xmlEsc(r.content).replace(/\n/g, '&#10;') + '</Data></Cell></Row>\n';
          return;
        }
        xml += '<Row ss:AutoFitHeight="1" ss:Height="24">\n';
        (r.cells || []).forEach(function (c) {
          xml += '<Cell ss:StyleID="DataCell"><Data ss:Type="String">' + xmlEsc(c == null ? '' : c).replace(/\n/g, '&#10;') + '</Data></Cell>\n';
        });
        xml += '</Row>\n';
      });
      xml += '</Table>\n<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">\n' +
        '    <FreezePanes/>\n    <FrozenNoSplit/>\n' +
        '    <SplitHorizontal>1</SplitHorizontal>\n    <TopRowBottomPane>1</TopRowBottomPane>\n' +
        '    <ActivePane>2</ActivePane>\n</WorksheetOptions>\n</Worksheet>\n';
    });
    xml += '</Workbook>';
    return xml;
  }

  // ══════════════════ PCIONHANDMOULD — EKSPOR ══════════════════
  // Kolom terpelihara acuan (columnsToRemove): hanya ITEM DETAILS + TAG NO.
  // Baris dikelompokkan per gudang (Subinventory||Sub), diurut Locator >
  // Kategori Dimensi > Deskripsi; pemisah "| <wh> | <dim> |" antar grup dimensi.
  function onhandGroupRows(rows, opts) {
    opts = opts || {};
    var whKey = function (r) { return String(getProp(r, ['Subinventory', 'Sub']) || 'ALL DATA').toString().trim(); };
    var itemRaw = function (r) { return (r.ItemCode || '') + '\n' + (r.ItemDesc || ''); };
    // Fase 46: FILTER Lokasi (Warehouse/Subinventory) + Ukuran (Dimension) — port acuan chip
    // Warehouses/Dimensions. Hanya baris dgn Subinventory & dimCategory yang DICENTANG yang
    // diekspor. Array kosong/undefined = semua (tanpa filter).
    var selWh = opts.selectedWarehouses, selDim = opts.selectedDimensions;
    var whOn = function (w) { return !selWh || !selWh.length || selWh.indexOf(w) !== -1; };
    var dimOn = function (d) { return !selDim || !selDim.length || selDim.indexOf(d) !== -1; };
    rows = (rows || []).filter(function (r) {
      var w = String(getProp(r, ['Subinventory', 'Sub']) || '').trim() || 'UNKNOWN';
      if (!whOn(w)) return false;
      var d = dimCategory(itemRaw(r)) || 'OTHER';
      return dimOn(d);
    });
    var groups = {};
    rows.forEach(function (r) {
      var wh = whKey(r);
      if (!groups[wh]) groups[wh] = [];
      groups[wh].push(r);
    });
    var sortedWhs = Object.keys(groups).sort();
    var out = {};
    sortedWhs.forEach(function (wh) {
      var data = groups[wh];
      // Fase 45: CONCAT (port acuan concatTags) — gabungkan baris dgn kunci sama (ItemCode|ItemDesc|
      // Locator|Qty) jadi SATU baris, merge No Tag jadi set unik terurut. Export ikut aturan
      // concatenate tag (sama dgn tabel). Bila concat OFF, tiap record = 1 baris.
      if (opts.concat) {
        var mmap = {}, morder = [];
        data.forEach(function (r) {
          var k = [String(r.ItemCode || '').trim(), String(r.ItemDesc || '').trim(),
                   String(r.Locator || '').trim(), String(r.Qty != null ? r.Qty : '0').trim()].join('|');
          if (!mmap[k]) {
            var clone = {}; for (var kk in r) if (r.hasOwnProperty(kk)) clone[kk] = r[kk];
            clone.__tags = {};            // set tag unik
            tagsOf(r.TagNo).forEach(function (t) { clone.__tags[t] = 1; });
            mmap[k] = clone; morder.push(k);
          } else {
            tagsOf(r.TagNo).forEach(function (t) { mmap[k].__tags[t] = 1; });
          }
        });
        data = morder.map(function (k) {
          var r = mmap[k];
          var merged = Object.keys(r.__tags).sort();
          r.TagNo = merged.join(' ');
          delete r.__tags;
          return r;
        });
      }
      data = data.slice().sort(function (a, b) {
        var la = String(a.Locator || 'UNASSIGNED LOCATOR').trim();
        var lb = String(b.Locator || 'UNASSIGNED LOCATOR').trim();
        var lc = la.localeCompare(lb);
        if (lc !== 0) return lc;
        var ca = dimCategory(itemRaw(a)), cb = dimCategory(itemRaw(b));
        if (ca !== cb) return cmpDim(ca, cb);
        return itemDescOnhand(itemRaw(a)).localeCompare(itemDescOnhand(itemRaw(b)));
      });
      var items = [];
      var lastCat = null;
      data.forEach(function (r) {
        var raw = itemRaw(r);
        var cat = dimCategory(raw);
        if (cat !== lastCat) {
          items.push({ divider: true, content: '| ' + wh + ' | ' + cat + ' |' });
          lastCat = cat;
        }
        var tags = tagsOf(r.TagNo);
        // Fase 44: header tag dgn locator (opsi showLocation, port acuan "[ qty •• count ][ locator ]").
        var locVal = '';
        if (opts.showLocation) {
          var rawLoc = String(r.Locator || '').trim();
          if (rawLoc) locVal = ' [ ' + rawLoc.split(/[\n,|]+/).map(function (l) { return l.trim(); }).filter(function (l) { return l; }).join(' | ') + ' ]';
        }
        var head = '[ ' + (r.Qty != null ? String(r.Qty).trim() : '0') + ' \u2022\u2022 ' + tags.length + ' ]' + locVal;
        // Fase 42/44: tagsPerRow dr opts (popup PDF) — fallback localStorage (slider toolbar), default 1.
        var perRow = 1;
        if (opts.tagsPerRow >= 1) perRow = parseInt(opts.tagsPerRow, 10);
        else {
          try {
            var savedPR = parseInt(localStorage.getItem('pci-pcionhandmould-tagsperrow') || '1', 10);
            if (savedPR >= 1) perRow = savedPR;
          } catch (e) {}
        }
        var tagSpacing = opts.tagSpacing >= 1 ? parseInt(opts.tagSpacing, 10) : 1;
        // Fase 46 FIX: formatTags SUDAH memuat headerLine (head) di baris pertama. Dulu cell =
        // head + '\n' + formatTags(head,...) → header "[ qty •• count ][ locator ]" TAMPIL DOBEL.
        // Cukup formatTags(head, ...) saja (1 baris counter & lokasi).
        var cell = formatTags(head, tags, perRow, tagSpacing);
        items.push({ divider: false, cells: [itemDescOnhand(raw), cell.trim()] });
      });
      out[wh] = items;
    });
    return { whs: sortedWhs, groups: out };
  }
  // formatTagsCell acuan: header + tag 'x [_]' chunk tagsPerRow, dipisah tagSpacing baris kosong.
  // Fase 46: tagSpacing boleh 0 (tanpa baris kosong antar tag — lebih rapat, muat banyak tag).
  function formatTags(headerLine, tags, perRow, tagSpacing) {
    if (!tags || !tags.length) return headerLine;
    var sp = parseInt(tagSpacing, 10);
    if (!(sp >= 0)) sp = 1;
    var lb = '\n'.repeat(sp);
    var result = headerLine + (sp > 0 ? lb : '\n');
    var chunk = [];
    for (var i = 0; i < tags.length; i++) {
      chunk.push(tags[i] + ' [_]');
      if (chunk.length === perRow || i === tags.length - 1) { result += chunk.join('   ') + lb; chunk = []; }
    }
    return result.trim();
  }

  // CSV acuan: header = kunci record pertama; SEMUA nilai dikutip; join '\n'
  function onhandCSV(rows) {
    var headers = rows.length ? Object.keys(rows[0]) : [];
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var lines = [headers.join(',')].concat(rows.map(function (r) {
      return headers.map(function (h) { return q(r[h]); }).join(',');
    }));
    var text = lines.join('\n');
    var name = onhandForensicName('csv');
    download(text, name, 'text/csv;charset=utf-8;');
    return { name: name, text: text, rows: rows.length, cols: headers.length };
  }

  // JSON acuan: bare array, indent 4
  function onhandJSON(rows) {
    var text = JSON.stringify(rows, null, 4);
    var name = onhandForensicName('json');
    download(text, name, 'application/json;charset=utf-8;');
    return { name: name, text: text, rows: rows.length };
  }

  // Excel acuan: SpreadsheetML per-gudang, kolom [ITEM DETAILS, TAG NO].
  // Fase 45: terima opts (tagsPerRow, showLocation, concat, fontSize, font, margin) agar ikut
  // aturan concatenate tag + opsi popup — sejajar dgn onhandPDF (port acuan export-excel).
  function onhandExcel(rows, opts) {
    opts = opts || {};
    var g = onhandGroupRows(rows, opts);
    var fontLabel = (opts.font || 'Courier');
    var fontSize = opts.fontSize != null ? opts.fontSize : 8;
    var margin = opts.margin != null ? opts.margin : 40;
    var headers = ['ITEM DETAILS', 'TAG NO | ' + headerTimestamp() + ' | ' + fontLabel + ' ' + fontSize + 'pt | Margin ' + margin + 'pt'];
    var sheets = g.whs.map(function (wh) {
      return { name: wh, headers: headers, colWidths: [250, 550], rows: g.groups[wh] };
    });
    var xml = spreadsheetML(sheets);
    var name = onhandDatedName('xls');
    download(xml, name, 'application/vnd.ms-excel');
    return { name: name, xml: xml, sheets: sheets.length, rows: rows.length };
  }

  // PDF acuan: jsPDF+autotable landscape A4, satu halaman per gudang,
  // kolom [ITEM DETAILS, TAG NO|ts], pemisah dimensi sebagai baris divisi.
  function onhandPDF(rows, opts) {
    opts = opts || {};
    var Ctor = (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : null;
    if (!Ctor) throw new Error('Library vendor jsPDF tidak termuat.');
    // Fase 44: opsi popup — paper, orientasi, margin, fontSize, font, borderStyle, tagsPerRow,
    // showLocation, tagSpacing (port acuan settings onhand PDF). Default setia acuan.
    var paper = opts.paper || 'a4';
    var orient = opts.orientation || 'landscape';
    var margin = opts.margin != null ? parseInt(opts.margin, 10) : 40;
    var fontSize = opts.fontSize != null ? parseInt(opts.fontSize, 10) : 8;
    var fontFamily = opts.font || 'courier';           // helvetica|courier|times
    var borderStyle = opts.borderStyle || 'solid';     // solid|dashed|dashed2|dashed3|dashed4|none
    var basePad = 4;
    var cellPad = opts.verticalSpacing != null ? basePad * (parseInt(opts.verticalSpacing, 10) / 100) : basePad;
    var fontLabel = fontFamily.charAt(0).toUpperCase() + fontFamily.slice(1);
    var g = onhandGroupRows(rows, opts);
    var doc = new Ctor({ orientation: orient, unit: 'pt', format: paper });
    var first = true;
    g.whs.forEach(function (wh) {
      if (!first) doc.addPage();
      first = false;
      var body = [];
      g.groups[wh].forEach(function (r) {
        if (r.divider) body.push([{ content: r.content, colSpan: 2, styles: { fontStyle: 'bold', halign: 'center' } }]);
        else body.push(r.cells);
      });
      var headTs = headerTimestamp();
      doc.autoTable({
        startY: margin,
        head: [['ITEM DETAILS', 'TAG NO | ' + headTs + ' | ' + fontLabel + ' ' + fontSize + 'pt | Margin ' + margin + 'pt']],
        body: body,
        theme: borderStyle === 'none' ? 'plain' : 'grid',
        styles: { fontSize: fontSize, font: fontFamily, cellPadding: cellPad, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: borderStyle === 'none' ? 0 : 0.5 },
        headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', halign: 'center', font: fontFamily, fontSize: fontSize },
        alternateRowStyles: { fillColor: [255, 255, 255] },
        columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 'auto' } },
        margin: { top: margin, right: margin, bottom: margin, left: margin },
        willDrawCell: function (h) {
          if (borderStyle !== 'none' && typeof doc.setLineDash === 'function') {
            if (borderStyle === 'dashed') doc.setLineDash([2, 10], 0);
            else if (borderStyle === 'dashed2') doc.setLineDash([2, 15], 0);
            else if (borderStyle === 'dashed3') doc.setLineDash([2, 25], 0);
            else if (borderStyle === 'dashed4') doc.setLineDash([2, 35], 0);
            else doc.setLineDash([], 0);
          }
        }
      });
    });
    var ab = doc.output('arraybuffer');
    var name = onhandDatedName('pdf');
    download(ab, name, 'application/pdf');
    return { name: name, bytes: ab, pages: g.whs.length, rows: rows.length };
  }

  // ══════════════════ PCIDETAILTRANSACTION — EKSPOR ══════════════════
  // Excel = MIRROR export PDF (arah owner 05:23): satu sumber layout
  // (detailRenderQueue: header NO/Item Name/AWAL/IN/OUT/AKHIR/Note, grup Sub IO,
  // divisi LOK, saldo berjalan, formatQty) — dua serializer: jsPDF (detailPDF)
  // dan SheetJS xlsx (di sini). Excel TIDAK punya layout sendiri.
  function detailExcel(rows) {
    if (typeof XLSX === 'undefined') throw new Error('Library vendor XLSX (SheetJS) tidak termuat.');
    var queue = detailRenderQueue(rows);
    var wb = XLSX.utils.book_new();
    queue.forEach(function (q) {
      var aoa = [q.headers];
      q.body.forEach(function (row) {
        if (row.length === 1 && row[0] && row[0].colSpan) aoa.push([row[0].content]);
        else aoa.push(row.map(function (c) { return c && c.content != null ? c.content : ''; }));
      });
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      // Fase 30: auto-fit lebar kolom (port acuan) — lebar = panjang teks terpanjang per kolom
      var colW = [];
      aoa.forEach(function (row) {
        row.forEach(function (cell, ci) {
          var len = String(cell == null ? '' : cell).length + 2;
          if (!colW[ci] || colW[ci] < len) colW[ci] = len;
        });
      });
      ws['!cols'] = colW.map(function (w) { return { wch: Math.min(Math.max(w || 8, 8), 60) }; });
      var safe = String(q.subIo || 'DEFAULT').replace(/[:\\/?*[\]]/g, '').substring(0, 31) || 'Unknown';
      XLSX.utils.book_append_sheet(wb, ws, safe);
    });
    var ab = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    var name = sdiBase(rows) + '.xlsx'; // nama mengikuti PDF (SDI_<rentang>)
    download(ab, name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return { name: name, bytes: ab, sheets: queue.length, rows: rows.length, mirror: 'pdf' };
  }

  // Rentang tanggal SDI (port extractDateRangeAndTotals): kolom tanggal,
  // fallback pola nomor dokumen yymmdd.
  function sdiRange(rows) {
    var minD = null, maxD = null;
    rows.forEach(function (r) {
      var dObj = null;
      var dv = String(getProp(r, ['TransactionDate', 'Transaction Date', 'Date']) || '').trim();
      if (dv) {
        var d = new Date(dv);
        if (!isNaN(d.getTime())) dObj = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      }
      if (!dObj) {
        var tn = String(getProp(r, ['TransactionNumber', 'Transaction Number', 'DocumentNo', 'Document No', 'Document No.']) || '');
        var m = tn.match(/(?:^|-)(\d{2})(\d{2})(\d{2})(?:-|$)/);
        if (m) {
          var y = parseInt(m[1], 10) + 2000, mo = parseInt(m[2], 10) - 1, dd = parseInt(m[3], 10);
          if (y >= 2000 && y <= 2100 && mo >= 0 && mo <= 11 && dd >= 1 && dd <= 31) dObj = new Date(y, mo, dd);
        }
      }
      if (dObj) {
        if (!minD || dObj < minD) minD = dObj;
        if (!maxD || dObj > maxD) maxD = dObj;
      }
    });
    return { min: minD, max: maxD };
  }
  function sdiBase(rows) {
    var r = sdiRange(rows);
    if (r.min && r.max) {
      var fMin = fmtDateFile(r.min), fMax = fmtDateFile(r.max);
      return fMin === fMax ? 'SDI_' + fMin : 'SDI_' + fMin + '_' + fMax;
    }
    return 'SDI_FULL';
  }
  function sdiFooterText(rows) {
    var r = sdiRange(rows);
    if (r.min && r.max) {
      var fMin = fmtDateFooter(r.min), fMax = fmtDateFooter(r.max);
      return fMin === fMax ? 'SDI Tgl: ' + fMin : 'SDI Tgl: ' + fMin + ' - ' + fMax;
    }
    return '';
  }

  // Render queue SDI (port buildRenderQueue acuan): grup per Sub IO, urut
  // tanggal asc → qty-in dulu → no transaksi desc; divisi LOK; saldo berjalan.
  function detailRenderQueue(rows) {
    var subIoOf = function (r) { return String(getProp(r, ['SubIo', 'Sub IO', 'TransactionType', 'Transaction Type', 'Type', 'Subinventory', 'Warehouse']) || 'DEFAULT').trim() || 'DEFAULT'; };
    var groups = {};
    rows.forEach(function (r) {
      var s = subIoOf(r);
      if (!groups[s]) groups[s] = [];
      groups[s].push(r);
    });
    var queue = [];
    Object.keys(groups).sort().forEach(function (subIo) {
      var data = groups[subIo].slice().sort(function (a, b) {
        var da = String(getProp(a, ['TransactionDate', 'Transaction Date', 'Date']) || '').trim();
        var dbb = String(getProp(b, ['TransactionDate', 'Transaction Date', 'Date']) || '').trim();
        if (da !== dbb) return da > dbb ? 1 : -1;
        var qa = parseFloat(String(getProp(a, ['QtyReceived', 'Qty Received', 'Qty', 'Quantity'])).replace(/,/g, '')) || 0;
        var qb = parseFloat(String(getProp(b, ['QtyReceived', 'Qty Received', 'Qty', 'Quantity'])).replace(/,/g, '')) || 0;
        if (qa > 0 && qb <= 0) return -1;
        if (qa <= 0 && qb > 0) return 1;
        var ta = String(getProp(a, ['TransactionNumber', 'Transaction Number', 'DocumentNo']) || '').trim();
        var tb = String(getProp(b, ['TransactionNumber', 'Transaction Number', 'DocumentNo']) || '').trim();
        if (ta !== tb) return ta > tb ? -1 : 1;
        return 0;
      });
      var body = [];
      var prevItem = '', prevLoc = '', prevLocDivider = '', runBal = 0;
      data.forEach(function (r, i) {
        var itemRaw = String(getProp(r, ['ItemName', 'Item Name', 'ItemDesc', 'Description']) || '');
        var item = itemDescJoin(itemRaw);
        var loc = String(getProp(r, ['Location', 'Warehouse', 'Subinventory']) || '').trim();
        var uom = String(getProp(r, ['Uom', 'UOM', 'UoM', 'Unit']) || '').trim();
        var nxt = data[i + 1];
        var nItem = nxt ? itemDescJoin(String(getProp(nxt, ['ItemName', 'Item Name', 'ItemDesc', 'Description']) || '')) : '';
        var nLoc = nxt ? String(getProp(nxt, ['Location', 'Warehouse', 'Subinventory']) || '').trim() : '';
        var firstOfItem = item !== prevItem || loc !== prevLoc;
        var lastOfItem = item !== nItem || loc !== nLoc;
        if (loc !== prevLocDivider) {
          body.push([{ content: '-----> LOK: ' + parentLocator(loc) + ' | ' + loc + ' <-----', colSpan: 7 }]);
          prevLocDivider = loc;
        }
        if (firstOfItem) {
          var beg = String(getProp(r, ['BegBalance', 'Beg. Balance', 'BegBalance', 'Balance']) || '0').replace(/,/g, '').trim();
          runBal = parseFloat(beg) || 0;
        }
        var qin = parseFloat(String(getProp(r, ['QtyReceived', 'Qty Received', 'Qty', 'Quantity']) || '').replace(/,/g, '')) || 0;
        var qout = parseFloat(String(getProp(r, ['QtyIssuing', 'Qty Issuing']) || '').replace(/,/g, '')) || 0;
        runBal = Math.round((runBal + qin - qout) * 10000) / 10000;
        body.push([
          { content: firstOfItem ? item : '' },
          { content: String(getProp(r, ['TransactionNumber', 'Transaction Number', 'DocumentNo']) || ''), align: 'center' },
          { content: firstOfItem ? fmtQtyPdf(getProp(r, ['BegBalance', 'Beg. Balance', 'Balance'])) : '', align: 'right' },
          { content: qin ? fmtQtyPdf(qin) : '', align: 'right' },
          { content: qout ? fmtQtyPdf(qout) : '', align: 'right' },
          // Fase 38: UOM di BARIS KE-2 sel Akhir (wrap text) — tak lagi inline setelah angka.
          { content: lastOfItem ? (fmtQtyPdf(runBal) + (uom ? '\n' + uom : '')) : '', align: 'right' },
          { content: firstOfItem ? String(getProp(r, ['VendorReference', 'Vendor / Reference']) || '').trim() : '' }
        ]);
        prevItem = item; prevLoc = loc;
      });
      // Fase 30: urutan kolom sesuai acuan — Item Name, No, Awal, In, Out, Akhir, Note
      queue.push({ subIo: subIo, headers: ['Item Name', 'No', 'Awal', 'In', 'Out', 'Akhir', 'Note'], body: body });
    });
    return queue;
  }

  // PDF acuan: satu tabel autotable per grup Sub IO (halaman baru per grup).
  function detailPDF(rows, opts) {
    var o = opts || {};
    var Ctor = (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : null;
    if (!Ctor) throw new Error('Library vendor jsPDF tidak termuat.');
    // Fase 17: filter item include/exclude + wildcard nama item (port tab wildcards acuan)
    var work = rows;
    // Fase 20: pencocok wildcard (port matchesWildcard acuan): pecah pola pada '*',
    // semua fragmen non-kosong harus muncul berurutan dalam teks. Kosong = cocok semua.
    function wcMatch(text, pattern) {
      var t = String(text || '').toLowerCase();
      var frags = String(pattern || '').toLowerCase().split('*').map(function (f) { return f.trim(); }).filter(function (f) { return f; });
      if (!frags.length) return true;
      var pos = 0;
      return frags.every(function (f) { var i = t.indexOf(f, pos); if (i < 0) return false; pos = i + f.length; return true; });
    }
    if (o.includeItems && o.includeItems.length) {
      work = work.filter(function (r) {
        var it = String(getProp(r, ['ItemCode', 'Item Name', 'ItemName', 'Description']) || '');
        return o.includeItems.some(function (k) { return wcMatch(it, k); });
      });
    }
    if (o.excludeItems && o.excludeItems.length) {
      work = work.filter(function (r) {
        var it = String(getProp(r, ['ItemCode', 'Item Name', 'ItemName', 'Description']) || '');
        return !o.excludeItems.some(function (k) { return wcMatch(it, k); });
      });
    }
    // Fase 17c: filter Sub IO & Locator (port tab locators acuan)
    if (o.includeSubIo && o.includeSubIo.length) {
      work = work.filter(function (r) {
        var s = String(getProp(r, ['SubIo', 'Sub IO', 'TransactionType', 'Transaction Type', 'Type', 'Subinventory', 'Warehouse']) || '');
        return o.includeSubIo.some(function (k) { return wcMatch(s, k); });
      });
    }
    if (o.includeLoc && o.includeLoc.length) {
      work = work.filter(function (r) {
        var l = String(getProp(r, ['Location', 'Warehouse', 'Subinventory']) || '');
        return o.includeLoc.some(function (k) { return wcMatch(l, k); });
      });
    }
    // Fase 20: filter Note include/exclude wildcard (port tab wildcards acuan)
    if (o.includeNotes && o.includeNotes.length) {
      work = work.filter(function (r) {
        var nt = String(getProp(r, ['Note', 'Notes', 'Remark', 'Remarks', 'Reference']) || '');
        return o.includeNotes.some(function (k) { return wcMatch(nt, k); });
      });
    }
    if (o.excludeNotes && o.excludeNotes.length) {
      work = work.filter(function (r) {
        var nt = String(getProp(r, ['Note', 'Notes', 'Remark', 'Remarks', 'Reference']) || '');
        return !o.excludeNotes.some(function (k) { return wcMatch(nt, k); });
      });
    }
    var queue = detailRenderQueue(work);
    var paper = (o.paper === 'a4' || o.paper === 'legal') ? o.paper : 'letter';
    var doc = new Ctor({ orientation: (o.orientation === 'portrait') ? 'portrait' : 'landscape', unit: 'pt', format: paper });
    // Fase 17: margin preset + font size (port tab margin acuan)
    var MARG = { narrow: { top: 28, right: 20, bottom: 28, left: 20 }, normal: { top: 40, right: 30, bottom: 40, left: 30 }, wide: { top: 54, right: 44, bottom: 54, left: 44 } };
    var mg = MARG[o.margin] || MARG.normal;
    var fSize = parseInt(o.fontSize, 10) || 8;
    // Fase 21: jenis font (port tab margin acuan) — font bawaan jsPDF
    var fType = (o.fontType === 'courier' || o.fontType === 'times') ? o.fontType : 'helvetica';
    // Fase 17b: rentang tanggal laporan (port tab paper acuan): auto / manual / freetext
    // memengaruhi teks header SDI (kolom TAG NO).
    var hdrTs = headerTimestamp();
    if (o.dateMode === 'manual' && (o.dateStart || o.dateEnd)) hdrTs = (o.dateStart || '') + (o.dateEnd ? ' - ' + o.dateEnd : '');
    else if (o.dateMode === 'freetext' && o.dateFreetext) hdrTs = o.dateFreetext;
    // Fase 17: gaya border (port tab paper acuan): solid / dashed / dashed2 / none
    var bd = o.border || 'solid';
    var lineW = bd === 'none' ? 0 : 0.5;
    var bStyles = {};
    if (bd === 'dashed') bStyles.lineStyle = 'dashed';
    else if (bd === 'dashed2') bStyles.lineStyle = 'dotted';
    var first = true;
    var pageTracking = [];
    queue.forEach(function (q) {
      // Fase 39: catat startPage SETELAH addPage. Sebelumnya dicatat sebelum addPage, sehingga
      // grup ke-2+ mencatat startPage = halaman grup sebelumnya → pageTracking overlap →
      // indikator "Hal x dari y" + label Sub-IO tergambar DOBEL bertumpuk di halaman sama.
      if (!first) doc.addPage();
      var startPage = doc.internal.getNumberOfPages();
      var isPageOne = first;
      first = false;
      // Fase 30: JUDUL header dihapus (port acuan titleText=''); tabel mulai di margin atas.
      var startY = mg.top;
      // Fase 38: bila ada label Sub-IO (digambar di atas tabel), sisihkan ruang agar tak
      // menabrak header tabel (label butuh ~14pt). 
      var hasSubIoLabel = !!(q.subIo && q.subIo !== 'DEFAULT');
      if (hasSubIoLabel) startY += 14;
      if (isPageOne && o.sigEnable && o.sigWorkers && o.sigWorkers.length) {
        // Fase 18: kotak tanda tangan di ATAS halaman pertama, selalu dashed (format acuan).
        startY = drawSigBox(doc, o.sigWorkers, mg, fSize, startY, fType) + 15;
      }
      var body = q.body.map(function (row) {
        if (row.length === 1 && row[0] && row[0].colSpan) return [{ content: row[0].content, colSpan: 7, styles: { fontStyle: 'bold', halign: 'center' } }];
        return row.map(function (c) { return c.content; });
      });
      // Fase 35: lebar kolom mengisi PENUH area cetak (bukan cellWidth tetap) agar tak ada
      // ruang kosong di kanan Note. Kolom angka fixed, Item Name + Note membagi sisa.
      var availW = doc.internal.pageSize.getWidth() - mg.left - mg.right;
      // Fase 38: No dilebarkan agar muat 2 baris (wrap text); Item Name dikurangi sedikit.
      var fixedW = [0, 62, 52, 44, 44, 58];  // No, Awal, In, Out, Akhir (Item Name + Note = sisa)
      var sumFixed = fixedW.slice(1).reduce(function (a, b) { return a + b; }, 0);
      var flex = availW - sumFixed;
      var wItem = Math.round(flex * 0.34);   // Item Name 34% dari sisa (dikurangi utk No)
      var wNote = flex - wItem;               // Note menghabiskan sisa
      doc.autoTable({
        startY: startY,
        head: [q.headers],
        body: body,
        theme: bd === 'none' ? 'plain' : 'grid',
        styles: Object.assign({ font: fType, fontSize: fSize, cellPadding: 3, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: lineW }, bStyles),
        headStyles: { font: fType, fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', halign: 'center', lineWidth: lineW },
        columnStyles: { 0: { cellWidth: wItem }, 1: { halign: 'center', cellWidth: fixedW[1] }, 2: { halign: 'right', cellWidth: fixedW[2] }, 3: { halign: 'right', cellWidth: fixedW[3] }, 4: { halign: 'right', cellWidth: fixedW[4] }, 5: { halign: 'right', cellWidth: fixedW[5] }, 6: { cellWidth: wNote } },
        margin: mg,
        willDrawCell: function () {
          if (bd === 'dashed') doc.setLineDash([4, 4], 0);
          else if (bd === 'dashed2') doc.setLineDash([4, 25], 0);
          else doc.setLineDash([]);
        }
      });
      // Fase 30: pageTracking per grup Sub IO (port acuan) — utk label sub-io + nomor halaman.
      pageTracking.push({ subIo: q.subIo, start: startPage, end: doc.internal.getNumberOfPages() });
    });
    // Fase 30: label nama Sub IO di atas tiap halaman grup + footer "Hal x dari y" (port acuan)
    pageTracking.forEach(function (track) {
      var total = track.end - track.start + 1;
      for (var j = track.start; j <= track.end; j++) {
        doc.setPage(j);
        var pageNum = j - track.start + 1;
        var pw2 = doc.internal.pageSize.getWidth();
        if (pageNum === 1 || pageNum === total) {
          if (track.subIo && track.subIo !== 'DEFAULT') {
            doc.setFont(fType, 'bold'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
            doc.text(String(track.subIo), mg.left, mg.top - 3);
          }
        }
        doc.setFont(fType, 'italic'); doc.setFontSize(9); doc.setTextColor(0, 0, 0);
        doc.text('Hal ' + pageNum + ' dari ' + total, pw2 - mg.right, doc.internal.pageSize.getHeight() - mg.bottom + 12, { align: 'right' });
      }
    });
    var ab = doc.output('arraybuffer');
    var name = sdiBase(work) + '.pdf';
    download(ab, name, 'application/pdf');
    return { name: name, bytes: ab, groups: queue.length, rows: work.length };
  }

  // Fase 18: kotak tanda tangan pekerja — port acuan: autoTable head NAMA / PARAF & TGL,
  // 2 nama per baris, SELALU dashed border [4,25], digambar di ATAS halaman pertama.
  // Mengembalikan posisi Y akhir agar tabel utama mulai setelahnya.
  function drawSigBox(doc, workers, mg, fSize, startY, fType) {
    var names = workers.slice(0, 12).map(function (s) { return String(s).trim(); }).filter(Boolean);
    if (!names.length) return startY;
    var sigBody = [];
    for (var i = 0; i < names.length; i += 2) {
      var n1 = (names[i] || '').toUpperCase();
      var n2 = (names[i + 1] || '').toUpperCase();
      sigBody.push([n1, '', n2, '']);
    }
    if (!sigBody.length) return startY;
    doc.autoTable({
      head: [['NAMA', 'PARAF & TGL', 'NAMA', 'PARAF & TGL']],
      body: sigBody,
      startY: startY,
      margin: { top: mg.top, right: mg.right, bottom: mg.bottom, left: mg.left },
      theme: 'grid',
      styles: {
        font: fType || 'helvetica',
        fontSize: fSize, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.5,
        halign: 'center', valign: 'middle', minCellHeight: 25
      },
      headStyles: { font: fType || 'helvetica', fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: 0.5 },
      willDrawCell: function () { doc.setLineDash([4, 25], 0); }  // selalu dashed
    });
    doc.setLineDash([]);
    return doc.lastAutoTable.finalY;
  }

  // ── RAW fixed-width 132 kolom (port renderQueueToRawText acuan) ──
  var RAW_COLS = 132, RAW_LINES_PER_PAGE = 66, RAW_HDR_LINES = 5, RAW_FTR_LINES = 1;
  function rawWidths(headers) {
    var map = { 'NO': 16, 'Item Name': 34, 'AWAL': 13, 'IN': 12, 'OUT': 12, 'AKHIR': 15, 'Note': 30 };
    var widths = headers.map(function (h) { return map[h] || 14; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0);
    if (total !== RAW_COLS) {
      var scale = RAW_COLS / total;
      widths = widths.map(function (w) { return Math.max(4, Math.floor(w * scale)); });
      var drift = RAW_COLS - widths.reduce(function (a, b) { return a + b; }, 0);
      if (drift !== 0) {
        var idx = 0, maxW = -1;
        headers.forEach(function (h, i) { if (widths[i] > maxW) { maxW = widths[i]; idx = i; } });
        widths[idx] += drift;
      }
    }
    return widths;
  }
  function padRight(s, w) { s = s == null ? '' : String(s); return s.length >= w ? s.slice(0, w) : s + ' '.repeat(w - s.length); }
  function padLeft(s, w) { s = s == null ? '' : String(s); return s.length >= w ? s.slice(0, w) : ' '.repeat(w - s.length) + s; }
  function centerText(s, len) {
    s = s == null ? '' : String(s);
    if (s.length >= len) return s.slice(0, len);
    var total = len - s.length, left = Math.floor(total / 2);
    return ' '.repeat(left) + s + ' '.repeat(total - left);
  }
  function fitCols(cells, widths) {
    return cells.map(function (c, i) {
      var t = c == null ? '' : String(c);
      if (c && c.text != null) t = String(c.text);
      var align = c && c.align ? c.align : 'left';
      if (align === 'right') return padLeft(t, widths[i]);
      if (align === 'center') return centerText(t, widths[i]);
      return padRight(t, widths[i]);
    }).join('');
  }
  function detailRAW(rows, opts) {
    opts = opts || {};
    // Fase 39b: helper wildcard lokal (wcMatch tak terlihat dari scope detailPDF).
    var wcMatch = function (text, pattern) {
      var t = String(text || '').toLowerCase();
      var frags = String(pattern || '').toLowerCase().split('*').map(function (f) { return f.trim(); }).filter(function (f) { return f; });
      if (!frags.length) return true;
      var pos = 0;
      return frags.every(function (f) { var i = t.indexOf(f, pos); if (i < 0) return false; pos = i + f.length; return true; });
    };
    var work = rows;
    // Fase 39: opsi limitRows — untuk TEST PRINT (cetak sedikit baris saja agar tak
    // membakar kertas saat uji printer Epson/LX-300). Bila limitRows>0 ambil N baris awal.
    if (opts.limitRows && opts.limitRows > 0) work = rows.slice(0, opts.limitRows);
    // Fase 39b: filter Sub IO & Locator langsung di sini (pola sama dgn detailPDF) — wcMatch,
    // pola * = wildcard. Kosong = semua. Terapkan sebelum build queue per Sub IO.
    if (opts.includeSubIo && opts.includeSubIo.length) {
      work = work.filter(function (r) {
        var s = String(getProp(r, ['SubIo', 'Sub IO', 'TransactionType', 'Transaction Type', 'Type', 'Subinventory', 'Warehouse']) || '');
        return opts.includeSubIo.some(function (k) { return wcMatch(s, k); });
      });
    }
    if (opts.includeLoc && opts.includeLoc.length) {
      work = work.filter(function (r) {
        var l = String(getProp(r, ['Location', 'Warehouse', 'Subinventory']) || '');
        return opts.includeLoc.some(function (k) { return wcMatch(l, k); });
      });
    }
    var queue = detailRenderQueue(work);
    var sdiFoot = sdiFooterText(work);
    var bodyCapacity = RAW_LINES_PER_PAGE - RAW_HDR_LINES - RAW_FTR_LINES;
    var groups = queue.map(function (q) {
      var widths = rawWidths(q.headers);
      var colHead = fitCols(q.headers.map(function (h) { return { text: h.toUpperCase(), align: 'center' }; }), widths);
      var body = [];
      q.body.forEach(function (row) {
        if (row.length === 1 && row[0] && row[0].colSpan) { body.push(centerText(row[0].content, RAW_COLS)); return; }
        var splitCells = row.map(function (c) { return String(c.content == null ? '' : c.content).split('\n'); });
        var maxLine = Math.max.apply(null, splitCells.map(function (a) { return a.length; }));
        for (var li = 0; li < maxLine; li++) {
          var lineCells = row.map(function (c, ci) { return { text: splitCells[ci][li] || '', align: c.align }; });
          body.push(fitCols(lineCells, widths));
        }
      });
      return { subIo: q.subIo, colHead: colHead, body: body };
    });
    var pages = [];
    groups.forEach(function (g) {
      var pageLines = [];
      var flush = function () { pages.push({ subIo: g.subIo, colHead: g.colHead, lines: pageLines }); pageLines = []; };
      g.body.forEach(function (line) {
        if (pageLines.length >= bodyCapacity) flush();
        pageLines.push(line);
      });
      flush();
    });
    var totalPages = pages.length;
    if (totalPages === 0) {
      var name0 = opts.outName || (sdiBase(work) + '.txt');
      return { name: name0, text: '', rows: 0 };
    }
    var groupPageCounts = {}, groupPageIdx = {};
    pages.forEach(function (p) { groupPageCounts[p.subIo] = (groupPageCounts[p.subIo] || 0) + 1; });
    var half = Math.floor(RAW_COLS / 2);
    var headerTop = padRight('', half) + padLeft('', RAW_COLS - half); // title/company acuan default kosong
    var rendered = pages.map(function (p) {
      groupPageIdx[p.subIo] = (groupPageIdx[p.subIo] || 0) + 1;
      var out = [headerTop, '='.repeat(RAW_COLS), padRight('SUB IO: ' + (p.subIo || 'DEFAULT'), RAW_COLS), p.colHead, '-'.repeat(RAW_COLS)];
      p.lines.forEach(function (l) { out.push(l); });
      var footer = 'Hal ' + groupPageIdx[p.subIo] + ' dari ' + groupPageCounts[p.subIo];
      if (sdiFoot) footer += ' | ' + sdiFoot;
      out.push(centerText(footer, RAW_COLS));
      return out;
    });
    var text = rendered.map(function (p) { return p.join('\r\n'); }).join('\f');
    var name = opts.outName || (sdiBase(work) + '.txt');
    download(text, name, 'text/plain;charset=utf-8');
    return { name: name, text: text, rows: work.length, pages: totalPages };
  }

  // ── Fase 40: CETAK LANGSUNG RAW ke printer (bukan sekadar unduh .txt). ──
  // Membuka dialog print browser (user memilih printer), teks RAW fixed-width dirender
  // monospace dgn MARGIN SEMPIT (mengikuti margin PDF) agar 132 kolom muat & minim space.
  // limitRows utk TEST PRINT langsung (cetak N baris saja tanpa membakar kertas).
  function printRAW(rows, opts) {
    opts = opts || {};
    if (typeof window === 'undefined' || typeof document === 'undefined') return { ok: false };
    var wcMatch = function (text, pattern) {
      var t = String(text || '').toLowerCase();
      var frags = String(pattern || '').toLowerCase().split('*').map(function (f) { return f.trim(); }).filter(function (f) { return f; });
      if (!frags.length) return true;
      var pos = 0;
      return frags.every(function (f) { var i = t.indexOf(f, pos); if (i < 0) return false; pos = i + f.length; return true; });
    };
    var work = rows;
    if (opts.limitRows && opts.limitRows > 0) work = rows.slice(0, opts.limitRows);
    if (opts.includeSubIo && opts.includeSubIo.length) {
      work = work.filter(function (r) {
        var s = String(getProp(r, ['SubIo', 'Sub IO', 'TransactionType', 'Transaction Type', 'Type', 'Subinventory', 'Warehouse']) || '');
        return opts.includeSubIo.some(function (k) { return wcMatch(s, k); });
      });
    }
    if (opts.includeLoc && opts.includeLoc.length) {
      work = work.filter(function (r) {
        var l = String(getProp(r, ['Location', 'Warehouse', 'Subinventory']) || '');
        return opts.includeLoc.some(function (k) { return wcMatch(l, k); });
      });
    }
    // Bangun teks RAW TANPA memicu unduhan: pakai buildRAWText (pure, tak download).
    var text = buildRAWText(work, opts);
    // Render ke iframe tersembunyi lalu window.print() → dialog pilih printer.
    var old = document.getElementById('npci-rawprint');
    if (old) old.parentNode.removeChild(old);
    var fr = document.createElement('iframe');
    fr.id = 'npci-rawprint';
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(fr);
    var d = fr.contentDocument || fr.contentWindow.document;
    // Margin sempit (mirip PDF narrow) + font monospace kecil agar 132 kolom tak terpotong.
    d.open();
    d.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + (opts.outName || 'RAW Print') + '</title>' +
      '<style>@page{size:landscape;margin:6mm 6mm 6mm 6mm}' +
      'html,body{margin:0;padding:0;background:#fff}' +
      'pre{font:9pt/1.18 "Courier New",monospace;white-space:pre;margin:0;padding:0;letter-spacing:0}' +
      '</style></head><body><pre>' +
      text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
      '</pre></body></html>');
    d.close();
    var pages = String(text).split('\f').length;
    fr.contentWindow.focus();
    fr.contentWindow.print();
    return { ok: true, rows: work.length, pages: pages };
  }

  // Fase 40: versi PURE dari detailRAW — kembalikan teks RAW tanpa efek samping unduh.
  // Dipakai printRAW. Identik dgn detailRAW tapi TANPA download().
  function buildRAWText(rows, opts) {
    opts = opts || {};
    var queue = detailRenderQueue(rows);
    var sdiFoot = sdiFooterText(rows);
    var bodyCapacity = RAW_LINES_PER_PAGE - RAW_HDR_LINES - RAW_FTR_LINES;
    var groups = queue.map(function (q) {
      var widths = rawWidths(q.headers);
      var colHead = fitCols(q.headers.map(function (h) { return { text: h.toUpperCase(), align: 'center' }; }), widths);
      var body = [];
      q.body.forEach(function (row) {
        if (row.length === 1 && row[0] && row[0].colSpan) { body.push(centerText(row[0].content, RAW_COLS)); return; }
        var splitCells = row.map(function (c) { return String(c.content == null ? '' : c.content).split('\n'); });
        var maxLine = Math.max.apply(null, splitCells.map(function (a) { return a.length; }));
        for (var li = 0; li < maxLine; li++) {
          var lineCells = row.map(function (c, ci) { return { text: splitCells[ci][li] || '', align: c.align }; });
          body.push(fitCols(lineCells, widths));
        }
      });
      return { subIo: q.subIo, colHead: colHead, body: body };
    });
    var pages = [];
    groups.forEach(function (g) {
      var pageLines = [];
      var flush = function () { pages.push({ subIo: g.subIo, colHead: g.colHead, lines: pageLines }); pageLines = []; };
      g.body.forEach(function (line) {
        if (pageLines.length >= bodyCapacity) flush();
        pageLines.push(line);
      });
      flush();
    });
    var totalPages = pages.length;
    if (totalPages === 0) return '';
    var groupPageCounts = {}, groupPageIdx = {};
    pages.forEach(function (p) { groupPageCounts[p.subIo] = (groupPageCounts[p.subIo] || 0) + 1; });
    var half = Math.floor(RAW_COLS / 2);
    var headerTop = padRight('', half) + padLeft('', RAW_COLS - half);
    var rendered = pages.map(function (p) {
      groupPageIdx[p.subIo] = (groupPageIdx[p.subIo] || 0) + 1;
      var out = [headerTop, '='.repeat(RAW_COLS), padRight('SUB IO: ' + (p.subIo || 'DEFAULT'), RAW_COLS), p.colHead, '-'.repeat(RAW_COLS)];
      p.lines.forEach(function (l) { out.push(l); });
      var footer = 'Hal ' + groupPageIdx[p.subIo] + ' dari ' + groupPageCounts[p.subIo];
      if (sdiFoot) footer += ' | ' + sdiFoot;
      out.push(centerText(footer, RAW_COLS));
      return out;
    });
    return rendered.map(function (p) { return p.join('\r\n'); }).join('\f');
  }

  // ══════════════════ IMPORT EXCEL detailtransaction (dua-lintasan acuan) ══════════════════
  // Port pcidetailtransaction-database-import-excel.js: header baris 19
  // (range 18), resolusi End Balance bottom-up, agregator transaksi
  // dedup okuren terhadap data yang sudah ada di DB.
  // Canonicalisasi kunci lewat Parity.resolveKey agar konsisten dengan tabel.
  function importDetailTxExcel(data, existing, uidPrefix) {
    if (typeof XLSX === 'undefined') throw new Error('Library vendor XLSX (SheetJS) tidak termuat.');
    var wb = XLSX.read(data, { type: 'array' });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var rawData = XLSX.utils.sheet_to_json(ws, { range: 18, defval: '' }); // port acuan: EXPLICIT range 18
    var ALIAS = Parity.FUZZY_DEFAULTS.pcidetailtransaction;
    var SYSKEYS = Parity.SYSTEM_KEYS.pcidetailtransaction;
    var canon = function (k) { return Parity.resolveKey(String(k == null ? '' : k).trim(), ALIAS, SYSKEYS); };

    function getVal(row, keys) {
      for (var i = 0; i < keys.length; i++) {
        var v = row[keys[i]];
        if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
      }
      return undefined;
    }
    // PASS 1: reverse look-ahead End Balance (port acuan)
    var currentEndBal = '';
    for (var i = rawData.length - 1; i >= 0; i--) {
      var row = {};
      Object.keys(rawData[i]).forEach(function (k) { row[String(k).trim()] = rawData[i][k]; });
      var eBal = getVal(row, ['End Balance', 'EndBalance', 'Stock Balance']);
      if (eBal !== undefined) currentEndBal = eBal;
      rawData[i]._resolvedEndBalance = currentEndBal;
      var iName = getVal(row, ['Item Name', 'Item Description', 'ItemDesc', 'Description', 'Item Code', 'ItemCode', 'Item']);
      var bBal = getVal(row, ['Beg. Balance', 'Beg Balance', 'BegBalance', 'Balance']);
      if (iName !== undefined || bBal !== undefined) currentEndBal = '';
    }
    // PASS 2: agregator transaksi (port acuan)
    var parsed = [], activeTx = null;
    var last = { itemCode: '', itemName: '', subIo: '', location: '', lotNumber: '', uom: '', begBalance: '', date: '', number: '' };
    rawData.forEach(function (raw) {
      var row = {};
      Object.keys(raw).forEach(function (k) { row[String(k).trim()] = raw[k]; });
      var bBal = getVal(row, ['Beg. Balance', 'Beg Balance', 'BegBalance', 'Balance']);
      if (bBal === 'Total') return;
      var uomVal = getVal(row, ['Uom', 'UOM', 'UoM', 'Unit']);
      if (uomVal === 'Total') return;
      var iCode = getVal(row, ['Item Code', 'ItemCode', 'Item']);
      if (iCode && String(iCode).toLowerCase().indexOf('total') >= 0) return;

      if (iCode !== undefined) last.itemCode = String(iCode).trim();
      var vName = getVal(row, ['Item Name', 'Item Description', 'ItemDesc', 'Description']);
      if (vName !== undefined) last.itemName = String(vName).trim();
      var vSub = getVal(row, ['Sub Io', 'Transaction Type', 'TransactionType', 'Type']);
      if (vSub !== undefined) last.subIo = String(vSub).trim();
      var vLoc = getVal(row, ['Location', 'Warehouse', 'Subinventory']);
      if (vLoc !== undefined) last.location = String(vLoc).trim();
      var vLot = getVal(row, ['Lot Number', 'LotNumber']);
      if (vLot !== undefined) last.lotNumber = String(vLot).trim();
      if (uomVal !== undefined) last.uom = String(uomVal).trim();
      if (bBal !== undefined) last.begBalance = String(bBal).trim();

      var valDate = getVal(row, ['Transaction Date', 'TransactionDate', 'Date']);
      var valNo = getVal(row, ['Transaction Number', 'DocumentNo', 'Document No', 'Document No.']);
      if (valNo !== undefined || valDate !== undefined) {
        if (valNo !== undefined) last.number = String(valNo).trim();
        if (valDate !== undefined) {
          var parsedDate = valDate;
          if (typeof parsedDate === 'number' || (!isNaN(parsedDate) && String(parsedDate).trim() !== '')) {
            var numDate = Number(parsedDate);
            if (numDate > 20000) { // serial Excel → YYYY-MM-DD (port acuan)
              var dObj = new Date(Math.round((numDate - 25569) * 86400 * 1000));
              parsedDate = dObj.getFullYear() + '-' + pad2(dObj.getMonth() + 1) + '-' + pad2(dObj.getDate());
            }
          }
          last.date = String(parsedDate).trim();
        }
        activeTx = {
          'Item Code': last.itemCode, 'Item Name': last.itemName, 'Sub Io': last.subIo,
          'Location': last.location, 'Lot Number': last.lotNumber, 'Uom': last.uom,
          'Beg. Balance': last.begBalance, 'Transaction Date': last.date, 'Transaction Number': last.number,
          'Gross Qty Received': '', 'Qty Received': '', 'Qty Issuing': '',
          'Vendor / Reference': '', 'Ref OU': '', 'Ref IO': '',
          'End Balance': raw._resolvedEndBalance || ''
        };
        parsed.push(activeTx);
      }
      if (activeTx) {
        var qr = getVal(row, ['Qty Received', 'QtyReceived', 'Qty', 'Quantity']);
        if (qr !== undefined && String(qr).trim() !== '') activeTx['Qty Received'] = String(qr).trim();
        var gq = getVal(row, ['Gross Qty Received', 'GrossQtyReceived']);
        if (gq !== undefined && String(gq).trim() !== '') activeTx['Gross Qty Received'] = String(gq).trim();
        var qi = getVal(row, ['Qty Issuing', 'QtyIssuing']);
        if (qi !== undefined && String(qi).trim() !== '') activeTx['Qty Issuing'] = String(qi).trim();
        var vr = getVal(row, ['Vendor / Reference', 'VendorReference']);
        if (vr !== undefined) {
          var trimmed = String(vr).trim();
          if (trimmed.replace(/[^a-zA-Z0-9]/g, '') !== '') activeTx['Vendor / Reference'] = trimmed; // buang penanda '()'
        }
        var ro = getVal(row, ['Ref OU', 'RefOU']);
        if (ro !== undefined && String(ro).trim() !== '') activeTx['Ref OU'] = String(ro).trim();
        var ri = getVal(row, ['Ref IO', 'RefIO']);
        if (ri !== undefined && String(ri).trim() !== '') activeTx['Ref IO'] = String(ri).trim();
        if (raw._resolvedEndBalance) activeTx['End Balance'] = raw._resolvedEndBalance;
      }
    });
    // dedup okuren terhadap data yang sudah ada (port acuan: signature + occurrence index)
    var dbOcc = {};
    (existing || []).forEach(function (m) {
      var sig = [m.TransactionNumber, m.ItemName, m.VendorReference, m.QtyIssuing, m.QtyReceived, m.Location].join('|');
      dbOcc[sig] = (dbOcc[sig] || 0) + 1;
      m._dbOccurrenceIndex = dbOcc[sig];
    });
    var exOcc = {}, toSync = [], added = 0, updated = 0, skipped = 0;
    parsed.forEach(function (it) {
      if (!it['Transaction Date']) { skipped++; return; } // baris hantu tanpa tanggal
      var rec = {};
      Object.keys(it).forEach(function (k) { rec[canon(k)] = it[k]; });
      rec.uid = uidPrefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      var sig = [rec.TransactionNumber, rec.ItemName, rec.VendorReference, rec.QtyIssuing, rec.QtyReceived, rec.Location].join('|');
      exOcc[sig] = (exOcc[sig] || 0) + 1;
      var occ = exOcc[sig];
      var idx = -1;
      for (var j = 0; j < (existing || []).length; j++) {
        var m = existing[j];
        if (m.TransactionNumber && m.TransactionNumber === rec.TransactionNumber &&
            m.ItemName === rec.ItemName && m.VendorReference === rec.VendorReference &&
            m.QtyIssuing === rec.QtyIssuing && m.QtyReceived === rec.QtyReceived &&
            m.Location === rec.Location && m._dbOccurrenceIndex === occ) { idx = j; break; }
      }
      if (idx > -1) {
        rec.uid = existing[idx].uid; // timpa record lama (uid dipertahankan)
        toSync.push(rec); updated++;
      } else { toSync.push(rec); added++; }
    });
    (existing || []).forEach(function (m) { delete m._dbOccurrenceIndex; });
    return {
      records: toSync,
      report: { kind: 'excel', readRows: parsed.length, mappedRows: toSync.length, added: added, updated: updated, skippedRows: skipped }
    };
  }

  // Fase 46: daftar filter utk popup export onhand — port acuan (chip Warehouses + Dimensions).
  // whs = Subinventory unik terurut; dims = dimCategory unik terurut (ukuran LP/UP dll).
  function onhandFilterLists(rows) {
    var whMap = {}, dimMap = {};
    (rows || []).forEach(function (r) {
      var wh = String(getProp(r, ['Subinventory', 'Sub']) || '').trim();
      if (!wh) wh = 'UNKNOWN';
      whMap[wh] = 1;
      // itemRaw lokal di onhandGroupRows — di sini bangun inline (jangan pakai itemRaw → ReferenceError)
      var raw = (r.ItemCode || '') + '\n' + (r.ItemDesc || '');
      var d = dimCategory(raw) || 'OTHER';
      dimMap[d] = 1;
    });
    var toArr = function (m) { return Object.keys(m).sort(function (a, b) { return a.localeCompare(b); }); };
    return { whs: toArr(whMap), dims: toArr(dimMap) };
  }

  window.ParitySDI = {
    onhandCSV: onhandCSV,
    onhandJSON: onhandJSON,
    onhandExcel: onhandExcel,
    onhandPDF: onhandPDF,
    onhandFilterLists: onhandFilterLists,
    detailExcel: detailExcel,
    detailPDF: detailPDF,
    detailRAW: detailRAW,
    printRAW: printRAW,
    buildRAWText: buildRAWText,
    importDetailTxExcel: importDetailTxExcel,
    helpers: {
      itemDescOnhand: itemDescOnhand, itemDescJoin: itemDescJoin, dimCategory: dimCategory,
      parentLocator: parentLocator, getProp: getProp, tagsOf: tagsOf, fmtQtyPdf: fmtQtyPdf
    }
  };
})();