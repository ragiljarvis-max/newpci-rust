/* NEWPCI sidebar.js — sidebar + cari + lipat + drawer mobile (pola zigma). */
(function () {
  'use strict';
  var K_SIDE='newpci-sidebar', K_W='newpci-side-width', K_Q='newpci-side-q';

  // Menu aplikasi. Fase 1: PCI To Do; Fase 2: keluarga SJ/Bon; Fase 3: 7 app
  // read-mostly (view/cari/paginasi/CSV); Fase 4: 11 app transaksional sisa —
  // 22 app bisnis aktif semua (pcistock kosong di acuan — diabaikan).
  var APPS = [
    { id:'pcitodo',                     label:'PCI To Do',                       icon:'check',     route:'#/pcitodo' },
    { id:'pcisj',                       label:'PCI SJ',                          icon:'stack-2',   route:'#/pcisj' },
    { id:'pcibonasset',                 label:'PCI Bon Asset',                   icon:'folder',    route:'#/pcibonasset' },
    { id:'pcibonmanual',                label:'PCI Bon Manual',                  icon:'clipboard', route:'#/pcibonmanual' },
    { id:'pciviewreceiving',            label:'PCI View Receiving',              icon:'download',  route:'#/pciviewreceiving' },
    { id:'pciviewissuing',              label:'PCI View Issuing',                icon:'eye',       route:'#/pciviewissuing' },
    { id:'pcionhandsp',                 label:'PCI OnHand SP',                   icon:'box',       route:'#/pcionhandsp' },
    { id:'pcionhandmould',              label:'PCI OnHand Mould',                icon:'database',  route:'#/pcionhandmould' },
    { id:'pcidetailtransaction',        label:'PCI Detail Transaction',          icon:'list',      route:'#/pcidetailtransaction' },
    { id:'pcidetailtransactionmould',   label:'PCI Detail Transaction Mould',    icon:'stack-2',   route:'#/pcidetailtransactionmould' },
    { id:'pcidetailtransactionperitem', label:'PCI Detail Transaction Per Item', icon:'target',    route:'#/pcidetailtransactionperitem' },
    { id:'pcirekondisidmp',             label:'PCI Rekondisi DMP',               icon:'refresh',   route:'#/pcirekondisidmp' },
    { id:'pcimaterialtransactionsp',    label:'PCI Material Transaction SP',     icon:'history',   route:'#/pcimaterialtransactionsp' },
    { id:'pcimaterialtransactionmould', label:'PCI Material Transaction Mould',  icon:'history',   route:'#/pcimaterialtransactionmould' },
    { id:'pcinotag',                    label:'PCI Notag',                       icon:'pencil',    route:'#/pcinotag' },
    { id:'pciinterorg',                 label:'PCI Interorg',                    icon:'folders',   route:'#/pciinterorg' },
    { id:'pciadjsp',                    label:'PCI Adjust SP',                   icon:'settings',  route:'#/pciadjsp' },
    { id:'pciadjmould',                 label:'PCI Adjust Mould',                icon:'settings',  route:'#/pciadjmould' },
    { id:'pcishift',                    label:'PCI Shift',                       icon:'clock',     route:'#/pcishift' },
    { id:'pciba',                       label:'PCI BA',                          icon:'clipboard', route:'#/pciba' },
    { id:'pcimouldretak',               label:'PCI Mould Retak',                 icon:'alert-triangle', route:'#/pcimouldretak' },
  ];
  var GROUPS = [
    { id:'umum', label:'Umum', items:[
      { id:'beranda', label:'Beranda', icon:'dashboard', route:'#/beranda' }
    ]},
    { id:'aplikasi', label:'Aplikasi', items: APPS }
  ];
  var S = { collapsed:false, groups:{}, q:'', current:'beranda' };

  function lsGet(k,d){ try { var v=localStorage.getItem(k); return v==null?d:v; } catch(e){ return d; } }
  function lsSet(k,v){ try { localStorage.setItem(k,v); } catch(e){} }
  function jGet(k,d){ try { return JSON.parse(lsGet(k, JSON.stringify(d))); } catch(e){ return d; } }

  function isCollapsed(){ return document.body.classList.contains('side-collapsed'); }
  function isMobile(){ return matchMedia('(max-width:825px)').matches; }

  function findItem(id){
    for (var i=0;i<GROUPS.length;i++) for (var j=0;j<GROUPS[i].items.length;j++){
      if (GROUPS[i].items[j].id===id) return GROUPS[i].items[j];
    }
    return null;
  }

  function itemHTML(it){
    var active = it.id===S.current;
    var soon = !it.route;
    return '<div class="side-leaf">'+
      '<button class="side-item'+(active?' active':'')+(soon?' soon':'')+'" data-nav="'+it.id+'" ' +
        'title="'+U.esc(it.label)+'" role="button" tabindex="0"'+(active?' aria-current="page"':'')+'>'+
        '<span class="side-ico ico">'+U.icon(it.icon)+'</span><span class="side-label">'+U.esc(it.label)+'</span>'+
      '</button></div>';
  }
  function groupHTML(g){
    var isC = !!S.groups[g.id];
    var items = g.items.filter(function(it){
      if (!S.q) return true;
      return it.label.toLowerCase().indexOf(S.q)>=0;
    });
    if (!items.length) return '';
    return '<div class="side-group'+(isC?' collapsed':'')+'" data-group="'+g.id+'">'+
      '<button class="side-group-h" data-toggle-group="'+g.id+'" aria-expanded="'+(isC?'false':'true')+'">'+
        '<span>'+U.esc(g.label)+'</span><span class="ico chev">'+U.icon('chevron-down', 14)+'</span>'+
      '</button>'+
      '<div class="side-group-body">'+items.map(itemHTML).join('')+'</div>'+
    '</div>';
  }
  function render(){
    var nav=U.$('#side-nav'); if(!nav) return;
    nav.innerHTML = GROUPS.map(groupHTML).join('');
    var bc=U.$('#btn-collapse'); if(bc) bc.innerHTML=U.icon('menu-2');
    var menu=U.$('#btn-menu'); if(menu) menu.innerHTML=U.icon('menu-2');
    wire();
  }

  function activate(routeId){
    S.current = routeId;
    U.$$('#side-nav .side-item').forEach(function(b){
      var on = b.getAttribute('data-nav')===S.current;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
    });
  }

  function wire(){
    U.$$('#side-nav [data-nav]').forEach(function(b){
      var item=findItem(b.getAttribute('data-nav'));
      function go(){
        if (!item || !item.route) return; // entri soon tidak bisa diklik
        location.hash = item.route;
        closeMobile();
      }
      b.onclick=go;
      b.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } };
    });
    U.$$('[data-toggle-group]').forEach(function(b){
      b.onclick=function(){
        var id=b.getAttribute('data-toggle-group'); S.groups[id]=!S.groups[id];
        b.closest('.side-group').classList.toggle('collapsed', S.groups[id]);
        b.setAttribute('aria-expanded', S.groups[id]?'false':'true');
        lsSet(K_GROUPS_SAFE(), JSON.stringify(S.groups));
      };
    });
    var brand=U.$('#brand'); if(brand) brand.onclick=toggle;
    var bc=U.$('#btn-collapse'); if(bc) bc.onclick=toggle;
  }
  function K_GROUPS_SAFE(){ return 'newpci-side-groups'; }

  function toggle(){
    if (isMobile()){ openMobile(); return; }
    S.collapsed=document.body.classList.toggle('side-collapsed');
    lsSet(K_SIDE, S.collapsed?'collapsed':'expanded');
  }
  function openMobile(){ document.body.classList.add('side-open'); var c=U.$('#btn-menu'); if(c) c.setAttribute('aria-expanded','true'); }
  function closeMobile(){ document.body.classList.remove('side-open'); var c=U.$('#btn-menu'); if(c) c.setAttribute('aria-expanded','false'); }
  function toggleMobile(){ if(document.body.classList.contains('side-open')) closeMobile(); else openMobile(); }

  function setQuery(q){ S.q=(q||'').toLowerCase().trim(); render(); }

  function applyState(){
    S.groups = jGet('newpci-side-groups', {});
    var w = lsGet(K_W, ''); if(w) document.documentElement.style.setProperty('--side-w', w);
    if (lsGet(K_SIDE,'')==='collapsed'){ document.body.classList.add('side-collapsed'); S.collapsed=true; }
    var ov=U.$('#side-overlay'); if(ov) ov.onclick=closeMobile;
    var sq=U.$('#side-search'); if(sq){ sq.value=lsGet(K_Q,''); sq.oninput=function(){ lsSet(K_Q, sq.value); setQuery(sq.value); }; }
    initResize();
  }

  function initResize(){
    var h=U.$('#side-resize'); if(!h) return;
    var dragging=false;
    h.addEventListener('pointerdown', function(e){ if(isMobile()) return; dragging=true; h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', function(e){ if(!dragging) return; var w=Math.max(180, Math.min(420, e.clientX)); document.documentElement.style.setProperty('--side-w', w+'px'); });
    h.addEventListener('pointerup', function(e){ if(!dragging) return; dragging=false; lsSet(K_W, getComputedStyle(document.documentElement).getPropertyValue('--side-w').trim()||'236px'); });
  }

  document.addEventListener('keydown', function(e){
    if (e.key==='Escape' && document.body.classList.contains('side-open')) closeMobile();
  });

  window.Sidebar = { render:render, activate:activate, toggle:toggle, toggleMobile:toggleMobile,
    applyState:applyState, closeMobile:closeMobile, setQuery:setQuery, groups:GROUPS };
})();
