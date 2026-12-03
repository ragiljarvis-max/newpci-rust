/* NEWPCI views/pcidetailtransactionmould.js — PCI Detail Transaction Mould
 * (Fase 3, read-mostly). Port acuan/js/pcidetailtransactionmould — view
 * tabel/cari tanpa form input. Kolom = kunci kanonik di
 * pcidetailtransactionmould-fuzzy.js (sortConfig acuan: TransactionDate desc).
 */
(function () {
  'use strict';
  Views.pcidetailtransactionmould = Views.makeApp({
    id: 'pcidetailtransactionmould',
    title: 'PCI Detail Transaction Mould',
    table: 'pcidetailtransactionmould',
    readonly: true, // mode tabel-saja (fields: null)
    sort: { key: 'TransactionDate', dir: 'desc' }, // sortConfig acuan
    pageSize: 200,
    // IO acuan pcidetailtransactionmould: -database-import/export-{csv,excel,json}+pdf.
    // Excel SOH: header baris 19 (range 18) seperti detailtransaction; alias fuzzy acuan.
    io: {
      fuzzy: { 'uid': 'UID', '_uid': 'UID',
               'no': 'No',
               'transaction date': 'TransactionDate', 'date': 'TransactionDate',
               'transaction type': 'TransactionType', 'type': 'TransactionType',
               'document no': 'TransactionNumber', 'documentno': 'TransactionNumber',
               'document no.': 'TransactionNumber', 'transaction number': 'TransactionNumber',
               'item code': 'ItemCode', 'item': 'ItemCode',
               'item name': 'ItemName', 'item description': 'ItemName', 'itemdesc': 'ItemName',
               'warehouse': 'Location', 'subinventory': 'Location', 'location': 'Location',
               'sub io': 'SubIo',
               'lot number': 'LotNumber', 'tagno': 'LotNumber', 'tag no': 'LotNumber',
               'uom': 'Uom', 'unit': 'Uom',
               'balance': 'BegBalance', 'stock balance': 'BegBalance', 'beg. balance': 'BegBalance',
               'gross qty received': 'GrossQtyReceived',
               'qty received': 'QtyReceived', 'qty': 'QtyReceived', 'quantity': 'QtyReceived',
               'qty issuing': 'QtyIssuing',
               'end balance': 'EndBalance',
               'vendor / reference': 'VendorReference',
               'ref ou': 'RefOU', 'ref io': 'RefIO' },
      systemKeys: ['UID', 'No', 'TransactionDate', 'TransactionType', 'TransactionNumber', 'ItemCode', 'ItemName', 'Location', 'SubIo', 'LotNumber', 'Uom', 'BegBalance', 'GrossQtyReceived', 'QtyReceived', 'QtyIssuing', 'EndBalance', 'VendorReference', 'RefOU', 'RefIO'],
      numericKeys: ['BegBalance', 'GrossQtyReceived', 'QtyReceived', 'QtyIssuing', 'EndBalance'],
      matchKey: 'TransactionNumber',
      dateKey: 'TransactionDate',
      exportPrefix: 'PCIDTTXMOULD',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf'],
      excel: {
        excelRange: 18,
        excelMap: { 'UID': 'UID', 'No': 'No', 'Transaction Date': 'TransactionDate', 'Transaction Type': 'TransactionType', 'Document No': 'TransactionNumber', 'Transaction Number': 'TransactionNumber', 'Item Code': 'ItemCode', 'Item Name': 'ItemName', 'Warehouse': 'Location', 'Location': 'Location', 'Sub IO': 'SubIo', 'Lot Number': 'LotNumber', 'Tag No': 'LotNumber', 'UOM': 'Uom', 'Balance': 'BegBalance', 'Beg. Balance': 'BegBalance', 'Gross Qty Received': 'GrossQtyReceived', 'Qty Received': 'QtyReceived', 'Qty Issuing': 'QtyIssuing', 'End Balance': 'EndBalance', 'Vendor / Reference': 'VendorReference', 'Ref OU': 'RefOU', 'Ref IO': 'RefIO' },
        dateKeys: ['TransactionDate']
      }
    },
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    columns: [
      { key: 'uid',               label: 'ID' },
      { key: 'No',                label: 'No' },
      { key: 'TransactionDate',   label: 'Tgl Transaksi', type: 'date' },
      { key: 'TransactionType',   label: 'Tipe Transaksi' },
      { key: 'TransactionNumber', label: 'No Dokumen' },
      { key: 'ItemCode',          label: 'Kode Item' },
      { key: 'ItemName',          label: 'Nama Item' },
      { key: 'Location',          label: 'Lokasi' },
      { key: 'SubIo',             label: 'Sub IO' },
      { key: 'LotNumber',         label: 'Lot/Tag No' },
      { key: 'Uom',               label: 'UoM' },
      { key: 'BegBalance',        label: 'Saldo Awal' },
      { key: 'GrossQtyReceived',  label: 'Qty Gross Terima' },
      { key: 'QtyReceived',       label: 'Qty Terima' },
      { key: 'QtyIssuing',        label: 'Qty Issuing' },
      { key: 'EndBalance',        label: 'Saldo Akhir' },
      { key: 'VendorReference',   label: 'Vendor/Ref' },
      { key: 'RefOU',             label: 'Ref OU' },
      { key: 'RefIO',             label: 'Ref IO' }
    ]
  });
})();
