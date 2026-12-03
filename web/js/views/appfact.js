/* NEWPCI views/appfact.js — pabrik view app tabel-generik (Fase 2–4).
 * Satu pola untuk app berkeluarga tabel <app>{, master, temp, trash, fuzzy}.
 * Dua mode:
 *  - transaksional (fields: [...]) : form input + tabel — Fase 2 & 4
 *    (pcisj, pcibonasset, pcibonmanual; Fase 4: pcirekondisidmp,
 *    pcimaterialtransactionsp/mould, pcinotag, pciinterorg, pciadjsp,
 *    pciadjmould, pcishift, pciba, pcimouldretak).
 *  - read-mostly (fields: null)    : tabel/cari/paginasi/ekspor CSV tanpa form —
 *    Fase 3 (pciviewreceiving, pciviewissuing, pcionhandsp, pcionhandmould,
 *    pcidetailtransaction, pcidetailtransactionmould, pcidetailtransactionperitem).
 * Fase 4: sorting kolom (klik header, asc/desc, default dari sortConfig acuan);
 * field bertipe 'area' (textarea, dipakai pciba).
 * Fase 5: filter per kolom (wildcard *) + import/export CSV/JSON/Excel via
 * AppIO (semantik modul database acuan) untuk app transaksional yang cfg.io-nya
 * disetel di view-nya.
 * Semua data via API generik server (/api/v1/t/<table>) — BUKAN IndexedDB.
 * Field & kolom per app dideklaratif, mengikuti acuan/js/<app>/<app>-forms.js +
 * -table-config.js + kunci kanonik di -fuzzy.js + data impor nyata.
 * Tabel besar TIDAK pernah dirender sekaligus: paginasi sisi klien
 * (default 200 baris/halaman + lompat halaman); cari tetap lokal (semua kolom).
 */
(function () {
  'use strict';

  var FAMILIES = [
    { suf: '',        label: 'Utama'  },
    { suf: 'master',  label: 'Master' },
    { suf: 'temp',    label: 'Temp'   },
    { suf: 'trash',   label: 'Trash'  },
    { suf: 'fuzzy',   label: 'Fuzzy'  }
  ];

  Views.makeApp = function (cfg) {
    var TABLE = cfg.table; // tabel utama — form (bila ada) selalu menulis ke sini (semantik acuan)
    var state = { family: '', data: {}, counts: {}, q: '', editUID: null, page: 1,
                  _fkey: null, _frows: [],
                  // sorting kolom (Fase 4): default dari cfg.sort (sortConfig acuan)
                  sort: cfg.sort ? { key: cfg.sort.key, dir: cfg.sort.dir === 'desc' ? 'desc' : 'asc' } : null,
                  // Fase 5: filter per kolom (wildcard * didukung) + rentang tanggal ekspor
                  colF: {}, ioStart: '', ioEnd: '' };
    var READONLY = !cfg.fields || cfg.fields.length === 0; // mode tabel-saja (Fase 3)
    var PAGESIZE = cfg.pageSize || 200;                    // baris per halaman
    var view = null; // diisi saat return — slot lastExport untuk uji/harness

    function tableOf(suf) { return cfg.table + suf; }

    function rowsOf(suf) { return state.data[suf] || []; }

    // muat semua keluarga tabel app ini (utama/master/temp/trash/fuzzy)
    function refresh(cb) {
      return Promise.all(FAMILIES.map(function (f) { return API.list(tableOf(f.suf)); }))
        .then(function (res) {
          state.data = {}; state.counts = {};
          FAMILIES.forEach(function (f, i) {
            state.data[f.suf] = res[i] || [];
            state.counts[f.suf] = (res[i] || []).length;
          });
          state.page = 1;
          if (cb) cb();
        });
    }

    // ─────────────────────────── FORM ───────────────────────────
    function datalist(id, vals) {
      return '<datalist id="' + id + '">' + (vals || []).map(function (v) {
        return '<option value="' + U.esc(v) + '">';
      }).join('') + '</datalist>';
    }
    // nilai datalist = default master acuan + nilai unik dari record tersimpan
    function uniqVals(f) {
      var set = {};
      (f.options || []).forEach(function (v) { set[v] = 1; });
      rowsOf('').forEach(function (r) { if (r[f.key]) set[r[f.key]] = 1; });
      return Object.keys(set);
    }

    function fieldHTML(f) {
      var id = 'f-' + f.key;
      if (f.type === 'check') {
        return '<label class="fld">' + U.esc(f.label) +
          ' <span class="row" style="text-transform:none;font-weight:500">' +
          '<input type="checkbox" class="checkbox" id="' + id + '" style="margin-top:0"> ' +
          U.esc(f.hint || 'Ya') + '</span></label>';
      }
      var inp;
      if (f.type === 'date') {
        inp = '<input class="input" id="' + id + '" type="date">';
      } else if (f.type === 'number') {
        inp = '<input class="input" id="' + id + '" type="number" min="0" step="any" value="' + (f.def != null ? f.def : 1) + '">';
      } else if (f.type === 'area') {
        inp = '<textarea class="input" id="' + id + '" rows="' + (f.rows || 5) + '" placeholder="' +
          U.esc(f.ph || '') + '" style="resize:vertical;font-family:var(--mono)"></textarea>';
      } else if (f.type === 'list') {
        inp = '<input class="input" id="' + id + '" list="dl-' + f.key + '" placeholder="' + U.esc(f.ph || f.label) + '">' +
          datalist('dl-' + f.key, uniqVals(f));
      } else {
        inp = '<input class="input" id="' + id + '" placeholder="' + U.esc(f.ph || '') + '">';
      }
      return '<label class="fld" data-fld="' + f.key + '">' + U.esc(f.label) + ' ' + inp + '</label>';
    }

    function formHTML() {
      var editing = state.editUID != null;
      return '<div class="grid grid-form">' +
        cfg.fields.map(fieldHTML).join('') +
        '</div>' +
        '<div class="row end" style="margin-top:14px">' +
          (editing ? '<button class="btn ghost" id="f-cancel">' + U.icon('x') + ' Batal Edit</button>' : '') +
          '<button class="btn" id="f-save">' + U.icon('check') + ' ' +
            U.esc(editing ? 'Simpan Perubahan' : (cfg.saveLabel || 'Daftarkan Record')) + '</button>' +
        '</div>';
    }

    function readForm() {
      var rec = {};
      cfg.fields.forEach(function (f) {
        var el = U.$('#f-' + f.key);
        if (!el) return;
        if (f.type === 'check') { rec[f.key] = el.checked ? 'Y' : 'N'; return; }
        var v = el.value.trim();
        if (f.type === 'number') { rec[f.key] = v === '' ? (f.def != null ? f.def : 1) : Number(v); return; }
        rec[f.key] = v;
      });
      return rec;
    }

    function writeForm(r) {
      cfg.fields.forEach(function (f) {
        var el = U.$('#f-' + f.key);
        if (!el) return;
        if (f.type === 'check') { el.checked = r[f.key] === 'Y'; return; }
        el.value = r[f.key] == null ? '' : String(r[f.key]);
      });
    }

    function saveForm() {
      var rec = readForm();
      if (state.editUID) rec.uid = state.editUID;
      else rec.uid = U.genUID(cfg.uidPrefix);
      if (cfg.tsKey) rec[cfg.tsKey] = new Date().toISOString();
      // transform per app (semantik executeRegistration acuan — mis. pcishift:
      // itemName komposit "Nama [SHIFT]" + tags [SHIFT])
      if (cfg.transform) cfg.transform(rec);
      // pertahankan field tambahan record lama saat edit
      if (state.editUID) {
        var old = rowsOf('').filter(function (x) { return x.uid === state.editUID; })[0] || {};
        Object.keys(old).forEach(function (k) { if (rec[k] === undefined) rec[k] = old[k]; });
      }
      // guard duplikat nomor (semantik acuan: konfirmasi lalu timpa)
      var uk = cfg.uniqueKey;
      var dup = uk ? rowsOf('').filter(function (r) {
        return r.uid !== rec.uid && String(r[uk] || '') !== '' && String(r[uk]) === String(rec[uk]);
      })[0] : null;
      if (dup && !window.confirm('Peringatan: ' + cfg.uniqueLabel + ' "' + rec[uk] +
          '" sudah ada pada record ' + dup.uid + '. Timpa record lama?')) return;

      var op = dup ? API.del(TABLE, [dup.uid]).then(function () { return API.sync(TABLE, [rec]); })
                   : API.sync(TABLE, [rec]);
      op.then(function () {
        U.toast(state.editUID ? 'Record diperbarui. UID: ' + rec.uid
                              : 'Record terdaftar. UID: ' + rec.uid, 'ok');
        state.editUID = null;
        return refresh(renderAll);
      }).catch(function (e) { U.toast('Gagal menyimpan: ' + e.message, 'err'); });
    }

    function cancelEdit() {
      state.editUID = null;
      renderForm();
      var mode = U.$('#form-mode');
      if (mode) mode.textContent = '';
    }

    // ─────────────────────────── TABEL ───────────────────────────
    function cellVal(v) {
      if (v == null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    }

    // kolom generik untuk keluarga non-utama: dari record nyata (maks 7 kolom)
    function genericCols(rows) {
      var keys = [], seen = {};
      rows.slice(0, 50).forEach(function (r) {
        Object.keys(r).forEach(function (k) {
          if (k === 'uid' || seen[k] || keys.length >= 7) return;
          seen[k] = 1;
          if (r[k] === null || typeof r[k] !== 'object') keys.push(k);
        });
      });
      return keys;
    }

    // sort lokal (Fase 4, sortConfig acuan): numerik bila keduanya angka,
    // selain itu string; uid sebagai pengikat agar urutan deterministik.
    // Diterapkan di dalam filterRows sehingga ikut ter-cache per (tabel|query|sort)
    // — pindah halaman tidak pernah menyortir ulang 53.142 baris.
    function sortRows(rows, s) {
      return rows.slice().sort(function (a, b) {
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

    // wildcard gaya Fase 4: pola dipisah '*', SEMUA bagian harus muncul berurutan
    function wildMatch(text, pat) {
      var parts = pat.toLowerCase().split('*').filter(function (p) { return p !== ''; });
      var pos = 0, low = String(text == null ? '' : text).toLowerCase();
      for (var i = 0; i < parts.length; i++) {
        var at = low.indexOf(parts[i], pos);
        if (at < 0) return false;
        pos = at + parts[i].length;
      }
      return true;
    }

    // cari lokal di SEMUA kunci record (bukan hanya kolom tampil) + filter per
    // kolom (Fase 5) — hasil dicache agar pindah halaman tidak memfilter ulang
    // 53.142 baris.
    function filterRows(rows) {
      var q = state.q.toLowerCase();
      var sk = state.sort ? state.sort.key + ':' + state.sort.dir : '-';
      var fk = Object.keys(state.colF).filter(function (k) { return state.colF[k]; })
        .sort().map(function (k) { return k + '~' + state.colF[k]; }).join('|');
      var key = state.family + '|' + state.q + '|' + fk + '|' + rows.length + '|' + sk;
      if (state._fkey === key) return state._frows;
      var out = rows;
      if (q) {
        out = out.filter(function (r) {
          return Object.keys(r).some(function (k) {
            return String(r[k] == null ? '' : r[k]).toLowerCase().indexOf(q) >= 0;
          });
        });
      }
      var fkKeys = Object.keys(state.colF).filter(function (k) { return state.colF[k]; });
      if (fkKeys.length) {
        out = out.filter(function (r) {
          return fkKeys.every(function (k) { return wildMatch(r[k], state.colF[k]); });
        });
      }
      if (state.sort) out = sortRows(out, state.sort);
      state._fkey = key; state._frows = out;
      return out;
    }

    // ─────────────────────────── PAGINASI ───────────────────────────
    // Tabel besar (pcionhandmould 53.142 baris) tidak pernah dirender sekaligus:
    // hanya PAGESIZE baris halaman aktif yang masuk DOM.
    function totalPages(n) { return Math.max(1, Math.ceil(n / PAGESIZE)); }

    function pageSlice(rows) {
      var tp = totalPages(rows.length);
      if (state.page > tp) state.page = tp;
      if (state.page < 1) state.page = 1;
      var start = (state.page - 1) * PAGESIZE;
      return rows.slice(start, start + PAGESIZE);
    }

    function pagerHTML(total, tp, start, end) {
      if (total <= PAGESIZE) return ''; // tabel kecil — paginasi tidak perlu
      var b = function (act, lbl, dis) {
        return '<button class="btn ghost icon" data-page="' + act + '"' + (dis ? ' disabled' : '') + '>' + lbl + '</button>';
      };
      return '<div class="row" style="margin-bottom:10px;flex-wrap:wrap" id="t-pager">' +
        b('first', '&laquo;', state.page <= 1) +
        b('prev', '&lsaquo;', state.page <= 1) +
        '<span class="badge" id="t-page-info">Hal. ' + U.n0(state.page) + ' / ' + U.n0(tp) + '</span>' +
        b('next', '&rsaquo;', state.page >= tp) +
        b('last', '&raquo;', state.page >= tp) +
        '<input class="input" id="t-jump" type="number" min="1" max="' + tp + '" value="' + state.page + '" style="max-width:96px" title="Nomor halaman tujuan" aria-label="Nomor halaman">' +
        '<button class="btn" id="t-go">Lompat</button>' +
        '<span class="badge" id="t-range">Menampilkan ' + U.n0(start) + '&ndash;' + U.n0(end) + ' dari ' + U.n0(total) + '</span>' +
      '</div>';
    }

    // ─────────────────────────── EKSPOR CSV ───────────────────────────
    // Sisi klien, mengikuti semantik acuan (header = kunci record); urutan kolom:
    // cfg.columns dulu, lalu kunci lain urut kemunculan pertama.
    function csvEsc(v) {
      var s = cellVal(v);
      if (/[",\n\r;]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    }

    function buildCSV(rows) {
      var cols = [], seen = {};
      (cfg.columns || []).forEach(function (c) {
        if (!seen[c.key]) { seen[c.key] = 1; cols.push(c.key); }
      });
      rows.forEach(function (r) {
        Object.keys(r).forEach(function (k) { if (!seen[k]) { seen[k] = 1; cols.push(k); } });
      });
      var lines = [cols.join(',')];
      rows.forEach(function (r) {
        lines.push(cols.map(function (k) { return csvEsc(r[k]); }).join(','));
      });
      return lines.join('\r\n') + '\r\n';
    }

    function csvStamp() {
      var d = new Date();
      var p = function (n) { return String(n).padStart(2, '0'); };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
    }

    function exportCSV() {
      var rows = filterRows(rowsOf(state.family)); // ekspor hasil cari aktif — semua halaman
      if (!rows.length) { U.toast('Tidak ada data untuk diekspor.', 'err'); return; }
      var csv = buildCSV(rows);
      var name = tableOf(state.family) + '_' + csvStamp() + '.csv';
      try {
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (e) { /* di luar browser (uji): CSV tetap terekam di view.lastExport */ }
      view.lastExport = { table: tableOf(state.family), name: name, rows: rows.length, csv: csv };
      U.toast('CSV disiapkan: ' + name + ' (' + U.n0(rows.length) + ' baris)', 'ok');
    }

    // ─────────────────────────── IO ACUAN (Fase 5) ───────────────────────────
    // Import/export CSV/JSON/Excel(/PDF) per app via AppIO (semantik modul
    // database acuan) — hanya app transaksional yang cfg.io-nya disetel di view.
    // cfg.io (skema AppIO): fuzzy, systemKeys, numericKeys, matchKey,
    // excel (opsi protokol SOH/SheetJS), exportPrefix, exportPrefixXls,
    // imports/exports (daftar format aktif), dateKey (rentang ekspor/tabel).
    // Hasil import diekspor ke view.lastImport, ekspor ke view.lastExport agar
    // harness bisa mengurai artefak tanpa download nyata.
    function ioRows() {
      var rows = filterRows(rowsOf(state.family));
      return AppIO.inRange(rows, cfg.io.dateKey, state.ioStart, state.ioEnd);
    }
    function ioGuard() {
      if (typeof AppIO === 'undefined') { U.toast('Modul AppIO tidak termuat.', 'err'); return false; }
      return true;
    }
    function ioSave(payload) {
      try { AppIO.download(payload); } catch (e) { /* di luar browser (uji) */ }
      view.lastExport = { kind: payload.kind, table: tableOf(state.family), name: payload.name,
                          rows: payload.rows, text: payload.text, bytes: payload.buf ? payload.buf.byteLength : 0 };
      U.toast(payload.kind.toUpperCase() + ' disiapkan: ' + payload.name + ' (' + U.n0(payload.rows) + ' baris)', 'ok');
    }
    function ioExport(kind) {
      if (!ioGuard()) return;
      var rows = ioRows();
      if (!rows.length) { U.toast('Tidak ada data dalam rentang ini.', 'err'); return; }
      var r = null;
      try {
        if (kind === 'csv') r = AppIO.exportCSV(rows, cfg, state.ioStart, state.ioEnd);
        else if (kind === 'json') r = AppIO.exportJSON(rows, cfg, state.ioStart, state.ioEnd);
        else if (kind === 'excel') r = (cfg.io.excel ? AppIO.exportExcelXML : AppIO.exportExcelHTML)(rows, cfg, state.ioStart, state.ioEnd);
        else if (kind === 'pdf') r = AppIO.exportPDF(rows, cfg, state.ioStart, state.ioEnd);
        else { U.toast('Format ekspor tidak dikenal: ' + kind, 'err'); return; }
      } catch (e) { U.toast('Ekspor gagal: ' + e.message, 'err'); return; }
      if (!r) { U.toast('Tidak ada data untuk diekspor.', 'err'); return; }
      ioSave(r);
    }
    // helper inti ekspor — rows ditentukan pemanggil (toolbar = hasil cari+rentang;
    // section DATABASE = SELURUH DB). opts ekstra (mis. orientation PDF) diteruskan.
    function ioExportRows(kind, rows, opts) {
      if (!ioGuard()) return null;
      if (!rows.length) { U.toast('Tidak ada data untuk diekspor.', 'err'); return null; }
      var o = opts || {};
      var r = null;
      try {
        if (kind === 'csv') r = AppIO.exportCSV(rows, cfg, state.ioStart, state.ioEnd);
        else if (kind === 'json') r = AppIO.exportJSON(rows, cfg, state.ioStart, state.ioEnd);
        else if (kind === 'excel') r = (cfg.io.excel ? AppIO.exportExcelXML : AppIO.exportExcelHTML)(rows, cfg, state.ioStart, state.ioEnd);
        else if (kind === 'pdf') r = AppIO.exportPDF(rows, cfg, state.ioStart, state.ioEnd, o);
        else if (kind === 'raw') r = AppIO.exportRaw ? AppIO.exportRaw(rows, cfg, state.ioStart, state.ioEnd, o) : null;
        else { U.toast('Format ekspor tidak dikenal: ' + kind, 'err'); return null; }
      } catch (e) { U.toast('Ekspor gagal: ' + e.message, 'err'); return null; }
      return r;
    }
    // section DATABASE (Fase 10): panel khusus setia acuan — P.01 Data Extraction
    // (Excel/PDF/Raw seluruh DB), P.02 Data Ingestion (Import Excel), P.03 Danger Zone
    // (Wipe seluruh DB, 3x y/n). Wipe DB per-app kini DI SINI (bukan di Konfigurasi).
    function allRows() { return rowsOf(state.family).slice(); }
    function dbExport(kind, opts) {
      var r = ioExportRows(kind, allRows(), opts);
      if (r) ioSave(r);
    }
    function dbImportFile(file) { ioImportFile(file); }
    function openPdfPopup() {
      if (typeof document === 'undefined') return;
      var ov = document.createElement('div');
      ov.className = 'pdfp-ov';
      ov.innerHTML =
        '<div class="pdfp" role="dialog" aria-modal="true" aria-label="Opsi Ekspor PDF">' +
          '<div class="pdfp-h"><b>Ekspor PDF — ' + U.esc(cfg.title) + '</b>' +
            '<button class="btn icon ghost" id="pdfp-x" title="Tutup">' + U.icon('x', 16) + '</button></div>' +
          '<div class="pdfp-b">' +
            '<label class="pdfp-row"><span>Orientasi</span>' +
              '<select class="input" id="pdfp-orient"><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>' +
            '<label class="pdfp-row"><span>Cakupan</span>' +
              '<select class="input" id="pdfp-scope"><option value="all">Seluruh database</option><option value="range">Hasil cari + rentang tanggal</option></select></label>' +
            '<div class="pdfp-note" id="pdfp-note"></div>' +
          '</div>' +
          '<div class="pdfp-f"><button class="btn ghost" id="pdfp-cancel">Batal</button>' +
            '<button class="btn" id="pdfp-go">' + U.icon('download', 15) + ' Ekspor PDF</button></div>' +
        '</div>';
      document.body.appendChild(ov);
      var close = function () { if (ov.parentNode) ov.parentNode.removeChild(ov); };
      var note = ov.querySelector('#pdfp-note');
      var scope = ov.querySelector('#pdfp-scope');
      function updNote() {
        var n = scope.value === 'all' ? allRows().length : ioRows().length;
        note.textContent = 'Ekspor ' + U.n0(n) + ' baris.';
      }
      scope.onchange = updNote; updNote();
      ov.querySelector('#pdfp-x').onclick = close;
      ov.querySelector('#pdfp-cancel').onclick = close;
      ov.querySelector('#pdfp-go').onclick = function () {
        var orient = ov.querySelector('#pdfp-orient').value;
        var rows = scope.value === 'all' ? allRows() : ioRows();
        close();
        var r = ioExportRows('pdf', rows, { orientation: orient });
        if (r) ioSave(r);
      };
      var first = ov.querySelector('#pdfp-orient'); if (first) first.focus();
    }
    // merge acuan (AppIO.mergeInto: uid || matchKey, uid lama dipertahankan) +
    // simpan seluruh hasil ke tabel utama via API (semantik acuan: db utuh
    // ditulis ulang setelah merge)
    function ioApplyImport(parsed) {
      var m = AppIO.mergeInto(rowsOf(''), parsed.records, cfg);
      return API.sync(TABLE, m.sync).then(function () {
        view.lastImport = {
          kind: parsed.kind || 'csv', table: TABLE, read: parsed.readRows,
          mapped: parsed.records.length, added: m.added, updated: m.replaced
        };
        U.toast('Import ' + (parsed.kind || '').toUpperCase() + ': ' + U.n0(parsed.records.length) +
          ' record terbaca — ' + m.added + ' baru, ' + m.replaced + ' di-update.', 'ok');
        return refresh(renderAll).then(function () {
          return { added: m.added, updated: m.replaced, read: parsed.readRows, mapped: parsed.records.length };
        });
      });
    }
    function ioImportFile(file) {
      if (!ioGuard() || !file) return;
      var name = file.name || '';
      var isJson = /\.json$/i.test(name);
      var isCsv = /\.csv$/i.test(name) || (!/\.xls/i.test(name) && !isJson);
      Promise.resolve(file.arrayBuffer ? file.arrayBuffer() : null).then(function (buf) {
        try {
          var parsed;
          if (isJson) parsed = AppIO.importJSON(new TextDecoder('utf-8').decode(buf), cfg);
          else if (isCsv) parsed = AppIO.importCSV(new TextDecoder('utf-8').decode(buf), cfg);
          else parsed = AppIO.importExcel(buf, cfg); // .xls HTML-table / .xlsx SOH (AppIO deteksi)
          if (!parsed.records.length) { U.toast('IMPORT GAGAL: tidak ada baris data valid.', 'err'); return null; }
          return ioApplyImport(parsed);
        } catch (e) { U.toast('IMPORT GAGAL: ' + e.message, 'err'); return null; }
      }).catch(function (e) { U.toast('IMPORT GAGAL: ' + e.message, 'err'); });
    }
    // hook uji/harness: import langsung dari string/buffer tanpa file picker
    function ioImportData(kind, data) {
      if (!ioGuard()) return Promise.reject(new Error('AppIO tidak termuat.'));
      var parsed;
      try {
        if (kind === 'csv') parsed = AppIO.importCSV(String(data), cfg);
        else if (kind === 'json') parsed = AppIO.importJSON(String(data), cfg);
        else if (kind === 'excel' || kind === 'buffer') parsed = AppIO.importExcel(data, cfg);
        else throw new Error('Jenis import tidak dikenal: ' + kind);
      } catch (e) { return Promise.reject(e); }
      if (!parsed.records.length) return Promise.reject(new Error('tidak ada baris data valid'));
      return ioApplyImport(parsed);
    }

    // toolbar IO acuan (Fase 5; Fase 6: tombol chipped → dropdown/popover) —
    // hanya app transaksional dengan cfg.io; format mengikuti cfg.io.imports /
    // cfg.io.exports (default lengkap). Rentang tanggal = popover <details>.
    function ioAccept() {
      var imps = cfg.io.imports || ['csv', 'json', 'excel'];
      return imps.map(function (k) { return k === 'excel' ? '.xls,.xlsx' : '.' + k; }).join(',');
    }
    function rangePopHTML() {
      return '<details class="pop" id="io-range"><summary>' + U.icon('filter', 14) + ' Rentang <b>' +
        U.esc(cfg.io.dateKey || '-') + '</b></summary>' +
        '<div class="pop-body">' +
        '<label>Dari (' + U.esc(cfg.io.dateKey || '-') + ')<input class="input" type="date" id="io-start" value="' + U.esc(state.ioStart) + '"></label>' +
        '<label>Sampai<input class="input" type="date" id="io-end" value="' + U.esc(state.ioEnd) + '"></label>' +
        '<div class="row end" style="margin:0"><button class="btn ghost sm" id="io-clear">Reset</button></div>' +
        '</div></details>';
    }

    function tableHTML() {
      var suf = state.family;
      var all = filterRows(rowsOf(suf));
      var rows = pageSlice(all); // HANYA halaman aktif yang dirender
      var tp = totalPages(all.length);
      var start = all.length ? (state.page - 1) * PAGESIZE + 1 : 0;
      var end = Math.min(all.length, state.page * PAGESIZE);
      // Fase 6: 5 tab keluarga chipped → satu combobox dengan jumlah baris.
      var famSel =
        '<select class="input sel" id="t-family" title="Tabel: ' + U.esc(tableOf(suf)) + '" aria-label="Keluarga tabel">' +
        FAMILIES.map(function (f) {
          return '<option value="' + f.suf + '"' + (f.suf === suf ? ' selected' : '') + '>' +
            U.esc(f.label) + ' · ' + U.n0(state.counts[f.suf] || 0) + '</option>';
        }).join('') + '</select>';
      // Fase 6: tombol ekspor chipped → satu dropdown "Ekspor".
      var expKinds = cfg.io ? (cfg.io.exports || ['csv', 'json', 'excel']) : ['csv'];
      var expMenu = U.menuHTML('t-export', 'Ekspor', 'download',
        expKinds.map(function (k) { return { id: k, label: 'Ekspor ' + k.toUpperCase(), icon: 'download' }; }));
      var head = '<div class="toolbar" id="t-tools">' +
        '<div class="tb-group">' + famSel +
          '<input class="input" id="t-q" placeholder="Cari record…" value="' + U.esc(state.q) + '" style="width:230px">' +
          '<button class="btn icon ghost" id="t-refresh" title="Muat ulang">' + U.icon('refresh', 16) + '</button>' +
        '</div>' +
        '<span class="badge tb-count" id="t-count" title="' + U.esc(tableOf(suf)) + '">' + U.n0(all.length) + ' record</span>' +
        '<span class="tb-spacer"></span>' +
        (cfg.graphs ? '<button class="btn icon ghost" id="t-graphs" title="Grafik distribusi">' + U.icon('chart', 15) + '</button>' : '') +
        (cfg.io ? '<button class="btn" id="io-import">' + U.icon('upload', 15) + ' Import</button>' +
          '<input type="file" id="io-file" accept="' + ioAccept() + '" style="display:none">' : '') +
        expMenu +
        (cfg.io ? rangePopHTML() : '') +
        '<span class="badge" id="io-report"></span>' +
        '<button class="btn icon danger ghost" id="t-wipe" title="Kosongkan tabel aktif (' + U.esc(tableOf(suf)) + ')">' + U.icon('trash', 15) + '</button>' +
      '</div>' +
        (cfg.graphs ? window.Graphs.render(cfg, all) : '') +
        pagerHTML(all.length, tp, start, end);

      if (suf === 'master') {
        return head + (rows.length
          ? rows.map(function (r) {
              return '<div class="card" style="margin-bottom:10px"><div class="card-h"><h3>' +
                U.icon('database') + ' ' + U.esc(r.uid) + '</h3></div><div class="card-b">' +
                '<pre style="margin:0;white-space:pre-wrap;font:12px var(--mono)">' +
                U.esc(JSON.stringify(r.data != null ? r.data : r, null, 2)) + '</pre>' +
                '</div><div class="row end" style="padding:0 14px 14px">' +
                '<button class="btn danger" data-del="' + U.esc(r.uid) + '">' + U.icon('trash') + ' Hapus</button>' +
                '</div></div>';
            }).join('')
          : '<div class="empty">Tabel master kosong — konfigurasi master menyusul di fase berikutnya.</div>');
      }

      var cols = suf === '' ? cfg.columns.map(function (c) { return { key: c.key, label: c.label, type: c.type }; })
                            : genericCols(rows).map(function (k) { return { key: k, label: k }; });
      // Table Config (Fase 15): sembunyikan kolom yang dimatikan pengguna
      if (cfg.tableConfig && suf === '') {
        var _hc = tcHidden();
        cols = cols.filter(function (c) { return _hc.indexOf(c.key) < 0; });
      }
      var canEdit = suf === '' && !READONLY;
      var body = rows.map(function (r) {
        return '<tr data-uid="' + U.esc(r.uid) + '">' +
          cols.map(function (c) {
            var v = r[c.key];
            if (c.type === 'date') return '<td>' + U.esc(U.fmtDate(v)) + '</td>';
            return '<td>' + U.esc(cellVal(v)) + '</td>';
          }).join('') +
          '<td class="row" style="flex-wrap:nowrap">' +
            (canEdit ? '<button class="btn icon ghost" data-edit="' + U.esc(r.uid) + '" title="Edit">' + U.icon('pencil', 15) + '</button>' : '') +
            '<button class="btn icon ghost" data-del="' + U.esc(r.uid) + '" title="Hapus" style="color:var(--danger)">' + U.icon('trash', 15) + '</button>' +
          '</td>' +
        '</tr>';
      }).join('');
      var table = rows.length
        ? '<div class="tbl-wrap"><table class="tbl"><thead><tr>' +
          cols.map(function (c) {
            var ind = (state.sort && state.sort.key === c.key) ? (state.sort.dir === 'asc' ? ' ▲' : ' ▼') : '';
            return '<th data-sort="' + U.esc(c.key) + '" title="Klik untuk urutkan" style="cursor:pointer">' +
              U.esc(c.label) + ind + '</th>';
          }).join('') +
          '<th>Aksi</th></tr>' +
          // baris filter per kolom (Fase 5): wildcard * didukung, kosong = tanpa filter
          '<tr style="opacity:.9">' +
          cols.map(function (c) {
            return '<td style="padding:4px 6px"><input class="input" data-colf="' + U.esc(c.key) +
              '" value="' + U.esc(state.colF[c.key] || '') + '" placeholder="filter…" ' +
              'title="Filter kolom ' + U.esc(c.label) + ' (* = wildcard)" style="min-width:70px;padding:3px 6px;font-size:11px"></td>';
          }).join('') +
          '<td style="padding:4px 6px"><button class="btn icon ghost" id="t-colf-x" title="Bersihkan semua filter kolom">' + U.icon('x', 13) + '</button></td>' +
          '</tr></thead><tbody>' + body + '</tbody></table></div>'
        : '<div class="empty">Tabel <b>' + U.esc(tableOf(suf)) + '</b> kosong.</div>';
      return head + table;
    }

    function wireTable() {
      var q = U.$('#t-q');
      if (q) q.oninput = function () {
        state.q = q.value;
        state.page = 1; // cari baru → kembali ke halaman pertama
        var v = U.$('#t-view');
        if (v) v.innerHTML = tableHTML();
        wireTable();
        var nq = U.$('#t-q');
        if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
      };
      // filter per kolom (Fase 5): oninput per input, pertahankan fokus + kursor
      U.$$('[data-colf]').forEach(function (inp) {
        inp.oninput = function () {
          var key = inp.getAttribute('data-colf');
          if (inp.value) state.colF[key] = inp.value; else delete state.colF[key];
          state.page = 1;
          var v = U.$('#t-view');
          if (v) v.innerHTML = tableHTML();
          wireTable();
          var ni = U.$$('[data-colf]').filter(function (x) { return x.getAttribute('data-colf') === key; })[0];
          if (ni) { ni.focus(); ni.setSelectionRange(ni.value.length, ni.value.length); }
        };
      });
      var colfx = U.$('#t-colf-x');
      if (colfx) colfx.onclick = function () { state.colF = {}; state.page = 1; renderTable(); };
      // Fase 6: keluarga tabel via combobox (bukan lagi tab chipped)
      var fam = U.$('#t-family');
      if (fam) fam.onchange = function () {
        state.family = fam.value;
        state.page = 1;
        renderTable();
      };
      // Fase 6: satu dropdown "Ekspor" untuk semua format
      U.wireMenu('t-export', function (kind) {
        if (cfg.io) ioExport(kind);
        else if (kind === 'csv') exportCSV();
      });
      // IO acuan (Fase 5)
      if (cfg.io) {
        var imp = U.$('#io-import'), file = U.$('#io-file');
        if (imp && file) {
          imp.onclick = function () { file.click(); };
          file.onchange = function () { if (file.files && file.files[0]) ioImportFile(file.files[0]); };
        }
        ['io-start', 'io-end'].forEach(function (id) {
          var el = U.$('#' + id);
          if (el) el.onchange = function () {
            state.ioStart = (U.$('#io-start') || {}).value || '';
            state.ioEnd = (U.$('#io-end') || {}).value || '';
            U.toast('Rentang ekspor diubah — klik tombol ekspor untuk menerapkan.', 'ok');
          };
        });
        var clr = U.$('#io-clear');
        if (clr) clr.onclick = function () {
          state.ioStart = ''; state.ioEnd = '';
          var range = U.$('#io-range');
          if (range) range.removeAttribute('open');
          renderTable();
          U.toast('Rentang ekspor direset.', 'ok');
        };
      }
      var rf = U.$('#t-refresh');
      if (rf) rf.onclick = function () { refresh(renderAll).then(function () { U.toast('Data dimuat ulang.', 'ok'); }); };
      var gbtn = U.$('#t-graphs');
      if (gbtn) gbtn.onclick = function () { Graphs.toggle('graphs-panel'); };
      var gclose = U.$('#graphs-close');
      if (gclose) gclose.onclick = function () { Graphs.toggle('graphs-panel'); };
      U.$$('[data-sort]').forEach(function (th) {
        th.onclick = function () {
          var key = th.getAttribute('data-sort');
          if (state.sort && state.sort.key === key) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
          else state.sort = { key: key, dir: 'asc' };
          state.page = 1; // urutan baru → kembali ke halaman pertama
          renderTable();
        };
      });
      var csv = U.$('#t-csv');
      if (csv) csv.onclick = exportCSV;
      U.$$('[data-page]').forEach(function (b) {
        b.onclick = function () {
          var tp = totalPages(filterRows(rowsOf(state.family)).length);
          var act = b.getAttribute('data-page');
          if (act === 'first') state.page = 1;
          else if (act === 'prev') state.page = state.page - 1;
          else if (act === 'next') state.page = state.page + 1;
          else if (act === 'last') state.page = tp;
          renderTable();
        };
      });
      function doJump() {
        var inp = U.$('#t-jump');
        if (!inp) return;
        var n = parseInt(inp.value, 10);
        if (isNaN(n)) { U.toast('Nomor halaman tidak valid.', 'err'); return; }
        state.page = Math.min(Math.max(1, n), totalPages(filterRows(rowsOf(state.family)).length));
        renderTable();
      }
      var go = U.$('#t-go');
      if (go) go.onclick = doJump;
      var jump = U.$('#t-jump');
      if (jump) jump.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); doJump(); } };
      U.$$('[data-edit]').forEach(function (b) {
        b.onclick = function () {
          var uid = b.getAttribute('data-edit');
          var r = rowsOf('').filter(function (x) { return x.uid === uid; })[0];
          if (!r) return;
          state.editUID = uid;
          if (state.family !== '') { state.family = ''; }
          renderForm(); writeForm(r); renderTable();
          var mode = U.$('#form-mode');
          if (mode) mode.textContent = 'mengedit ' + uid;
          var card = U.$('#' + cfg.id + '-form-card');
          if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
      });
      U.$$('[data-del]').forEach(function (b) {
        b.onclick = function () {
          var uid = b.getAttribute('data-del');
          var table = tableOf(state.family);
          if (!window.confirm('Hapus record ' + uid + ' dari tabel ' + table + ' secara permanen?')) return;
          API.del(table, [uid]).then(function () {
            if (state.editUID === uid) { state.editUID = null; renderForm(); }
            U.toast('Record dihapus.', 'ok');
            return refresh(renderAll);
          }).catch(function (e) { U.toast('Gagal menghapus: ' + e.message, 'err'); });
        };
      });
      var wp = U.$('#t-wipe');
      if (wp) wp.onclick = function () {
        var table = tableOf(state.family);
        var n = state.counts[state.family] || 0;
        if (!n) { U.toast('Tabel ' + table + ' sudah kosong.', 'err'); return; }
        if (!window.confirm('KOSONGKAN tabel ' + table + ' (' + n + ' record)? Tindakan ini permanen.')) return;
        if (!window.confirm('Yakin 100%? Semua record di tabel ' + table + ' akan hilang.')) return;
        API.wipe(table).then(function () {
          U.toast('Tabel ' + table + ' dikosongkan.', 'ok');
          return refresh(renderAll);
        }).catch(function (e) { U.toast('Gagal wipe: ' + e.message, 'err'); });
      };
    }

    // ─────────────────────────── KONFIGURASI ───────────────────────────
    function configHTML() {
      var cleanDb = '';
      // bila section DATABASE aktif, Wipe pindah ke Danger Zone di sana (hindari ganda)
      if (cfg.cleanDb && !cfg.dbSection) {
        cleanDb = '<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">' +
          '<div style="font:800 11px var(--font);color:var(--danger,var(--warn));letter-spacing:1px;text-transform:uppercase;margin-bottom:6px">Zona Berbahaya</div>' +
          '<p style="color:var(--ink-dim);max-width:460px;margin:0 0 10px">Bersihkan seluruh database ' +
            U.esc(cfg.title) + ' (semua record pada tabel ' + U.esc(cfg.table) + '). Tindakan ini permanen dan tidak bisa dibatalkan.</p>' +
          '<button class="btn danger" id="t-cleandb" style="width:100%;justify-content:center">' +
            U.icon('trash') + ' Bersihkan Database</button>' +
        '</div>';
      }
      return '<div style="text-align:center;padding:26px 10px">' +
        '<div style="font:800 18px var(--mono);color:var(--accent);letter-spacing:2px;margin-bottom:8px">KONFIGURASI</div>' +
        '<p style="color:var(--ink-dim);max-width:420px;margin:0 auto">Modul konfigurasi & master data ' +
        U.esc(cfg.title) + ' menyusul di fase berikutnya. Parameter tersimpan di server ' +
        '(tabel ' + U.esc(cfg.table + 'master') + ').</p>' +
        '<div style="margin-top:14px"><span class="badge">STATUS::FASE_4</span></div>' +
        cleanDb +
        '</div>';
    }

    // ─────────────────────────── RENDER ───────────────────────────
    function renderForm() {
      if (READONLY) return; // mode tabel-saja: tanpa form input
      var host = U.$('#form-body');
      if (host) host.innerHTML = formHTML();
      var save = U.$('#f-save');
      if (save) save.onclick = saveForm;
      var cancel = U.$('#f-cancel');
      if (cancel) cancel.onclick = cancelEdit;
    }
    function renderTable() {
      var host = U.$('#t-view');
      if (host) host.innerHTML = tableHTML();
      wireTable();
    }
    function renderAll() {
      renderForm();
      renderTable();
      wireCleanDb();
      wireDbSection();
      wireGraphsSection();
      wireTableConfig();
      var mode = U.$('#form-mode');
      if (mode) mode.textContent = state.editUID ? ('mengedit ' + state.editUID) : '';
      U.wireSections(document);
    }
    // section GRAPHS wiring: panel sudah dirender via Graphs.render (interaksi internal Graphs)
    function wireGraphsSection() { /* Graphs.render self-contained */ }
    // Clean Database (Fase 8): hapus SELURUH record DB app, butuh 3× y/n.
    function wireCleanDb() {
      if (!cfg.cleanDb) return;
      var btn = U.$('#t-cleandb'); if (!btn) return;
      btn.onclick = function () {
        var table = cfg.table;
        var n = 0; Object.keys(state.counts || {}).forEach(function (k) { n += (state.counts[k] || 0); });
        // 3 lapis konfirmasi eksplisit (y/n) — setia protokol wipe acuan, ditambah 1.
        if (!window.confirm('PERINGATAN [1/3] — Bersihkan seluruh database ' + cfg.title + '?\nSemua record (' + n + ') pada tabel ' + table + ' akan DIHAPUS permanen.')) return;
        if (!window.confirm('KONFIRMASI [2/3] — Yakin 100%?\nSeluruh data ' + table + ' akan hilang dan tidak dapat dikembalikan.')) return;
        if (!window.confirm('FINAL [3/3] — Ketuk OK untuk MENGHAPUS SEMUA DATA ' + table + ' sekarang.\nIni tidak bisa dibatalkan.')) { U.toast('Bersihkan database dibatalkan.', 'ok'); return; }
        API.wipe(table).then(function () {
          U.toast('Database ' + table + ' dibersihkan.', 'ok');
          return refresh(renderAll);
        }).catch(function (e) { U.toast('Gagal bersihkan database: ' + e.message, 'err'); });
      };
    }

    // ── Table Config (Fase 15): sembunyi/tampil kolom, persist localStorage ──
    function tcKey() { return 'pci-' + cfg.table + '-hidden-cols'; }
    function tcHidden() {
      try { return JSON.parse(localStorage.getItem(tcKey()) || '[]'); } catch (e) { return []; }
    }
    function tcToggle(k, on) {
      var h = tcHidden(); var i = h.indexOf(k);
      if (on && i >= 0) h.splice(i, 1); else if (!on && i < 0) h.push(k);
      localStorage.setItem(tcKey(), JSON.stringify(h));
    }
    function tcUnhideAll() { localStorage.removeItem(tcKey()); }
    function tableConfigHTML() {
      if (!cfg.tableConfig || !cfg.columns) return '';
      var hid = tcHidden();
      var boxes = cfg.columns.map(function (c) {
        var on = hid.indexOf(c.key) < 0;
        return '<label class="tccol' + (on ? '' : ' off') + '"><input type="checkbox" data-tc-col="' + U.esc(c.key) + '"' + (on ? ' checked' : '') + '> ' + U.esc(c.label) + '</label>';
      }).join('');
      var n = hid.length;
      return '<section class="card' + (U.secCollapsed(cfg.id + '-tc') ? ' collapsed' : '') + '" id="' + cfg.id + '-tc-card" data-sec="' + cfg.id + '-tc">' +
        '<div class="sec-h">Table Config · ' + U.esc(cfg.title) + '</div>' +
        '<div class="muted" style="font-size:12.5px;margin-bottom:10px">Tampilkan / sembunyikan kolom tabel. Pengaturan tersimpan di perangkat ini.</div>' +
        '<div class="db-btns" style="margin-bottom:8px"><button class="btn ghost" data-tc-all>' + U.icon('eye', 14) + ' Tampilkan semua kolom</button>' +
        '<span class="badge" title="Jumlah kolom disembunyikan">' + n + ' disembunyikan</span></div>' +
        '<div class="tccols">' + boxes + '</div></section>';
    }
    function wireTableConfig() {
      if (!cfg.tableConfig) return;
      var c = U.$('#' + cfg.id + '-tc-card');
      if (!c) return;
      c.querySelectorAll('[data-tc-col]').forEach(function (b) {
        b.onchange = function () {
          tcToggle(b.getAttribute('data-tc-col'), b.checked);
          refreshTcCard();
          renderAll();
        };
      });
      var all = c.querySelector('[data-tc-all]');
      if (all) all.onclick = function () { tcUnhideAll(); refreshTcCard(); renderAll(); };
    }
    // rebuild isi section Table Config (badge + class 'off') tanpa render penuh
    function refreshTcCard() {
      var c = U.$('#' + cfg.id + '-tc-card');
      if (!c) return;
      c.innerHTML = tableConfigHTML().replace(/^[\s\S]*?<div class="card-h[^>]*>[\s\S]*?<\/div>/, '');
      wireTableConfig();
    }

    // section GRAPHS (Fase 15): distribusi field per state (canvas-free, CSS bar) — paritas parity.js
    function graphsSectionHTML() {
      if (!cfg.graphs) return '';
      return '<section class="card' + (U.secCollapsed(cfg.id + '-graphs') ? ' collapsed' : '') + '" id="' + cfg.id + '-graphs-card" data-sec="' + cfg.id + '-graphs">' +
        '<div class="sec-h">Graphs · ' + U.esc(cfg.title) + '</div>' +
        window.Graphs.render(cfg, rowsOf(state.family)) + '</section>';
    }

    // section DATABASE (Fase 10) — setia acuan: P.01 Data Extraction (Excel/PDF/Raw
    // seluruh DB), P.02 Data Ingestion (Import Excel), P.03 Danger Zone (Wipe seluruh DB).
    function dbSectionHTML() {
      if (!cfg.dbSection) return '';
      var ex = cfg.io && cfg.io.exports ? cfg.io.exports : ['excel', 'pdf', 'raw'];
      var im = cfg.io && cfg.io.imports ? cfg.io.imports : ['excel'];
      var extract = '';
      if (ex.indexOf('excel') >= 0) extract += '<button class="btn" data-db-ex="excel">' + U.icon('download', 15) + ' Excel</button>';
      if (ex.indexOf('pdf') >= 0) extract += '<button class="btn" data-db-ex="pdf">' + U.icon('file-text', 15) + ' PDF (opsi)</button>';
      if (ex.indexOf('raw') >= 0) extract += '<button class="btn" data-db-ex="raw">' + U.icon('printer', 15) + ' Epson RAW</button>';
      var ingest = '';
      if (im.indexOf('excel') >= 0 || im.indexOf('csv') >= 0 || im.indexOf('json') >= 0) {
        ingest = '<button class="btn" data-db-import>' + U.icon('upload', 15) + ' Import Excel/CSV/JSON</button>' +
          '<input type="file" data-db-file accept=".xlsx,.xls,.csv,.json" style="display:none">';
      }
      var danger = cfg.dbSection && cfg.dbSection !== 'no-wipe'
        ? '<button class="btn danger" data-db-wipe style="width:100%;justify-content:center">' + U.icon('trash', 15) + ' WIPE ENTIRE DATABASE</button>' : '';
      return '<section class="card' + (U.secCollapsed(cfg.id + '-db') ? ' collapsed' : '') + '" id="' + cfg.id + '-db-card" data-sec="' + cfg.id + '-db">' +
        '<div class="card-h" data-sec-toggle="' + cfg.id + '-db"><h3>' + U.icon('database') + ' Database</h3>' +
          '<span class="card-sub">Ekspor / impor seluruh database</span>' +
          '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
        '<div class="card-b">' +
          '<div class="db-pane"><div class="db-pane-h">P.01 // DATA EXTRACTION</div>' +
            '<div class="db-btns">' + extract + '</div>' +
            '<div class="db-note">Ekspor SELURUH isi database ' + U.esc(cfg.table) + ' (abaikan filter/pencarian).</div></div>' +
          (ingest ? '<div class="db-pane"><div class="db-pane-h">P.02 // DATA INGESTION</div>' +
            '<div class="db-btns">' + ingest + '</div>' +
            '<div class="db-note">Baris dengan uid/matchKey sama diperbarui, sisanya ditambah.</div></div>' : '') +
          (danger ? '<div class="db-pane db-danger"><div class="db-pane-h">P.03 // DANGER ZONE</div>' +
            '<div class="db-btns">' + danger + '</div>' +
            '<div class="db-note">Menghapus permanen SELURUH record database ini. Butuh 3× konfirmasi.</div></div>' : '') +
        '</div></section>';
    }
    function wireDbSection() {
      if (!cfg.dbSection) return;
      var card = U.$('#' + cfg.id + '-db-card'); if (!card) return;
      U.$$('[data-db-ex]', card).forEach(function (b) {
        var kind = b.getAttribute('data-db-ex');
        b.onclick = function () { if (kind === 'pdf') openPdfPopup(); else dbExport(kind); };
      });
      var ib = U.$('[data-db-import]', card), fi = U.$('[data-db-file]', card);
      if (ib && fi) { ib.onclick = function () { fi.click(); }; fi.onchange = function () { if (fi.files && fi.files[0]) dbImportFile(fi.files[0]); fi.value = ''; }; }
      var wp = U.$('[data-db-wipe]', card);
      if (wp) wp.onclick = doWipeDb;
    }
    // Wipe seluruh DB (3x y/n) — dipakai section DATABASE (pindahan dari Konfigurasi).
    function doWipeDb() {
      var table = cfg.table;
      var n = allRows().length;
      if (!window.confirm('PERINGATAN [1/3] — Wipe seluruh database ' + cfg.title + '?\nSemua record (' + n + ') pada tabel ' + table + ' akan DIHAPUS permanen.')) return;
      if (!window.confirm('KONFIRMASI [2/3] — Yakin 100%?\nSeluruh data ' + table + ' akan hilang dan tidak dapat dikembalikan.')) return;
      if (!window.confirm('FINAL [3/3] — OK untuk MENGHAPUS SEMUA DATA ' + table + ' sekarang.\nIni tidak bisa dibatalkan.')) { U.toast('Wipe database dibatalkan.', 'ok'); return; }
      API.wipe(table).then(function () {
        U.toast('Database ' + table + ' dibersihkan.', 'ok');
        return refresh(renderAll);
      }).catch(function (e) { U.toast('Gagal wipe database: ' + e.message, 'err'); });
    }

    view = {
      lastExport: null, // {kind,table,name,rows,text|csv} — diisi ekspor (uji/harness)
      lastImport: null, // {kind,table,read,mapped,added,updated} — diisi import (uji/harness)
      ioExport: function (kind) { ioExport(kind); }, // hook uji (Fase 6: ekspor kini lewat dropdown — path sama dengan onPick menu)
      ioImportData: function (kind, data) { return ioImportData(kind, data); }, // hook uji
      render: function (main) {
        // Fase 36: semua section default COLLAPSED (baca persistensi per id).
        function sc(key) { return 'card' + (U.secCollapsed(key) ? ' collapsed' : ''); }
        var formSection = READONLY ? '' :
          '<section class="' + sc(cfg.id + '-form') + '" id="' + cfg.id + '-form-card" data-sec="' + cfg.id + '-form">' +
            '<div class="card-h" data-sec-toggle="' + cfg.id + '-form"><h3>' + U.icon('clipboard') + ' ' + U.esc(cfg.formTitle || 'Input Record') + '</h3>' +
            '<span class="card-sub" id="form-mode"></span>' +
            '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
            '<div class="card-b" id="form-body"></div>' +
          '</section>';
        main.innerHTML =
          '<h2 style="margin:4px 0 14px">' + U.esc(cfg.title) + '</h2>' +
          formSection +
          '<section class="' + sc(cfg.id + '-data') + '" id="' + cfg.id + '-data-card" data-sec="' + cfg.id + '-data">' +
            '<div class="card-h" data-sec-toggle="' + cfg.id + '-data"><h3>' + U.icon('table') + ' Data & Keluarga Tabel</h3>' +
            '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
            '<div class="card-b" id="t-view"></div>' +
          '</section>' +
          dbSectionHTML() +
          graphsSectionHTML() +
          tableConfigHTML() +
          '<section class="' + sc(cfg.id + '-cfg') + '" id="' + cfg.id + '-cfg-card" data-sec="' + cfg.id + '-cfg">' +
            '<div class="card-h" data-sec-toggle="' + cfg.id + '-cfg"><h3>' + U.icon('settings') + ' Konfigurasi</h3>' +
            '<span class="chev ico">' + U.icon('chevron-down') + '</span></div>' +
            '<div class="card-b">' + configHTML() + '</div>' +
          '</section>';

        refresh(renderAll).catch(function (e) {
          U.toast('Gagal memuat data ' + cfg.table + ': ' + e.message, 'err');
        });
        U.wireSections(document);
      }
    };
    return view;
  };
})();
