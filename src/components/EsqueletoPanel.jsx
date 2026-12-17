// Fase 7: panel "Esqueleto": detectar el esqueleto con IA, mostrarlo, ver ángulos al momento,
// su evolución en el tiempo y "fijarlos" como dibujos normales.
import React, { useMemo, useState } from 'react';
import { formatTime } from '../lib/time.js';
import {
  medidasPara, valorMedida, serieMedida, puntosDe, muestraEn, tiempoDe, muestrasConPersona,
} from '../lib/esqueleto.js';

const NOMBRE_LADO = { izq: 'izquierdo', dcha: 'derecho' };

export default function EsqueletoPanel({
  esqueleto, detectando, vista, tiempo, entrada, salida, ver, setVer, lado, setLado, ladoAuto,
  numContactos, onDetectar, onCancelar, onBorrar, onIr, onFijar, onMedirContactos,
}) {
  const hayBucle = entrada != null || salida != null;
  const [tramo, setTramo] = useState(hayBucle ? 'bucle' : 'todo');
  const medidas = medidasPara(vista);
  const [elegida, setElegida] = useState(medidas[0]?.id);
  const medida = medidas.find((m) => m.id === elegida) || medidas[0];
  const ladoEf = lado === 'auto' ? ladoAuto : lado;

  const j = esqueleto ? muestraEn(esqueleto, tiempo) : -1;
  const pts = esqueleto ? puntosDe(esqueleto, j) : null;
  const serie = useMemo(
    () => (esqueleto && medida ? serieMedida(esqueleto, medida, ladoEf) : []),
    [esqueleto, medida, ladoEf],
  );
  const pctPersona = esqueleto ? Math.round((muestrasConPersona(esqueleto) / esqueleto.n) * 100) : 0;

  // ---------- Sin esqueleto: explicar y detectar ----------
  if (!esqueleto || detectando) {
    return (
      <div className="panel-carrera panel-esqueleto">
        <section className="bloque">
          <h3>Esqueleto automático</h3>
          <p className="ayuda">
            La IA localiza hombros, codos, caderas, rodillas, tobillos y pies en cada fotograma. Con eso verás los ángulos
            en cualquier momento y cómo cambian durante el movimiento. Todo ocurre en tu dispositivo: el vídeo no se envía a ningún sitio.
          </p>
          <ul className="ayuda lista-consejos">
            <li>Funciona mejor con <strong>el cuerpo entero en imagen</strong>, la cámara fija y buena luz.</li>
            <li>Para ángulos de perfil (rodilla, cadera, tronco), graba <strong>de lado</strong>.</li>
            <li>Si hay más personas en imagen, puede elegir a la que no es.</li>
          </ul>
          {detectando ? (
            <>
              <div className="progreso">
                <div style={{ width: `${Math.round(detectando.progreso * 100)}%` }} />
                <span>
                  {detectando.fase === 'cargando'
                    ? 'Cargando el modelo de IA… (la primera vez descarga unos 25 MB)'
                    : `Detectando el esqueleto… ${Math.round(detectando.progreso * 100)} %`}
                </span>
              </div>
              <button className="btn-sec" onClick={onCancelar}>Cancelar</button>
            </>
          ) : (
            <>
              {hayBucle && (
                <label className="grupo">
                  Tramo
                  <select value={tramo} onChange={(e) => setTramo(e.target.value)}>
                    <option value="bucle">Solo el bucle ({formatTime(entrada ?? 0)} – {salida != null ? formatTime(salida) : 'final'})</option>
                    <option value="todo">Todo el vídeo</option>
                  </select>
                </label>
              )}
              <button className="btn-primario" onClick={() => onDetectar(tramo === 'bucle' && hayBucle)}>Detectar esqueleto</button>
              <p className="ayuda">Tarda algo más que la duración del tramo (depende del ordenador o del móvil).</p>
            </>
          )}
        </section>
      </div>
    );
  }

  // ---------- Con esqueleto ----------
  const t0 = tiempoDe(esqueleto, 0), t1 = tiempoDe(esqueleto, esqueleto.n - 1);
  return (
    <div className="panel-carrera panel-esqueleto">
      <section className="bloque">
        <h3>Esqueleto</h3>
        <p className="ayuda">
          Detectado de {formatTime(t0)} a {formatTime(t1)} · persona encontrada en el {pctPersona} % de los fotogramas.
        </p>
        <div className="fila" style={{ justifyContent: 'flex-start' }}>
          <label className="grupo check">
            <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} /> Mostrar en el vídeo
          </label>
        </div>
        <div className="fila" style={{ justifyContent: 'flex-start' }}>
          <span>Lado:</span>
          {[['izq', 'Izquierdo'], ['dcha', 'Derecho']].map(([v, n]) => (
            <button key={v} className={'btn-sec' + (ladoEf === v ? ' activo-sec' : '')} onClick={() => setLado(v)}>
              {n}{lado === 'auto' && ladoAuto === v ? ' (auto)' : ''}
            </button>
          ))}
        </div>
        <p className="ayuda">
          Es el lado del deportista que se mide (en azul en el vídeo). En una vista lateral, elige el que está más cerca de la cámara.
          De perfil, la IA a veces confunde la pierna izquierda con la derecha cuando se cruzan: fíjate en que el azul sea la pierna que quieres.
        </p>
      </section>

      <section className="bloque">
        <h3>En este momento <span className="tenue">({formatTime(tiempo, 2)})</span></h3>
        {j < 0 ? (
          <p className="ayuda">Este momento está fuera del tramo detectado.</p>
        ) : !pts ? (
          <p className="ayuda">En este fotograma no se ha encontrado a la persona.</p>
        ) : null}
        <table className="tabla-tiempos tabla-angulos">
          <tbody>
            {medidas.map((m) => {
              const r = valorMedida(m, pts, ladoEf);
              const activa = m.id === medida?.id;
              return (
                <tr key={m.id} className={activa ? 'activa' : ''} onClick={() => setElegida(m.id)} title={m.ayuda}>
                  <td>
                    <button className="enlace" onClick={() => setElegida(m.id)}>{m.nombre}</button>
                    {!m.sinLado && <span className="tenue"> {ladoEf === 'izq' ? 'izq.' : 'dcho.'}</span>}
                  </td>
                  <td className={'valor' + (r?.dudoso ? ' dudoso' : '')}>
                    {r ? r.texto : '—'}{r?.dudoso && <span title="Algún punto se ve mal en este fotograma"> ?</span>}
                  </td>
                  <td>
                    <button className="btn-sec btn-mini" disabled={!r} onClick={(e) => { e.stopPropagation(); onFijar(m, ladoEf); }} title="Dejar esta medida dibujada en el vídeo (sale en el PDF y en el vídeo exportado)">
                      Fijar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="ayuda">
          «?» = algún punto se ve mal en este fotograma: el valor es poco fiable. «Fijar» deja la medida dibujada en el vídeo,
          con sus puntos ajustables a mano, y sale en el informe PDF.
        </p>
      </section>

      {medida && (
        <section className="bloque">
          <h3>{medida.nombre} a lo largo del vídeo</h3>
          <GraficaMedida serie={serie} tiempo={tiempo} unidad={medida.tipo === 'overstride' ? ' %' : '°'} onIr={onIr} />
          <p className="ayuda">{medida.ayuda} Pulsa en la gráfica para ir a ese momento.</p>
        </section>
      )}

      {vista === 'lateral' && (
        <section className="bloque">
          <h3>Medir en todos los contactos</h3>
          <p className="ayuda">
            Mide automáticamente <strong>overstriding, tibia y rodilla</strong> en cada contacto inicial que hayas marcado en la pestaña
            «Carrera». Se mide la pierna apoyada (la más baja en ese fotograma) y se anota con el pie que marcaste. Cuentan para la evolución del
            cliente igual que si las midieras a mano. Marca el contacto en el primer fotograma en que el pie toca la cinta.
          </p>
          <button className="btn-primario" disabled={!numContactos} onClick={onMedirContactos}>
            {numContactos ? `Medir ${numContactos} ${numContactos === 1 ? 'contacto' : 'contactos'}` : 'Marca antes los contactos'}
          </button>
        </section>
      )}

      <section className="bloque">
        <div className="fila" style={{ justifyContent: 'flex-start' }}>
          <button className="btn-sec" onClick={() => onDetectar(hayBucle && tramo === 'bucle', true)}>Volver a detectar</button>
          <button className="btn-sec peligro" onClick={onBorrar}>Borrar esqueleto</button>
        </div>
        <p className="ayuda">
          La IA no es perfecta: con ropa holgada, oclusiones o poca luz puede desplazar algún punto. Comprueba los momentos clave y, si hace falta,
          fija la medida y ajusta sus puntos a mano.
        </p>
      </section>
    </div>
  );
}

/** Línea de una medida en el tiempo, con el momento actual y etiquetas del mínimo y el máximo. */
function GraficaMedida({ serie, tiempo, unidad, onIr }) {
  const W = 320, H = 150, M = { izq: 30, der: 8, arr: 18, aba: 34 };
  const validos = serie.filter((p) => p.v != null);
  if (validos.length < 2) return <p className="ayuda">No hay datos suficientes para esta medida (puntos poco visibles).</p>;
  const tMin = serie[0].t, tMax = serie[serie.length - 1].t;
  let vMin = Math.min(...validos.map((p) => p.v)), vMax = Math.max(...validos.map((p) => p.v));
  if (vMax - vMin < 10) { const c = (vMax + vMin) / 2; vMin = c - 5; vMax = c + 5; }
  const px = (t) => M.izq + ((t - tMin) / (tMax - tMin || 1)) * (W - M.izq - M.der);
  const py = (v) => M.arr + (1 - (v - vMin) / (vMax - vMin)) * (H - M.arr - M.aba);
  // Línea con huecos donde el valor no es fiable.
  let d = '', dentro = false;
  for (const p of serie) {
    if (p.v == null) { dentro = false; continue; }
    d += `${dentro ? 'L' : 'M'}${px(p.t).toFixed(1)},${py(p.v).toFixed(1)}`;
    dentro = true;
  }
  const pMin = validos.reduce((a, b) => (b.v < a.v ? b : a));
  const pMax = validos.reduce((a, b) => (b.v > a.v ? b : a));
  const ticks = [vMin, (vMin + vMax) / 2, vMax];
  const enRango = tiempo >= tMin && tiempo <= tMax;
  const clic = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    onIr(Math.max(tMin, Math.min(tMax, tMin + ((x - M.izq) / (W - M.izq - M.der)) * (tMax - tMin))));
  };
  // Etiqueta junto al punto; cerca de los bordes se alinea hacia dentro para que no se salga.
  const etiqueta = (p, texto, arriba) => {
    const x = px(p.t);
    const ancla = x < M.izq + 40 ? 'start' : x > W - M.der - 40 ? 'end' : 'middle';
    return <text className="g-valor" x={x} y={py(p.v) + (arriba ? -6 : 15)} textAnchor={ancla}>{texto}</text>;
  };
  return (
    <svg
      className="grafica-medida" viewBox={`0 0 ${W} ${H}`} onClick={clic} role="img"
      aria-label={`Mínimo ${Math.round(pMin.v)}${unidad} en ${formatTime(pMin.t)}, máximo ${Math.round(pMax.v)}${unidad} en ${formatTime(pMax.t)}`}
    >
      {ticks.map((v) => (
        <g key={v}>
          <line className="g-rejilla" x1={M.izq} x2={W - M.der} y1={py(v)} y2={py(v)} />
          <text className="g-eje" x={M.izq - 4} y={py(v) + 3} textAnchor="end">{Math.round(v)}</text>
        </g>
      ))}
      <text className="g-eje" x={M.izq} y={H - 3}>{formatTime(tMin)}</text>
      <text className="g-eje" x={W - M.der} y={H - 3} textAnchor="end">{formatTime(tMax)}</text>
      <path d={d} className="g-linea" />
      <circle cx={px(pMin.t)} cy={py(pMin.v)} r="3.5" className="g-punto" />
      <circle cx={px(pMax.t)} cy={py(pMax.v)} r="3.5" className="g-punto" />
      {etiqueta(pMax, `máx. ${Math.round(pMax.v)}${unidad}`, true)}
      {etiqueta(pMin, `mín. ${Math.round(pMin.v)}${unidad}`, false)}
      {enRango && <line className="g-ahora" x1={px(tiempo)} x2={px(tiempo)} y1={M.arr - 6} y2={H - M.aba} />}
    </svg>
  );
}
