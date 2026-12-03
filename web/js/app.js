/* NEWPCI app.js — boot: FAB launcher, tema, topbar, cek server. */
(function () {
  'use strict';

  function renderTopbar(){
    var right = U.$('#topbar-right'); if(!right) return;
    if (!U.$('#tb-theme')){
      var sel = document.createElement('select');
      sel.id = 'tb-theme';
      sel.className = 'input';
      sel.style.width = 'auto';
      sel.setAttribute('aria-label', 'Pilih tema');
      right.appendChild(sel);
      NTHEMES.renderPicker(sel);
    }
  }

  function boot(){
    document.title = 'NEWPCI';
    Fab.render();
    Fab.applyState();
    renderTopbar();

    var ver = U.$('#app-ver'); if (ver) ver.textContent = 'v'+(window.__SERVER_VERSION__ || '0.1.0');

    API.health().then(function(h){
      window.__SERVER_VERSION__ = h.version || null;
      if (ver) ver.textContent = 'v'+h.version;
      window.dispatchEvent(new CustomEvent('npci:server'));
    }).catch(function(){
      U.toast('Server tidak terjangkau — data tidak akan tersimpan.', 'err');
    });

    Router.render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
