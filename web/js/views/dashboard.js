/* NEWPCI views/dashboard.js — beranda: status server + statistik pcitodo. */
(function () {
  'use strict';
  var TABLE = 'pcitodo';

  Views.beranda = {
    render: function (main) {
      main.innerHTML =
        '<h2 style="margin:4px 0 14px">Beranda</h2>' +
        '<div class="grid grid-2" id="dash-stats">' +
          '<div class="stat"><div class="v" id="dash-ver">…</div><div class="k">Versi Server</div></div>' +
          '<div class="stat"><div class="v" id="dash-build">…</div><div class="k">Build</div></div>' +
        '</div>' +
        '<div class="grid grid-2" style="margin-top:14px" id="dash-todo">' +
          '<div class="stat"><div class="v" id="dash-total">…</div><div class="k">PCI To Do — Total Record</div></div>' +
          '<div class="stat warn"><div class="v" id="dash-pending">…</div><div class="k">PCI To Do — Pending</div></div>' +
          '<div class="stat ok"><div class="v" id="dash-done">…</div><div class="k">PCI To Do — Selesai</div></div>' +
          '<div class="stat"><div class="v" id="dash-hari">…</div><div class="k">Terkirim Hari Ini</div></div>' +
        '</div>' +
        '<div class="card" style="margin-top:16px"><div class="card-h"><h3>'+U.icon('info-circle')+' Tentang</h3></div>' +
        '<div class="card-b"><p>NEWPCI-go — port suite PCI dari acuan (Python/JS) menjadi aplikasi single-binary Go.</p>' +
        '<p>Data tersimpan di SQLite lokal (tabel generik <code>uid, record_data</code>), diakses via <code>/api/v1/t/&lt;table&gt;</code>. Offline penuh.</p>' +
        '<p>Aplikasi aktif: <b>22 app bisnis semua</b> — <b>PCI To Do</b> + keluarga SJ/Bon (Fase 1–2), ' +
        '7 app read-mostly — <b>View Receiving/Issuing</b>, <b>OnHand SP/Mould</b>, ' +
        '<b>Detail Transaction / Mould / Per Item</b> (Fase 3), dan 11 app transaksional sisa — ' +
        '<b>Rekondisi DMP</b>, <b>Material Transaction SP/Mould</b>, <b>Notag</b>, <b>Interorg</b>, ' +
        '<b>Adjust SP/Mould</b>, <b>Shift</b>, <b>BA</b>, <b>Mould Retak</b>, <b>PDF Image</b> (Fase 4): ' +
        'form input + tabel + cari lokal + paginasi 200/halaman + sorting kolom + ekspor CSV, ' +
        'menyajikan 56.702 baris data hasil impor.</p>' +
        '<p>Fase 6: <b>launcher standalone</b> (window --app Chromium, port tetap 40211, auto-kill pemegang port, ' +
        'double-click kedua membuka window lagi) + <b>AppImage satu-klik</b> + <b>rework UI</b> ' +
        '(header + sidebar + konten, tombol chipped → dropdown/combobox).</p>' +
        '</div></div>';

      // elemen direferensikan sekali di render (view bisa ter-unmount sebelum
      // fetch selesai — tulisan setelah unmount dijaga null)
      var elVer = U.$('#dash-ver'), elBuild = U.$('#dash-build');
      var elTot = U.$('#dash-total'), elPend = U.$('#dash-pending'), elDone = U.$('#dash-done'), elHari = U.$('#dash-hari');

      API.state().then(function (st) {
        if (elVer) elVer.textContent = 'v' + (st.version || '?');
        if (elBuild) elBuild.textContent = st.build || '-';
      }).catch(function(){ if (elVer) elVer.textContent = 'offline'; });

      API.list(TABLE).then(function (rows) {
        rows = rows || [];
        var pending = 0, done = 0, today = 0;
        var todayISO = U.todayISO();
        rows.forEach(function (r) {
          if (r.status === 'DONE') done++; else if (r.status === 'PENDING') pending++;
          if (r.tglKirim === todayISO) today++;
        });
        if (elTot) elTot.textContent = U.n0(rows.length);
        if (elPend) elPend.textContent = U.n0(pending);
        if (elDone) elDone.textContent = U.n0(done);
        if (elHari) elHari.textContent = U.n0(today);
      }).catch(function (e) {
        [elTot, elPend, elDone, elHari].forEach(function(el){ if (el) el.textContent = '–'; });
        U.toast('Gagal memuat statistik pcitodo: ' + e.message, 'err');
      });
    }
  };
})();
