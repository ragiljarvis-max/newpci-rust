/* NEWPCI fab.js — Floating Action Button launcher (pola pcihub floating footer).
 * Menggantikan sidebar: satu tombol bulat melayang kanan-bawah; klik → panel
 * grid seluruh aplikasi (dikelompokkan per famili) + pencarian. Navigasi tetap
 * via location.hash (router.js). Membeberaskan API minimal yang dipakai app.js
 * & router.js: render, applyState, activate, toggle, toggleMobile, closeMobile.
 */
(function () {
  'use strict';

  var APPS = [
    { id:'pcitodo',                     label:'PCI To Do',                       icon:'check',          fam:'Operasional' },
    { id:'pcisj',                       label:'PCI SJ',                          icon:'stack-2',        fam:'Surat Jalan & Bon' },
    { id:'pcibonasset',                 label:'PCI Bon Asset',                   icon:'folder',         fam:'Surat Jalan & Bon' },
    { id:'pcibonmanual',                label:'PCI Bon Manual',                  icon:'clipboard',      fam:'Surat Jalan & Bon' },
    { id:'pciviewreceiving',            label:'PCI View Receiving',              icon:'download',       fam:'Surat Jalan & Bon' },
    { id:'pciviewissuing',              label:'PCI View Issuing',                icon:'eye',            fam:'Surat Jalan & Bon' },
    { id:'pcionhandsp',                 label:'PCI OnHand SP',                   icon:'box',            fam:'Stok' },
    { id:'pcionhandmould',              label:'PCI OnHand Mould',                icon:'database',       fam:'Stok' },
    { id:'pcimouldretak',               label:'PCI Mould Retak',                 icon:'alert-triangle', fam:'Stok' },
    { id:'pcirekondisidmp',             label:'PCI Rekondisi DMP',               icon:'refresh',        fam:'Stok' },
    { id:'pcidetailtransaction',        label:'PCI Detail Transaction',          icon:'list',           fam:'Transaksi' },
    { id:'pcidetailtransactionmould',   label:'PCI Detail Transaction Mould',    icon:'stack-2',        fam:'Transaksi' },
    { id:'pcidetailtransactionperitem', label:'PCI Detail Transaction Per Item', icon:'target',         fam:'Transaksi' },
    { id:'pcimaterialtransactionsp',    label:'PCI Material Transaction SP',     icon:'history',        fam:'Transaksi' },
    { id:'pcimaterialtransactionmould', label:'PCI Material Transaction Mould',  icon:'history',        fam:'Transaksi' },
    { id:'pcinotag',                    label:'PCI Notag',                       icon:'pencil',         fam:'Operasional' },
    { id:'pciinterorg',                 label:'PCI Interorg',                    icon:'folders',        fam:'Operasional' },
    { id:'pciadjsp',                    label:'PCI Adjust SP',                   icon:'settings',       fam:'Operasional' },
    { id:'pciadjmould',                 label:'PCI Adjust Mould',                icon:'settings',       fam:'Operasional' },
    { id:'pcishift',                    label:'PCI Shift',                       icon:'clock',          fam:'Operasional' },
    { id:'pciba',                       label:'PCI BA',                          icon:'clipboard',      fam:'Operasional' }
  ];
  var HOME = { id:'beranda', label:'Beranda', icon:'dashboard', fam:'Umum' };

  var FAM_ORDER = ['Umum', 'Transaksi', 'Surat Jalan & Bon', 'Stok', 'Operasional'];
  var S = { open:false, q:'', current:'beranda' };
  var K_OPEN = 'newpci-fab-open';

  function esc(s){ return window.U && U.esc ? U.esc(s) : String(s); }

  function filtered(){
    var q = S.q.toLowerCase().trim();
    var all = [HOME].concat(APPS);
    if (!q) return all;
    return all.filter(function(a){ return a.label.toLowerCase().indexOf(q) >= 0 || a.id.indexOf(q) >= 0; });
  }

  function tileHTML(a){
    var active = a.id === S.current;
    return '<button class="fab-tile' + (active ? ' active' : '') + '" data-nav="' + a.id + '" title="' + esc(a.label) + '">' +
      '<span class="fab-ico">' + U.icon(a.icon, 20) + '</span>' +
      '<span class="fab-tile-label">' + esc(a.label) + '</span>' +
    '</button>';
  }

  function panelHTML(){
    var list = filtered();
    var byFam = {};
    list.forEach(function(a){ (byFam[a.fam] = byFam[a.fam] || []).push(a); });
    var sections = FAM_ORDER.filter(function(f){ return byFam[f] && byFam[f].length; }).map(function(f){
      return '<div class="fab-fam"><div class="fab-fam-h">' + esc(f) + '</div>' +
        '<div class="fab-grid">' + byFam[f].map(tileHTML).join('') + '</div></div>';
    }).join('');
    var empty = list.length ? '' : '<div class="fab-empty">Tidak ada aplikasi cocok.</div>';
    return '<div class="fab-panel" id="fab-panel" role="dialog" aria-label="Semua aplikasi">' +
      '<div class="fab-panel-head">' +
        '<b>Semua Aplikasi</b>' +
        '<input type="search" class="input" id="fab-q" placeholder="Cari aplikasi…" aria-label="Cari aplikasi" value="' + esc(S.q) + '">' +
        '<button class="btn icon ghost" id="fab-close" title="Tutup" aria-label="Tutup">' + U.icon('x', 18) + '</button>' +
      '</div>' +
      '<div class="fab-panel-body">' + sections + empty + '</div>' +
    '</div>';
  }

  function render(){
    var mount = U.$('#fab-root'); if (!mount) return;
    mount.innerHTML =
      '<div class="fab-backdrop" id="fab-backdrop" hidden></div>' +
      '<button class="fab-btn' + (S.open ? ' open' : '') + '" id="fab-btn" title="Semua aplikasi" aria-label="Buka semua aplikasi" aria-expanded="' + S.open + '">' +
        U.icon(S.open ? 'x' : 'menu-2', 24) +
      '</button>' +
      (S.open ? panelHTML() : '');
    wire();
  }

  function open(){
    S.open = true; render();
    var q = U.$('#fab-q'); if (q) q.focus();
  }
  function close(){
    S.open = false; render();
  }
  function toggle(){ S.open ? close() : open(); }

  function go(id){
    var all = [HOME].concat(APPS);
    for (var i = 0; i < all.length; i++){
      if (all[i].id === id){ if (all[i].route !== false) location.hash = '#/' + id; break; }
    }
    close();
  }

  function wire(){
    var btn = U.$('#fab-btn'); if (btn) btn.onclick = toggle;
    var bd = U.$('#fab-backdrop'); if (bd) bd.onclick = close;
    var cl = U.$('#fab-close'); if (cl) cl.onclick = close;
    var q = U.$('#fab-q');
    if (q) q.oninput = function(){ S.q = q.value; render(); var nq = U.$('#fab-q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } };
    U.$$('[data-nav]').forEach(function(b){
      var id = b.getAttribute('data-nav');
      b.onclick = function(){ go(id); };
      b.onkeydown = function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(id); } };
    });
  }

  function activate(routeId){
    S.current = routeId;
    U.$$('.fab-tile').forEach(function(b){
      var on = b.getAttribute('data-nav') === S.current;
      b.classList.toggle('active', on);
    });
  }

  function applyState(){
    var wasOpen = false;
    try { wasOpen = localStorage.getItem(K_OPEN) === '1'; } catch(e){}
    S.open = wasOpen;
    render();
  }

  window.Fab = {
    render: render, applyState: applyState, activate: activate,
    open: open, close: close, toggle: toggle,
    toggleMobile: toggle, closeMobile: close, groups: FAM_ORDER
  };
})();
