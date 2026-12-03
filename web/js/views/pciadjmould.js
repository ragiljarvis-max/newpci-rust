/* NEWPCI views/pciadjmould.js — PCI Adjust Mould (Fase 4), port acuan/js/pciadjmould.
 * Field mengikuti pciadjmould-forms.js (executeRegistration) + pciadjmould-master.js
 * defaults: uid, tanggal, groupId, itemCode, itemName, tagNo, qty, oem, subIo,
 * locator, jenis, note. UID pola acuan: PCIADJMOULD-<epoch>-<rand4>.
 * SortConfig acuan menulis key 'tglSJ' yang tidak ada pada record hasil form
 * (form menulis 'tanggal') — default sort di sini 'tanggal' desc.
 */
(function () {
  'use strict';
  Views.pciadjmould = Views.makeApp({
    id: 'pciadjmould',
    title: 'PCI Adjust Mould',
    table: 'pciadjmould',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIADJMOULD',
    saveLabel: 'Daftarkan Adjust Mould',
    formTitle: 'Adjustment Mould Registry',
    sort: { key: 'tanggal', dir: 'desc' },
    // IO acuan: -database-import/export-{csv,excel,json}.js. Alias = defaults
    // fuzzy acuan; TARGET alias diselaraskan ke kunci form acuan (fuzzy acuan
    // menulis target tampilan "Tanggal"/"Item code" yang tidak dibaca tabelnya
    // sendiri — bug acuan tidak direplikasi, lihat komentar view).
    io: {
      fuzzy: { 'id': 'uid', 'date': 'tanggal', 'group': 'groupId', 'code': 'itemCode',
               'name': 'itemName', 'tag': 'tagNo', 'quantity': 'qty', 'oem': 'oem',
               'sub io': 'subIo', 'loc': 'locator', 'type': 'jenis', 'note': 'note' },
      systemKeys: ['uid', 'tanggal', 'groupId', 'itemCode', 'itemName', 'tagNo', 'qty', 'oem', 'subIo', 'locator', 'jenis', 'note'],
      numericKeys: ['no', 'qty'],
      matchKey: null,
      dateKey: 'tanggal',
      exportPrefix: 'PCIADJMOULD',
      exportPrefixXls: 'PCIADJMOULDDISI_DMP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    },
    fields: [
      { key: 'tanggal',  label: 'Tanggal',   type: 'date' },
      { key: 'groupId',  label: 'Group ID',  type: 'text', ph: 'id grup adjust' },
      { key: 'itemCode', label: 'Kode Item', type: 'text' },
      { key: 'itemName', label: 'Nama Item', type: 'text' },
      { key: 'tagNo',    label: 'Tag No',    type: 'text', ph: 'nomor tag mould' },
      { key: 'qty',      label: 'Qty',       type: 'number', def: 1 },
      { key: 'oem',      label: 'OEM',       type: 'text', ph: 'oem / merek' },
      { key: 'subIo',    label: 'Sub IO',    type: 'text', ph: 'subinventory' },
      { key: 'locator',  label: 'Locator',   type: 'text', ph: 'storage locator' },
      { key: 'jenis',    label: 'Jenis',     type: 'list', options: ['PCIADJMOULDDISI', 'UPGRADE', 'REPAIR', 'MAINTENANCE'] },
      { key: 'note',     label: 'Catatan',   type: 'text', ph: 'catatan' }
    ],
    columns: [
      { key: 'tanggal',  label: 'Tanggal', type: 'date' },
      { key: 'groupId',  label: 'Group ID' },
      { key: 'itemCode', label: 'Kode Item' },
      { key: 'itemName', label: 'Nama Item' },
      { key: 'tagNo',    label: 'Tag No' },
      { key: 'qty',      label: 'Qty' },
      { key: 'oem',      label: 'OEM' },
      { key: 'subIo',    label: 'Sub IO' },
      { key: 'locator',  label: 'Locator' },
      { key: 'jenis',    label: 'Jenis' },
      { key: 'note',     label: 'Catatan' }
    ]
  });
})();
