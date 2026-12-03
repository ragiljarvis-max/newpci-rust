/* NEWPCI views/graphs.js — Grafik distribusi per status/kategori (Fase 8).
 * Port pola acuan/js/<app>/<app>-graphs.js (bar chart modern-3D) menjadi SATU
 * modul bersama: cfg.graphs = { field, states:{label:warna}, title }.
 * Panel disembunyikan default; tombol toolbar "Grafik" menampilkan/menyembunyikan.
 * Tidak ada Chart.js — bar murni CSS (tanpa dependensi, tanpa CDN).
 */
(function () {
  'use strict';
  const Graphs = {
    /**
     * render(cfg, rows) → HTML string panel grafik (hidden default).
     * cfg.graphs = { field, states:{label:warna}, title }
     */
    render(cfg, rows) {
      const g = cfg.graphs;
      if (!g || !g.field || !g.states) return '';
      const field = g.field;
      const states = g.states;
      const stats = {};
      Object.keys(states).forEach(s => { stats[s] = 0; });
      let other = 0;
      (rows || []).forEach(r => {
        const v = r[field] == null ? '' : String(r[field]).trim();
        if (v === '') return;
        if (Object.prototype.hasOwnProperty.call(stats, v)) stats[v]++;
        else other++;
      });
      const total = (rows || []).length;
      const values = Object.values(stats);
      const max = Math.max.apply(null, values.concat(other, [1]));
      const title = g.title || ('Distribusi ' + field);
      const esc = window.U && U.esc ? U.esc : (s => String(s));
      let bars = Object.entries(states).map(([label, color]) => {
        const count = stats[label];
        const pct = Math.max((count / max) * 100, count > 0 ? 2 : 0);
        return '<div class="gbar-row" title="' + esc(label) + ': ' + count + '">' +
          '<span class="gbar-label">' + esc(label) + '</span>' +
          '<span class="gbar-track"><span class="gbar-fill" style="width:' + pct + '%;background:' + color + '"></span></span>' +
          '<span class="gbar-count">' + count + '</span>' +
        '</div>';
      }).join('');
      if (other > 0) {
        bars += '<div class="gbar-row" title="Lainnya: ' + other + '">' +
          '<span class="gbar-label">Lainnya</span>' +
          '<span class="gbar-track"><span class="gbar-fill" style="width:' + ((other / max) * 100) + '%;background:#888"></span></span>' +
          '<span class="gbar-count">' + other + '</span>' +
        '</div>';
      }
      return '<div class="graphs-panel" id="graphs-panel" style="display:none">' +
        '<div class="graphs-head"><b>' + esc(title) + '</b>' +
          '<span class="graphs-total">' + total + ' record</span>' +
          '<button class="btn icon ghost sm" id="graphs-close" title="Tutup grafik">✕</button>' +
        '</div>' +
        '<div class="graphs-body">' + bars + '</div>' +
      '</div>';
    },
    /** toggle panel grafik dalam root view */
    toggle(panelId) {
      const el = document.getElementById(panelId || 'graphs-panel');
      if (!el) return;
      el.style.display = (el.style.display === 'none' || !el.style.display) ? 'block' : 'none';
    },
    /** pasang handler tombol close di dalam panel */
    bindClose(onClose) {
      const btn = document.getElementById('graphs-close');
      if (btn) btn.addEventListener('click', function () { if (onClose) onClose(); });
    }
  };
  window.Graphs = Graphs;
})();
