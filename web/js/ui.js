/* NEWPCI ui.js — helper kecil. */
(function () {
  'use strict';
  var U = {};
  U.$  = function(s, r){ return (r||document).querySelector(s); };
  U.$$ = function(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); };
  U.el = function(tag, cls, txt){ var e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; };
  U.esc = function(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); };
  U.n0 = function(n){ return Number(n||0).toLocaleString('id-ID'); };
  U.n2 = function(n){ return Number(n||0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

  // ── ikon inline dari window.ICONS (Tabler, MIT) ──
  function icon(name, size){
    var p = (window.ICONS && window.ICONS[name]) || '';
    if (!p) return '';
    var s = size || 18;
    return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';
  }
  U.icon = icon;

  // ── tanggal Indonesia: sen/17/nov/2026 ──
  var HARI = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  var BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  U.parseDate = function(iso){
    if (!iso) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2])-1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  };
  U.todayISO = function(){
    var d = new Date();
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  };
  U.fmtDate = function(iso){
    var d = U.parseDate(iso);
    if (!d) return String(iso||'');
    var dd = String(d.getDate()); if (dd.length<2) dd='0'+dd;
    return HARI[d.getDay()]+'/'+dd+'/'+BULAN[d.getMonth()]+'/'+d.getFullYear();
  };

  // ── toast: notifikasi kecil (info | ok | err) ──
  function toast(msg, kind){
    var host = U.$('#toast'); if (!host) return;
    var t = U.el('div', 't '+(kind||''));
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(function(){ t.remove(); }, 4200);
  }
  U.toast = toast;

  // ── UID pola acuan: PCITODO-<epoch>-<rand4> ──
  U.genUID = function(prefix){
    var rnd = Math.random().toString(36).substr(2, 4).toUpperCase();
    return (prefix||'PCITODO')+'-'+Date.now()+'-'+rnd;
  };

  // ── section card yang bisa dilipat (state per id, persist localStorage) ──
  // Fase 36: default COLLAPSED (lipat) bila belum ada preferensi tersimpan.
  U.secCollapsed = function(id){
    try { var v = localStorage.getItem('npci-sec-'+id); if (v !== null) return v === '1'; } catch(e){}
    return true; // default collapsed
  };
  U.section = function(id, title, iconName, bodyHTML){
    var folded = U.secCollapsed(id);
    return '<section class="card'+(folded?' collapsed':'')+'" data-sec="'+U.esc(id)+'">'+
      '<div class="card-h" data-sec-toggle="'+U.esc(id)+'"><h3>'+icon(iconName||'folder')+' '+U.esc(title)+'</h3>'+
      '<span class="chev ico">'+icon('chevron-down')+'</span></div>'+
      '<div class="card-b">'+bodyHTML+'</div></section>';
  };
  U.wireSections = function(root){
    U.$$('[data-sec-toggle]', root).forEach(function(h){
      h.onclick = function(){
        var sec = h.closest('.card');
        sec.classList.toggle('collapsed');
        try { localStorage.setItem('npci-sec-'+h.getAttribute('data-sec-toggle'), sec.classList.contains('collapsed')?'1':'0'); } catch(e){}
      };
    });
  };

  // ── dropdown menu (Fase 6: tombol chipped → dropdown/combobox) ──
  // U.menuHTML(id, label, iconName, items) → tombol + popup; item {id,label,icon,danger}.
  U.menuHTML = function(id, label, iconName, items){
    var its = (items||[]).map(function(it){
      return '<button class="menu-item'+(it.danger?' danger':'')+'" data-menu-item="'+U.esc(it.id)+'" data-menu-for="'+U.esc(id)+'">'+
        icon(it.icon||'chevron-right', 15)+'<span>'+U.esc(it.label)+'</span></button>';
    }).join('');
    return '<div class="menu" id="'+U.esc(id)+'-wrap">'+
      '<button class="btn ghost" id="'+U.esc(id)+'" aria-haspopup="menu" aria-expanded="false">'+
        icon(iconName||'menu-2')+U.esc(label)+'<span class="chev ico">'+icon('chevron-down',14)+'</span>'+
      '</button>'+
      '<div class="menu-pop" hidden>'+its+'</div></div>';
  };
  // U.wireMenu(id, onPick): buka/tutup popup + kirim id item yang dipilih.
  // Scan manual byClass (bukan querySelector per-node) — stub harness punya
  // children saja, dan ini tetap benar di browser asli.
  function byClass(root, cls){
    var out = [];
    (function walk(n){
      if (!n) return;
      var cs = n.children || [];
      for (var i=0;i<cs.length;i++){
        var c = cs[i];
        var cn = (c.className && typeof c.className === 'string') ? c.className : '';
        if ((' '+cn+' ').indexOf(' '+cls+' ') > -1) out.push(c);
        walk(c);
      }
    })(root);
    return out;
  }
  U.wireMenu = function(id, onPick){
    var btn = U.$('#'+id);
    if (!btn) return;
    var wrap = btn.parentNode;
    var pop = wrap ? byClass(wrap, 'menu-pop')[0] : null;
    if (pop) btn.onclick = function(){
      pop.hidden = !pop.hidden;
      btn.setAttribute('aria-expanded', pop.hidden ? 'false' : 'true');
    };
    (pop ? byClass(pop, 'menu-item') : []).forEach(function(it){
      it.onclick = function(){
        if (pop) pop.hidden = true;
        if (btn.setAttribute) btn.setAttribute('aria-expanded', 'false');
        onPick(it.getAttribute('data-menu-item'));
      };
    });
  };
  // select ringkas: U.selHTML(id, [{id,label}], current) → <select class="input sel">
  U.selHTML = function(id, items, current, cls){
    var o = (items||[]).map(function(it){
      return '<option value="'+U.esc(it.id)+'"'+(it.id===current?' selected':'')+'>'+U.esc(it.label)+'</option>';
    }).join('');
    return '<select class="input sel'+(cls?' '+cls:'')+'" id="'+U.esc(id)+'">'+o+'</select>';
  };
  // tutup semua popup saat klik di luar menu (sekali, global)
  var __menuGlobal = false;
  U.closeMenus = function(){
    U.$$('.menu-pop').forEach(function(p){ p.hidden = true; });
    U.$$('[data-menu-btn], .menu > button').forEach(function(b){
      if (b.setAttribute) b.setAttribute('aria-expanded', 'false');
    });
  };
  function __inMenu(node){
    while (node && node !== document.body){
      if (node.className && typeof node.className === 'string' &&
          (node.className.indexOf('menu-pop') >= 0 || /(^|\s)menu(\s|$)/.test(node.className))) return true;
      node = node.parentNode;
    }
    return false;
  }
  if (!__menuGlobal){
    __menuGlobal = true;
    document.addEventListener('click', function(e){
      if (!__inMenu(e.target)) U.closeMenus();
    }, true);
  }

  window.U = U;
})();
