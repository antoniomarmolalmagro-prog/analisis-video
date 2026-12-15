// Panel de notas con marca de tiempo, etiquetas rápidas y prioridad.
import React, { useEffect, useRef, useState } from 'react';
import { formatTime, uid } from '../lib/time.js';
import { ETIQUETAS_POR_DEFECTO } from '../lib/storage.js';
import { guardarAudio, leerAudio } from '../lib/audioDB.js';
import { useGrabadora } from '../hooks/useGrabadora.js';
import { useDictado } from '../hooks/useDictado.js';

export const PRIORIDADES = [
  { id: 'principal', nombre: 'Corrección principal', corto: 'Principal' },
  { id: 'secundaria', nombre: 'Corrección secundaria', corto: 'Secundaria' },
  { id: 'positivo', nombre: 'Punto positivo', corto: 'Positivo' },
];

export default function NotesPanel({
  notas, tiempo, etiquetas, setEtiquetas, etiquetasPorDefecto = ETIQUETAS_POR_DEFECTO,
  onAñadir, onEditar, onBorrar, onIr, onPausar, textareaRef,
}) {
  const [texto, setTexto] = useState('');
  const [prioridad, setPrioridad] = useState('principal');
  const [marcadas, setMarcadas] = useState([]);
  const [editandoEtiquetas, setEditandoEtiquetas] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [audioNuevo, setAudioNuevo] = useState(null); // { blob, url, duracion } pendiente de añadir

  // --- Micrófono: notas de voz ---
  const grabadora = useGrabadora();
  const alternarGrabacion = async () => {
    if (grabadora.estado === 'grabando') {
      const duracion = grabadora.segundos;
      const blob = await grabadora.parar();
      if (blob && blob.size) setAudioNuevo({ blob, url: URL.createObjectURL(blob), duracion });
    } else {
      onPausar();
      dictado.parar();
      grabadora.empezar();
    }
  };

  // --- Dictado: la voz se escribe en el cuadro de texto ---
  const dictado = useDictado((frase) => setTexto((t) => (t ? t.replace(/\s*$/, ' ') : '') + frase));
  const alternarDictado = () => {
    if (dictado.escuchando) dictado.parar();
    else { onPausar(); dictado.empezar(); }
  };

  // --- Reproducción de las notas de voz ya guardadas ---
  // Se preparan por adelantado para que en el iPhone suenen nada más pulsar.
  const [urlsAudio, setUrlsAudio] = useState({});
  const reproductor = useRef(null);
  useEffect(() => {
    notas.forEach((n) => {
      if (n.audioId && !urlsAudio[n.audioId]) {
        leerAudio(n.audioId).then((blob) => {
          if (blob) setUrlsAudio((u) => ({ ...u, [n.audioId]: URL.createObjectURL(blob) }));
        });
      }
    });
  }, [notas, urlsAudio]);
  const reproducir = (n) => {
    const url = urlsAudio[n.audioId];
    if (!url) return;
    reproductor.current?.pause();
    reproductor.current = new Audio(url);
    reproductor.current.play().catch(() => {});
  };
  const abrirNota = (n) => {
    onIr(n.tiempo);
    if (n.audioId) reproducir(n);
  };

  const alternarEtiqueta = (et) => {
    setMarcadas((m) => (m.includes(et) ? m.filter((x) => x !== et) : [...m, et]));
    // "Bien ejecutado" sugiere prioridad "positivo".
    if (/bien/i.test(et)) setPrioridad('positivo');
  };

  const hayContenido = texto.trim() || marcadas.length > 0 || audioNuevo;
  const añadir = async () => {
    if (!hayContenido) return;
    const nota = { id: uid(), tiempo, texto: texto.trim(), etiquetas: marcadas, prioridad };
    if (audioNuevo) {
      nota.audioId = 'audio-' + nota.id;
      nota.duracionAudio = audioNuevo.duracion;
      try {
        await guardarAudio(nota.audioId, audioNuevo.blob);
        setUrlsAudio((u) => ({ ...u, [nota.audioId]: audioNuevo.url }));
      } catch {
        // Si el navegador no deja guardar el audio, la nota se añade igualmente sin él.
        delete nota.audioId;
        delete nota.duracionAudio;
      }
    }
    onAñadir(nota);
    setTexto('');
    setMarcadas([]);
    setAudioNuevo(null);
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

        {editandoEtiquetas && <EditorEtiquetas etiquetas={etiquetas} setEtiquetas={setEtiquetas} porDefecto={etiquetasPorDefecto} />}

        <textarea
          ref={textareaRef}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={onPausar}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) añadir();
          }}
          placeholder="Escribe la corrección (opcional si marcas una etiqueta o grabas audio)…"
          rows={2}
        />

        <div className="fila botones-voz">
          {grabadora.disponible && (
            <button
              className={'btn-sec' + (grabadora.estado === 'grabando' ? ' grabando' : '')}
              onClick={alternarGrabacion}
              title="Graba una nota de voz que sonará al pulsar la nota"
            >
              {grabadora.estado === 'grabando' ? `■ Parar (${formatTime(grabadora.segundos, 0)})` : '🎙️ Nota de voz'}
            </button>
          )}
          {dictado.disponible && (
            <button
              className={'btn-sec' + (dictado.escuchando ? ' grabando' : '')}
              onClick={alternarDictado}
              title="Habla y el texto se escribirá solo"
            >
              {dictado.escuchando ? '■ Parar dictado' : '🗣️ Dictar'}
            </button>
          )}
        </div>
        {(grabadora.error || dictado.error) && <p className="error-texto">{grabadora.error || dictado.error}</p>}
        {audioNuevo && (
          <div className="fila audio-nuevo">
            <audio src={audioNuevo.url} controls />
            <button className="btn-sec peligro" onClick={() => setAudioNuevo(null)}>Quitar audio</button>
          </div>
        )}

        <button className="btn-primario" onClick={añadir} disabled={!hayContenido}>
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
              <button className="nota-tiempo" onClick={() => abrirNota(n)} title="Ir a este momento">
                {formatTime(n.tiempo)}
              </button>
              <div className="nota-cuerpo" onClick={() => abrirNota(n)}>
                <div className="nota-prio">{PRIORIDADES.find((p) => p.id === n.prioridad)?.nombre}</div>
                {n.etiquetas.length > 0 && (
                  <div className="nota-etiquetas">
                    {n.etiquetas.map((e) => <span key={e} className="chip mini">{e}</span>)}
                  </div>
                )}
                {n.texto && <div className="nota-texto">{n.texto}</div>}
                {n.audioId && (
                  <button
                    className="btn-audio"
                    onClick={(e) => { e.stopPropagation(); reproducir(n); }}
                    disabled={!urlsAudio[n.audioId]}
                  >
                    ▶ Nota de voz {n.duracionAudio ? `(${formatTime(n.duracionAudio, 0)})` : ''}
                  </button>
                )}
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
  const [quitarAudio, setQuitarAudio] = useState(false);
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
      {nota.audioId && (
        <label className="fila">
          <span><input type="checkbox" checked={quitarAudio} onChange={(e) => setQuitarAudio(e.target.checked)} /> Quitar la nota de voz</span>
        </label>
      )}
      <div className="fila">
        <button
          className="btn-primario"
          onClick={() => onGuardar({ texto, prioridad, tiempo, ...(quitarAudio ? { audioId: undefined, duracionAudio: undefined } : {}) })}
        >
          Guardar
        </button>
        <button className="btn-sec" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

function EditorEtiquetas({ etiquetas, setEtiquetas, porDefecto }) {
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
        onClick={() => setEtiquetas(porDefecto)}
      >
        Restaurar etiquetas originales
      </button>
    </div>
  );
}
