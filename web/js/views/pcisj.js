/* NEWPCI views/pcisj.js — PCI SJ (Fase 2), port acuan/js/pcisj.
 * Field & nilai master mengikuti pcisj-forms.js + pcisj-master.js:
 * uid, tglSJ, jenisSJ, noSJ, itemCode, itemName, qty, uom, subIo, locator,
 * to, deliveryStatus, requestor, butuhAdjust (Y/N), sudahAdjust (Y/N),
 * timestamp. UID pola acuan: PCISJ-<epoch>-<rand4>.
 */
(function () {
  'use strict';
  Views.pcisj = Views.makeApp({
    id: 'pcisj',
    graphs: {
      field: 'deliveryStatus',
      title: 'Distribusi Status SJ',
      states: { 'Planned': '#3498db', 'Delivered': '#2ecc71', 'Pending': '#f1c40f', 'Salah Kirim': '#e67e22', 'Cancelled': '#e74c3c', 'Tidak Terkirim': '#7f8c8d' }
    },
    title: 'PCI SJ',
    table: 'pcisj',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger); wipe pindah ke sini
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCISJ',
    tsKey: 'timestamp',
    uniqueKey: 'noSJ',
    uniqueLabel: 'No SJ',
    saveLabel: 'Daftarkan SJ',
    formTitle: 'Surat Jalan Registry',
    sort: { key: 'tglSJ', dir: 'desc' }, // sortConfig acuan
    // IO acuan pcisj: -database-import/export-{csv,excel,json} + pdf umum.
    // Alias fuzzy default: name/code/tanggal pembuatan sj/nomor surat jalan/adjustment needed.
    io: {
      fuzzy: { 'uid': 'uid', 'system id': 'uid',
               'name': 'itemName', 'item name': 'itemName', 'nama barang': 'itemName',
               'code': 'itemCode', 'item code': 'itemCode', 'kode': 'itemCode',
               'tanggal pembuatan sj': 'tglSJ', 'tanggal sj': 'tglSJ', 'date': 'tglSJ',
               'nomor surat jalan': 'noSJ', 'no sj': 'noSJ', 'no surat jalan': 'noSJ',
               'jenis sj': 'jenisSJ', 'jenis': 'jenisSJ', 'type': 'jenisSJ',
               'qty': 'qty', 'quantity': 'qty',
               'uom': 'uom', 'unit': 'uom',
               'sub io': 'subIo', 'subio': 'subIo',
               'locator': 'locator', 'location': 'locator',
               'tujuan': 'to', 'to': 'to',
               'status': 'deliveryStatus', 'status delivery': 'deliveryStatus',
               'requestor': 'requestor',
               'adjustment needed': 'butuhAdjust', 'b-adj': 'butuhAdjust',
               's-adj': 'sudahAdjust' },
      systemKeys: ['uid', 'tglSJ', 'jenisSJ', 'noSJ', 'itemCode', 'itemName', 'qty', 'uom', 'subIo', 'locator', 'to', 'deliveryStatus', 'requestor', 'butuhAdjust', 'sudahAdjust'],
      numericKeys: ['qty'],
      matchKey: 'noSJ',
      dateKey: 'tglSJ',
      exportPrefix: 'PCISJ',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf']
    },
    fields: [
      { key: 'tglSJ',          label: 'Tgl SJ',         type: 'date' },
      { key: 'jenisSJ',        label: 'Jenis SJ',       type: 'list', options: ['EAMS', 'ERP', 'MANUAL', 'PORTAL'] },
      { key: 'noSJ',           label: 'No SJ',          type: 'text', ph: 'nomor SJ' },
      { key: 'itemCode',       label: 'Kode Item',      type: 'text' },
      { key: 'itemName',       label: 'Nama Item',      type: 'text' },
      { key: 'qty',            label: 'Qty',            type: 'number', def: 1 },
      { key: 'uom',            label: 'UoM',            type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'subIo',          label: 'Sub IO',         type: 'list', options: ['PKN', 'PKS', 'PKT'] },
      { key: 'locator',        label: 'Locator',        type: 'text', ph: 'storage locator' },
      { key: 'to',             label: 'Tujuan',         type: 'list', options: ['PL', 'PB', 'SMC', 'DMP'] },
      { key: 'deliveryStatus', label: 'Status Delivery', type: 'list', options: ['Planned', 'Pending', 'Canceled', 'Delivered'] },
      { key: 'requestor',      label: 'Requestor',      type: 'text' },
      { key: 'butuhAdjust',    label: 'Butuh Adjust',   type: 'check', hint: 'Adjustment diperlukan' },
      { key: 'sudahAdjust',    label: 'Sudah Adjust',   type: 'check', hint: 'Adjustment selesai' }
    ],
    columns: [
      { key: 'tglSJ',          label: 'Tgl SJ',  type: 'date' },
      { key: 'jenisSJ',        label: 'Jenis' },
      { key: 'noSJ',           label: 'No SJ' },
      { key: 'itemCode',       label: 'Kode' },
      { key: 'itemName',       label: 'Nama Item' },
      { key: 'qty',            label: 'Qty' },
      { key: 'uom',            label: 'UoM' },
      { key: 'subIo',          label: 'Sub IO' },
      { key: 'locator',        label: 'Locator' },
      { key: 'to',             label: 'Tujuan' },
      { key: 'deliveryStatus', label: 'Status' },
      { key: 'requestor',      label: 'Requestor' },
      { key: 'butuhAdjust',    label: 'B-Adj' },
      { key: 'sudahAdjust',    label: 'S-Adj' }
    ]
  });
})();
