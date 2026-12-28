// Pestaña «Salto»: test de salto (CMJ, SJ, saltos repetidos, a una pierna) con altura por tiempo de vuelo.
import React from 'react';
import { formatTime, uid } from '../lib/time.js';
import { FACTORES_LENTO } from '../lib/carrera.js';
import { TIPOS_SALTO, calcularSaltos, compararConHistorial } from '../lib/salto.js';

const cm = (x) => `${x.toFixed(1).replace('.', ',')} cm`;
const coma = (x, d = 2) => x.toFixed(d).replace('.', ',');

export default function SaltoPanel({
  salto, setSalto, tiempo, fps, onIr, hayEsqueleto, analizando, onDetectar, avisosAuto, historial, nombreCliente, hayBucle,
}) {
  const { saltos, resumen, avisos } = calcularSaltos(salto);
  const unipodal = salto.tipo === 'unipodal';
  const reactivo = salto.tipo === 'reactivo';
  const fpsReales = fps * (salto.factorLento || 1);
  const errorCm = (9.81 * 0.5 * (1 / fpsReales) / 4) * 100; // error de 1 fotograma en un vuelo de 0,5 s
  const comparacion = historial ? compararConHistorial(resumen, historial) : null;

  const añadir = (tipo, lado) => setSalto((s) => ({
    ...s, eventos: [...s.eventos, { id: uid(), t: tiempo, tipo, ...(lado ? { lado } : {}) }],
  }));
  const cambiarEvento = (id, cambio) =>
    setSalto((s) => ({ ...s, eventos: s.eventos.map((e) => (e.id === id ? { ...e, ...cambio, auto: false } : e)) }));
  const borrar = (id) => setSalto((s) => ({ ...s, eventos: s.eventos.filter((e) => e.id !== id) }));

  return (
    <div className="panel-carrera panel-salto">
      <section className="bloque">
        <h3>Test de salto</h3>
        <label className="fila">
          <span>Tipo de salto:</span>
          <select value={salto.tipo} onChange={(e) => setSalto((s) => ({ ...s, tipo: e.target.value }))}>
            {TIPOS_SALTO.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
          </select>
        </label>
        <label className="fila">
          <span>Velocidad del vídeo:</span>
          <select value={salto.factorLento} onChange={(e) => setSalto((s) => ({ ...s, factorLento: Number(e.target.value) }))}>
            {FACTORES_LENTO.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
          </select>
        </label>
        <p className="ayuda">
          La altura sale del <strong>tiempo en el aire</strong> (como las plataformas y My Jump). Para que sea fiable: cámara quieta
          a la altura de los pies, de lado o de frente; <strong>cámara lenta</strong> (precisión de este vídeo: ±{coma(errorCm, 1)} cm
          por fotograma); y caer como se despega: <strong>piernas estiradas y de puntas</strong>, sin encoger las rodillas en el aire.
        </p>
        <button className="btn-primario" onClick={onDetectar} disabled={analizando}>
          {analizando ? 'Analizando…' : salto.eventos.some((e) => e.auto) ? 'Repetir detección automática' : 'Detectar saltos (automático)'}
        </button>
        <p className="ayuda">
          {hayEsqueleto ? 'Usa el esqueleto ya detectado.' : 'Primero detecta el esqueleto (tarda un poco).'}
          {hayBucle ? ' Solo analiza el tramo del bucle (A–B).' : ''} Después revisa las marcas.
        </p>
        {avisosAuto?.map((a) => <p key={a} className="aviso-carrera">⚠️ {a}</p>)}
      </section>

      {/* ---------- Marcar a mano ---------- */}
      <section className="bloque">
        <h3>Marcar a mano</h3>
        <p className="ayuda">
          Avanza fotograma a fotograma (⏮︎ ⏭︎). <strong>Despegue</strong>: el último fotograma con la punta del pie en el suelo.{' '}
          <strong>Aterrizaje</strong>: el primero en que vuelve a tocarlo.
          {reactivo && <> En el <strong>drop jump</strong>, marca también con «Aterrizaje» el primer fotograma en que toca el suelo al bajar del cajón: desde ahí cuenta el tiempo de contacto.</>}
        </p>
        <div className="botones-eventos">
          {unipodal ? (
            <>
              <button className="btn-evento izq" onClick={() => añadir('despegue', 'izq')}>Despegue pie IZQ</button>
              <button className="btn-evento dcha" onClick={() => añadir('despegue', 'dcha')}>Despegue pie DCHO</button>
            </>
          ) : (
            <button className="btn-evento izq" onClick={() => añadir('despegue')} title="Tecla Z">Despegue <kbd>Z</kbd></button>
          )}
          <button className="btn-evento dcha claro" onClick={() => añadir('aterrizaje')} title="Tecla X">Aterrizaje <kbd>X</kbd></button>
        </div>
      </section>

      {/* ---------- Resultados ---------- */}
      <section className="bloque">
        <h3>Resultados</h3>
        {avisos.map((a) => <p key={a} className="aviso-carrera">⚠️ {a}</p>)}
        {!resumen ? (
          <p className="ayuda">Aún no hay saltos completos (despegue + aterrizaje).</p>
        ) : (
          <>
            <div className="resultados-auto">
              <div><span className="tenue">Mejor salto</span><strong>{cm(resumen.mejor)}</strong></div>
              <div><span className="tenue">Media</span><strong>{cm(resumen.media)}</strong><small className="tenue">{resumen.n} salto{resumen.n > 1 ? 's' : ''}</small></div>
              {resumen.rsi != null && (
                <div>
                  <span className="tenue">RSI (mejor)</span><strong>{coma(resumen.rsi)}</strong>
                  <small className="tenue">altura (m) ÷ contacto (s) · contacto medio {Math.round(resumen.contactoMedio)} ms</small>
                </div>
              )}
              {resumen.asimetria != null && (
                <div>
                  <span className="tenue">Asimetría</span><strong>{Math.round(resumen.asimetria)} %</strong>
                  <small className="tenue">izq. {cm(resumen.izq)} · dcha. {cm(resumen.dcha)}{resumen.asimetria >= 10 ? ' · más de un 10 %: a vigilar' : ''}</small>
                </div>
              )}
            </div>
            {unipodal && resumen.asimetria == null && <p className="ayuda">Para la asimetría, marca saltos de las dos piernas en este vídeo.</p>}
            {comparacion && (
              <p className={'nivel-esfuerzo'} style={{ '--nivel': comparacion.cambio < -5 ? '#dc2626' : comparacion.cambio > 5 ? '#16a34a' : '#6b7280' }}>
                {comparacion.cambio < -5
                  ? `Hoy salta un ${Math.round(-comparacion.cambio)} % menos que su media (${cm(comparacion.mediaAnterior)}, ${comparacion.n} test${comparacion.n > 1 ? 's' : ''}): posible fatiga acumulada.`
                  : comparacion.cambio > 5
                    ? `Hoy salta un ${Math.round(comparacion.cambio)} % más que su media (${cm(comparacion.mediaAnterior)}): buen estado.`
                    : `En su línea: ${comparacion.cambio >= 0 ? '+' : ''}${Math.round(comparacion.cambio)} % respecto a su media (${cm(comparacion.mediaAnterior)}).`}
              </p>
            )}
            {historial && !comparacion && (
              <p className="ayuda">Es el primer test de este tipo{nombreCliente ? ` de ${nombreCliente}` : ''}: los próximos se compararán con él.</p>
            )}
            {!historial && <p className="ayuda">Guardado en la ficha de un cliente, se compara con sus tests anteriores (detecta fatiga).</p>}
            <table className="tabla-tiempos tabla-reps">
              <thead><tr><th>Salto</th>{unipodal && <th>Pie</th>}<th>Vuelo</th><th>Altura</th>{(reactivo || resumen.rsi != null) && <><th>Contacto</th><th>RSI</th></>}</tr></thead>
              <tbody>
                {saltos.map((s) => (
                  <tr key={s.idD}>
                    <td><button className="enlace" onClick={() => onIr(s.despegue)}>{s.n} <span className="tenue">{formatTime(s.despegue)}</span></button></td>
                    {unipodal && <td>{s.lado === 'izq' ? 'Izq.' : s.lado === 'dcha' ? 'Dcho.' : '—'}</td>}
                    <td>{Math.round(s.vuelo * 1000)} ms</td>
                    <td><strong>{cm(s.altura)}</strong></td>
                    {(reactivo || resumen.rsi != null) && <><td>{s.contacto ? `${Math.round(s.contacto * 1000)} ms` : '—'}</td><td>{s.rsi != null ? coma(s.rsi) : '—'}</td></>}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="ayuda">
              {reactivo
                ? 'RSI = lo que sube ÷ lo que tarda en el suelo. Más alto = tobillo más reactivo («muelle»), muy ligado a la economía de carrera. En saltos repetidos, el contacto va del aterrizaje anterior al despegue; en el drop jump, desde que toca el suelo al bajar del cajón. En un trabajo reactivo se busca menos de 250 ms en el suelo.'
                : 'Para controlar la fatiga compara siempre el mismo tipo de salto, a la misma hora y tras el mismo calentamiento. Diferencias de menos de un 5 % son normales de un día a otro.'}
            </p>
          </>
        )}
      </section>

      {/* ---------- Marcas ---------- */}
      {salto.eventos.length > 0 && (
        <section className="bloque">
          <h3>Revisar / corregir marcas ({salto.eventos.length})</h3>
          <p className="ayuda">Pulsa la hora para ir a la marca; colócate en el fotograma bueno y pulsa «Aquí».</p>
          <div className="lista eventos">
            {[...salto.eventos].sort((a, b) => a.t - b.t).map((e) => (
              <div key={e.id} className={`evento ${e.tipo === 'despegue' ? 'izq' : 'dcha'}`}>
                <button className="enlace" onClick={() => onIr(e.t)}>{formatTime(e.t, 2)}</button>
                <span>
                  {e.tipo === 'despegue' ? 'Despegue' : e.caida ? 'Aterrizaje de la caída' : 'Aterrizaje'}{e.lado ? (e.lado === 'izq' ? ' izq.' : ' dcho.') : ''}
                  {e.auto && <small className="tenue"> · app</small>}
                </span>
                <span className="acciones-evento">
                  <button className="btn-sec" title="Mover al fotograma que estás viendo" onClick={() => cambiarEvento(e.id, { t: tiempo })}>Aquí</button>
                  {unipodal && e.tipo === 'despegue' && (
                    <button className="btn-sec" title="Cambiar de pie" onClick={() => cambiarEvento(e.id, { lado: e.lado === 'izq' ? 'dcha' : 'izq' })}>⇄</button>
                  )}
                  <button className="btn-sec peligro" onClick={() => borrar(e.id)}>Borrar</button>
                </span>
              </div>
            ))}
            <button className="btn-sec peligro" onClick={() => setSalto((s) => ({ ...s, eventos: [] }))}>Borrar todas las marcas</button>
          </div>
        </section>
      )}

      <section className="bloque">
        <h3>Cómo pedir el vídeo al cliente</h3>
        <p className="ayuda">
          «Móvil en el suelo o en una silla, quieto, en horizontal y a 2–3 m, que se vean tus pies y el suelo. Activa la cámara lenta.
          Haz 3 saltos con las manos en la cintura, dejando 20–30 s entre ellos. Cae con las piernas estiradas, sin flexionar en el aire.»
        </p>
      </section>
    </div>
  );
}
