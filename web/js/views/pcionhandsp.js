/* NEWPCI views/pcionhandsp.js — PCI OnHand SP (Fase 7: paritas import/export).
 * Port acuan/js/pcionhandsp — app read-mostly (tabel + import/export, tanpa form).
 * Kunci kanonik dari pcionhandsp-fuzzy.js defaults (ItemCode, ItemDesc, Brand,
 * LotNo, Qty, UOM, Subinventory, Locator, TagNo) — sama seperti stub Fase 3.
 * IO acuan: -database-import-{csv,excel,json} + -database-export-{csv,excel,json,pdf}.
 * Excel SOH: acuan "GHOST PROTOCOL" mulai baris ke-4 (index 3) + fuzzy alias.
 */
(function () {
  'use strict';
  Views.pcionhandsp = Views.makeApp({
    id: 'pcionhandsp',
    title: 'PCI OnHand SP',
    table: 'pcionhandsp',
    readonly: true, // mode tabel-saja (import ERP → tabel, tanpa form manual)
    sort: { key: 'ItemCode', dir: 'asc' }, // sortConfig acuan
    pageSize: 200,
    io: {
      fuzzy: {
        'uid': 'uid', 'system id': 'uid', 'id': 'uid',
        'item code': 'ItemCode', 'itemcode': 'ItemCode', 'item': 'ItemCode',
        'item desc': 'ItemDesc', 'itemdesc': 'ItemDesc', 'item name': 'ItemDesc',
        'description': 'ItemDesc', 'desc': 'ItemDesc',
        'brand': 'Brand',
        'lot no': 'LotNo', 'lotno': 'LotNo', 'lot': 'LotNo', 'lot number': 'LotNo',
        'qty': 'Qty', 'quantity': 'Qty', 'qty onhand': 'Qty', 'onhand': 'Qty',
        'uom': 'UOM', 'unit': 'UOM',
        'subinventory': 'Subinventory', 'sub inv': 'Subinventory', 'subinventory code': 'Subinventory',
        'locator': 'Locator', 'location': 'Locator',
        'tag no': 'TagNo', 'tagno': 'TagNo', 'tag': 'TagNo', 'tag num': 'TagNo'
      },
      systemKeys: ['uid', 'ItemCode', 'ItemDesc', 'Brand', 'LotNo', 'Qty', 'UOM', 'Subinventory', 'Locator', 'TagNo'],
      numericKeys: ['Qty'],
      matchKey: 'TagNo', // tag fisik unik per onhand (dedupe/update)
      exportPrefix: 'PCIONHANDSP',
      imports: ['csv', 'json', 'excel'],
      exports: ['csv', 'json', 'excel', 'pdf'],
      excel: {
        excelRange: 3, // acuan GHOST PROTOCOL: header mulai baris ke-4 (index 3)
        excelMap: {
          'Item Code': 'ItemCode', 'ItemCode': 'ItemCode',
          'Item Desc': 'ItemDesc', 'ItemDesc': 'ItemDesc', 'Item Name': 'ItemDesc',
          'Brand': 'Brand',
          'Lot No': 'LotNo', 'LotNo': 'LotNo', 'Lot': 'LotNo',
          'Qty': 'Qty',
          'UOM': 'UOM', 'Uom': 'UOM',
          'Subinventory': 'Subinventory', 'Sub Inv': 'Subinventory',
          'Locator': 'Locator', 'Location': 'Locator',
          'Tag No': 'TagNo', 'TagNo': 'TagNo', 'Tag': 'TagNo',
          'System Id': 'uid', 'uid': 'uid'
        }
      }
    },
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    columns: [
      { key: 'uid',          label: 'ID' },
      { key: 'ItemCode',     label: 'Kode Item' },
      { key: 'ItemDesc',     label: 'Deskripsi Item' },
      { key: 'Brand',        label: 'Brand' },
      { key: 'LotNo',        label: 'Lot No' },
      { key: 'Qty',          label: 'Qty', type: 'number' },
      { key: 'UOM',          label: 'UoM' },
      { key: 'Subinventory', label: 'Subinventory' },
      { key: 'Locator',      label: 'Locator' },
      { key: 'TagNo',        label: 'No Tag' }
    ]
  });
})();
