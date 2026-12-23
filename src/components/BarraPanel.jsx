// Fase 5: panel "Barra": calibración, seguimiento de la barra, repeticiones y pérdida de velocidad.
import React, { useState } from 'react';
import { formatTime } from '../lib/time.js';
import { FACTORES_LENTO } from '../lib/carrera.js';
import { calibracion, trayectoriaDe, nivelEsfuerzo, NIVELES_ESFUERZO, DIRECCIONES, direccionDe } from '../lib/barra.js';

export default function BarraPanel({
  barra, setBarra, anotaciones, resultado, seguimiento, perdidoEn, plantillaActiva,
  onMarcar, onCancelarMarcado, onCancelarSeguimiento, onCalibrar, onIr, onAlternarTrayectoria, onBorrarTrayectoria,
}) {
  const cal = calibracion(anotaciones);
  const tray = trayectoriaDe(anotaciones);
  const marcando = plantillaActiva?.herramienta === 'barra';
  const midiendoDisco = plantillaActiva?.id === 'calibracion';

  // Incluir / excluir una repetición a mano.
  const alternarRep = (r) => setBarra((b) => {
    const excl = new Set(b.excluidas || []), incl = new Set(b.incluidasAMano || []);
    if (r.incluida) { excl.add(r.clave); incl.delete(r.clave); } else { excl.delete(r.clave); incl.add(r.clave); }
    return { ...b, excluidas: [...excl], incluidasAMano: [...incl] };
  });

  return (
    <div className="panel-carrera panel-barra">
      {/* ---------- 1. Velocidad del vídeo ---------- */}
      <section className="bloque">
        <h3>1. Velocidad del vídeo</h3>
        <select value={barra.factorLento} onChange={(e) => setBarra((b) => ({ ...b, factorLento: Number(e.target.value) }))}>
          {FACTORES_LENTO.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
        </select>
        <p className="ayuda">Si a 1× el movimiento ya se ve a cámara lenta, elige el factor; si no, las velocidades saldrían bajas.</p>
      </section>

      {/* ---------- 2. Dirección del esfuerzo ---------- */}
      <section className="bloque">
        <h3>2. Dirección del esfuerzo</h3>
        <select value={direccionDe(barra).valor} onChange={(e) => setBarra((b) => ({ ...b, direccion: e.target.value }))}>
          {DIRECCIONES.map((d) => <option key={d.valor} value={d.valor}>{d.nombre}</option>)}
        </select>
        <p className="ayuda">
          Hacia dónde se mueve la barra o el asa <strong>cuando el cliente hace fuerza</strong> (fase concéntrica).
          Ej.: {direccionDe(barra).ejemplos}. Se puede cambiar después de seguir la barra: las repeticiones se recalculan solas.
        </p>
      </section>

      {/* ---------- 3. Referencia de tamaño ---------- */}
      <section className="bloque">
        <h3>3. Medir una referencia <span className="tenue">(opcional)</span></h3>
        <p className="ayuda">
          Para ver la velocidad en <strong>m/s</strong>, dibuja una línea sobre algo de tamaño conocido: el diámetro de un disco
          (45 cm en los olímpicos) o, en poleas y mancuernas, el ancho del asa o del disco de la mancuerna. Sin medir nada,
          la velocidad se muestra en % de la 1.ª repetición; <strong>la pérdida de velocidad sale igual de exacta</strong>.
        </p>
        <div className="fila">
          <label className="grupo">
            Medida
            <input
              className="num-corto" type="number" min="5" max="100" step="0.5" value={barra.refCm}
              onChange={(e) => setBarra((b) => ({ ...b, refCm: Number(e.target.value) || 45 }))}
            /> cm
          </label>
          <button className={'btn-sec' + (midiendoDisco ? ' activo-sec' : '')} onClick={onCalibrar}>
            {midiendoDisco ? 'Cancelar' : cal ? 'Volver a medir' : 'Medir la referencia'}
          </button>
        </div>
        <p className="ayuda">{cal ? '✓ Referencia medida.' : 'Los discos olímpicos grandes miden 45 cm (también los de 5–10 kg «bumper»). Escribe la medida real de lo que vayas a medir.'}</p>
      </section>

      {/* ---------- 3. Seguimiento ---------- */}
      <section className="bloque">
        <h3>4. Seguir la barra</h3>
        <p className="ayuda">
          Ve al fotograma en que empieza la serie, pulsa <strong>«Marcar la barra»</strong> y toca el <strong>centro del extremo de la barra</strong>{' '}
          (el centro del disco). En poleas o mancuernas, toca el <strong>asa</strong>, la mancuerna o la mano: algo con contraste que no gire mucho.
          La app lo sigue solo hasta el final del vídeo o hasta la salida del bucle.
        </p>
        {seguimiento ? (
          <>
            <div className="progreso">
              <div style={{ width: `${Math.round(seguimiento.progreso * 100)}%` }} />
              <span>Siguiendo la barra… {Math.round(seguimiento.progreso * 100)} %</span>
            </div>
            <button className="btn-sec" onClick={onCancelarSeguimiento}>Cancelar</button>
          </>
        ) : (
          <div className="fila" style={{ justifyContent: 'flex-start' }}>
            <button className={marcando ? 'btn-sec activo-sec' : 'btn-primario'} onClick={() => (marcando ? onCancelarMarcado() : onMarcar(false))}>
              {marcando ? 'Cancelar' : tray ? 'Volver a marcar la barra' : 'Marcar la barra'}
            </button>
          </div>
        )}
        {perdidoEn != null && !seguimiento && (
          <div className="aviso-barra">
            <p>
              Se ha perdido la barra en <strong>{formatTime(perdidoEn)}</strong> (puede que la tape el cuerpo, salga de imagen o el vídeo esté borroso).
              Ve a ese momento y tócala de nuevo para continuar.
            </p>
            <div className="fila" style={{ justifyContent: 'flex-start' }}>
              <button className="btn-sec" onClick={() => onIr(perdidoEn)}>Ir a {formatTime(perdidoEn)}</button>
              <button className="btn-primario" onClick={() => onMarcar(true)}>Continuar desde aquí</button>
            </div>
          </div>
        )}
        {tray && !seguimiento && (
          <div className="fila" style={{ justifyContent: 'flex-start' }}>
            <button className="btn-sec" onClick={onAlternarTrayectoria}>{tray.oculta ? 'Mostrar trayectoria' : 'Ocultar trayectoria'}</button>
            <button className="btn-sec peligro" onClick={onBorrarTrayectoria}>Borrar seguimiento</button>
          </div>
        )}
      </section>

      {/* ---------- Resultados ---------- */}
      {resultado && <Resultados resultado={resultado} fase={direccionDe(barra).fase} onIr={onIr} onAlternar={alternarRep} />}
    </div>
  );
}

function Resultados({ resultado, fase, onIr, onAlternar }) {
  const { reps, unidad, perdida, incluidas } = resultado;
  if (!reps.length) {
    return (
      <section className="bloque">
        <h3>Repeticiones</h3>
        <p className="ayuda">No se ha detectado ninguna repetición. ¿El seguimiento cubre la serie completa? ¿Está bien elegida la dirección del esfuerzo?</p>
      </section>
    );
  }
  const validas = reps.filter((r) => r.incluida);
  const v1 = validas[0]?.vMedia;
  const nivel = incluidas >= 2 ? nivelEsfuerzo(perdida) : null;
  // Sin medir el disco, las velocidades se expresan en % de la primera repetición.
  const fmtV = (v) => (unidad ? `${v.toFixed(2).replace('.', ',')} m/s` : v1 ? `${Math.round((v / v1) * 100)} %` : '—');

  return (
    <section className="bloque">
      <h3>Repeticiones</h3>
      <div className="resultado-grande">
        <strong>{perdida != null ? `${Math.round(perdida)} %` : '—'}</strong>
        <span>pérdida de velocidad<br /><span className="tenue">de la 1.ª a la última ({incluidas} reps)</span></span>
      </div>
      {nivel && (
        <p className="nivel-esfuerzo" style={{ '--nivel': nivel.color }}>
          <strong>{nivel.nombre}</strong> · {nivel.rir}
        </p>
      )}
      {validas.length >= 2 && <BarrasVelocidad reps={validas} fmtV={fmtV} />}
      <table className="tabla-tiempos tabla-reps">
        <thead>
          <tr><th>Rep.</th><th>Vel. media</th><th>Pico</th><th>Pérdida</th><th title="Pausa arriba: desde que termina la subida hasta que empieza la bajada de la siguiente">Pausa</th><th>Cuenta</th></tr>
        </thead>
        <tbody>
          {reps.map((r) => (
            <tr key={r.clave} className={r.incluida ? '' : 'excluida'}>
              <td><button className="enlace" onClick={() => onIr(r.inicio)} title="Ir a esta repetición">{r.incluida ? r.n : '·'} <span className="tenue">{formatTime(r.inicio)}</span></button></td>
              <td>{r.incluida ? fmtV(r.vMedia) : '—'}</td>
              <td>{r.incluida ? fmtV(r.vPico) : '—'}</td>
              <td>{r.incluida && r.perdida != null ? `${Math.round(r.perdida)} %` : '—'}</td>
              <td>{r.incluida && r.pausa != null ? `${r.pausa.toFixed(1).replace('.', ',')} s` : '—'}</td>
              <td><input type="checkbox" checked={r.incluida} onChange={() => onAlternar(r)} aria-label="Contar esta repetición" /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="ayuda">
        Velocidad media de la {fase} (fase concéntrica). Desmarca «Cuenta» si se ha detectado algo que no es una repetición
        (p. ej. sacar la barra del soporte). Pulsa el número para ir a esa repetición.
        «Pausa» es el tiempo que se queda arriba antes de bajar para la siguiente: si crece mucho al final de la
        serie, está descansando dentro de la serie para poder sacar las últimas.
      </p>
      <ResumenPausas reps={validas} />
      <details className="tabla-niveles">
        <summary>Nivel de esfuerzo y RIR aproximado</summary>
        <table className="tabla-tiempos">
          <thead><tr><th>Pérdida</th><th>Nivel</th><th>RIR</th></tr></thead>
          <tbody>
            {NIVELES_ESFUERZO.map((n) => (
              <tr key={n.rango} className={n === nivel ? 'activo' : ''}>
                <td><span className="punto-nivel" style={{ background: n.color }} />{n.rango}</td>
                <td>{n.nombre}</td>
                <td>{n.rir.replace('RIR ', '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ayuda">
          RIR = repeticiones que quedaban en reserva. Es orientativo (pensado para sentadilla, press banca y similares): depende del
          ejercicio y de la persona. Si la pérdida sale negativa, la serie fue a más y quedaban muchas en reserva.
        </p>
      </details>
    </section>
  );
}

/** Gráfica de barras: velocidad media de cada repetición (una sola serie, etiquetas en la primera y la última). */
function BarrasVelocidad({ reps, fmtV }) {
  const W = 300, H = 120, M = { izq: 6, der: 6, arr: 18, aba: 18 };
  const max = Math.max(...reps.map((r) => r.vMedia));
  const anchoPlot = W - M.izq - M.der, altoPlot = H - M.arr - M.aba;
  const hueco = 4;
  const ancho = Math.max(4, (anchoPlot - hueco * (reps.length - 1)) / reps.length);
  return (
    <svg className="grafica-reps" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Velocidad media por repetición: ${reps.map((r) => `${r.n}: ${fmtV(r.vMedia)}`).join(', ')}`}>
      <line x1={M.izq} x2={W - M.der} y1={H - M.aba} y2={H - M.aba} className="g-rejilla" />
      {reps.map((r, i) => {
        const h = (r.vMedia / max) * altoPlot;
        const x = M.izq + i * (ancho + hueco);
        const y = H - M.aba - h;
        const etiqueta = i === 0 || i === reps.length - 1;
        const radio = Math.min(4, ancho / 2, h);
        return (
          <g key={r.clave}>
            <title>{`Repetición ${r.n}: ${fmtV(r.vMedia)}`}</title>
            {/* Barra con las esquinas de arriba redondeadas y apoyada en la línea base */}
            <path className="g-barra" d={`M${x},${H - M.aba} V${y + radio} Q${x},${y} ${x + radio},${y} H${x + ancho - radio} Q${x + ancho},${y} ${x + ancho},${y + radio} V${H - M.aba} Z`} />
            {etiqueta && <text className="g-valor" x={x + ancho / 2} y={y - 4} textAnchor="middle">{fmtV(r.vMedia)}</text>}
            <text className="g-eje" x={x + ancho / 2} y={H - 4} textAnchor="middle">{r.n}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Una frase con cómo evoluciona la pausa arriba: la de las primeras repeticiones frente a la más larga. */
function ResumenPausas({ reps }) {
  const con = reps.filter((r) => r.pausa != null);
  if (con.length < 3) return null;
  const f = (v) => `${v.toFixed(1).replace('.', ',')} s`;
  const primeras = con.slice(0, Math.min(3, con.length));
  const media = primeras.reduce((s, r) => s + r.pausa, 0) / primeras.length;
  const larga = con.reduce((m, r) => (r.pausa > m.pausa ? r : m), con[0]);
  const veces = media >= 0.3 ? larga.pausa / media : null; // con pausas casi nulas el «× veces» engaña
  return (
    <p className="ayuda">
      <strong>Pausa arriba:</strong> {f(media)} de media en las primeras; la más larga, {f(larga.pausa)} tras la {larga.n}.ª
      {veces && veces >= 1.5 ? ` (${veces.toFixed(1).replace('.', ',')} veces más).` : '.'}
    </p>
  );
}
