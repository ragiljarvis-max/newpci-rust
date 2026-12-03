/* NEWPCI views/pcirekondisidmp.js — PCI Rekondisi DMP (Fase 4), port acuan/js/pcirekondisidmp.
 * Field & default master mengikuti pcirekondisidmp-forms.js (executeRegistration)
 * + pcirekondisidmp-master.js defaults:
 * uid, no, tglSJ, tglKirim, itemCode, itemName, qty, uom, spk, sjPortal, status,
 * erp, delivery, jenis, kembali, tagNo (multi koma — dipecah per tag di acuan,
 * di sini disimpan utuh seperti input), fisik (Y/N), buat (Y/N), note.
 * UID pola acuan: REKON-<epoch>-<rand4>; sortConfig acuan: tglSJ desc.
 */
(function () {
  'use strict';
  Views.pcirekondisidmp = Views.makeApp({
    id: 'pcirekondisidmp',
    title: 'PCI Rekondisi DMP',
    table: 'pcirekondisidmp',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'REKON',
    saveLabel: 'Daftarkan Rekondisi',
    formTitle: 'Rekondisi DMP Registry',
    sort: { key: 'tglSJ', dir: 'desc' },
    // guard duplikat form acuan: konflik nomor urut 'no' → konfirmasi + timpa
    uniqueKey: 'no',
    uniqueLabel: 'No rekondisi',
    // IO acuan: -database-import/export-{csv,excel,json}.js; alias = defaults
    // fuzzy acuan + alias umum bentuk pcitodo; merge import acuan uid || no;
    // nama excel acuan REKONDISI_DMP_…
    io: {
      fuzzy: { 'name': 'itemName', 'item name': 'itemName', 'nama barang': 'itemName',
               'code': 'itemCode', 'item code': 'itemCode', 'kode': 'itemCode',
               'system id': 'uid', 'tanggal pembuatan sj': 'tglSJ',
               'quantity': 'qty', 'jumlah': 'qty', 'unit': 'uom', 'satuan': 'uom' },
      systemKeys: ['uid', 'no', 'tglSJ', 'tglKirim', 'itemCode', 'itemName', 'qty', 'uom', 'spk', 'sjPortal', 'status', 'erp', 'delivery', 'jenis', 'kembali', 'tagNo', 'fisik', 'buat', 'note'],
      numericKeys: ['no', 'qty'],
      matchKey: 'no',
      dateKey: 'tglSJ',
      exportPrefix: 'PCIREKONDISIDMP',
      exportPrefixXls: 'REKONDISI_DMP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    },
    fields: [
      { key: 'no',       label: 'No',          type: 'number', def: 1 },
      { key: 'tglSJ',    label: 'Tgl SJ',      type: 'date' },
      { key: 'tglKirim', label: 'Tgl Kirim',   type: 'date' },
      { key: 'itemCode', label: 'Kode Item',   type: 'text' },
      { key: 'itemName', label: 'Nama Item',   type: 'text' },
      { key: 'qty',      label: 'Qty',         type: 'number', def: 1 },
      { key: 'uom',      label: 'UoM',         type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'spk',      label: 'SPK',         type: 'list', options: ['SPK-INTERNAL', 'SPK-EXTERNAL', 'SPK-URGENT'] },
      { key: 'sjPortal', label: 'SJ Portal',   type: 'text', ph: 'nomor SJ portal' },
      { key: 'status',   label: 'Portal Status', type: 'text', ph: 'PENDING' },
      { key: 'erp',      label: 'SJ ERP',      type: 'text', ph: 'nomor SJ ERP' },
      { key: 'delivery', label: 'Delivery Status', type: 'list', options: ['Planned', 'delivered', 'pending', 'salah kirim', 'cancelled', 'Retak', 'Retak_dikembalikan', 'Salah_Kirim_dikembalikan', 'Pengganti_Retak', 'Pengganti_Salah_Kirim', 'Tidak_terkirim'] },
      { key: 'jenis',    label: 'Kategori',    type: 'list', options: ['REKONDISI', 'UPGRADE', 'REPAIR', 'MAINTENANCE'] },
      { key: 'kembali',  label: 'SJ Kembali',  type: 'text', ph: 'nomor SJ kembali' },
      { key: 'tagNo',    label: 'Tag No',      type: 'text', ph: 'multi tag, pisah koma' },
      { key: 'fisik',    label: 'Fisik',       type: 'check', hint: 'Cek fisik selesai' },
      { key: 'buat',     label: 'Buat SJ',     type: 'check', hint: 'SJ sudah dibuat' },
      { key: 'note',     label: 'Catatan',     type: 'text', ph: 'catatan' }
    ],
    columns: [
      { key: 'no',       label: 'No' },
      { key: 'delivery', label: 'Status' },
      { key: 'tglSJ',    label: 'Tgl SJ',  type: 'date' },
      { key: 'tglKirim', label: 'Kirim',   type: 'date' },
      { key: 'tagNo',    label: 'Tag' },
      { key: 'itemCode', label: 'Kode' },
      { key: 'itemName', label: 'Nama Item' },
      { key: 'qty',      label: 'Qty' },
      { key: 'uom',      label: 'UoM' },
      { key: 'spk',      label: 'SPK' },
      { key: 'sjPortal', label: 'Portal' },
      { key: 'status',   label: 'P-Stat' },
      { key: 'erp',      label: 'ERP' },
      { key: 'fisik',    label: 'Fisik' },
      { key: 'buat',     label: 'Buat' },
      { key: 'jenis',    label: 'Kategori' },
      { key: 'kembali',  label: 'Kembali' },
      { key: 'note',     label: 'Catatan' }
    ]
  });
})();
