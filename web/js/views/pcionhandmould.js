/* NEWPCI views/pcionhandmould.js — PCI OnHand Mould (Fase 4: paritas penuh).
 * Port acuan/js/pcionhandmould: tabel dengan kolom kunci kanonik fuzzy
 * (systemKeys: ItemCode, ItemDesc, Brand, LotNo, Qty, UOM, Subinventory,
 * Locator, TagNo — identik dengan 53.142 record impor nyata; table-config
 * acuan adalah template antar-app yang tidak cocok data nyata), cari + FUZZY
 * (port -fuzzy.js: alias header → kunci sistem), filter per kolom, sort
 * (sortConfig acuan: ItemCode asc), paginasi 200/hal, vertical popup detail
 * baris (port -table-vertical-popup.js), import CSV/Excel/JSON (port
 * -database-import-*.js), export CSV/Excel/JSON/PDF (port -database-export-*.js).
 */
(function () {
  'use strict';
  Views.pcionhandmould = Parity.makeView({
    id: 'pcionhandmould',
    title: 'PCI OnHand Mould',
    table: 'pcionhandmould',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    appName: 'pcionhandmould',
    uidPrefix: 'PCIONHANDMOULD',
    uidKey: 'uid',
    fuzzyHint: 'brand=aup, item code=…',
    sort: { key: 'ItemCode', dir: 'asc' },
    imports: ['csv', 'excel', 'json'],
    exports: ['csv', 'excel', 'json', 'pdf'],
    recordPdf: function (rec) { return window.ParitySDI.onhandPDF([rec]); },
    // Fase 41: mode khusus onhand-mould (port acuan pcionhandmould-table.js) —
    // concatenate tags, AUM filter, mode coret (strike), copy, eliminate, freeze kolom.
    onhandModes: true,          // tampilkan toggle CONCAT/AUM/CORET/COPY/ELIMINATE
    strikedTags: true,          // kolom tag dirender chip yang bisa dicoret
    strikeKey: 'TagNo',         // kolom tag = No Tag (bukan LotNumber)
    concatGroupKeys: ['ItemCode', 'ItemDesc', 'Subinventory', 'Brand', 'Locator', 'LotNo', 'Qty'],
    groupKey: 'Subinventory',   // SEKTOR dikelompokkan by Subinventory (freeze kolom + collapsible)
    // Fase 42: MAX TAG ADJUSTOR (port acuan tagsPerRow + tagFontSize). SATU kontrol "Tag/Baris"
    // mengatur berapa tag per baris: TABEL memaksa wrap KE BAWAH tiap N tag (bukan memanjang
    // kesamping saat 20+ tag), dan EXPORT PDF/Excel pakai nilai sama (formatTagsCell acuan).
    // tagFont = ukuran font chip tag (localStorage 'pci-pcionhandmould-tag-font').
    tagsPerRow: parseInt(localStorage.getItem('pci-pcionhandmould-tagsperrow') || '4', 10) || 4,
    tagFont: parseInt(localStorage.getItem('pci-pcionhandmould-tag-font') || '11', 10) || 11,
    cols: [
      { key: 'ItemCode',     label: 'Kode Item' },
      { key: 'ItemDesc',     label: 'Deskripsi Item' },
      { key: 'Brand',        label: 'Brand' },
      { key: 'LotNo',        label: 'Lot No' },
      { key: 'Qty',          label: 'Qty' },
      { key: 'UOM',          label: 'UoM' },
      { key: 'Subinventory', label: 'Subinventory' },
      { key: 'Locator',      label: 'Locator' },
      { key: 'TagNo',        label: 'No Tag' }
    ]
  });
})();
