/* NEWPCI views/pciinterorg.js — PCI Interorg (Fase 4), port acuan/js/pciinterorg.
 * App acuan import-only (CSV Excel ERP → tabel, plus export PDF via jsPDF);
 * tidak punya -forms.js. Field mengikuti kolom utama di
 * pciinterorg-table-config.js: no, item (item details), brand, warehouse, lot,
 * qty, uom, location (locator), tag (tag no).
 * UID pola suite (acuan tanpa generator): PCIINTERORG-<epoch>-<rand4>;
 * sortConfig acuan menulis key 'TransactionDate' yang tidak ada pada record —
 * default sort 'no' desc (urutan baris terbaru dulu).
 */
(function () {
  'use strict';
  Views.pciinterorg = Views.makeApp({
    id: 'pciinterorg',
    title: 'PCI Interorg',
    table: 'pciinterorg',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCIINTERORG',
    saveLabel: 'Daftarkan Baris Interorg',
    formTitle: 'Interorg Transfer (Input Manual)',
    sort: { key: 'no', dir: 'desc' },
    // guard duplikat form acuan (import-only app, form manual port): konflik
    // nomor 'no' → konfirmasi + timpa
    uniqueKey: 'no',
    uniqueLabel: 'No interorg',
    // IO acuan: -database-import/export-{csv,excel,json} + -export-pdf.js.
    // Alias fuzzy acuan dipetakan ke KUNCI TABEL-CONFIG acuan (uid, no, item,
    // brand, warehouse, lot, qty, uom, location, tag) — acuan memetakan ke
    // systemKeys besar (ItemCode, TransactionDate, …) yang tidak pernah dibaca
    // tabel-config-nya sendiri (bug acuan tidak direplikasi); header ERP yang
    // tak terpetakan dipertahankan apa adanya (semantik resolveKey acuan).
    io: {
      fuzzy: { 'uid': 'uid', '_uid': 'uid', 'no': 'no',
               'item code': 'item', 'item': 'item', 'item name': 'item',
               'itemdesc': 'item', 'description': 'item',
               'brand': 'brand', 'warehouse': 'warehouse', 'subinventory': 'warehouse',
               'location': 'location', 'lot number': 'lot', 'tagno': 'tag', 'tag no': 'tag',
               'uom': 'uom', 'unit': 'uom', 'qty': 'qty', 'quantity': 'qty', 'qty received': 'qty' },
      systemKeys: ['uid', 'no', 'item', 'brand', 'warehouse', 'lot', 'qty', 'uom', 'location', 'tag'],
      numericKeys: ['no', 'qty'],
      matchKey: 'no',
      dateKey: null,
      exportPrefix: 'PCIINTERORG',
      // .xlsx biner: template SOH acuan (header di baris 19 = index 18, port
      // XLSX.utils range 18) → peta header langsung ke kunci tabel-config
      excel: {
        excelRange: 18,
        excelMap: { 'Item Code': 'item', 'Item': 'item', 'Item Name': 'item',
                    'ItemDesc': 'item', 'Brand': 'brand', 'Subinventory': 'warehouse',
                    'Sub Io': 'warehouse', 'Location': 'location', 'Locator': 'location',
                    'Lot Number': 'lot', 'LotNo': 'lot', 'Uom': 'uom', 'UOM': 'uom',
                    'Qty Received': 'qty', 'Qty': 'qty', 'TagNo': 'tag', 'Tag No': 'tag' }
      },
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf']
    },
    fields: [
      { key: 'no',        label: 'No',           type: 'number', def: 1 },
      { key: 'item',      label: 'Item Details', type: 'text', ph: 'deskripsi item' },
      { key: 'brand',     label: 'Brand',        type: 'text' },
      { key: 'warehouse', label: 'Warehouse',    type: 'text', ph: 'gudang asal' },
      { key: 'lot',       label: 'Lot No',       type: 'text' },
      { key: 'qty',       label: 'Qty',          type: 'number', def: 1 },
      { key: 'uom',       label: 'UoM',          type: 'list', options: ['PCS', 'SET', 'UNIT', 'MTR'] },
      { key: 'location',  label: 'Locator',      type: 'text', ph: 'storage locator' },
      { key: 'tag',       label: 'Tag No',       type: 'text' }
    ],
    columns: [
      { key: 'no',        label: 'No' },
      { key: 'item',      label: 'Item Details' },
      { key: 'brand',     label: 'Brand' },
      { key: 'warehouse', label: 'Warehouse' },
      { key: 'lot',       label: 'Lot No' },
      { key: 'qty',       label: 'Qty' },
      { key: 'uom',       label: 'UoM' },
      { key: 'location',  label: 'Locator' },
      { key: 'tag',       label: 'Tag No' }
    ]
  });
})();
