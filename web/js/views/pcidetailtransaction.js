/* NEWPCI views/pcidetailtransaction.js — PCI Detail Transaction (Fase 4: paritas
 * penuh). Port acuan/js/pcidetailtransaction: modul khusus server-SQLite dengan
 * systemKeys fuzzy: ItemCode, ItemName, SubIo, Location, LotNumber, Uom,
 * BegBalance, GrossQtyReceived, QtyReceived, QtyIssuing, TransactionDate,
 * TransactionNumber, EndBalance, VendorReference, RefOU, RefIO, TransactionType,
 * UID, No (identik kolom record nyata). Import Excel (port -database-import-excel.js,
 * sheet_to_json + deteksi baris header template), export Excel + PDF + RAW
 * (port -database-export-{excel,pdf,raw}.js; RAW = fixed-width plain text).
 * Fitur tabel: cari + fuzzy, filter per kolom, sort (sortConfig acuan:
 * TransactionDate desc), paginasi 200/hal, vertical popup detail baris.
 */
(function () {
  'use strict';
  Views.pcidetailtransaction = Parity.makeView({
    id: 'pcidetailtransaction',
    title: 'PCI Detail Transaction',
    table: 'pcidetailtransaction',
    appName: 'pcidetailtransaction',
    uidPrefix: 'PCIDETAILTRANSACTION',
    uidKey: 'uid',
    fuzzyHint: 'item code=…, date=…',
    sort: { key: 'TransactionDate', dir: 'desc' },
    imports: ['excel'],
    exports: ['excel', 'pdf', 'raw'],
    // requirement owner 05:23: preview pane + ekspor PDF satu record dari popup
    pdfPreview: true,
    cleanDb: true, // Fase 8: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 10: section Database (extraction/ingestion/danger); wipe pindah ke sini
    graphs: true, // Fase 11: section Graphs (distribusi tag per ItemCode)
    tableConfig: true, // Fase 12: section Table Config (sembunyi/tampil kolom)
    strikedTags: true, // Fase 24: coret Lot/Tag (klik chip, persist, port acuan-table.js)
    groupSector: true, // Fase 25: header SECTOR collapsible per Location + select-group
    qtyFooterKeys: ['QtyReceived', 'QtyIssuing'], // Fase 22: footer total
    previewQtyKeys: ['BegBalance', 'GrossQtyReceived', 'QtyReceived', 'QtyIssuing', 'EndBalance'],
    recordPdf: function (rec) { return window.ParitySDI.detailPDF([rec]); },
    cols: [
      { key: 'No',                label: 'No' },
      { key: 'ItemCode',          label: 'Kode Item' },
      { key: 'ItemName',          label: 'Nama Item' },
      { key: 'SubIo',             label: 'Sub IO' },
      { key: 'Location',          label: 'Lokasi' },
      { key: 'LotNumber',         label: 'Lot/Tag No' },
      { key: 'Uom',               label: 'UoM' },
      { key: 'BegBalance',        label: 'Saldo Awal' },
      { key: 'GrossQtyReceived',  label: 'Qty Gross Terima' },
      { key: 'QtyReceived',       label: 'Qty Terima' },
      { key: 'QtyIssuing',        label: 'Qty Issuing' },
      { key: 'TransactionDate',   label: 'Tgl Transaksi', type: 'date' },
      { key: 'TransactionNumber', label: 'No Dokumen' },
      { key: 'TransactionType',   label: 'Tipe Transaksi' },
      { key: 'EndBalance',        label: 'Saldo Akhir' },
      { key: 'VendorReference',   label: 'Vendor/Ref' },
      { key: 'RefOU',             label: 'Ref OU' },
      { key: 'RefIO',             label: 'Ref IO' }
    ]
  });
})();
