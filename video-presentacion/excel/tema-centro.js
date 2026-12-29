// Colores de un centro para las réplicas de hojas (?tema=<id>, lee centros/<id>.js). Sin tema o con «hypnos» no hace nada.
(function(){
  const id = new URLSearchParams(location.search).get('tema');
  if (!id || id === 'hypnos') return;
  document.write(`<script src="../centros/${id.replace(/[^a-z0-9-]/g,'')}.js"><\/script><script>aplicarTema()<\/script>`);
  window.aplicarTema = () => { const h = window.TEMA = CENTRO.hojas;
    document.head.insertAdjacentHTML('beforeend', `<style>
    :root { --navy:${h.navy} !important; --blue:${h.blue} !important; --lav:${h.lav} !important; --num:${h.num} !important; --ex:${h.ex} !important; }
    .ex,.v,.rir,.kpi td { border-bottom-color:${h.linea} !important; }
    .card { border-color:${h.linea} !important; }
    .tabs .on { color:${h.ex} !important; border-bottom-color:${h.blue} !important; }
    .hn td, .hd td { background:${h.navy} !important; }
    .he td.e { background:${h.lav} !important; }
    .cli { color:${h.ex} !important; }</style>`); };
})();
