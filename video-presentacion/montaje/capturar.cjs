// Genera capturas/<id>/ (hojas, índice, tests y formulario) con los colores de centros/<id>.js.
// Uso: node montaje/capturar.cjs <id>     Después recolorea la app: python3 montaje/recolorear.py <id>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const id = process.argv[2], R = path.join(__dirname, '..'), out = path.join(R, 'capturas', id); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const foto = async (rel, q, file, w, h, dpr, full) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    p.on('pageerror', e => console.error(rel, e.message));
    await p.goto('file://' + path.join(R, rel) + '?' + q, { waitUntil: 'load' }); await p.screenshot({ path: path.join(out, file), fullPage: !!full }); await p.close(); };
  for (const [tab, f] of [['CONTROL SEMANAL','excel_control'],['Semana 3','excel_registro'],['REVISIÓN SEMANAL','excel_revision'],['PANEL TENDENCIAS','excel_tendencias']])
    await foto('excel/hoja.html', `tema=${id}&tab=${encodeURIComponent(tab)}`, f + '.png', 1500, 900, 2);
  await foto('excel/ih.html', `tema=${id}&gym`, 'ih_gestion.png', 1800, 900, 2);
  await foto('excel/tests.html', `tema=${id}&sinres&compact&tab=Tests`, 'tests_resultados.png', 1500, 900, 2);
  await foto('formulario/centro.html', `c=${id}`, 'formulario.png', 412, 900, 3, true);
  await b.close(); console.log('OK', out);
})();
