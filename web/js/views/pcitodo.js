/* NEWPCI views/pcitodo.js — PCI To Do (Fase 1, dilengkapi Fase 5).
 * Port dari acuan/js/pcitodo: forms, table (database), todolist, calendar
 * (Fase 5: port pcitodo-calendar.js), summary (Fase 5: port
 * pcitodo-summary.js), config. Data lewat API generik server
 * (/api/v1/t/pcitodo) — BUKAN IndexedDB.
 * Bentuk record mengikuti acuan: uid, no, tglSJ, tglKirim, itemCode, itemName,
 * qty, uom, spk, sjPortal, status, erp, delivery, jenis, kembali, tagNo,
 * fisik (Y/N), buat (Y/N), note — plus varian todo (taskId, tags, subtasks…).
 *
 * Semantik calendar (port getRecordsForDate/renderMonthView/renderYearView):
 * record milik tanggal target bila tglKirim/tglSJ/kembali === 'YYYY-MM-DD';
 * filter workspace (record.workspace || 'WORK'); pencarian itemName/no;
 * urut priority desc. Year view menghitung per bulan dari tglKirim.
 * Semantik summary (port getData): viewMode DAILY/MONTHLY/YEARLY/RANGE atas
 * tglKirim; statistik total/completed/pending/deleted + rate =
 * round(completed/(total-deleted||1)*100); tab ALL/PENDING/DONE/DELETED;
 * paginasi 20 item/halaman (itemsPerPage acuan).
 */
(function () {
  'use strict';
  var TABLE = 'pcitodo';

  var state = {
    rows: [],            // seluruh record tabel
    q: '',               // filter pencarian tabel
    editUID: null,       // record yang sedang diedit di form
    todoDate: U.todayISO(),
    // Fase 5 — calendar (port PCITODO_CALENDAR)
    cal: { ref: new Date(), mode: 'MONTH', ws: 'ALL', q: '', sel: null },
    // Fase 5 — summary (port PCITODO_SUMMARY)
    sum: { mode: 'MONTHLY', start: '', end: '', tab: 'ALL', page: 1, ws: 'ALL' },
    // Fase 5 — IO acuan (import/export CSV/JSON/Excel, modul database acuan)
    ioStart: '', ioEnd: '', lastExport: null, lastImport: null
  };

  // IO acuan pcitodo: -database-import/export-{csv,excel,json}.js. Satu db
  // campuran (SJ + todo) seperti acuan; filter rentang memakai tglSJ (persis
  // ekspor acuan); merge uid || no; nama excel acuan PCITODODISI_DMP_…
  var IO_CFG = {
    table: TABLE, uidPrefix: 'PCITODO', title: 'PCI To Do',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    io: {
      fuzzy: { 'system id': 'uid', 'no': 'no', 'tgl sj': 'tglSJ', 'tgl kirim': 'tglKirim',
               'item code': 'itemCode', 'kode barang': 'itemCode', 'item name': 'itemName',
               'nama barang': 'itemName', 'quantity': 'qty', 'keterangan': 'note' },
      systemKeys: ['uid', 'no', 'tglSJ', 'tglKirim', 'itemCode', 'itemName', 'qty', 'uom', 'spk', 'sjPortal', 'status', 'erp', 'delivery', 'jenis', 'kembali', 'tagNo', 'fisik', 'buat', 'note'],
      numericKeys: ['no', 'qty'],
      matchKey: 'no',
      dateKey: 'tglSJ',
      exportPrefix: 'PCITODO',
      exportPrefixXls: 'PCITODODISI_DMP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    }
  };
  function ioRows() {
    return AppIO.inRange(state.rows, IO_CFG.io.dateKey, state.ioStart, state.ioEnd);
  }
  function ioExport(kind) {
    if (typeof AppIO === 'undefined') { U.toast('Modul AppIO tidak termuat.', 'err'); return; }
    var rows = ioRows();
    if (!rows.length) { U.toast('Tidak ada data dalam rentang ini.', 'err'); return; }
    var r = null;
    try {
      if (kind === 'csv') r = AppIO.exportCSV(rows, IO_CFG, state.ioStart, state.ioEnd);
      else if (kind === 'json') r = AppIO.exportJSON(rows, IO_CFG, state.ioStart, state.ioEnd);
      else if (kind === 'excel') r = AppIO.exportExcelHTML(rows, IO_CFG, state.ioStart, state.ioEnd);
      else { U.toast('Format ekspor tidak dikenal: ' + kind, 'err'); return; }
    } catch (e) { U.toast('Ekspor gagal: ' + e.message, 'err'); return; }
    if (!r) { U.toast('Tidak ada data untuk diekspor.', 'err'); return; }
    try { AppIO.download(r); } catch (e) { /* di luar browser (uji) */ }
    state.lastExport = { kind: r.kind, table: TABLE, name: r.name, rows: r.rows, text: r.text };
    U.toast(r.kind.toUpperCase() + ' disiapkan: ' + r.name + ' (' + U.n0(r.rows) + ' baris)', 'ok');
  }
  function ioApplyImport(parsed) {
    var m = AppIO.mergeInto(state.rows, parsed.records, IO_CFG);
    return API.sync(TABLE, m.sync).then(function () {
      state.lastImport = { kind: parsed.kind, table: TABLE, read: parsed.readRows,
                           mapped: parsed.records.length, added: m.added, updated: m.replaced };
      U.toast('Import ' + parsed.kind.toUpperCase() + ': ' + U.n0(parsed.records.length) +
        ' record terbaca — ' + m.added + ' baru, ' + m.replaced + ' di-update.', 'ok');
      return refresh(renderAll).then(function () {
        return { added: m.added, updated: m.replaced, read: parsed.readRows, mapped: parsed.records.length };
      });
    });
  }
  function ioImportData(kind, data) { // hook uji/harness
    if (typeof AppIO === 'undefined') return Promise.reject(new Error('AppIO tidak termuat.'));
    var parsed;
    try {
      if (kind === 'csv') parsed = AppIO.importCSV(String(data), IO_CFG);
      else if (kind === 'json') parsed = AppIO.importJSON(String(data), IO_CFG);
      else if (kind === 'excel' || kind === 'buffer') parsed = AppIO.importExcel(data, IO_CFG);
      else throw new Error('Jenis import tidak dikenal: ' + kind);
    } catch (e) { return Promise.reject(e); }
    if (!parsed.records.length) return Promise.reject(new Error('tidak ada baris data valid'));
    return ioApplyImport(parsed);
  }
  function ioImportFile(file) {
    if (!file) return;
    var name = file.name || '';
    var isJson = /\.json$/i.test(name);
    var isCsv = /\.csv$/i.test(name) || (!/\.xls/i.test(name) && !isJson);
    Promise.resolve(file.arrayBuffer ? file.arrayBuffer() : null).then(function (buf) {
      try {
        var parsed;
        if (isJson) parsed = AppIO.importJSON(new TextDecoder('utf-8').decode(buf), IO_CFG);
        else if (isCsv) parsed = AppIO.importCSV(new TextDecoder('utf-8').decode(buf), IO_CFG);
        else parsed = AppIO.importExcel(buf, IO_CFG);
        if (!parsed.records.length) { U.toast('IMPORT GAGAL: tidak ada baris data valid.', 'err'); return null; }
        return ioApplyImport(parsed);
      } catch (e) { U.toast('IMPORT GAGAL: ' + e.message, 'err'); return null; }
    }).catch(function (e) { U.toast('IMPORT GAGAL: ' + e.message, 'err'); });
  }
  var ITEMS_PER_PAGE = 20; // port itemsPerPage acuan
  var WS_COLOR = { WORK: '#3daee9', PERSONAL: '#f7768e' }; // port --cal-work/--cal-personal
  var MONTHS_ID = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  var DAYS_ID = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']; // Minggu pertama (port SUN..SAT)

  // ── data master ringkas: nilai unik dari record + default acuan ──
  function uniqVals(key, def){
    var set = {};
    (def||[]).forEach(function(v){ set[v]=1; });
    state.rows.forEach(function(r){ if (r[key]) set[r[key]]=1; });
    return Object.keys(set);
  }
  function datalist(id, vals){
    return '<datalist id="'+id+'">'+vals.map(function(v){ return '<option value="'+U.esc(v)+'">'; }).join('')+'</datalist>';
  }

  function isTodo(r){ return !!r.taskId; }

  function refresh(cb){
    return API.list(TABLE).then(function(rows){
      state.rows = rows || [];
      if (cb) cb();
    });
  }

  // ─────────────────────────── FORMS ───────────────────────────
  function formHTML(){
    var editing = state.editUID != null;
    return '<div class="grid grid-form">' +
      fld('no', 'No', '<input class="input" id="f-no" type="number" min="1" placeholder="otomatis">') +
      fld('tglSJ', 'Tgl SJ', '<input class="input" id="f-tglsj" type="date">') +
      fld('tglKirim', 'Tgl Kirim', '<input class="input" id="f-tglkirim" type="date">') +
      fld('itemCode', 'Kode Item', '<input class="input" id="f-itemcode" placeholder="item code">') +
      fld('itemName', 'Nama Item', '<input class="input" id="f-itemname" placeholder="nama item">') +
      fld('qty', 'Qty', '<input class="input" id="f-qty" type="number" min="0" step="any" value="1">') +
      fld('uom', 'UoM', '<input class="input" id="f-uom" list="dl-uom" placeholder="pcs/krg/...">' + datalist('dl-uom', uniqVals('uom', ['PCS','KRG','DUS']))) +
      fld('spk', 'SPK', '<input class="input" id="f-spk" list="dl-spk" placeholder="no. spk">' + datalist('dl-spk', uniqVals('spk'))) +
      fld('sjPortal', 'SJ Portal', '<input class="input" id="f-sjportal" placeholder="no. sj portal">') +
      fld('status', 'Status', '<select class="input" id="f-status"><option>PENDING</option><option>DONE</option></select>') +
      fld('erp', 'SJ ERP', '<input class="input" id="f-erp" placeholder="no. sj erp">') +
      fld('delivery', 'Delivery', '<input class="input" id="f-delivery" list="dl-delivery" placeholder="Planned">' + datalist('dl-delivery', uniqVals('delivery', ['Planned','Delivered','Cancel']))) +
      fld('jenis', 'Jenis', '<input class="input" id="f-jenis" list="dl-jenis" placeholder="jenis">' + datalist('dl-jenis', uniqVals('jenis'))) +
      fld('kembali', 'Tgl Kembali', '<input class="input" id="f-kembali" type="date">') +
      fld('tagNo', 'Tag No', '<input class="input" id="f-tagno" placeholder="N/A">') +
      '<label class="fld">Fisik <span class="row" style="text-transform:none;font-weight:500"><input type="checkbox" class="checkbox" id="f-fisik" style="margin-top:0"> Sudah dicek fisik</span></label>' +
      '<label class="fld">Buat SJ <span class="row" style="text-transform:none;font-weight:500"><input type="checkbox" class="checkbox" id="f-buat" style="margin-top:0"> SJ sudah dibuat</span></label>' +
      fld('note', 'Catatan', '<input class="input" id="f-note" placeholder="catatan (opsional)">') +
    '</div>' +
    '<div class="row end" style="margin-top:14px">' +
      (editing ? '<button class="btn ghost" id="f-cancel">'+U.icon('x')+' Batal Edit</button>' : '') +
      '<button class="btn" id="f-save">'+U.icon('check')+' '+(editing?'Simpan Perubahan':'Daftarkan Record')+'</button>' +
    '</div>';
  }
  function fld(name, label, input){
    return '<label class="fld" data-fld="'+name+'">'+label+' '+input+'</label>';
  }

  function readForm(){
    var v = function(id){ var el=U.$(id); return el ? el.value.trim() : ''; };
    return {
      no: v('#f-no') === '' ? autoNo() : Number(v('#f-no')),
      tglSJ: v('#f-tglsj'), tglKirim: v('#f-tglkirim'),
      itemCode: v('#f-itemcode'), itemName: v('#f-itemname'),
      qty: v('#f-qty') === '' ? 1 : Number(v('#f-qty')),
      uom: v('#f-uom'), spk: v('#f-spk'), sjPortal: v('#f-sjportal'),
      status: v('#f-status') || 'PENDING', erp: v('#f-erp'),
      delivery: v('#f-delivery') || 'Planned', jenis: v('#f-jenis'),
      kembali: v('#f-kembali'), tagNo: v('#f-tagno') || 'N/A',
      fisik: U.$('#f-fisik') && U.$('#f-fisik').checked ? 'Y' : 'N',
      buat: U.$('#f-buat') && U.$('#f-buat').checked ? 'Y' : 'N',
      note: v('#f-note')
    };
  }
  function autoNo(){
    var max = 0;
    state.rows.forEach(function(r){ if (!isTodo(r) && Number(r.no) > max) max = Number(r.no); });
    return max + 1;
  }
  function writeForm(r){
    var set = function(id,val){ var el=U.$(id); if(el) el.value = val==null?'':String(val); };
    set('#f-no', r.no); set('#f-tglsj', r.tglSJ); set('#f-tglkirim', r.tglKirim);
    set('#f-itemcode', r.itemCode); set('#f-itemname', r.itemName); set('#f-qty', r.qty);
    set('#f-uom', r.uom); set('#f-spk', r.spk); set('#f-sjportal', r.sjPortal);
    set('#f-status', r.status || 'PENDING'); set('#f-erp', r.erp);
    set('#f-delivery', r.delivery); set('#f-jenis', r.jenis); set('#f-kembali', r.kembali);
    set('#f-tagno', r.tagNo); set('#f-note', r.note);
    var fis = U.$('#f-fisik'); if (fis) fis.checked = r.fisik === 'Y';
    var buat = U.$('#f-buat'); if (buat) buat.checked = r.buat === 'Y';
  }

  function saveForm(){
    var rec = readForm();
    if (state.editUID){ rec.uid = state.editUID; }
    else { rec.uid = U.genUID('PCITODO'); }
    // pertahankan field tambahan record lama saat edit (mis. createdAt)
    if (state.editUID){
      var old = state.rows.filter(function(r){ return r.uid === state.editUID; })[0] || {};
      Object.keys(old).forEach(function(k){ if (rec[k] === undefined) rec[k] = old[k]; });
    }
    API.sync(TABLE, [rec]).then(function(){
      U.toast(state.editUID ? 'Record #'+rec.no+' diperbarui.' : 'Record terdaftar. UID: '+rec.uid, 'ok');
      state.editUID = null;
      return refresh(renderAll);
    }).catch(function(e){ U.toast('Gagal menyimpan: '+e.message, 'err'); });
  }

  function cancelEdit(){
    state.editUID = null;
    renderForm();
  }

  // ─────────────────────────── TABLE ───────────────────────────
  function tableHTML(){
    var q = state.q.toLowerCase();
    var rows = state.rows.filter(function(r){
      if (isTodo(r)) return false;
      if (!q) return true;
      return ['no','tglSJ','itemCode','itemName','uom','spk','sjPortal','status','erp','delivery','jenis','tagNo','note']
        .some(function(k){ return String(r[k]||'').toLowerCase().indexOf(q) >= 0; });
    });
    var body = rows.map(function(r){
      return '<tr data-uid="'+U.esc(r.uid)+'">' +
        '<td>'+U.esc(r.no)+'</td>' +
        '<td>'+U.esc(U.fmtDate(r.tglSJ))+'</td>' +
        '<td>'+U.esc(U.fmtDate(r.tglKirim))+'</td>' +
        '<td>'+U.esc(r.itemCode)+'</td>' +
        '<td>'+U.esc(r.itemName)+'</td>' +
        '<td class="num">'+U.esc(r.qty)+'</td>' +
        '<td>'+U.esc(r.uom)+'</td>' +
        '<td>'+U.esc(r.spk)+'</td>' +
        '<td>'+U.esc(r.sjPortal)+'</td>' +
        '<td>'+U.esc(r.erp)+'</td>' +
        '<td>'+U.esc(r.delivery)+'</td>' +
        '<td>'+U.esc(r.jenis)+'</td>' +
        '<td>'+U.esc(r.tagNo)+'</td>' +
        '<td>'+U.esc(r.fisik)+'/'+U.esc(r.buat)+'</td>' +
        '<td>'+U.esc(r.note)+'</td>' +
        '<td class="row" style="flex-wrap:nowrap">' +
          '<button class="btn icon ghost" data-edit="'+U.esc(r.uid)+'" title="Edit">'+U.icon('pencil',15)+'</button>' +
          '<button class="btn icon ghost" data-del="'+U.esc(r.uid)+'" title="Hapus" style="color:var(--danger)">'+U.icon('trash',15)+'</button>' +
        '</td>' +
      '</tr>';
    }).join('');
    return '<div class="toolbar" id="t-tools">' +
        '<div class="tb-group">' +
          '<input class="input" id="t-q" placeholder="Cari record…" value="'+U.esc(state.q)+'" style="width:230px">' +
          '<button class="btn icon ghost" id="t-refresh" title="Muat ulang">'+U.icon('refresh',16)+'</button>' +
        '</div>' +
        '<span class="badge tb-count" id="t-count">'+U.n0(rows.length)+' record</span>' +
        '<span class="tb-spacer"></span>' +
        '<button class="btn" id="io-import">'+U.icon('upload',15)+' Import</button>' +
        '<input type="file" id="io-file" accept=".csv,.json,.xls,.xlsx" style="display:none">' +
        U.menuHTML('t-export', 'Ekspor', 'download', [
          { id:'csv', label:'Ekspor CSV', icon:'download' },
          { id:'json', label:'Ekspor JSON', icon:'download' },
          { id:'excel', label:'Ekspor Excel', icon:'download' }
        ]) +
        '<details class="pop" id="io-range"><summary>'+U.icon('filter',14)+' Rentang <b>tglSJ</b></summary>' +
          '<div class="pop-body">' +
          '<label>Dari (tglSJ)<input class="input" type="date" id="io-start" value="'+U.esc(state.ioStart)+'"></label>' +
          '<label>Sampai<input class="input" type="date" id="io-end" value="'+U.esc(state.ioEnd)+'"></label>' +
          '<div class="row end" style="margin:0"><button class="btn ghost sm" id="io-clear">Reset</button></div>' +
          '</div></details>' +
        '<span class="badge" id="io-report"></span>' +
        '<button class="btn icon danger ghost" id="t-wipe" title="Kosongkan tabel SJ">'+U.icon('trash',15)+'</button>' +
      '</div>' +
      (rows.length ?
        '<div class="tbl-wrap"><table class="tbl"><thead><tr>' +
        '<th>No</th><th>Tgl SJ</th><th>Tgl Kirim</th><th>Kode</th><th>Nama Item</th><th>Qty</th>' +
        '<th>UoM</th><th>SPK</th><th>SJ Portal</th><th>SJ ERP</th><th>Delivery</th><th>Jenis</th>' +
        '<th>Tag No</th><th>Fisik/Buat</th><th>Catatan</th><th>Aksi</th>' +
        '</tr></thead><tbody>'+body+'</tbody></table></div>' :
        '<div class="empty">Belum ada record. Isi form di atas lalu daftarkan.</div>');
  }

  function wireTable(root){
    var q = U.$('#t-q', root);
    if (q) q.oninput = function(){ state.q = q.value; var v=U.$('#t-view', root); if(v) v.innerHTML = tableHTML(); wireTable(root); var nq=U.$('#t-q', root); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); };
    // IO acuan (Fase 5; Fase 6: ekspor lewat dropdown)
    var imp = U.$('#io-import', root), file = U.$('#io-file', root);
    if (imp && file) {
      imp.onclick = function(){ file.click(); };
      file.onchange = function(){ if (file.files && file.files[0]) ioImportFile(file.files[0]); };
    }
    U.wireMenu('t-export', function (kind) { ioExport(kind); });
    ['io-start','io-end'].forEach(function(id){
      var el = U.$('#'+id, root);
      if (el) el.onchange = function(){
        var s = U.$('#io-start', root), e = U.$('#io-end', root);
        state.ioStart = s ? s.value : ''; state.ioEnd = e ? e.value : '';
        U.toast('Rentang ekspor diubah — klik tombol ekspor untuk menerapkan.', 'ok');
      };
    });
    var clr = U.$('#io-clear', root);
    if (clr) clr.onclick = function(){
      state.ioStart = ''; state.ioEnd = '';
      var range = U.$('#io-range', root);
      if (range) range.removeAttribute('open');
      U.$('#t-view', root).innerHTML = tableHTML(); wireTable(root);
      U.toast('Rentang ekspor direset.', 'ok');
    };
    var rf = U.$('#t-refresh', root);
    if (rf) rf.onclick = function(){ refresh(renderAll).then(function(){ U.toast('Data dimuat ulang.', 'ok'); }); };
    U.$$('[data-edit]', root).forEach(function(b){
      b.onclick = function(){
        var uid = b.getAttribute('data-edit');
        var r = state.rows.filter(function(x){ return x.uid === uid; })[0];
        if (!r) return;
        state.editUID = uid;
        renderForm();
        writeForm(r);
        location.hash = '#/pcitodo';
        U.$('#pcitodo-form-card').classList.remove('collapsed');
        U.$('#pcitodo-form-card').scrollIntoView({ behavior:'smooth', block:'start' });
      };
    });
    U.$$('[data-del]', root).forEach(function(b){
      b.onclick = function(){
        var uid = b.getAttribute('data-del');
        if (!window.confirm('Hapus record '+uid+' secara permanen?')) return;
        API.del(TABLE, [uid]).then(function(){
          if (state.editUID === uid) state.editUID = null;
          U.toast('Record dihapus.', 'ok');
          return refresh(renderAll);
        }).catch(function(e){ U.toast('Gagal menghapus: '+e.message, 'err'); });
      };
    });
    var wp = U.$('#t-wipe', root);
    if (wp) wp.onclick = function(){
      var n = state.rows.filter(function(r){ return !isTodo(r); }).length;
      if (!n){ U.toast('Tabel sudah kosong.', 'err'); return; }
      if (!window.confirm('KOSONGKAN tabel '+TABLE+' ('+n+' record SJ)? Tindakan ini permanen.')) return;
      if (!window.confirm('Yakin 100%? Semua record SJ di tabel '+TABLE+' akan hilang.')) return;
      API.wipe(TABLE).then(function(){ U.toast('Tabel dikosongkan.', 'ok'); return refresh(renderAll); })
        .catch(function(e){ U.toast('Gagal wipe: '+e.message, 'err'); });
    };
  }

  // ─────────────────────────── TODOLIST ───────────────────────────
  function todosFor(date){
    return state.rows.filter(function(r){
      return isTodo(r) && r.tglKirim === date;
    });
  }

  function todoHTML(){
    var todos = todosFor(state.todoDate);
    var items = todos.map(function(r){
      var done = r.status === 'DONE';
      var subs = (r.subtasks || []).map(function(s){
        return '<li class="'+(s.status==='DONE'?'done':'')+'">' +
          '<input type="checkbox" class="checkbox" data-sub-toggle="'+r.uid+'|'+s.id+'"'+(s.status==='DONE'?' checked':'')+'>' +
          '<span style="flex:1">'+U.esc(s.text)+'</span>' +
          '<button class="btn icon ghost" data-sub-del="'+r.uid+'|'+s.id+'" title="Hapus subtask" style="color:var(--danger)">'+U.icon('x',12)+'</button>' +
        '</li>';
      }).join('');
      return '<div class="todo'+(done?' done':'')+'" id="task-'+U.esc(r.uid)+'">' +
        '<input type="checkbox" class="checkbox" data-toggle="'+U.esc(r.uid)+'"'+(done?' checked':'')+' title="Tandai selesai">' +
        '<div class="txt">' +
          '<div class="title">'+U.esc(r.itemName)+'</div>' +
          '<div class="meta">' +
            '<span class="chip">'+U.esc(r.taskId||'')+'</span>' +
            (r.tags||[]).map(function(t){ return '<span class="chip">'+U.esc(t)+'</span>'; }).join('') +
            (r.workspace ? '<span class="chip">'+U.esc(r.workspace)+'</span>' : '') +
          '</div>' +
          (subs ? '<ul class="subtasks">'+subs+'</ul>' : '') +
        '</div>' +
        '<div class="row" style="flex-wrap:nowrap">' +
          '<button class="btn icon ghost" data-sub-add="'+U.esc(r.uid)+'" title="Tambah subtask">'+U.icon('plus',15)+'</button>' +
          '<button class="btn icon ghost" data-todo-del="'+U.esc(r.uid)+'" title="Hapus todo" style="color:var(--danger)">'+U.icon('trash',15)+'</button>' +
        '</div>' +
      '</div>';
    }).join('');
    return '<div class="row" style="margin-bottom:10px">' +
        '<input class="input" type="date" id="td-date" style="max-width:180px" value="'+U.esc(state.todoDate)+'">' +
        '<span class="badge">'+U.n0(todos.length)+' todo</span>' +
      '</div>' +
      '<div class="row" style="margin-bottom:14px">' +
        '<input class="input" id="td-task" placeholder="Tugas baru…" style="max-width:300px">' +
        '<input class="input" id="td-tags" placeholder="tag, dipisah koma" style="max-width:200px">' +
        '<input class="input" id="td-ws" list="dl-ws" placeholder="workspace" style="max-width:140px">' + datalist('dl-ws', ['WORK','PERSONAL']) +
        '<button class="btn" id="td-add">'+U.icon('plus')+' Tambah</button>' +
      '</div>' +
      (items || '<div class="empty">Tidak ada todo untuk tanggal ini.</div>');
  }

  function updateTodo(uid, mutate){
    var r = state.rows.filter(function(x){ return x.uid === uid; })[0];
    if (!r) return Promise.resolve();
    mutate(r);
    r.editedAt = new Date().toISOString();
    return API.sync(TABLE, [r]);
  }

  function addTodoFor(date, task, tags, ws, silent){
    if (!tags || !tags.length) tags = ['TASK'];
    var now = new Date().toISOString();
    var rec = {
      uid: U.genUID('PCITODO'), id: Date.now(),
      taskId: 'SKATE-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
      itemName: task, tglKirim: date, createdAt: now,
      status: 'PENDING', workspace: ws || 'WORK', tags: tags,
      no: 'TD-' + Math.floor(Math.random() * 1000), subtasks: []
    };
    return API.sync(TABLE, [rec]).then(function(){
      if (!silent) U.toast('Todo ditambahkan (' + date + ').', 'ok');
      return refresh(renderAll);
    });
  }

  function wireTodo(root){
    var d = U.$('#td-date', root);
    if (d) d.onchange = function(){ state.todoDate = d.value || U.todayISO(); var v=U.$('#td-view', root); if(v) v.innerHTML = todoHTML(); wireTodo(root); };
    var add = U.$('#td-add', root);
    if (add) add.onclick = function(){
      var task = U.$('#td-task').value.trim();
      if (!task){ U.toast('Tulis tugasnya dulu.', 'err'); return; }
      var tags = U.$('#td-tags').value.split(',').map(function(t){ return t.trim().toUpperCase(); }).filter(Boolean);
      var ws = U.$('#td-ws').value.trim() || 'WORK';
      addTodoFor(state.todoDate, task, tags, ws).then(function(){
        U.$('#td-task').value = ''; U.$('#td-tags').value = '';
      }).catch(function(e){ U.toast('Gagal menambah todo: '+e.message, 'err'); });
    };
    U.$$('[data-toggle]', root).forEach(function(cb){
      cb.onchange = function(){
        var uid = cb.getAttribute('data-toggle');
        updateTodo(uid, function(r){ r.status = (r.status === 'DONE') ? 'PENDING' : 'DONE'; })
          .then(function(){ return refresh(renderAll); })
          .catch(function(e){ U.toast('Gagal mengubah status: '+e.message, 'err'); });
      };
    });
    U.$$('[data-todo-del]', root).forEach(function(b){
      b.onclick = function(){
        var uid = b.getAttribute('data-todo-del');
        if (!window.confirm('Hapus todo ini?')) return;
        API.del(TABLE, [uid]).then(function(){
          U.toast('Todo dihapus.', 'ok');
          return refresh(renderAll);
        }).catch(function(e){ U.toast('Gagal menghapus: '+e.message, 'err'); });
      };
    });
    U.$$('[data-sub-add]', root).forEach(function(b){
      b.onclick = function(){
        var uid = b.getAttribute('data-sub-add');
        var text = window.prompt('Subtask baru:');
        if (!text) return;
        updateTodo(uid, function(r){
          r.subtasks = r.subtasks || [];
          r.subtasks.push({ id: Date.now(), text: text, status: 'PENDING', createdAt: new Date().toISOString() });
        }).then(function(){ return refresh(renderAll); })
          .catch(function(e){ U.toast('Gagal menambah subtask: '+e.message, 'err'); });
      };
    });
    U.$$('[data-sub-toggle]', root).forEach(function(cb){
      cb.onchange = function(){
        var parts = cb.getAttribute('data-sub-toggle').split('|');
        var uid = parts[0], sid = Number(parts[1]);
        updateTodo(uid, function(r){
          (r.subtasks||[]).forEach(function(s){
            if (Number(s.id) === sid) s.status = (s.status === 'DONE') ? 'PENDING' : 'DONE';
          });
        }).then(function(){ return refresh(renderAll); })
          .catch(function(e){ U.toast('Gagal mengubah subtask: '+e.message, 'err'); });
      };
    });
    U.$$('[data-sub-del]', root).forEach(function(b){
      b.onclick = function(){
        var parts = b.getAttribute('data-sub-del').split('|');
        var uid = parts[0], sid = Number(parts[1]);
        updateTodo(uid, function(r){
          r.subtasks = (r.subtasks||[]).filter(function(s){ return Number(s.id) !== sid; });
        }).then(function(){ return refresh(renderAll); })
          .catch(function(e){ U.toast('Gagal menghapus subtask: '+e.message, 'err'); });
      };
    });
  }

  // ─────────────────── CALENDAR (Fase 5, port acuan) ───────────────────
  // port getRecordsForDate: record milik tanggal bila tglKirim/tglSJ/kembali
  // === 'YYYY-MM-DD'; workspace + pencarian; urut priority desc.
  function calRecordsFor(dateStr){
    var q = state.cal.q.toLowerCase();
    return state.rows.filter(function(r){
      if (r.tglKirim !== dateStr && r.tglSJ !== dateStr && r.kembali !== dateStr) return false;
      if (state.cal.ws !== 'ALL' && (r.workspace || 'WORK') !== state.cal.ws) return false;
      if (q && String(r.itemName || '').toLowerCase().indexOf(q) < 0 &&
              String(r.no == null ? '' : r.no).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function(a, b){ return (b.priority || 0) - (a.priority || 0); });
  }

  function pad2(n){ return String(n).padStart(2, '0'); }
  function isoOf(y, m, d){ return y + '-' + pad2(m + 1) + '-' + pad2(d); }

  function wsDot(rows){
    var work = 0, personal = 0;
    rows.forEach(function(r){ if ((r.workspace || 'WORK') === 'WORK') work++; else personal++; });
    if (work && personal) return 'linear-gradient(90deg,' + WS_COLOR.WORK + ' 50%,' + WS_COLOR.PERSONAL + ' 50%)';
    if (work) return WS_COLOR.WORK;
    if (personal) return WS_COLOR.PERSONAL;
    return '';
  }

  function calMonthHTML(){
    var ref = state.cal.ref;
    var y = ref.getFullYear(), m = ref.getMonth();
    var firstDay = new Date(y, m, 1).getDay(); // port acuan (Minggu = 0)
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var todayIso = U.todayISO();

    var cells = '';
    for (var b = 0; b < firstDay; b++) cells += '<div class="cal-cell cal-blank"></div>';
    var counts = {};
    for (var d = 1; d <= daysInMonth; d++) {
      var iso = isoOf(y, m, d);
      var recs = calRecordsFor(iso);
      counts[iso] = recs.length;
      var sel = state.cal.sel === iso;
      var dot = wsDot(recs);
      cells += '<div class="cal-cell' + (sel ? ' cal-sel' : '') + (iso === todayIso ? ' cal-today' : '') + '"' +
        ' data-cal-day="' + iso + '" title="' + recs.length + ' record">' +
        '<span class="cal-num">' + d + '</span>' +
        (recs.length ? '<span class="cal-badge">' + recs.length + '</span>' +
          '<span class="cal-dot" style="background:' + dot + '"></span>' : '') +
        '</div>';
    }
    var head = '<div class="toolbar">' +
      '<div class="tb-group">' +
      '<button class="btn ghost icon" data-cal-nav="-1" title="Bulan sebelumnya">' + U.icon('chevron-left',16) + '</button>' +
      '<span class="badge" id="cal-label" style="font-weight:700">' + MONTHS_ID[m] + ' ' + y + '</span>' +
      '<button class="btn ghost icon" data-cal-nav="1" title="Bulan berikutnya">' + U.icon('chevron-right',16) + '</button>' +
      '<input class="input" id="cal-year" type="number" min="2000" max="2100" value="' + y + '" style="width:90px" title="Tahun (Enter untuk lompat)">' +
      '</div>' +
      U.selHTML('cal-mode', [{ id:'MONTH', label:'Tampilan Bulan' }, { id:'YEAR', label:'Tampilan Tahun' }], state.cal.mode) +
      '<span class="tb-spacer"></span>' +
      '<span class="badge">Workspace</span>' + wsSel('cal') +
      '<input class="input" id="cal-q" placeholder="Cari item/no…" value="' + U.esc(state.cal.q) + '" style="width:190px">' +
    '</div>';
    var grid = '<div class="cal-grid" id="cal-grid">' +
      DAYS_ID.map(function (dn) { return '<div class="cal-dow">' + dn + '</div>'; }).join('') +
      cells + '</div>';
    return head + grid + calDayPanel();
  }

  function calYearHTML(){
    var y = state.cal.ref.getFullYear();
    var cells = '';
    for (var m = 0; m < 12; m++) {
      var n = state.rows.filter(function (r) {
        if (!r.tglKirim) return false;
        var p = String(r.tglKirim).split('-');
        return Number(p[0]) === y && (Number(p[1]) - 1) === m; // port renderYearView (tglKirim per bulan)
      }).length;
      cells += '<div class="cal-cell cal-month' + (n ? ' cal-has' : '') + '" data-cal-month="' + m + '" title="' + n + ' record tglKirim">' +
        '<span class="cal-num" style="font-size:12px">' + MONTHS_ID[m].slice(0, 3) + '</span>' +
        (n ? '<span class="cal-badge">' + n + '</span>' : '') +
        '</div>';
    }
    return '<div class="toolbar">' +
      '<div class="tb-group">' +
      '<span class="badge" style="font-weight:700">TAHUN ' + y + '</span>' +
      '<input class="input" id="cal-year" type="number" min="2000" max="2100" value="' + y + '" style="width:90px" title="Tahun (Enter untuk lompat)">' +
      '</div>' +
      U.selHTML('cal-mode', [{ id:'MONTH', label:'Tampilan Bulan' }, { id:'YEAR', label:'Tampilan Tahun' }], state.cal.mode) +
      '<span class="tb-spacer"></span>' +
      '<span class="badge">Workspace</span>' + wsSel('cal') +
    '</div>' +
    '<div class="cal-grid" id="cal-grid" style="grid-template-columns:repeat(4,1fr)">' + cells + '</div>';
  }

  // Fase 6: pil workspace chipped → combobox (semua / WORK / PERSONAL)
  function wsSel(scope){
    var s = scope === 'cal' ? state.cal.ws : state.sum.ws;
    return U.selHTML(scope + '-ws', [
      { id:'ALL', label:'Semua' },
      { id:'WORK', label:'WORK' },
      { id:'PERSONAL', label:'HOME' }
    ], s);
  }

  // panel hari terpilih: daftar record + quick-add todo (port quickAdd
  // acuan: tglKirim = tanggal hari terpilih)
  function calDayPanel(){
    if (!state.cal.sel) return '<div class="empty" style="margin-top:10px">Klik tanggal untuk melihat record & tambah todo.</div>';
    var recs = calRecordsFor(state.cal.sel);
    var items = recs.map(function (r) {
      var kind = isTodo(r) ? 'TODO ' + (r.status || '') : 'SJ #' + r.no;
      var c = (r.workspace || 'WORK') === 'WORK' ? WS_COLOR.WORK : WS_COLOR.PERSONAL;
      return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line);align-items:baseline">' +
        '<span class="chip" style="background:' + c + ';color:#fff">' + U.esc(kind) + '</span>' +
        '<b style="margin-left:6px">' + U.esc(r.itemName || r.itemCode || r.uid) + '</b>' +
        '<span style="color:var(--ink-dim);font-size:12px">' + U.esc(r.taskId || r.itemCode || '') + '</span>' +
      '</div>';
    }).join('');
    return '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">' +
      '<div class="row" style="flex-wrap:wrap;margin-bottom:8px">' +
        '<span class="badge" id="cal-sel-label">' + U.esc(state.cal.sel) + ' — ' + recs.length + ' record</span>' +
        '<input class="input" id="cal-task" placeholder="Tugas baru untuk tanggal ini…" style="max-width:280px">' +
        '<input class="input" id="cal-tags" placeholder="tag, koma" style="max-width:160px">' +
        '<input class="input" id="cal-ws" list="dl-cws" placeholder="WORK" style="max-width:110px">' + datalist('dl-cws', ['WORK', 'PERSONAL']) +
        '<button class="btn" id="cal-add">' + U.icon('plus') + ' Tambah Todo</button>' +
      '</div>' +
      (items || '<div class="empty">Tidak ada record pada tanggal ini.</div>') +
    '</div>';
  }

  function calHTML(){
    return '<div id="cal-body">' + (state.cal.mode === 'MONTH' ? calMonthHTML() : calYearHTML()) + '</div>';
  }

  function wireCal(root){
    U.$$('[data-cal-nav]', root).forEach(function (b) {
      b.onclick = function () {
        state.cal.ref.setMonth(state.cal.ref.getMonth() + Number(b.getAttribute('data-cal-nav'))); // port changeMonth
        state.cal.sel = null;
        renderCal();
      };
    });
    // Fase 6: mode tampilan + workspace via combobox
    var calMode = U.$('#cal-mode', root);
    if (calMode) calMode.onchange = function () {
      state.cal.mode = calMode.value; // port toggleViewMode
      state.cal.sel = null;
      renderCal();
    };
    var calWs = U.$('#cal-ws', root);
    if (calWs) calWs.onchange = function () {
      state.cal.ws = calWs.value; // port setWorkspace
      renderCal();
    };
    U.$$('[data-cal-day]', root).forEach(function (el) {
      el.onclick = function () {
        state.cal.sel = el.getAttribute('data-cal-day');
        renderCal();
      };
    });
    U.$$('[data-cal-month]', root).forEach(function (el) {
      el.onclick = function () {
        state.cal.ref.setMonth(Number(el.getAttribute('data-cal-month')));
        state.cal.mode = 'MONTH';
        renderCal();
      };
    });
    var y = U.$('#cal-year', root);
    if (y) y.onkeydown = function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var n = parseInt(y.value, 10);
        if (!isNaN(n) && n > 1999 && n < 2101) { state.cal.ref.setFullYear(n); state.cal.sel = null; renderCal(); }
        else U.toast('Tahun tidak valid.', 'err');
      }
    };
    var cq = U.$('#cal-q', root);
    if (cq) cq.oninput = function () { state.cal.q = cq.value; renderCal(); var nq = U.$('#cal-q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } };
    var add = U.$('#cal-add', root);
    if (add) add.onclick = function () {
      var task = U.$('#cal-task').value.trim();
      if (!task) { U.toast('Tulis tugasnya dulu.', 'err'); return; }
      var tags = U.$('#cal-tags').value.split(',').map(function (t) { return t.trim().toUpperCase(); }).filter(Boolean);
      var ws = U.$('#cal-ws').value.trim().toUpperCase() || 'WORK';
      addTodoFor(state.cal.sel, task, tags, ws).then(function () {
        U.$('#cal-task').value = ''; U.$('#cal-tags').value = '';
      }).catch(function (e) { U.toast('Gagal menambah todo: ' + e.message, 'err'); });
    };
    var task = U.$('#cal-task', root);
    if (task) task.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = U.$('#cal-add'); if (b) b.click(); } };
  }

  // ─────────────────── SUMMARY (Fase 5, port acuan) ───────────────────
  // port getData: filter tglKirim per viewMode + workspace; statistik & tab;
  // paginasi 20/hal.
  function sumData(){
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var todayStr = U.todayISO();
    var filtered = state.rows.filter(function (item) {
      if (!item.tglKirim) return false;
      if (state.sum.ws !== 'ALL' && (item.workspace || 'WORK') !== state.sum.ws) return false;
      var p = String(item.tglKirim).split('-');
      var iy = Number(p[0]), im = Number(p[1]) - 1, id = p[2];
      if (state.sum.mode === 'DAILY') return item.tglKirim === todayStr;
      if (state.sum.mode === 'MONTHLY') return iy === y && im === m;
      if (state.sum.mode === 'YEARLY') return iy === y;
      if (state.sum.mode === 'RANGE') return item.tglKirim >= state.sum.start && item.tglKirim <= state.sum.end;
      return true;
    });
    var total = filtered.length;
    var completedCount = filtered.filter(function (i) { return i.status === 'DONE' && !i.isDeleted; }).length;
    var pendingCount = filtered.filter(function (i) { return i.status !== 'DONE' && !i.isDeleted; }).length;
    var deletedCount = filtered.filter(function (i) { return i.isDeleted; }).length;
    var rate = total > 0 ? Math.round((completedCount / ((total - deletedCount) || 1)) * 100) : 0;
    var tabFiltered = filtered.filter(function (item) {
      if (state.sum.tab === 'PENDING') return item.status !== 'DONE' && !item.isDeleted;
      if (state.sum.tab === 'DONE') return item.status === 'DONE' && !item.isDeleted;
      if (state.sum.tab === 'DELETED') return item.isDeleted === true;
      return true;
    });
    var totalPages = Math.ceil(tabFiltered.length / ITEMS_PER_PAGE);
    var startIdx = (state.sum.page - 1) * ITEMS_PER_PAGE;
    var paginated = tabFiltered.slice(startIdx, startIdx + ITEMS_PER_PAGE);
    return { total: total, completedCount: completedCount, pendingCount: pendingCount,
             deletedCount: deletedCount, rate: rate, items: paginated,
             totalPages: totalPages, tabCount: tabFiltered.length };
  }

  function statCard(label, val, color){
    return '<div class="card" style="flex:1;min-width:110px;margin:0"><div class="card-b" style="text-align:center;padding:10px">' +
      '<div style="font:800 20px var(--mono);color:' + (color || 'var(--accent)') + '" data-sum="' + label + '">' + val + '</div>' +
      '<div style="font-size:11px;color:var(--ink-dim);letter-spacing:1px">' + label + '</div>' +
    '</div></div>';
  }

  function sumHTML(){
    var s = sumData();
    // Fase 6: 4 tombol mode chipped → combobox mode; input rentang muncul
    // hanya saat mode RANGE.
    var modeSel = U.selHTML('sum-mode', [
      { id:'DAILY', label:'DAILY — hari ini' },
      { id:'MONTHLY', label:'MONTHLY — bulan ini' },
      { id:'YEARLY', label:'YEARLY — tahun ini' },
      { id:'RANGE', label:'RANGE — rentang' }
    ], state.sum.mode);
    var rangeInput = state.sum.mode === 'RANGE'
      ? '<span class="badge">Rentang</span>' +
        '<input class="input" type="date" id="sum-start" value="' + U.esc(state.sum.start) + '" style="width:140px">' +
        '<span>&ndash;</span>' +
        '<input class="input" type="date" id="sum-end" value="' + U.esc(state.sum.end) + '" style="width:140px">'
      : '';
    var tabSel = U.selHTML('sum-tab', [
      { id:'ALL', label:'Semua tab' },
      { id:'PENDING', label:'PENDING' },
      { id:'DONE', label:'DONE' },
      { id:'DELETED', label:'DELETED' }
    ], state.sum.tab);
    var items = s.items.map(function (r) {
      var ws = r.workspace || 'WORK';
      var c = WS_COLOR[ws] || WS_COLOR.WORK;
      var st = r.isDeleted ? 'DELETED' : (r.status === 'DONE' ? 'DONE' : 'PENDING');
      return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)" data-sum-item="' + U.esc(r.uid) + '">' +
        '<span class="chip" style="background:' + c + ';color:#fff">' + U.esc(ws) + '</span>' +
        '<b style="margin-left:6px">' + U.esc(r.itemName) + '</b>' +
        '<span class="chip">' + U.esc(r.taskId || '') + '</span>' +
        (r.tags || []).map(function (t) { return '<span class="chip">' + U.esc(t) + '</span>'; }).join('') +
        '<span class="badge" data-sum-status="' + st + '">' + st + '</span>' +
        '<span style="color:var(--ink-dim);font-size:12px">' + U.esc(r.tglKirim || '') + '</span>' +
      '</div>';
    }).join('');
    var pager = s.totalPages > 1
      ? '<div class="pager" style="margin-top:8px">' +
        '<button class="btn ghost icon" data-sum-page="prev"' + (s.page <= 1 ? ' disabled' : '') + '>&lsaquo;</button>' +
        '<span class="badge" id="sum-page-info">Hal. ' + U.n0(state.sum.page) + ' / ' + U.n0(s.totalPages) + '</span>' +
        '<button class="btn ghost icon" data-sum-page="next"' + (s.page >= s.totalPages ? ' disabled' : '') + '>&rsaquo;</button>' +
        '<span class="badge">' + U.n0(s.tabCount) + ' item pada tab</span>' +
      '</div>'
      : '';
    return '<div class="toolbar">' + modeSel + rangeInput +
        '<span class="tb-spacer"></span>' +
        '<span class="badge">Workspace</span>' + wsSel('sum') + '</div>' +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr));margin-bottom:12px">' +
        statCard('TOTAL', U.n0(s.total)) +
        statCard('DONE', U.n0(s.completedCount), 'var(--ok, #2ecc71)') +
        statCard('PENDING', U.n0(s.pendingCount), '#e67e22') +
        statCard('DELETED', U.n0(s.deletedCount), 'var(--danger)') +
        statCard('RATE', s.rate + '%') +
      '</div>' +
      '<div class="toolbar">' + tabSel + '</div>' +
      (s.items.length ? '<div id="sum-items">' + items + '</div>' : '<div class="empty">Tidak ada item untuk filter ini.</div>') +
      pager;
  }

  function wireSum(root){
    var mode = U.$('#sum-mode', root);
    if (mode) mode.onchange = function () { state.sum.mode = mode.value; state.sum.page = 1; renderSum(); }; // port setView
    var tab = U.$('#sum-tab', root);
    if (tab) tab.onchange = function () { state.sum.tab = tab.value; state.sum.page = 1; renderSum(); }; // port setTab
    var ws = U.$('#sum-ws', root);
    if (ws) ws.onchange = function () { state.sum.ws = ws.value; state.sum.page = 1; renderSum(); };
    U.$$('[data-sum-page]', root).forEach(function (b) {
      b.onclick = function () {
        var act = b.getAttribute('data-sum-page');
        if (act === 'prev') state.sum.page = Math.max(1, state.sum.page - 1);
        else state.sum.page = state.sum.page + 1;
        renderSum();
      };
    });
    ['sum-start', 'sum-end'].forEach(function (id) {
      var el = U.$('#' + id, root);
      if (el) el.onchange = function () {
        state.sum.start = (U.$('#sum-start') || {}).value || '';
        state.sum.end = (U.$('#sum-end') || {}).value || '';
        state.sum.page = 1;
        renderSum();
      };
    });
  }

  // ─────────────────────────── CONFIG ───────────────────────────
  function configHTML(){
    return '<div style="text-align:center;padding:26px 10px">' +
      '<div style="font:800 18px var(--mono);color:var(--accent);letter-spacing:2px;margin-bottom:8px">KONFIGURASI</div>' +
      '<p style="color:var(--ink-dim);max-width:420px;margin:0 auto">Modul konfigurasi PCI To Do menyusul di fase berikutnya. '+
      'Parameter tinggal di server — tidak ada pengaturan yang hilang saat cache browser dibersihkan.</p>' +
      '<div style="margin-top:14px"><span class="badge">STATUS::FASE_5</span></div>' +
    '</div>';
  }

  // ─────────────────────────── RENDER ───────────────────────────
  function renderForm(){
    var host = U.$('#form-body');
    if (host) host.innerHTML = formHTML();
    var save = U.$('#f-save');
    if (save) save.onclick = saveForm;
    var cancel = U.$('#f-cancel');
    if (cancel) cancel.onclick = cancelEdit;
  }
  function renderTable(){
    var host = U.$('#t-view');
    if (host) host.innerHTML = tableHTML();
    wireTable(document);
  }
  function renderTodo(){
    var host = U.$('#td-view');
    if (host) host.innerHTML = todoHTML();
    wireTodo(document);
  }
  function renderCal(){
    var host = U.$('#cal-view');
    if (host) host.innerHTML = calHTML();
    wireCal(document);
  }
  function renderSum(){
    var host = U.$('#sum-view');
    if (host) host.innerHTML = sumHTML();
    wireSum(document);
  }
  function renderAll(){
    renderForm();
    renderTable();
    renderTodo();
    renderCal();
    renderSum();
    U.wireSections(document);
  }

  Views.pcitodo = {
    // slot harness/uji
    calState: function(){ return state.cal; },
    sumData: sumData,
    ioImportData: function (kind, data) { return ioImportData(kind, data); }, // hook uji Fase 5
    ioState: function(){ return { lastExport: state.lastExport, lastImport: state.lastImport }; },
    render: function (main) {
      main.innerHTML =
        '<h2 style="margin:4px 0 14px">PCI To Do</h2>' +
        '<section class="card" id="pcitodo-form-card" data-sec="pcitodo-form">' +
          '<div class="card-h" data-sec-toggle="pcitodo-form"><h3>'+U.icon('clipboard')+' Input Record</h3>'+
          '<span class="card-sub" id="form-mode"></span>'+
          '<span class="chev ico">'+U.icon('chevron-down')+'</span></div>' +
          '<div class="card-b" id="form-body"></div>' +
        '</section>' +
        '<section class="card" id="pcitodo-table-card" data-sec="pcitodo-table">' +
          '<div class="card-h" data-sec-toggle="pcitodo-table"><h3>'+U.icon('table')+' Data SJ</h3>'+
          '<span class="chev ico">'+U.icon('chevron-down')+'</span></div>' +
          '<div class="card-b" id="t-view"></div>' +
        '</section>' +
        '<section class="card" id="pcitodo-todo-card" data-sec="pcitodo-todo">' +
          '<div class="card-h" data-sec-toggle="pcitodo-todo"><h3>'+U.icon('check')+' TodoList</h3>'+
          '<span class="chev ico">'+U.icon('chevron-down')+'</span></div>' +
          '<div class="card-b" id="td-view"></div>' +
        '</section>' +
        '<section class="card" id="pcitodo-cal-card" data-sec="pcitodo-cal">' +
          '<div class="card-h" data-sec-toggle="pcitodo-cal"><h3>'+U.icon('calendar')+' Kalender</h3>'+
          '<span class="chev ico">'+U.icon('chevron-down')+'</span></div>' +
          '<div class="card-b" id="cal-view"></div>' +
        '</section>' +
        '<section class="card" id="pcitodo-sum-card" data-sec="pcitodo-sum">' +
          '<div class="card-h" data-sec-toggle="pcitodo-sum"><h3>'+U.icon('dashboard')+' Ringkasan</h3>'+
          '<span class="chev ico">'+U.icon('chevron-down')+'</span></div>' +
          '<div class="card-b" id="sum-view"></div>' +
        '</section>' +
        '<section class="card" id="pcitodo-config-card" data-sec="pcitodo-config">' +
          '<div class="card-h" data-sec-toggle="pcitodo-config"><h3>'+U.icon('settings')+' Konfigurasi</h3>'+
          '<span class="chev ico">'+U.icon('chevron-down')+'</span></div>' +
          '<div class="card-b">'+configHTML()+'</div>' +
        '</section>';

      // enter pada input task = tambah
      var taskInput = U.$('#td-task');
      if (taskInput) taskInput.onkeydown = function(e){ if (e.key === 'Enter'){ e.preventDefault(); var b=U.$('#td-add'); if(b) b.click(); } };

      var mode = U.$('#form-mode');
      if (mode) mode.textContent = state.editUID ? ('mengedit '+state.editUID) : '';

      refresh(renderAll).catch(function(e){
        U.toast('Gagal memuat data pcitodo: '+e.message, 'err');
      });
      U.wireSections(document);
    }
  };
})();
