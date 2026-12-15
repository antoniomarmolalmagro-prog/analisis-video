// Panel de notas con marca de tiempo, etiquetas rápidas y prioridad.
import React, { useState } from 'react';
import { formatTime, uid } from '../lib/time.js';
import { ETIQUETAS_POR_DEFECTO } from '../lib/storage.js';

export const PRIORIDADES = [
  { id: 'principal', nombre: 'Corrección principal', corto: 'Principal' },
  { id: 'secundaria', nombre: 'Corrección secundaria', corto: 'Secundaria' },
  { id: 'positivo', nombre: 'Punto positivo', corto: 'Positivo' },
];

export default function NotesPanel({
  notas, tiempo, etiquetas, setEtiquetas,
  onAñadir, onEditar, onBorrar, onIr, onPausar, textareaRef,
}) {
  const [texto, setTexto] = useState('');
  const [prioridad, setPrioridad] = useState('principal');
  const [marcadas, setMarcadas] = useState([]);
  const [editandoEtiquetas, setEditandoEtiquetas] = useState(false);
  const [editandoId, setEditandoId] = useState(null);

  const alternarEtiqueta = (et) => {
    setMarcadas((m) => (m.includes(et) ? m.filter((x) => x !== et) : [...m, et]));
    // "Bien ejecutado" sugiere prioridad "positivo".
    if (/bien/i.test(et)) setPrioridad('positivo');
  };

  const añadir = () => {
    if (!texto.trim() && marcadas.length === 0) return;
    onAñadir({ id: uid(), tiempo, texto: texto.trim(), etiquetas: marcadas, prioridad });
    setTexto('');
    setMarcadas([]);
  };

  const ordenadas = [...notas].sort((a, b) => a.tiempo - b.tiempo);

  return (
    <div className="panel-notas">
      {/* --- Formulario de nueva nota --- */}
      <div className="nueva-nota">
        <div className="prioridades" role="radiogroup" aria-label="Prioridad">
          {PRIORIDADES.map((p) => (
            <button
              key={p.id}
              className={`btn-prio prio-${p.id}` + (prioridad === p.id ? ' activo' : '')}
              onClick={() => setPrioridad(p.id)}
              title={p.nombre}
            >
              {p.corto}
            </button>
          ))}
        </div>

        <div className="etiquetas">
          {etiquetas.map((et) => (
            <button
              key={et}
              className={'chip' + (marcadas.includes(et) ? ' activo' : '')}
              onClick={() => alternarEtiqueta(et)}
            >
              {et}
            </button>
          ))}
          <button className="chip chip-editar" onClick={() => setEditandoEtiquetas((v) => !v)}>
            {editandoEtiquetas ? 'Listo' : '✎ Editar etiquetas'}
          </button>
        </div>

        {editandoEtiquetas && <EditorEtiquetas etiquetas={etiquetas} setEtiquetas={setEtiquetas} />}

        <textarea
          ref={textareaRef}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={onPausar}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) añadir();
          }}
          placeholder="Escribe la corrección (opcional si marcas una etiqueta)…"
          rows={2}
        />
        <button className="btn-primario" onClick={añadir} disabled={!texto.trim() && marcadas.length === 0}>
          + Añadir nota en {formatTime(tiempo)}
        </button>
      </div>

      {/* --- Lista de notas --- */}
      <div className="lista">
        {ordenadas.length === 0 && <p className="vacio">Aún no hay notas. Pausa en el momento clave y añade una.</p>}
        {ordenadas.map((n) =>
          editandoId === n.id ? (
            <EdicionNota
              key={n.id}
              nota={n}
              tiempoActual={tiempo}
              onGuardar={(cambios) => { onEditar(n.id, cambios); setEditandoId(null); }}
              onCancelar={() => setEditandoId(null)}
            />
          ) : (
            <div key={n.id} className={`nota prio-borde-${n.prioridad}`}>
              <button className="nota-tiempo" onClick={() => onIr(n.tiempo)} title="Ir a este momento">
                {formatTime(n.tiempo)}
              </button>
              <div className="nota-cuerpo" onClick={() => onIr(n.tiempo)}>
                <div className="nota-prio">{PRIORIDADES.find((p) => p.id === n.prioridad)?.nombre}</div>
                {n.etiquetas.length > 0 && (
                  <div className="nota-etiquetas">
                    {n.etiquetas.map((e) => <span key={e} className="chip mini">{e}</span>)}
                  </div>
                )}
                {n.texto && <div className="nota-texto">{n.texto}</div>}
              </div>
              <div className="nota-acciones">
                <button onClick={() => setEditandoId(n.id)} title="Editar">✎</button>
                <button onClick={() => onBorrar(n.id)} title="Borrar">🗑</button>
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function EdicionNota({ nota, tiempoActual, onGuardar, onCancelar }) {
  const [texto, setTexto] = useState(nota.texto);
  const [prioridad, setPrioridad] = useState(nota.prioridad);
  const [tiempo, setTiempo] = useState(nota.tiempo);
  return (
    <div className="nota editando">
      <div className="prioridades">
        {PRIORIDADES.map((p) => (
          <button
            key={p.id}
            className={`btn-prio prio-${p.id}` + (prioridad === p.id ? ' activo' : '')}
            onClick={() => setPrioridad(p.id)}
          >
            {p.corto}
          </button>
        ))}
      </div>
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} />
      <div className="fila">
        <span className="tenue">Momento: {formatTime(tiempo)}</span>
        <button className="btn-sec" onClick={() => setTiempo(tiempoActual)}>Usar instante actual ({formatTime(tiempoActual)})</button>
      </div>
      <div className="fila">
        <button className="btn-primario" onClick={() => onGuardar({ texto, prioridad, tiempo })}>Guardar</button>
        <button className="btn-sec" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

function EditorEtiquetas({ etiquetas, setEtiquetas }) {
  const [nueva, setNueva] = useState('');
  const añadir = () => {
    const t = nueva.trim();
    if (t && !etiquetas.includes(t)) setEtiquetas([...etiquetas, t]);
    setNueva('');
  };
  return (
    <div className="editor-etiquetas">
      {etiquetas.map((et) => (
        <div key={et} className="fila">
          <span>{et}</span>
          <button className="btn-sec" onClick={() => setEtiquetas(etiquetas.filter((x) => x !== et))}>Quitar</button>
        </div>
      ))}
      <div className="fila">
        <input
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && añadir()}
          placeholder="Nueva etiqueta"
        />
        <button className="btn-sec" onClick={añadir}>Añadir</button>
      </div>
      <button
        className="btn-sec"
        onClick={() => setEtiquetas(ETIQUETAS_POR_DEFECTO)}
      >
        Restaurar etiquetas originales
      </button>
    </div>
  );
}
