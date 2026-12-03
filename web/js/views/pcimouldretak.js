/* NEWPCI views/pcimouldretak.js — PCI Mould Retak (Fase 4), port acuan/js/pcimouldretak.
 * Field mengikuti pcimouldretak-forms.js (executeRegistration, multi-tag koma →
 * satu record per tag; di sini tagNo disimpan utuh seperti input):
 * uid, no, tglKirim, itemCode, itemName, qty, uom, tagNo, erp, sjmPl, mreq,
 * tglAdjust, adjust (Y/N), fisik (Y/N), note. Bentuk cocok dengan 1 record
 * impor nyata (tabel pcimouldretak, termasuk field tambahan _isTrash yang
 * dipertahankan saat edit).
 * UID pola acuan: PCIMOULDRETAK-<epoch>-<rand4>; sortConfig acuan menulis key
 * 'TransactionDate' yang tidak ada pada record — default sort tglKirim desc.
 */
(function () {
  'use strict';
  Views.pcimouldretak = Views.makeApp({
    id: 'pcimouldretak',
    title: 'PCI Mould Retak',
    table: 'pcimouldretak',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIMOULDRETAK',
    saveLabel: 'Daftarkan Mould Retak',
    formTitle: 'Mould Retak Registry',
    sort: { key: 'tglKirim', dir: 'desc' },
    // guard duplikat form acuan: konflik nomor urut 'no' → konfirmasi + timpa
    uniqueKey: 'no',
    uniqueLabel: 'No mould retak',
    // IO acuan: -database-import/export-{csv,excel,json}.js; merge acuan
    // uid || no; nama excel acuan PCIMOULDRETAKDISI_DMP_…
    io: {
      fuzzy: { 'name': 'itemName', 'item name': 'itemName', 'nama barang': 'itemName',
               'code': 'itemCode', 'item code': 'itemCode', 'kode': 'itemCode',
               'system id': 'uid', 'quantity': 'qty', 'jumlah': 'qty',
               'unit': 'uom', 'satuan': 'uom', 'tag': 'tagNo', 'tag no': 'tagNo' },
      systemKeys: ['uid', 'no', 'tglKirim', 'itemCode', 'itemName', 'qty', 'uom', 'tagNo', 'erp', 'sjmPl', 'mreq', 'tglAdjust', 'adjust', 'fisik', 'note'],
      numericKeys: ['no', 'qty'],
      matchKey: 'no',
      dateKey: 'tglKirim',
      exportPrefix: 'PCIMOULDRETAK',
      exportPrefixXls: 'PCIMOULDRETAKDISI_DMP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel']
    },
    fields: [
      { key: 'no',        label: 'No',          type: 'number', def: 1 },
      { key: 'tglKirim',  label: 'Tgl Kirim',   type: 'date' },
      { key: 'itemCode',  label: 'Kode Item',   type: 'text' },
      { key: 'itemName',  label: 'Nama Item',   type: 'text' },
      { key: 'qty',       label: 'Qty',         type: 'number', def: 1 },
      { key: 'uom',       label: 'UoM',         type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'tagNo',     label: 'Tag No',      type: 'text', ph: 'multi tag, pisah koma' },
      { key: 'erp',       label: 'SJ ERP',      type: 'text', ph: 'nomor SJ ERP' },
      { key: 'sjmPl',     label: 'SJM PL',      type: 'text', ph: 'nomor SJM PL' },
      { key: 'mreq',      label: 'MReq',        type: 'text', ph: 'nomor material request' },
      { key: 'tglAdjust', label: 'Tgl Adjust',  type: 'date' },
      { key: 'adjust',    label: 'Adjust',      type: 'check', hint: 'Adjustment selesai' },
      { key: 'fisik',     label: 'Fisik',       type: 'check', hint: 'Cek fisik selesai' },
      { key: 'note',      label: 'Catatan',     type: 'text', ph: 'catatan' }
    ],
    columns: [
      { key: 'no',        label: 'No' },
      { key: 'tglKirim',  label: 'Kirim', type: 'date' },
      { key: 'itemCode',  label: 'Kode' },
      { key: 'itemName',  label: 'Nama Item' },
      { key: 'qty',       label: 'Qty' },
      { key: 'uom',       label: 'UoM' },
      { key: 'tagNo',     label: 'Tag' },
      { key: 'erp',       label: 'ERP' },
      { key: 'sjmPl',     label: 'SJM PL' },
      { key: 'mreq',      label: 'MReq' },
      { key: 'tglAdjust', label: 'Tgl Adjust', type: 'date' },
      { key: 'adjust',    label: 'Adjust' },
      { key: 'fisik',     label: 'Fisik' },
      { key: 'note',      label: 'Catatan' }
    ]
  });
})();
