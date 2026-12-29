// Renderiza montaje/video.html fotograma a fotograma y lo codifica en MP4 (H.264, 1080x1920).
// Uso: [HTML=hypnos.html | CENTRO=levsport] node montaje/render.cjs salida.mp4 [fps] [desde] [hasta]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

(async () => {
  const out = process.argv[2] || 'presentacion.mp4';
  const fps = +(process.argv[3] || 30);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, process.env.CENTRO ? 'centro.html' : process.env.HTML || 'video.html') + (process.env.CENTRO ? '?c=' + process.env.CENTRO : ''));
  await p.evaluate(() => window.ready);
  const total = await p.evaluate(() => window.TOTAL);
  const from = +(process.argv[4] || 0), to = +(process.argv[5] || total);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps);
  for (let i = 0; i < n; i++) {
    await p.evaluate(async t => { window.setTime(t); await window.settle(); }, from + i / fps);
    const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) process.stderr.write(`${i}/${n}\n`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await b.close();
  console.log('OK', out, (to - from).toFixed(1) + ' s');
})();
