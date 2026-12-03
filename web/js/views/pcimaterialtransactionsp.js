/* NEWPCI views/pcimaterialtransactionsp.js — PCI Material Transaction SP (Fase 4),
 * port acuan/js/pcimaterialtransactionsp. App acuan import-only (CSV Excel ERP →
 * tabel); tidak punya -forms.js. Field mengikuti kolom utama di
 * pcimaterialtransactionsp-table-config.js (no, transactionType, noTransaction,
 * date, itemCode, itemName, uom, lotNum, tagNum, inQty, outQty, from*, to*, note).
 * UID pola suite (acuan tanpa generator): PCIMTSP-<epoch>-<rand4>; sortConfig
 * acuan menulis key 'Date' (header Excel) — record memakai 'date' → sort date desc.
 */
(function () {
  'use strict';
  Views.pcimaterialtransactionsp = Views.makeApp({
    id: 'pcimaterialtransactionsp',
    title: 'PCI Material Transaction SP',
    table: 'pcimaterialtransactionsp',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIMTSP',
    saveLabel: 'Daftarkan Transaksi',
    formTitle: 'Material Transaction SP (Input Manual)',
    sort: { key: 'date', dir: 'desc' },
    // guard duplikat form acuan (import-only app, form manual port): konflik
    // nomor 'no' → konfirmasi + timpa
    uniqueKey: 'no',
    uniqueLabel: 'No transaksi',
    // IO acuan: -database-import/export-{csv,excel,json} + -export-pdf.js.
    // Alias fuzzy acuan dipetakan ke KUNCI TABEL-CONFIG acuan (transactionType,
    // noTransaction, date, itemCode, … from*/to*); header ERP tak terpetakan
    // dipertahankan apa adanya. Excel .xlsx biner memakai protokol SOH/SheetJS
    // (excelMap eksplisit + konversi tanggal serial), .xls HTML-table tetap
    // lewat parser tabel — dua-protokol seperti acuan.
    io: {
      fuzzy: { 'uid': 'uid', '_uid': 'uid', 'no': 'no',
               'transaction type': 'transactionType', 'type': 'transactionType',
               'document no': 'noTransaction', 'documentno': 'noTransaction',
               'document no.': 'noTransaction', 'transaction number': 'noTransaction',
               'transaction date': 'date', 'date': 'date',
               'item code': 'itemCode', 'item': 'itemCode', 'item name': 'itemName',
               'itemdesc': 'itemName', 'description': 'itemName',
               'uom': 'uom', 'unit': 'uom', 'lot number': 'lotNum', 'lot': 'lotNum',
               'tagno': 'tagNum', 'tag no': 'tagNum',
               'qty': 'inQty', 'quantity': 'inQty', 'qty received': 'inQty', 'qty issuing': 'outQty',
               'from region': 'fromRegion', 'from io': 'fromIO', 'from sub io': 'fromSubIo',
               'from locator': 'fromLocator', 'to region': 'toRegion', 'to io': 'toIO',
               'to sub io': 'toSubIO', 'to locator': 'toLocator' },
      systemKeys: ['uid', 'no', 'transactionType', 'noTransaction', 'date', 'itemCode', 'itemName', 'uom', 'lotNum', 'tagNum', 'inQty', 'outQty', 'fromRegion', 'fromIO', 'fromSubIo', 'fromLocator', 'toRegion', 'toIO', 'toSubIO', 'toLocator', 'note'],
      numericKeys: ['no', 'qty', 'inQty', 'outQty'],
      matchKey: 'no',
      dateKey: 'date',
      exportPrefix: 'PCIMTSP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf'],
      excel: {
        excelRange: 12, // acuan: header template SOH di baris Excel ke-13 (index 12)
        excelMap: { 'Transaction Type': 'transactionType', 'Document No': 'noTransaction', 'No': 'no', 'No Transaction': 'noTransaction', 'Date': 'date', 'Transaction Date': 'date', 'Item Code': 'itemCode', 'Item Name': 'itemName', 'UOM': 'uom', 'Lot Number': 'lotNum', 'Lot Num': 'lotNum', 'Tag No': 'tagNum', 'Tag Num': 'tagNum', 'Qty Received': 'inQty', 'In Qty': 'inQty', 'Qty Issuing': 'outQty', 'Out Qty': 'outQty', 'From Region': 'fromRegion', 'From IO': 'fromIO', 'From Sub Io': 'fromSubIo', 'From Locator': 'fromLocator', 'To Region': 'toRegion', 'To IO': 'toIO', 'To Sub Io': 'toSubIO', 'To Locator': 'toLocator', 'Note': 'note' },
        dateKeys: ['date']
      }
    },
    fields: [
      { key: 'transactionType', label: 'Tipe Transaksi', type: 'text', ph: 'RECEIVING / ISSUING / …' },
      { key: 'noTransaction',   label: 'No Transaksi',   type: 'text', ph: 'nomor dokumen' },
      { key: 'date',            label: 'Tanggal',        type: 'date' },
      { key: 'itemCode',        label: 'Kode Item',      type: 'text' },
      { key: 'itemName',        label: 'Nama Item',      type: 'text' },
      { key: 'uom',             label: 'UoM',            type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'lotNum',          label: 'Lot Num',        type: 'text', ph: 'nomor lot' },
      { key: 'tagNum',          label: 'Tag Num',        type: 'text', ph: 'nomor tag' },
      { key: 'inQty',           label: 'Qty Masuk',      type: 'number', def: 0 },
      { key: 'outQty',          label: 'Qty Keluar',     type: 'number', def: 0 },
      { key: 'fromRegion',      label: 'Dari Region',    type: 'text' },
      { key: 'fromIO',          label: 'Dari IO',        type: 'text' },
      { key: 'fromSubIo',       label: 'Dari Sub IO',    type: 'text' },
      { key: 'fromLocator',     label: 'Dari Locator',   type: 'text' },
      { key: 'toRegion',        label: 'Ke Region',      type: 'text' },
      { key: 'toIO',            label: 'Ke IO',          type: 'text' },
      { key: 'toSubIO',         label: 'Ke Sub IO',      type: 'text' },
      { key: 'toLocator',       label: 'Ke Locator',     type: 'text' },
      { key: 'note',            label: 'Catatan',        type: 'text', ph: 'catatan' }
    ],
    columns: [
      { key: 'no',              label: 'No' },
      { key: 'transactionType', label: 'Tipe Transaksi' },
      { key: 'noTransaction',   label: 'No Transaksi' },
      { key: 'date',            label: 'Tanggal', type: 'date' },
      { key: 'itemCode',        label: 'Kode Item' },
      { key: 'itemName',        label: 'Nama Item' },
      { key: 'uom',             label: 'UoM' },
      { key: 'lotNum',          label: 'Lot Num' },
      { key: 'tagNum',          label: 'Tag Num' },
      { key: 'inQty',           label: 'Qty Masuk' },
      { key: 'outQty',          label: 'Qty Keluar' },
      { key: 'fromRegion',      label: 'Dari Region' },
      { key: 'fromIO',          label: 'Dari IO' },
      { key: 'fromSubIo',       label: 'Dari Sub IO' },
      { key: 'fromLocator',     label: 'Dari Locator' },
      { key: 'toRegion',        label: 'Ke Region' },
      { key: 'toIO',            label: 'Ke IO' },
      { key: 'toSubIO',         label: 'Ke Sub IO' },
      { key: 'toLocator',       label: 'Ke Locator' },
      { key: 'note',            label: 'Catatan' }
    ]
  });
})();
