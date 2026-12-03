/* NEWPCI views/pcibonasset.js — PCI Bon Asset (Fase 2), port acuan/js/pcibonasset.
 * Field & nilai master mengikuti pcibonasset-forms.js + pcibonasset-master.js:
 * uid, tanggalBon, jenis, itemCode, itemName, qty, uom, dept, noBon, user,
 * pelayanan, notes, foto (Y/N). UID pola acuan: PCIBONASSET-<epoch>-<rand4>.
 */
(function () {
  'use strict';
  Views.pcibonasset = Views.makeApp({
    id: 'pcibonasset',
    graphs: {
      field: 'delivery',
      title: 'Distribusi Status Pengiriman',
      states: { 'Planned': '#3498db', 'delivered': '#2ecc71', 'pending': '#f1c40f', 'salah kirim': '#e67e22', 'cancelled': '#e74c3c', 'Retak': '#9b59b6', 'Retak_dikembalikan': '#8e44ad', 'Salah_Kirim_dikembalikan': '#d35400', 'Pengganti_Retak': '#1abc9c', 'Pengganti_Salah_Kirim': '#16a085', 'Tidak_terkirim': '#7f8c8d' }
    },
    title: 'PCI Bon Asset',
    table: 'pcibonasset',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIBONASSET',
    uniqueKey: 'noBon',
    uniqueLabel: 'No Bon',
    saveLabel: 'Catat Bon Asset',
    formTitle: 'Bon Asset Registry',
    sort: { key: 'tanggalBon', dir: 'desc' }, // sortConfig acuan
    // IO acuan: -database-import/export-{csv,excel,json} (+ export pdf di
    // modul pdf umum). Alias fuzzy default acuan (name/code/tanggal bon/dept/
    // no/remarks/quantity) dipetakan ke kunci kanonik.
    io: {
      fuzzy: { 'uid': 'uid', 'system id': 'uid',
               'name': 'itemName', 'item name': 'itemName', 'nama barang': 'itemName', 'itemdesc': 'itemName',
               'code': 'itemCode', 'item code': 'itemCode', 'kode': 'itemCode',
               'tanggal bon': 'tanggalBon', 'tanggal': 'tanggalBon', 'date': 'tanggalBon',
               'jenis': 'jenis', 'type': 'jenis',
               'department': 'dept', 'dept': 'dept',
               'no': 'noBon', 'no bon': 'noBon', 'nomor bon': 'noBon',
               'remarks': 'notes', 'notes': 'notes', 'catatan': 'notes',
               'quantity': 'qty', 'qty': 'qty',
               'uom': 'uom', 'unit': 'uom',
               'user': 'user', 'pelayanan': 'pelayanan', 'foto': 'foto' },
      systemKeys: ['uid', 'tanggalBon', 'jenis', 'itemCode', 'itemName', 'qty', 'uom', 'dept', 'noBon', 'user', 'pelayanan', 'notes', 'foto'],
      numericKeys: ['qty'],
      matchKey: 'noBon',
      dateKey: 'tanggalBon',
      exportPrefix: 'PCIBONASSET',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf']
    },
    fields: [
      { key: 'tanggalBon', label: 'Tgl Bon',    type: 'date' },
      { key: 'jenis',      label: 'Jenis',      type: 'list', options: ['PCIBONASSETDISI', 'UPGRADE', 'REPAIR', 'MAINTENANCE'] },
      { key: 'itemCode',   label: 'Kode Item',  type: 'text' },
      { key: 'itemName',   label: 'Nama Item',  type: 'text' },
      { key: 'qty',        label: 'Qty',        type: 'number', def: 1 },
      { key: 'uom',        label: 'UoM',        type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'dept',       label: 'Departemen', type: 'list', options: ['DEPT-A', 'DEPT-B', 'DEPT-C', 'MAINTENANCE'] },
      { key: 'noBon',      label: 'No Bon',     type: 'text', ph: 'nomor bon' },
      { key: 'user',       label: 'User',       type: 'list', options: ['ADMIN', 'MAINTENANCE', 'PRODUCTION', 'LOGISTICS'] },
      { key: 'pelayanan',  label: 'Pelayanan',  type: 'list', options: ['REGULAR', 'URGENT', 'EMERGENCY'] },
      { key: 'notes',      label: 'Catatan',    type: 'text', ph: 'catatan (opsional)' },
      { key: 'foto',       label: 'Foto',       type: 'check', hint: 'Foto tersedia' }
    ],
    columns: [
      { key: 'tanggalBon', label: 'Tgl Bon', type: 'date' },
      { key: 'jenis',      label: 'Jenis' },
      { key: 'noBon',      label: 'No Bon' },
      { key: 'itemCode',   label: 'Kode' },
      { key: 'itemName',   label: 'Nama Item' },
      { key: 'qty',        label: 'Qty' },
      { key: 'uom',        label: 'UoM' },
      { key: 'dept',       label: 'Dept' },
      { key: 'user',       label: 'User' },
      { key: 'pelayanan',  label: 'Pelayanan' },
      { key: 'foto',       label: 'Foto' },
      { key: 'notes',      label: 'Catatan' }
    ]
  });
})();
