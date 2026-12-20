// Colores de Hypnos para las réplicas de hojas (se activa con ?tema=hypnos).
// Negro grafito, verde Hypnos (#3C7266), menta del logo (#00FED8) y rosa de acento.
(function(){
  if (new URLSearchParams(location.search).get('tema') !== 'hypnos') return;
  window.HYPNOS = true;
  const css = `
  :root { --navy:#1B1C1F !important; --blue:#2F7D6E !important; --lav:#DDF5EF !important; --num:#00FED8 !important; --ex:#1F6F61 !important; }
  .ex,.v,.rir,.kpi td { border-bottom-color:#e2efec !important; }
  .card { border-color:#d5ebe6 !important; }
  .tabs .on { color:#1F6F61 !important; border-bottom-color:#2F7D6E !important; }
  .hn td, .hd td { background:#1B1C1F !important; }
  .he td.e { background:#DDF5EF !important; }
  .cli { color:#1F6F61 !important; }`;
  document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
})();
