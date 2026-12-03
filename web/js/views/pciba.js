/* NEWPCI views/pciba.js — PCI BA (Fase 4), port acuan/js/pciba.
 * pciba di acuan = editor dokumen RTF/WYSIWYG (pciba-create.js): file disimpan
 * {id, name, content, timestamp} di dalam VFS kabinet (localStorage). Di port
 * ini dokumen menjadi record tabel generik server: uid, name, content (HTML),
 * timestamp. UID mengikuti pola suite: PCIBA-<epoch>-<rand4>. Acuan tanpa
 * tabel server & tanpa sortConfig — default timestamp desc (dokumen terbaru).
 */
(function () {
  'use strict';
  Views.pciba = Views.makeApp({
    id: 'pciba',
    title: 'PCI BA',
    table: 'pciba',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIBA',
    tsKey: 'timestamp',
    saveLabel: 'Simpan Dokumen',
    formTitle: 'Dokumen BA (RTF Engine)',
    sort: { key: 'timestamp', dir: 'desc' },
    // IO acuan: pciba-database-import/export-{csv,excel,json}.js (db acuan =
    // {id,name,content,timestamp}; di port ini kunci form dipertahankan).
    // Nama excel acuan PCIBADISI_DMP_…
    io: {
      fuzzy: { 'name': 'name', 'nama file': 'name', 'system id': 'uid', 'content': 'content', 'isi': 'content' },
      systemKeys: ['uid', 'name', 'content', 'timestamp'],
      numericKeys: [],
      matchKey: null,
      dateKey: 'timestamp',
      exportPrefix: 'PCIBA',
      exportPrefixXls: 'PCIBADISI_DMP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    },
    fields: [
      { key: 'name',    label: 'Nama File', type: 'text', ph: 'untitled-doc' },
      { key: 'content', label: 'Konten (HTML)', type: 'area', rows: 8, ph: '<p>isi dokumen…</p>' }
    ],
    columns: [
      { key: 'name',      label: 'Nama File' },
      { key: 'timestamp', label: 'Diubah', type: 'date' },
      { key: 'content',   label: 'Konten' }
    ]
  });
})();
