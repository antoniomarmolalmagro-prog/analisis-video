// Fase 4: ventana "Exportar": vídeo anotado (MP4), informe PDF y grabar revisión con voz.
import React, { useEffect, useRef, useState } from 'react';
import { exportarVideo, exportarDisponible, descargar, puntosDePausa } from '../lib/exportar.js';
import { crearInforme } from '../lib/informe.js';
import { guardarArchivoAnalisis } from '../lib/carpeta.js';
import { revisionDisponible } from '../hooks/useRevision.js';
import { formatTime } from '../lib/time.js';

/** Nombre base de los archivos exportados: "2026-12-15_sentadilla" o el nombre del vídeo suelto. */
export function nombreBase(analisis, archivo) {
  if (analisis) return analisis.carpeta;
  return (archivo?.name || 'analisis').replace(/\.[^.]+$/, '');
}

/** Guarda en la carpeta del análisis (si lo hay) o descarga. Devuelve un texto para el usuario. */
export async function guardarODescargar(analisis, nombre, blob, opciones) {
  if (analisis) {
    try {
      const final = await guardarArchivoAnalisis(analisis, nombre, blob, opciones);
      return { texto: `Guardado en la carpeta del análisis como «${final}».`, nombre: final };
    } catch { /* si falla la carpeta, se descarga */ }
  }
  descargar(blob, nombre);
  return { texto: `Descargado como «${nombre}» (en tu carpeta de Descargas).`, nombre };
}

export default function Exportar({ url, doc, fps, entrada, salida, archivo, analisis, cliente, onCerrar, onGrabarRevision }) {
  const base = nombreBase(analisis, archivo);
  const hayBucle = entrada != null || salida != null;
  const [tramo, setTramo] = useState(hayBucle ? 'bucle' : 'todo');
  const [velocidad, setVelocidad] = useState(1);
  const [pausa, setPausa] = useState(3);
  const [conTextos, setConTextos] = useState(true);
  const [trabajo, setTrabajo] = useState(null); // { tipo: 'video'|'pdf', progreso }
  const [resultado, setResultado] = useState({}); // { video: {url, texto, blob, nombre}, pdf: {...} }
  const [error, setError] = useState(null);
  const cancelar = useRef(false);

  // Liberar las vistas previas al cerrar.
  useEffect(() => () => Object.values(resultado).forEach((r) => r?.url && URL.revokeObjectURL(r.url)), [resultado]);

  const ini = tramo === 'bucle' ? entrada ?? 0 : 0;
  const fin = tramo === 'bucle' ? salida ?? null : null;
  const numPausas = puntosDePausa(doc, ini, fin ?? Infinity).length;

  const crearVideo = async () => {
    setError(null);
    cancelar.current = false;
    setTrabajo({ tipo: 'video', progreso: 0 });
    try {
      const { blob, extension, avisos } = await exportarVideo({
        url, doc, fps, ini, fin, velocidad, pausa, conTextos,
        alProgresar: (p) => setTrabajo({ tipo: 'video', progreso: p }),
        cancelado: () => cancelar.current,
      });
      const nombre = `${base}_anotado.${extension}`;
      const g = await guardarODescargar(analisis, nombre, blob);
      setResultado((r) => ({ ...r, video: { url: URL.createObjectURL(blob), blob, ...g, avisos } }));
    } catch (e) {
      if (e?.name !== 'AbortError') setError('No se ha podido crear el vídeo. ' + (e?.message || ''));
    }
    setTrabajo(null);
  };

  const crearPdf = async () => {
    setError(null);
    setTrabajo({ tipo: 'pdf', progreso: 0 });
    try {
      const blob = await crearInforme({
        url, doc, fps,
        cliente: cliente?.nombre, ejercicio: analisis?.ejercicio, fecha: analisis?.fecha, nombreArchivo: archivo?.name,
        alProgresar: (p) => setTrabajo({ tipo: 'pdf', progreso: p }),
      });
      const g = await guardarODescargar(analisis, `${base}_informe.pdf`, blob);
      setResultado((r) => ({ ...r, pdf: { url: URL.createObjectURL(blob), blob, ...g } }));
    } catch (e) {
      setError('No se ha podido crear el PDF. ' + (e?.message || ''));
    }
    setTrabajo(null);
  };

  const ocupado = trabajo != null;
  const barra = (tipo) => trabajo?.tipo === tipo && (
    <div className="progreso">
      <div style={{ width: `${Math.round(trabajo.progreso * 100)}%` }} />
      <span>{tipo === 'video' ? 'Creando vídeo' : 'Creando PDF'}… {Math.round(trabajo.progreso * 100)} %</span>
    </div>
  );
  const hecho = (r, etiqueta) => r && (
    <div className="resultado-export">
      <p>✓ {r.texto}</p>
      {r.avisos?.map((a) => <p key={a} className="ayuda">{a}</p>)}
      <div className="fila" style={{ justifyContent: 'flex-start' }}>
        <a className="btn-sec" href={r.url} target="_blank" rel="noreferrer">Abrir {etiqueta}</a>
        {analisis && <button className="btn-sec" onClick={() => descargar(r.blob, r.nombre)}>Descargar también</button>}
      </div>
    </div>
  );

  return (
    <div className="modal-fondo" onClick={() => !ocupado && onCerrar()}>
      <div className="modal exportar" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Exportar">
        <div className="fila">
          <h2>Exportar</h2>
          <button className="btn-sec" onClick={onCerrar} disabled={ocupado}>Cerrar</button>
        </div>
        {error && <p className="error-texto">{error}</p>}

        {/* ---------- Vídeo anotado ---------- */}
        <section className="bloque-export">
          <h3>Vídeo anotado (MP4)</h3>
          <p className="ayuda">
            El vídeo con tus dibujos. Se para en cada nota o dibujo nuevo, muestra el texto de la nota y suena la nota de voz si la hay.
          </p>
          {!exportarDisponible ? (
            <p className="error-texto">Este navegador no puede crear vídeos. Usa Chrome o Edge actualizados (o Safari 16.4+ en el iPhone).</p>
          ) : (
            <>
              <div className="opciones-export">
                {hayBucle && (
                  <label>
                    <span>Tramo</span>
                    <select value={tramo} onChange={(e) => setTramo(e.target.value)} disabled={ocupado}>
                      <option value="bucle">Solo el bucle ({formatTime(entrada ?? 0)} – {salida != null ? formatTime(salida) : 'final'})</option>
                      <option value="todo">Todo el vídeo</option>
                    </select>
                  </label>
                )}
                <label>
                  <span>Velocidad</span>
                  <select value={velocidad} onChange={(e) => setVelocidad(Number(e.target.value))} disabled={ocupado}>
                    <option value={1}>Normal</option>
                    <option value={0.5}>Lenta (0,5×)</option>
                    <option value={0.25}>Muy lenta (0,25×)</option>
                  </select>
                </label>
                <label>
                  <span>Duración de cada pausa</span>
                  <select value={pausa} onChange={(e) => setPausa(Number(e.target.value))} disabled={ocupado}>
                    {[2, 3, 4, 6].map((s) => <option key={s} value={s}>{s} segundos</option>)}
                  </select>
                </label>
                <label className="grupo check">
                  <input type="checkbox" checked={conTextos} onChange={(e) => setConTextos(e.target.checked)} disabled={ocupado} />
                  Mostrar el texto de las notas
                </label>
              </div>
              <p className="ayuda">
                {numPausas ? `Se parará ${numPausas} ${numPausas === 1 ? 'vez' : 'veces'}.` : 'No hay notas ni dibujos en este tramo: el vídeo no tendrá pausas.'}
                {' '}Las notas de voz alargan su pausa lo que dure el audio.
              </p>
              {barra('video') || (
                <button className="btn-primario" onClick={crearVideo} disabled={ocupado}>Crear vídeo</button>
              )}
              {trabajo?.tipo === 'video' && <button className="btn-sec" onClick={() => { cancelar.current = true; }}>Cancelar</button>}
              {resultado.video && (
                <>
                  <video className="vista-previa" src={resultado.video.url} controls playsInline />
                  {hecho(resultado.video, 'vídeo')}
                </>
              )}
            </>
          )}
        </section>

        {/* ---------- PDF ---------- */}
        <section className="bloque-export">
          <h3>Informe PDF</h3>
          <p className="ayuda">
            Resumen para el cliente: cada nota con la imagen de ese momento y tus dibujos, las medidas y, en carrera, la cadencia.
          </p>
          {barra('pdf') || <button className="btn-primario" onClick={crearPdf} disabled={ocupado}>Crear PDF</button>}
          {hecho(resultado.pdf, 'PDF')}
        </section>

        {/* ---------- Revisión con voz ---------- */}
        <section className="bloque-export">
          <h3>Grabar revisión con tu voz</h3>
          <p className="ayuda">
            Graba lo que ves en el reproductor (también el zoom y lo que dibujes) mientras hablas por el micrófono.
            Reproduce, para, dibuja y explica como si el cliente estuviera delante. Pulsa «Detener» arriba para terminar.
          </p>
          {revisionDisponible ? (
            <button className="btn-primario" onClick={onGrabarRevision} disabled={ocupado}>● Empezar a grabar</button>
          ) : (
            <p className="error-texto">Este navegador no permite grabar la revisión.</p>
          )}
        </section>
      </div>
    </div>
  );
}
