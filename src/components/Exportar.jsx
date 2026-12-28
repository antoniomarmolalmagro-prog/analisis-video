// Fase 4: ventana "Exportar": vídeo anotado (MP4), informe PDF y grabar revisión con voz.
import React, { useEffect, useRef, useState } from 'react';
import { exportarVideo, exportarDisponible, descargar, puntosDePausa } from '../lib/exportar.js';
import { crearInforme } from '../lib/informe.js';
import { crearVideoConclusion, motivoSinConclusion } from '../lib/videoConclusion.js';
import { crearVideoConclusionCarrera, motivoSinConclusionCarrera } from '../lib/videoCarrera.js';
import { crearVideoConclusionSalto, motivoSinConclusionSalto, hayTestDeSalto } from '../lib/videoSalto.js';
import { convertirVideo } from '../lib/recortar.js';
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
  const [ejercicio, setEjercicio] = useState(analisis?.ejercicio || '');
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

  // Vídeo de conclusión. Fuerza: la serie, la pérdida de velocidad y el RIR aproximado.
  // Carrera: la carrera a cámara lenta, los apoyos con sus medidas, el resumen con semáforo y la conclusión.
  // Salto: el salto a cámara lenta con el tiempo en el suelo, la gráfica del contacto, el resumen y el plan.
  const esCarrera = doc.tipo === 'carrera';
  const esSalto = !esCarrera && hayTestDeSalto(doc) && motivoSinConclusion(doc) != null; // sin barra seguida
  const sinConclusion = esCarrera ? motivoSinConclusionCarrera(doc) : esSalto ? motivoSinConclusionSalto(doc) : motivoSinConclusion(doc);
  const crearConclusion = async () => {
    setError(null);
    cancelar.current = false;
    setTrabajo({ tipo: 'conclusion', progreso: 0 });
    try {
      const opciones = {
        url, doc, fps, cliente: cliente?.nombre, fecha: analisis?.fecha,
        alProgresar: (p) => setTrabajo({ tipo: 'conclusion', progreso: p }),
        cancelado: () => cancelar.current,
      };
      const { blob, avisos } = esCarrera
        ? await crearVideoConclusionCarrera(opciones)
        : esSalto
        ? await crearVideoConclusionSalto(opciones)
        : await crearVideoConclusion({ ...opciones, ejercicio });
      const g = await guardarODescargar(analisis, `${base}_conclusion.mp4`, blob);
      setResultado((r) => ({ ...r, conclusion: { url: URL.createObjectURL(blob), blob, ...g, avisos } }));
    } catch (e) {
      if (e?.name !== 'AbortError') setError('No se ha podido crear el vídeo de conclusión. ' + (e?.message || ''));
    }
    setTrabajo(null);
  };

  // Convertir a formato compatible (MP4 H.264): el vídeo original entero, sin dibujos.
  const convertir = async () => {
    setError(null);
    cancelar.current = false;
    setTrabajo({ tipo: 'convertir', progreso: 0 });
    try {
      const { blob, avisos } = await convertirVideo({
        url, fps,
        alProgresar: (p) => setTrabajo({ tipo: 'convertir', progreso: p }),
        cancelado: () => cancelar.current,
      });
      const nombre = `${(archivo?.name || 'video').replace(/\.[^.]+$/, '')}_compatible.mp4`;
      setResultado((r) => ({ ...r, convertido: { url: URL.createObjectURL(blob), blob, nombre, avisos } }));
    } catch (e) {
      if (e?.name !== 'AbortError') setError('No se ha podido convertir el vídeo. ' + (e?.message || ''));
    }
    setTrabajo(null);
  };
  // En el iPhone, «Compartir» permite «Guardar vídeo» (en Fotos) o enviarlo por AirDrop.
  const puedeCompartir = (r) => {
    try {
      return !!navigator.canShare?.({ files: [new File([r.blob], r.nombre, { type: 'video/mp4' })] });
    } catch {
      return false;
    }
  };
  const compartir = async (r) => {
    try {
      await navigator.share({ files: [new File([r.blob], r.nombre, { type: 'video/mp4' })] });
    } catch (e) {
      if (e?.name !== 'AbortError') descargar(r.blob, r.nombre);
    }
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
      <span>{tipo === 'video' || tipo === 'conclusion' ? 'Creando vídeo' : tipo === 'convertir' ? 'Convirtiendo' : 'Creando PDF'}… {Math.round(trabajo.progreso * 100)} %</span>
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

        {/* ---------- Vídeo de conclusión ---------- */}
        <section className="bloque-export">
          <h3>Vídeo de conclusión para el cliente</h3>
          {esCarrera ? (
            <p className="ayuda">
              Se crea solo con lo que has marcado en la pestaña «Carrera»: los <strong>contactos</strong> (para la cadencia) y las
              medidas de <strong>overstriding, tibia y rodilla</strong> en cada contacto (a mano o con «Esqueleto» → «Medir en todos
              los contactos»). Incluye la carrera a cámara lenta, dos apoyos congelados con las líneas, un resumen con semáforo y la
              conclusión. Si has corregido algún punto con «Mover», usa tu corrección. Sale en vertical u horizontal según el vídeo.
            </p>
          ) : esSalto ? (
            <p className="ayuda">
              Se crea con las marcas de la pestaña «Salto»: un salto a cámara lenta con el <strong>tiempo en el suelo</strong>
              frente al objetivo (menos de 0,25 s en un salto reactivo), la gráfica del contacto de cada salto, un resumen con
              semáforo (contacto, RSI y altura), la conclusión y «Cómo lo vamos a mejorar». Sale en vertical u horizontal según el vídeo.
            </p>
          ) : (
            <p className="ayuda">
              Se crea solo a partir del seguimiento de la barra: la serie con la trayectoria y la velocidad de cada repetición,
              la cuenta de la pérdida de velocidad y el nivel de esfuerzo con un <strong>RIR aproximado</strong>. Sale en vertical u
              horizontal según el vídeo.
            </p>
          )}
          {!exportarDisponible ? (
            <p className="error-texto">Este navegador no puede crear vídeos. Usa Chrome o Edge actualizados (o Safari 16.4+ en el iPhone).</p>
          ) : sinConclusion ? (
            <p className="ayuda"><strong>No disponible:</strong> {sinConclusion}</p>
          ) : (
            <>
              {!esCarrera && !esSalto && (
                <div className="opciones-export">
                  <label>
                    <span>Ejercicio (sale en la portada)</span>
                    <input value={ejercicio} onChange={(e) => setEjercicio(e.target.value)} placeholder="p. ej. Sentadilla" disabled={ocupado} />
                  </label>
                </div>
              )}
              {barra('conclusion') || (
                <button className="btn-primario" onClick={crearConclusion} disabled={ocupado}>Crear vídeo de conclusión</button>
              )}
              {trabajo?.tipo === 'conclusion' && <button className="btn-sec" onClick={() => { cancelar.current = true; }}>Cancelar</button>}
              {resultado.conclusion && (
                <>
                  <video className="vista-previa" src={resultado.conclusion.url} controls playsInline />
                  {hecho(resultado.conclusion, 'vídeo')}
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

        {/* ---------- Convertir a formato compatible ---------- */}
        <section className="bloque-export">
          <h3>Convertir a formato compatible</h3>
          <p className="ayuda">
            Crea una copia del vídeo original <strong>en MP4 (H.264)</strong>, que se abre en cualquier ordenador, sin dibujos.
            Mantiene la cámara lenta y el sonido. Úsalo en el iPhone con vídeos que en el ordenador no se abren
            (formato HEVC, «Alta eficiencia»): luego guárdalo o envíalo al ordenador con AirDrop.
          </p>
          {!exportarDisponible ? (
            <p className="error-texto">Este navegador no puede crear vídeos (en el iPhone hace falta iOS 16.4 o posterior).</p>
          ) : (
            <>
              {barra('convertir') || (
                <button className="btn-primario" onClick={convertir} disabled={ocupado}>Convertir</button>
              )}
              {trabajo?.tipo === 'convertir' && (
                <>
                  <p className="ayuda">Tarda más o menos lo que dura el vídeo (más en cámara lenta). No bloquees la pantalla.</p>
                  <button className="btn-sec" onClick={() => { cancelar.current = true; }}>Cancelar</button>
                </>
              )}
              {resultado.convertido && (
                <div className="resultado-export">
                  <p>✓ Vídeo convertido: «{resultado.convertido.nombre}».</p>
                  {resultado.convertido.avisos?.map((a) => <p key={a} className="ayuda">{a}</p>)}
                  <div className="fila" style={{ justifyContent: 'flex-start' }}>
                    {puedeCompartir(resultado.convertido) && (
                      <button className="btn-primario" onClick={() => compartir(resultado.convertido)}>Guardar o enviar…</button>
                    )}
                    <button className="btn-sec" onClick={() => descargar(resultado.convertido.blob, resultado.convertido.nombre)}>Descargar</button>
                  </div>
                  {puedeCompartir(resultado.convertido) && (
                    <p className="ayuda">«Guardar o enviar» abre el menú de compartir: elige «Guardar vídeo» para tenerlo en Fotos, o AirDrop.</p>
                  )}
                </div>
              )}
            </>
          )}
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
