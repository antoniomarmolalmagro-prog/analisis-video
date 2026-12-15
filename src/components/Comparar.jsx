// Comparación de dos vídeos: lado a lado o superpuestos, con reproducción sincronizada.
//
// Sincronía: en cada vídeo se fija un "punto de sincronía" (por ejemplo, el inicio de la
// repetición). Con los vídeos vinculados, el vídeo B se mantiene siempre en:
//   tiempoB = tiempoA + (sincroB − sincroA)
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime } from '../lib/time.js';
import { VELOCIDADES } from './Controls.jsx';

const SLOT_VACIO = { file: null, url: null, sincro: 0, espejo: false, duracion: 0, error: false };
const FPS = [24, 25, 30, 60, 120, 240];

export default function Comparar({ archivoActual, onCerrar }) {
  const refs = [useRef(null), useRef(null)];
  const [slots, setSlots] = useState(() => [
    archivoActual ? { ...SLOT_VACIO, file: archivoActual, url: URL.createObjectURL(archivoActual) } : SLOT_VACIO,
    SLOT_VACIO,
  ]);
  const [modo, setModo] = useState('lado'); // 'lado' | 'superpuesto'
  const [opacidad, setOpacidad] = useState(0.5);
  const [ajusteB, setAjusteB] = useState({ x: 0, y: 0, escala: 1 });
  const [vinculado, setVinculado] = useState(true);
  const [velocidad, setVelocidad] = useState(1);
  const [fps, setFps] = useState(30);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [tiempos, setTiempos] = useState([0, 0]);
  const inputs = [useRef(null), useRef(null)];

  const desfase = slots[1].sincro - slots[0].sincro;
  const v = (i) => refs[i].current;
  const ambos = !!(slots[0].url && slots[1].url);

  // Liberar las URL de los vídeos al salir.
  const vivo = useRef({});
  vivo.current = { slots, vinculado, desfase, ambos, reproduciendo };
  useEffect(() => () => vivo.current.slots.forEach((s) => s.url && URL.revokeObjectURL(s.url)), []);

  const cambiarSlot = (i, cambios) => setSlots((ss) => ss.map((s, j) => (j === i ? { ...s, ...cambios } : s)));

  const abrir = (i, file) => {
    if (!file) return;
    if (slots[i].url) URL.revokeObjectURL(slots[i].url);
    cambiarSlot(i, { ...SLOT_VACIO, file, url: URL.createObjectURL(file) });
  };

  // Tiempo de B que corresponde a un tiempo de A (y al revés).
  const tB = (tA) => tA + vivo.current.desfase;

  const fijar = (i, t) => {
    const el = v(i);
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(el.duration - 0.001, t));
  };


  const pausar = () => { v(0)?.pause(); v(1)?.pause(); setReproduciendo(false); };

  const playPausa = useCallback(() => {
    if (vivo.current.reproduciendo) return pausar();
    const a = v(0), b = v(1);
    if (vivo.current.vinculado && vivo.current.ambos) fijar(1, tB(a.currentTime));
    [a, b].forEach((el) => { if (el?.src) { el.playbackRate = velocidad; el.play().catch(() => {}); } });
    setReproduciendo(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [velocidad]);

  /** Fotograma a fotograma: mueve los dos vídeos, o solo uno si se indica
   *  (los controles de cada vídeo lo mueven por separado, para poder buscar el punto de sincronía). */
  const paso = useCallback((dir, solo = null) => {
    pausar();
    const mover = (i) => {
      const el = v(i);
      if (!el?.src) return;
      const idx = Math.floor(el.currentTime * fps + 0.01) + dir;
      fijar(i, (idx + 0.5) / fps);
    };
    if (solo != null) {
      mover(solo);
    } else {
      mover(0);
      if (vivo.current.vinculado && vivo.current.ambos) fijar(1, tB(v(0).currentTime));
      else mover(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fps]);

  const cambiarVelocidad = (x) => {
    setVelocidad(x);
    [0, 1].forEach((i) => { if (v(i)) v(i).playbackRate = x; });
  };

  // Bucle: actualiza los tiempos en pantalla y corrige el desfase de B mientras se reproduce.
  useEffect(() => {
    let id;
    const tick = () => {
      id = requestAnimationFrame(tick);
      const a = v(0), b = v(1);
      const { vinculado: vin, ambos: am, reproduciendo: rep, desfase: d } = vivo.current;
      if (rep && vin && am && a && b) {
        const objetivo = a.currentTime + d;
        if (objetivo < 0 || objetivo > b.duration) {
          if (!b.paused) b.pause();
        } else {
          if (b.paused && !a.paused) b.play().catch(() => {});
          // Tolerancia mayor a velocidad alta para no saltar continuamente.
          if (Math.abs(b.currentTime - objetivo) > 0.04 + 0.06 * a.playbackRate) b.currentTime = objetivo;
        }
      }
      if (rep && a && b && (a.ended || !a.src) && (b.ended || !b.src)) setReproduciendo(false);
      if (rep && a?.ended && vin) { b?.pause(); setReproduciendo(false); }
      setTiempos((prev) => {
        const nt = [a?.currentTime || 0, b?.currentTime || 0];
        return Math.abs(nt[0] - prev[0]) > 0.005 || Math.abs(nt[1] - prev[1]) > 0.005 ? nt : prev;
      });
    };
    tick();
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Atajos de teclado propios de la comparación.
  useEffect(() => {
    const tecla = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === ' ') { e.preventDefault(); playPausa(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); paso(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); paso(-1); }
      else if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [playPausa, paso, onCerrar]);

  // Arrastrar el vídeo B en modo superpuesto para alinearlo.
  const arrastreB = useRef(null);
  const alPulsarB = (e) => {
    if (modo !== 'superpuesto') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastreB.current = { x: e.clientX, y: e.clientY, base: ajusteB };
  };
  const alMoverB = (e) => {
    const a = arrastreB.current;
    if (!a) return;
    setAjusteB({ ...a.base, x: a.base.x + e.clientX - a.x, y: a.base.y + e.clientY - a.y });
  };

  const transformar = (i) => {
    const s = slots[i];
    const partes = [];
    if (i === 1 && modo === 'superpuesto') partes.push(`translate(${ajusteB.x}px, ${ajusteB.y}px) scale(${ajusteB.escala})`);
    if (s.espejo) partes.push('scaleX(-1)');
    return partes.join(' ') || undefined;
  };

  return (
    <div className="comparar">
      <div className="comparar-barra">
        <div className="grupo">
          <button className={'btn-sec' + (modo === 'lado' ? ' activo-sec' : '')} onClick={() => setModo('lado')}>Lado a lado</button>
          <button className={'btn-sec' + (modo === 'superpuesto' ? ' activo-sec' : '')} onClick={() => setModo('superpuesto')}>Superpuestos</button>
        </div>
        {modo === 'superpuesto' && (
          <>
            <label className="grupo">
              <span className="tenue">Transparencia de B</span>
              <input type="range" min="0" max="1" step="0.05" value={opacidad} onChange={(e) => setOpacidad(Number(e.target.value))} />
            </label>
            <label className="grupo">
              <span className="tenue">Tamaño de B</span>
              <input type="range" min="0.5" max="2" step="0.01" value={ajusteB.escala} onChange={(e) => setAjusteB({ ...ajusteB, escala: Number(e.target.value) })} />
            </label>
            <button className="btn-sec" onClick={() => setAjusteB({ x: 0, y: 0, escala: 1 })}>Recolocar B</button>
          </>
        )}
        <label className="grupo">
          <input type="checkbox" checked={vinculado} onChange={(e) => setVinculado(e.target.checked)} />
          <span>Vídeos vinculados</span>
        </label>
      </div>

      <div className={`comparar-escena modo-${modo}`}>
        {[0, 1].map((i) => (
          <div
            key={i}
            className={`comparar-panel panel-${i}`}
            style={i === 1 && modo === 'superpuesto' ? { opacity: opacidad } : undefined}
            onPointerDown={i === 1 ? alPulsarB : undefined}
            onPointerMove={i === 1 ? alMoverB : undefined}
            onPointerUp={() => { arrastreB.current = null; }}
          >
            <span className="letra-video">{i === 0 ? 'A' : 'B'}</span>
            {slots[i].url ? (
              slots[i].error ? (
                <div className="comparar-vacio"><p>Este navegador no puede reproducir este vídeo (formato no compatible).</p></div>
              ) : (
                <video
                  ref={refs[i]}
                  src={slots[i].url}
                  playsInline
                  preload="auto"
                  muted={i === 1}
                  style={{ transform: transformar(i) }}
                  onLoadedMetadata={(e) => cambiarSlot(i, { duracion: e.currentTarget.duration })}
                  onError={() => cambiarSlot(i, { error: true })}
                />
              )
            ) : (
              <div className="comparar-vacio">
                <button className="btn-primario" onClick={() => inputs[i].current.click()}>Abrir vídeo {i === 0 ? 'A' : 'B'}</button>
                {archivoActual && (
                  <button className="btn-sec" onClick={() => abrir(i, archivoActual)}>Usar el vídeo que estoy analizando</button>
                )}
              </div>
            )}
            <input ref={inputs[i]} type="file" accept="video/*,.mov,.mp4,.m4v" hidden onChange={(e) => { abrir(i, e.target.files[0]); e.target.value = ''; }} />
          </div>
        ))}
      </div>

      {/* Controles de cada vídeo */}
      <div className="comparar-slots">
        {[0, 1].map((i) => (
          <div key={i} className="comparar-slot">
            <div className="fila">
              <strong>Vídeo {i === 0 ? 'A' : 'B'}</strong>
              <span className="tenue tiempo-mini">{formatTime(tiempos[i], 2)} / {formatTime(slots[i].duracion, 1)}</span>
            </div>
            <input
              type="range" className="barra-slot" min="0" max={slots[i].duracion || 0} step="0.001"
              value={Math.min(tiempos[i], slots[i].duracion || 0)}
              disabled={!slots[i].url}
              onChange={(e) => { pausar(); fijar(i, Number(e.target.value)); }}
            />
            <div className="fila">
              <button className="btn-sec" disabled={!slots[i].url} onClick={() => paso(-1, i)} title="Fotograma anterior de este vídeo">⏮︎</button>
              <button className="btn-sec" disabled={!slots[i].url} onClick={() => paso(1, i)} title="Fotograma siguiente de este vídeo">⏭︎</button>
              <button
                className="btn-sec"
                disabled={!slots[i].url}
                onClick={() => cambiarSlot(i, { sincro: v(i).currentTime })}
                title="Marca este instante como el punto que debe coincidir en los dos vídeos"
              >
                ⚑ Sincronizar aquí ({formatTime(slots[i].sincro)})
              </button>
              <button className={'btn-sec' + (slots[i].espejo ? ' activo-sec' : '')} disabled={!slots[i].url} onClick={() => cambiarSlot(i, { espejo: !slots[i].espejo })} title="Voltear el vídeo horizontalmente">
                ⇋ Espejo
              </button>
              {slots[i].url && (
                <button className="btn-sec" onClick={() => inputs[i].current.click()}>Cambiar</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Barra común: mueve los dos vídeos a la vez manteniendo la sincronía */}
      {ambos && vinculado && (
        <div className="comparar-comun">
          <span className="tenue">Los dos a la vez</span>
          <input
            type="range" min="0" max={slots[0].duracion || 0} step="0.001"
            value={Math.min(tiempos[0], slots[0].duracion || 0)}
            onChange={(e) => { pausar(); const t = Number(e.target.value); fijar(0, t); fijar(1, tB(t)); }}
          />
        </div>
      )}

      {/* Controles comunes */}
      <div className="fila-controles comparar-controles">
        <div className="grupo">
          <button className="btn-ctrl" onClick={() => paso(-1)} title="Fotograma anterior (←)">⏮︎</button>
          <button className="btn-ctrl btn-play" onClick={playPausa} title="Reproducir / pausa (Espacio)" disabled={!slots[0].url && !slots[1].url}>
            {reproduciendo ? '❚❚' : '▶'}
          </button>
          <button className="btn-ctrl" onClick={() => paso(1)} title="Fotograma siguiente (→)">⏭︎</button>
          <button className="btn-ctrl" onClick={() => { pausar(); fijar(0, slots[0].sincro); fijar(1, slots[1].sincro); }} title="Ir a los puntos de sincronía">
            ⚑ Ir a sincronía
          </button>
        </div>
        <div className="grupo velocidades">
          {VELOCIDADES.map((x) => (
            <button key={x} className={'btn-vel' + (x === velocidad ? ' activo' : '')} onClick={() => cambiarVelocidad(x)}>
              {String(x).replace('.', ',')}×
            </button>
          ))}
        </div>
        <label className="grupo tenue">
          fps
          <select value={fps} onChange={(e) => setFps(Number(e.target.value))}>
            {FPS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
      </div>
      <p className="ayuda comparar-ayuda">
        Cómo sincronizar: en cada vídeo, colócate en el mismo momento del gesto (por ejemplo, el inicio de la bajada o el contacto
        del pie) con su barra o sus botones ⏮︎ ⏭︎ y pulsa «⚑ Sincronizar aquí». Después reproduce: B seguirá a A.
      </p>
    </div>
  );
}
