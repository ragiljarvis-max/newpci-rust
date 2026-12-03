/* NEWPCI views/pciadjsp.js — PCI Adjust SP (Fase 4), port acuan/js/pciadjsp.
 * Field mengikuti pciadjsp-forms.js (executeRegistration) + pciadjsp-master.js
 * defaults: uid, tanggal, groupID, itemCode, itemName, qty, oem, subIO, locator,
 * jenis, untuk, note. UID pola acuan: PCIADJSP-<epoch>-<rand4>; sortConfig acuan:
 * tanggal desc. (table-config acuan menampilkan kolom 'notes' padahal form
 * menulis 'note' — di sini mengikuti form, sumber penulisan data.)
 */
(function () {
  'use strict';
  Views.pciadjsp = Views.makeApp({
    id: 'pciadjsp',
    title: 'PCI Adjust SP',
    table: 'pciadjsp',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIADJSP',
    saveLabel: 'Daftarkan Adjust SP',
    formTitle: 'Adjustment SP Registry',
    sort: { key: 'tanggal', dir: 'desc' },
    // IO acuan: -database-import/export-{csv,excel,json}.js; alias = defaults
    // fuzzy acuan (target diselaraskan ke kunci form); export excel acuan
    // memakai nama PCIADJSPDISI_DMP_…
    io: {
      fuzzy: { 'system id': 'uid', 'tgl': 'tanggal', 'date': 'tanggal', 'group': 'groupID',
               'item code': 'itemCode', 'kode barang': 'itemCode', 'item name': 'itemName',
               'nama barang': 'itemName', 'quantity': 'qty', 'keterangan': 'note' },
      systemKeys: ['uid', 'tanggal', 'groupID', 'itemCode', 'itemName', 'qty', 'oem', 'subIO', 'locator', 'jenis', 'untuk', 'note'],
      numericKeys: ['no', 'qty'],
      matchKey: null,
      dateKey: 'tanggal',
      exportPrefix: 'PCIADJSP',
      exportPrefixXls: 'PCIADJSPDISI_DMP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    },
    fields: [
      { key: 'tanggal',  label: 'Tanggal',   type: 'date' },
      { key: 'groupID',  label: 'Group ID',  type: 'number', def: 1 },
      { key: 'itemCode', label: 'Kode Item', type: 'text' },
      { key: 'itemName', label: 'Nama Item', type: 'text' },
      { key: 'qty',      label: 'Qty',       type: 'number', def: 1 },
      { key: 'oem',      label: 'OEM',       type: 'text', ph: 'oem / merek' },
      { key: 'subIO',    label: 'Sub IO',    type: 'text', ph: 'subinventory' },
      { key: 'locator',  label: 'Locator',   type: 'text', ph: 'storage locator' },
      { key: 'jenis',    label: 'Jenis',     type: 'list', options: ['PCIADJSPDISI', 'UPGRADE', 'REPAIR', 'MAINTENANCE'] },
      { key: 'untuk',    label: 'Untuk',     type: 'text', ph: 'tujuan adjust' },
      { key: 'note',     label: 'Catatan',   type: 'text', ph: 'catatan' }
    ],
    columns: [
      { key: 'tanggal',  label: 'Tanggal', type: 'date' },
      { key: 'groupID',  label: 'Group ID' },
      { key: 'itemCode', label: 'Kode Item' },
      { key: 'itemName', label: 'Nama Item' },
      { key: 'qty',      label: 'Qty' },
      { key: 'oem',      label: 'OEM' },
      { key: 'subIO',    label: 'Sub IO' },
      { key: 'locator',  label: 'Locator' },
      { key: 'jenis',    label: 'Jenis' },
      { key: 'untuk',    label: 'Untuk' },
      { key: 'note',     label: 'Catatan' }
    ]
  });
})();
