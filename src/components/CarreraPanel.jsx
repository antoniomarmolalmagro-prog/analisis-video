// Panel de análisis de carrera: medidas con plantillas, cadencia/tiempos y recomendaciones de grabación.
import React, { useState } from 'react';
import { formatTime, uid } from '../lib/time.js';
import { textoMedida } from '../lib/draw.js';
import {
  PLANTILLAS, FACTORES_LENTO, calcularCarrera, RECOMENDACIONES_GRABACION,
} from '../lib/carrera.js';

const NOMBRE_LADO = { izq: 'izquierdo', dcha: 'derecho' };

export default function CarreraPanel({
  carrera, setCarrera, anotaciones, tiempo, fps, plantillaActiva,
  onUsarPlantilla, onIr, onSeleccionar,
}) {
  const [lado, setLado] = useState('izq');
  const [verEventos, setVerEventos] = useState(false);
  const [verTiempos, setVerTiempos] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const r = calcularCarrera(carrera);
  const plantillas = PLANTILLAS[carrera.vista];
  // Precisión de los tiempos: un fotograma, en tiempo real.
  const precisionMs = 1000 / (fps * (carrera.factorLento || 1));

  const añadirEvento = (tipo, l) =>
    setCarrera((c) => ({ ...c, eventos: [...c.eventos, { id: uid(), t: tiempo, tipo, lado: l }] }));
  const borrarEvento = (id) => setCarrera((c) => ({ ...c, eventos: c.eventos.filter((e) => e.id !== id) }));

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(RECOMENDACIONES_GRABACION);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  const ms = (x) => (x == null ? '—' : `${Math.round(x)} ms`);
  const pct = (x) => (x == null ? '—' : `${x.toFixed(1)} %`);

  return (
    <div className="panel-carrera">
      {/* ---------- Vista ---------- */}
      <div className="fila">
        <span>Vista del vídeo:</span>
        <div className="grupo">
          {['lateral', 'posterior'].map((v) => (
            <button
              key={v}
              className={'btn-sec' + (carrera.vista === v ? ' activo-sec' : '')}
              onClick={() => setCarrera((c) => ({ ...c, vista: v }))}
            >
              {v === 'lateral' ? 'Lateral' : 'Posterior'}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- Medidas ---------- */}
      <section className="bloque">
        <h3>Medidas</h3>
        <div className="fila">
          <span className="tenue">Pierna que mides:</span>
          <div className="grupo">
            {[['izq', 'Izquierda'], ['dcha', 'Derecha'], [null, 'Sin indicar']].map(([v, n]) => (
              <button key={n} className={'btn-sec' + (lado === v ? ' activo-sec' : '')} onClick={() => setLado(v)}>{n}</button>
            ))}
          </div>
        </div>
        <p className="ayuda">Pausa en el fotograma adecuado, pulsa «Medir» y sigue las indicaciones encima del vídeo.</p>
        <div className="lista">
          {plantillas.map((p) => {
            const hechas = anotaciones.filter((a) => a.plantilla === p.id);
            const activa = plantillaActiva?.id === p.id;
            return (
              <div key={p.id} className={'plantilla' + (activa ? ' activa' : '')}>
                <div className="fila">
                  <strong>{p.nombre}</strong>
                  <button className={activa ? 'btn-sec activo-sec' : 'btn-sec'} onClick={() => onUsarPlantilla(activa ? null : { ...p, lado })}>
                    {activa ? 'Cancelar' : 'Medir'}
                  </button>
                </div>
                {hechas.map((a) => (
                  <button key={a.id} className="medida" onClick={() => { onIr(a.inicio); onSeleccionar(a.id); }}>
                    <span>{a.lado ? `Pie ${NOMBRE_LADO[a.lado]}` : 'Medida'} · {formatTime(a.inicio)}</span>
                    <strong>{textoMedida(a)}</strong>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- Cadencia ---------- */}
      <section className="bloque">
        <h3>Cadencia</h3>
        <label className="fila">
          <span>Velocidad del vídeo:</span>
          <select
            value={carrera.factorLento}
            onChange={(e) => setCarrera((c) => ({ ...c, factorLento: Number(e.target.value) }))}
          >
            {FACTORES_LENTO.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
          </select>
        </label>
        <p className="ayuda">
          Si reproduciendo a 1× el corredor ya se mueve a cámara lenta, el vídeo está ralentizado: elige el factor
          (las cámaras lentas del iPhone enviadas por WhatsApp suelen ser ×4 o ×8). Si se mueve a velocidad normal, «Velocidad real».
        </p>
        <p className="ayuda">
          Avanza fotograma a fotograma (⏮︎ ⏭︎) y, en el <strong>primer fotograma en que el pie toca la cinta</strong>, pulsa el
          botón de ese pie. Marca al menos 6–8 contactos seguidos (cuantos más, más fiable).
        </p>
        <div className="botones-eventos">
          <button className="btn-evento izq" onClick={() => añadirEvento('contacto', 'izq')} title="Tecla Z">
            Contacto pie IZQ <kbd>Z</kbd>
          </button>
          <button className="btn-evento dcha" onClick={() => añadirEvento('contacto', 'dcha')} title="Tecla X">
            Contacto pie DCHO <kbd>X</kbd>
          </button>
        </div>

        <div className="resultado-grande">
          <span className="tenue">Cadencia</span>
          <strong>{r.cadencia ? `${Math.round(r.cadencia)}` : '—'}</strong>
          <span className="tenue">pasos/min</span>
        </div>
        <p className="tenue centro">
          {r.numContactos} contacto{r.numContactos === 1 ? '' : 's'} marcado{r.numContactos === 1 ? '' : 's'}
          {r.numContactos < 2 && ' · marca al menos 2 para calcular'}
        </p>
        {r.avisos.map((a) => <p key={a} className="aviso-carrera">⚠️ {a}</p>)}

        {/* ---------- Tiempos de contacto y vuelo (opcional) ---------- */}
        <button className="enlace" onClick={() => setVerTiempos((v) => !v)}>
          {verTiempos ? '▾' : '▸'} Opcional: tiempo de contacto y de vuelo
        </button>
        {verTiempos && (
          <div className="opcional">
            <p className="ayuda">
              Además de los contactos, marca el <strong>despegue</strong>: el último fotograma en que el pie toca la cinta.
              Precisión de este vídeo: ±{Math.round(precisionMs)} ms
              {precisionMs > 10 && ' (poca: mejor grabar a 240 fps)'}.
            </p>
            <div className="botones-eventos">
              <button className="btn-evento izq claro" onClick={() => añadirEvento('despegue', 'izq')} title="Mayús + Z">
                Despegue IZQ <kbd>⇧Z</kbd>
              </button>
              <button className="btn-evento dcha claro" onClick={() => añadirEvento('despegue', 'dcha')} title="Mayús + X">
                Despegue DCHO <kbd>⇧X</kbd>
              </button>
            </div>
            <table className="tabla-tiempos">
              <thead><tr><th /><th>Izq</th><th>Dcho</th><th>Media</th><th>Asimetría</th></tr></thead>
              <tbody>
                <tr><td>Contacto</td><td>{ms(r.contacto.izq)}</td><td>{ms(r.contacto.dcha)}</td><td>{ms(r.contacto.total)}</td><td>{pct(r.contacto.simetria)}</td></tr>
                <tr><td>Vuelo</td><td>{ms(r.vuelo.izq)}</td><td>{ms(r.vuelo.dcha)}</td><td>{ms(r.vuelo.total)}</td><td>{pct(r.vuelo.simetria)}</td></tr>
              </tbody>
            </table>
          </div>
        )}

        {carrera.eventos.length > 0 && (
          <>
            <button className="enlace" onClick={() => setVerEventos((v) => !v)}>
              {verEventos ? '▾' : '▸'} Ver / borrar marcas ({carrera.eventos.length})
            </button>
            {verEventos && (
              <div className="lista eventos">
                {[...carrera.eventos].sort((a, b) => a.t - b.t).map((e) => (
                  <div key={e.id} className={`evento ${e.lado}`}>
                    <button className="enlace" onClick={() => onIr(e.t)}>{formatTime(e.t, 2)}</button>
                    <span>{e.tipo === 'contacto' ? 'Contacto' : 'Despegue'} {e.lado === 'izq' ? 'izq.' : 'dcho.'}</span>
                    <button className="btn-sec peligro" onClick={() => borrarEvento(e.id)}>Borrar</button>
                  </div>
                ))}
                <button className="btn-sec peligro" onClick={() => setCarrera((c) => ({ ...c, eventos: [] }))}>
                  Borrar todas las marcas
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* ---------- Recomendaciones ---------- */}
      <section className="bloque">
        <h3>Cómo pedir el vídeo al cliente</h3>
        <textarea className="texto-recomendaciones" readOnly value={RECOMENDACIONES_GRABACION} rows={8} />
        <button className="btn-sec" onClick={copiar}>{copiado ? '✓ Copiado' : 'Copiar texto para WhatsApp'}</button>
      </section>
    </div>
  );
}
