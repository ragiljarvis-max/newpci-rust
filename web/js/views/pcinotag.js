/* NEWPCI views/pcinotag.js — PCI Notag (Fase 4), port acuan/js/pcinotag.
 * Field mengikuti pcinotag-forms.js (executeRegistration) + pcinotag-master.js
 * defaults (jenis): uid, itemCode, itemName, qty, uom, jenis, tagLama,
 * tglTagLama, tagBaru, tglTagBaru. UID pola acuan: PCINOTAG-<epoch>-<rand4>;
 * sortConfig acuan: uid desc.
 */
(function () {
  'use strict';
  Views.pcinotag = Views.makeApp({
    id: 'pcinotag',
    title: 'PCI Notag',
    table: 'pcinotag',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCINOTAG',
    saveLabel: 'Daftarkan Ganti Tag',
    formTitle: 'Penggantian Tag Registry',
    sort: { key: 'uid', dir: 'desc' },
    // IO acuan: -database-import/export-{csv,excel,json}.js; alias = defaults
    // fuzzy acuan verbatim (target sudah = kunci form); nama excel acuan
    // PCINOTAG_…
    io: {
      fuzzy: { 'name': 'itemName', 'item name': 'itemName', 'nama barang': 'itemName',
               'code': 'itemCode', 'item code': 'itemCode', 'kode': 'itemCode',
               'quantity': 'qty', 'jumlah': 'qty', 'type': 'jenis', 'category': 'jenis',
               'unit': 'uom', 'satuan': 'uom', 'old tag': 'tagLama', 'tag asal': 'tagLama',
               'new tag': 'tagBaru', 'tag tujuan': 'tagBaru', 'old date': 'tglTagLama',
               'new date': 'tglTagBaru', 'system id': 'uid' },
      systemKeys: ['uid', 'itemCode', 'itemName', 'qty', 'uom', 'jenis', 'tagLama', 'tglTagLama', 'tagBaru', 'tglTagBaru'],
      numericKeys: ['no', 'qty'],
      matchKey: null,
      dateKey: 'tglTagBaru',
      exportPrefix: 'PCINOTAG',
      exportPrefixXls: 'PCINOTAG',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    },
    fields: [
      { key: 'itemCode',   label: 'Kode Item',  type: 'text' },
      { key: 'itemName',   label: 'Nama Item',  type: 'text' },
      { key: 'qty',        label: 'Qty',        type: 'number', def: 1 },
      { key: 'uom',        label: 'UoM',        type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'jenis',      label: 'Jenis',      type: 'list', options: ['Bon', 'Return', 'LKM', 'LSG', 'Rekondisi', 'Adjustment'] },
      { key: 'tagLama',    label: 'Tag Lama',   type: 'text', ph: 'nomor tag lama' },
      { key: 'tglTagLama', label: 'Tgl Tag Lama', type: 'date' },
      { key: 'tagBaru',    label: 'Tag Baru',   type: 'text', ph: 'nomor tag baru' },
      { key: 'tglTagBaru', label: 'Tgl Tag Baru', type: 'date' }
    ],
    columns: [
      { key: 'itemCode',   label: 'Kode Item' },
      { key: 'itemName',   label: 'Nama Item' },
      { key: 'qty',        label: 'Qty' },
      { key: 'uom',        label: 'UoM' },
      { key: 'jenis',      label: 'Jenis' },
      { key: 'tagLama',    label: 'Tag Lama' },
      { key: 'tglTagLama', label: 'Tgl Tag Lama', type: 'date' },
      { key: 'tagBaru',    label: 'Tag Baru' },
      { key: 'tglTagBaru', label: 'Tgl Tag Baru', type: 'date' }
    ]
  });
})();
