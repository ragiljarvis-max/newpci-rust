/* NEWPCI views/pciviewissuing.js — PCI View Issuing (Fase 3, read-mostly).
 * Port acuan/js/pciviewissuing — view tabel/cari tanpa form input. Kolom =
 * kunci record nyata hasil impor (3.559 baris; urutan sesuai record acuan);
 * acuan sortConfig: date desc (sorting menyusul, di luar butir Fase 3).
 */
(function () {
  'use strict';
  Views.pciviewissuing = Views.makeApp({
    id: 'pciviewissuing',
    graphs: {
      field: 'delivery',
      title: 'Distribusi Status Pengiriman',
      states: { 'Planned': '#3498db', 'delivered': '#2ecc71', 'pending': '#f1c40f', 'salah kirim': '#e67e22', 'cancelled': '#e74c3c', 'Retak': '#9b59b6', 'Retak_dikembalikan': '#8e44ad', 'Salah_Kirim_dikembalikan': '#d35400', 'Pengganti_Retak': '#1abc9c', 'Pengganti_Salah_Kirim': '#16a085', 'Tidak_terkirim': '#7f8c8d' }
    },
    title: 'PCI View Issuing',
    table: 'pciviewissuing',
    readonly: true, // mode tabel-saja (fields: null)
    sort: { key: 'date', dir: 'desc' }, // sortConfig acuan
    pageSize: 200,
    // IO acuan pciviewissuing: -database-import/export-{csv,excel,json} + pdf.
    // Alias fuzzy default acuan (tanggal/issuing no/id transaksi/kode barang/…).
    io: {
      fuzzy: { 'uid': 'uid', 'system id': 'uid',
               'tanggal': 'date', 'date': 'date',
               'issuing no': 'issuingNumber', 'id transaksi': 'issuingNumber', 'no issuing': 'issuingNumber',
               'kode barang': 'itemCode', 'item code': 'itemCode',
               'nama barang': 'itemName', 'item name': 'itemName',
               'kode departemen': 'deptCode', 'departemen': 'deptDesc',
               'qty net': 'netQty', 'net qty': 'netQty', 'qty gross': 'grossQty', 'gross qty': 'grossQty',
               'satuan': 'uom', 'uom': 'uom',
               'grup': 'group', 'group': 'group',
               'kategori beban': 'expenseCategory', 'expense category': 'expenseCategory',
               'trx type': 'reason', 'reason': 'reason',
               'kadar air': 'kadarAir',
               'no tag': 'tagNo', 'tag no': 'tagNo',
               'keterangan': 'note', 'note': 'note' },
      systemKeys: ['uid', 'date', 'issuingNumber', 'itemCode', 'itemName', 'deptCode', 'deptDesc', 'netQty', 'grossQty', 'uom', 'group', 'expenseCategory', 'reason', 'kadarAir', 'tagNo', 'note'],
      numericKeys: ['netQty', 'grossQty', 'kadarAir'],
      matchKey: 'issuingNumber',
      dateKey: 'date',
      exportPrefix: 'PCIVIEWISSUING',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf']
    },
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    columns: [
      { key: 'uid',             label: 'ID' },
      { key: 'date',            label: 'Tanggal',      type: 'date' },
      { key: 'issuingNumber',   label: 'No Issuing' },
      { key: 'itemCode',        label: 'Kode Item' },
      { key: 'itemName',        label: 'Nama Item' },
      { key: 'deptCode',        label: 'Kode Dept' },
      { key: 'deptDesc',        label: 'Departemen' },
      { key: 'netQty',          label: 'Qty Net' },
      { key: 'grossQty',        label: 'Qty Gross' },
      { key: 'uom',             label: 'UoM' },
      { key: 'group',           label: 'Grup' },
      { key: 'expenseCategory', label: 'Kategori Beban' },
      { key: 'reason',          label: 'Trx Type' },
      { key: 'kadarAir',        label: 'Kadar Air' },
      { key: 'tagNo',           label: 'No Tag' },
      { key: 'note',            label: 'Keterangan' }
    ]
  });
})();
