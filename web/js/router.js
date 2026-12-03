/* NEWPCI router.js — hash router + render view + TABS (Fase 35, seperti Chrome).
   Tiap app = 1 tab = 1 iframe terisolasi (dokumen sendiri) → ID/state aman, tak bentrok
   antar app, persis perilaku tab browser. Pindah tab = toggle display (state persisten). */
(function () {
  'use strict';
  window.Views = window.Views || {};

  var ROUTES = {
    beranda: { title:'Beranda' },
    pcitodo: { title:'PCI To Do' },
    pcisj: { title:'PCI SJ' },
    pcibonasset: { title:'PCI Bon Asset' },
    pcibonmanual: { title:'PCI Bon Manual' },
    pciviewreceiving: { title:'PCI View Receiving' },
    pciviewissuing: { title:'PCI View Issuing' },
    pcionhandsp: { title:'PCI OnHand SP' },
    pcionhandmould: { title:'PCI OnHand Mould' },
    pcidetailtransaction: { title:'PCI Detail Transaction' },
    pcidetailtransactionmould: { title:'PCI Detail Transaction Mould' },
    pcidetailtransactionperitem: { title:'PCI Detail Transaction Per Item' },
    pcirekondisidmp: { title:'PCI Rekondisi DMP' },
    pcimaterialtransactionsp: { title:'PCI Material Transaction SP' },
    pcimaterialtransactionmould: { title:'PCI Material Transaction Mould' },
    pcinotag: { title:'PCI Notag' },
    pciinterorg: { title:'PCI Interorg' },
    pciadjsp: { title:'PCI Adjust SP' },
    pciadjmould: { title:'PCI Adjust Mould' },
    pcishift: { title:'PCI Shift' },
    pciba: { title:'PCI BA' },
    pcimouldretak: { title:'PCI Mould Retak' },
  };

  var tabs = [];          // [{id, title, frame, closable}]
  var activeId = null;
  var panesHost = null;   // #view
  var tabbar = null;      // #tabbar

  function parse(){
    var h = (location.hash||'').replace(/^#\/?/, '');
    var parts = h.split('/').filter(Boolean);
    var id = parts[0] || 'beranda';
    if (!ROUTES[id]) id = 'beranda';
    return { id:id, param: parts[1] || null, parts: parts };
  }

  function findTab(id){
    for (var i=0;i<tabs.length;i++) if (tabs[i].id === id) return tabs[i];
    return null;
  }

  function renderTabbar(){
    if (!tabbar) return;
    tabbar.innerHTML = tabs.map(function (t) {
      var on = t.id === activeId;
      return '<div class="ctab' + (on ? ' on' : '') + '" role="tab" aria-selected="' + on + '"' +
        ' data-tab="' + U.esc(t.id) + '" title="' + U.esc(t.title) + '">' +
        '<span class="ctab-t">' + U.esc(t.title) + '</span>' +
        (t.closable ? '<span class="ctab-x" data-tabclose="' + U.esc(t.id) + '" title="Tutup tab">' + U.icon('x', 13) + '</span>' : '') +
        '</div>';
    }).join('');
  }

  function activate(id){
    activeId = id;
    tabs.forEach(function (t) { t.frame.style.display = (t.id === id) ? 'block' : 'none'; });
    renderTabbar();
    var t = findTab(id);
    var crumb = U.$('#crumb');
    if (crumb && t) crumb.innerHTML = '<b>' + U.esc(t.title) + '</b>';
    if (window.Fab) Fab.activate(id);
    try { localStorage.setItem('newpci-nav', id); } catch(e){}
    window.dispatchEvent(new CustomEvent('npci:route', { detail:{ id:id } }));
  }

  // src iframe: halaman sama + marker embed + hash app tujuan.
  function frameSrc(id){
    return location.pathname + '?embed=1#/' + id;
  }

  function openTab(id){
    var t = findTab(id);
    if (!t) {
      // Fase 37: hapus placeholder bawaan index.html (noscript + skeleton card) sebelum
      // menyisipkan iframe tab pertama — mencegah space kosong besar di atas title.
      if (!tabs.length) {
        Array.prototype.slice.call(panesHost.children).forEach(function (ch) {
          if (ch.tagName === 'NOSCRIPT' || (ch.classList && ch.classList.contains('card') && ch.querySelector('.skeleton'))) ch.remove();
        });
      }
      var f = document.createElement('iframe');
      f.className = 'tabframe';
      f.setAttribute('data-frame', id);
      f.src = frameSrc(id);
      f.title = ROUTES[id].title;
      panesHost.appendChild(f);
      t = { id:id, title:ROUTES[id].title, frame:f, closable: id !== 'beranda' };
      tabs.push(t);
    }
    activate(id);
  }

  function closeTab(id){
    var t = findTab(id);
    if (!t || !t.closable) return;
    t.frame.remove();
    tabs = tabs.filter(function (x) { return x.id !== id; });
    if (activeId === id) {
      var last = tabs[tabs.length - 1];
      location.hash = '#/' + (last ? last.id : 'beranda');
      return;
    }
    renderTabbar();
  }

  function render(){
    // Fase 35: mode embed (di dalam iframe tab) → render view LANGSUNG ke #view,
    // JANGAN bikin iframe lagi (menghindari rekursi).
    if (document.documentElement.classList.contains('embed')) {
      var r = parse();
      var v = window.Views && window.Views[r.id];
      var main = U.$('#view');
      var crumb = U.$('#crumb'); if (crumb) crumb.innerHTML = '<b>'+U.esc(ROUTES[r.id].title)+'</b>';
      if (!v) { main.innerHTML = '<div class="empty">Halaman tidak dikenal.</div>'; return; }
      Promise.resolve(v.render(main, r)).catch(function(e){
        main.innerHTML = '<div class="empty">Gagal memuat: '+U.esc(e.message)+'</div>';
      });
      return;
    }
    var rp = parse();
    panesHost = panesHost || U.$('#view');
    tabbar = tabbar || U.$('#tabbar');
    openTab(rp.id);
  }

  function go(id, param){ location.hash = '#/'+id+(param?'/'+param:''); }

  window.Router = { render:render, go:go, parse:parse, closeTab:closeTab, openTab:openTab, tabs:tabs, ROUTES:ROUTES };
  window.addEventListener('hashchange', render);
  document.addEventListener('click', function (e) {
    var x = e.target.closest && e.target.closest('[data-tabclose]');
    if (x) { e.stopPropagation(); closeTab(x.getAttribute('data-tabclose')); return; }
    var t = e.target.closest && e.target.closest('[data-tab]');
    if (t) { var id = t.getAttribute('data-tab'); if (id !== activeId) location.hash = '#/' + id; }
  });
})();
