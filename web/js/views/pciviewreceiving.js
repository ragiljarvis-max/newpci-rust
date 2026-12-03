/* NEWPCI views/pciviewreceiving.js — PCI View Receiving (Fase 3, read-mostly).
 * Port acuan/js/pciviewreceiving — view tabel/cari tanpa form input: data datang
 * dari impor (-import). Kolom mengikuti colDef ribbon di
 * pciviewreceiving-table-config.js (sama dengan field pcitodo).
 */
(function () {
  'use strict';
  Views.pciviewreceiving = Views.makeApp({
    id: 'pciviewreceiving',
    title: 'PCI View Receiving',
    table: 'pciviewreceiving',
    readonly: true, // mode tabel-saja (fields: null)
    sort: { key: 'receivingDate', dir: 'desc' }, // sortConfig acuan
    pageSize: 200,
    // IO acuan pciviewreceiving: -database-import/export-{csv,excel,json} + pdf.
    // Alias fuzzy default: name/code/tanggal pembuatan sj (→ tglSJ view).
    io: {
      fuzzy: { 'uid': 'uid', 'system id': 'uid',
               'name': 'itemName', 'item name': 'itemName', 'nama barang': 'itemName',
               'code': 'itemCode', 'item code': 'itemCode', 'kode': 'itemCode',
               'tanggal pembuatan sj': 'tglSJ', 'tanggal sj': 'tglSJ', 'date': 'tglSJ',
               'no': 'no', 'no sj': 'no',
               'status delivery': 'delivery', 'delivery': 'delivery',
               'tag': 'tagNo', 'tag no': 'tagNo', 'tagno': 'tagNo',
               'qty': 'qty', 'quantity': 'qty',
               'uom': 'uom', 'satuan': 'uom',
               'spk': 'spk', 'portal': 'sjPortal',
               'status': 'status', 'erp': 'erp', 'fisik': 'fisik',
               'jenis': 'jenis', 'catatan': 'note', 'note': 'note' },
      systemKeys: ['uid', 'no', 'delivery', 'tglSJ', 'tglKirim', 'tagNo', 'itemCode', 'itemName', 'qty', 'uom', 'spk', 'sjPortal', 'status', 'erp', 'fisik', 'buat', 'jenis', 'kembali', 'note'],
      numericKeys: ['qty'],
      matchKey: 'no',
      dateKey: 'tglSJ',
      exportPrefix: 'PCIVIEWRECEIVING',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf']
    },
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    columns: [
      { key: 'uid',       label: 'ID' },
      { key: 'no',        label: 'No' },
      { key: 'delivery',  label: 'Status' },
      { key: 'tglSJ',     label: 'Tgl SJ',    type: 'date' },
      { key: 'tglKirim',  label: 'Kirim',     type: 'date' },
      { key: 'tagNo',     label: 'Tag' },
      { key: 'itemCode',  label: 'Kode' },
      { key: 'itemName',  label: 'Nama Item' },
      { key: 'qty',       label: 'Qty' },
      { key: 'uom',       label: 'UoM' },
      { key: 'spk',       label: 'SPK' },
      { key: 'sjPortal',  label: 'Portal' },
      { key: 'status',    label: 'P-Stat' },
      { key: 'erp',       label: 'ERP' },
      { key: 'fisik',     label: 'Fisik' },
      { key: 'buat',      label: 'Buat',      type: 'date' },
      { key: 'jenis',     label: 'Jenis' },
      { key: 'kembali',   label: 'Kembali',   type: 'date' },
      { key: 'note',      label: 'Catatan' }
    ]
  });
})();
