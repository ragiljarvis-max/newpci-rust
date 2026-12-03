/* NEWPCI themes.js — preset tema + picker (persist localStorage). */
(function () {
  'use strict';
  var THEMES = [
    { slug:'npci-dark',      name:'Malam Mint',      mode:'dark'  },
    { slug:'npci-violet',    name:'Malam Ungu',      mode:'dark'  },
    { slug:'npci-light',     name:'Siang',           mode:'light' },
    { slug:'npci-darkpink',  name:'Malam Pink',      mode:'dark'  },
    { slug:'npci-lightpink', name:'Siang Pink',      mode:'light' },
    { slug:'npci-nord',      name:'Nord',            mode:'dark'  },
    { slug:'npci-one',       name:'One Dark',        mode:'dark'  },
    { slug:'npci-forest',    name:'Hutan',           mode:'dark'  },
    { slug:'npci-slate',     name:'Slate Biru',      mode:'dark'  },
    { slug:'npci-solarlight',name:'Solar Krem',      mode:'light' },
    { slug:'npci-paper',     name:'Kertas',          mode:'light' }
  ];
  var KEY = 'newpci-theme';
  var DEF = 'npci-lightpink';

  function apply(slug){
    document.documentElement.setAttribute('data-theme', slug);
    try { localStorage.setItem(KEY, slug); } catch(e){}
    window.dispatchEvent(new CustomEvent('npci:theme', { detail:{ slug:slug } }));
    // Fase 40: propagasi tema ke SEMUA iframe tab (arsitektur Fase 35 = tiap app iframe
    // terisolasi dgn documentElement sendiri). Tanpa ini, ganti tema di shell hanya mengubah
    // dokumen shell — section di dalam iframe tetap memakai tema lama (mis. pink).
    try {
      var frames = document.querySelectorAll('iframe[data-frame]');
      for (var i=0;i<frames.length;i++){
        try {
          var d = frames[i].contentDocument;
          if (d && d.documentElement) d.documentElement.setAttribute('data-theme', slug);
        } catch(e){}
      }
    } catch(e){}
  }
  function current(){
    var t; try { t = localStorage.getItem(KEY); } catch(e){}
    return t || DEF;
  }
  function renderPicker(el){
    if (!el) return;
    el.innerHTML = '<option disabled>Pilih tema</option>' + THEMES.map(function(t){
      var o = document.createElement('option');
      o.value = t.slug; o.textContent = t.name + ' · ' + t.mode;
      if (t.slug === current()) o.selected = true;
      return o.outerHTML;
    }).join('');
    el.addEventListener('change', function(){ apply(el.value); });
  }
  window.NTHEMES = { list:THEMES, apply:apply, current:current, renderPicker:renderPicker };
})();
