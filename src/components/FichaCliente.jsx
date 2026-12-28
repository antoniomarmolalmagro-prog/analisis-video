// Ficha de cliente: datos, nuevo análisis, historial filtrable y evolución.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  listarAnalisis, crearAnalisis, guardarCliente, hoy, EJERCICIOS, tipoDeEjercicio,
} from '../lib/carpeta.js';
import { cargarAnalisis, claveVideo } from '../lib/storage.js';
import FormCliente from './FormCliente.jsx';
import GraficaEvolucion, { fechaCorta } from './GraficaEvolucion.jsx';
import { nombreTipoSalto } from '../lib/salto.js';

export default function FichaCliente({ cliente, onVolver, onAbrirAnalisis, onClienteCambiado, docVacio }) {
  const [analisis, setAnalisis] = useState(null); // null = cargando
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [filtro, setFiltro] = useState('');

  useEffect(() => {
    listarAnalisis(cliente)
      .then(setAnalisis)
      .catch(() => setError('No se puede leer la carpeta de este cliente.'));
  }, [cliente]);

  const ejerciciosUsados = useMemo(() => [...new Set((analisis || []).map((a) => a.ejercicio))].sort(), [analisis]);
  const visibles = (analisis || []).filter((a) => !filtro || a.ejercicio === filtro);

  const guardarFicha = async (datos) => {
    const actualizado = { ...cliente, ...datos };
    await guardarCliente(actualizado);
    onClienteCambiado(actualizado);
    setEditando(false);
  };
  const alternarArchivo = async () => {
    const actualizado = { ...cliente, archivado: !cliente.archivado };
    await guardarCliente(actualizado);
    onClienteCambiado(actualizado);
  };

  return (
    <div className="pantalla">
      <div className="pantalla-cabecera">
        <button className="btn-sec" onClick={onVolver}>← Clientes</button>
        <h1>{cliente.nombre}</h1>
        {cliente.archivado && <span className="chip">Archivado</span>}
        <div className="espacio" />
        <button className="btn-sec" onClick={() => setEditando((v) => !v)}>Editar ficha</button>
        <button className="btn-sec" onClick={alternarArchivo}>{cliente.archivado ? 'Recuperar' : 'Archivar'}</button>
        <button className="btn-primario" onClick={() => setNuevo(true)}>+ Nuevo análisis</button>
      </div>

      {editando ? (
        <div className="tarjeta">
          <FormCliente inicial={cliente} onGuardar={guardarFicha} onCancelar={() => setEditando(false)} />
          <p className="ayuda">El nombre de la carpeta en el disco no cambia aunque cambies el nombre aquí.</p>
        </div>
      ) : (
        (cliente.notas || cliente.disciplinas?.length > 0) && (
          <div className="tarjeta ficha-datos">
            {cliente.disciplinas?.length > 0 && (
              <div className="grupo">{cliente.disciplinas.map((d) => <span key={d} className="chip">{d === 'carrera' ? 'Carrera' : 'Fuerza'}</span>)}</div>
            )}
            {cliente.notas && <p className="nota-texto">{cliente.notas}</p>}
          </div>
        )
      )}

      {nuevo && (
        <NuevoAnalisis
          cliente={cliente}
          docVacio={docVacio}
          onCancelar={() => setNuevo(false)}
          onCreado={(a) => { setNuevo(false); onAbrirAnalisis(a); }}
        />
      )}

      {error && <p className="error-texto">{error}</p>}
      {analisis === null && !error && <p className="tenue">Cargando análisis…</p>}
      {analisis?.length === 0 && !nuevo && (
        <div className="vacio grande">
          <p>Este cliente aún no tiene análisis.</p>
          <button className="btn-primario" onClick={() => setNuevo(true)}>Crear el primero</button>
        </div>
      )}

      {analisis?.length > 0 && (
        <>
          <div className="fila filtros">
            <h2>Análisis</h2>
            <label className="grupo">
              <span className="tenue">Ejercicio:</span>
              <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
                <option value="">Todos ({analisis.length})</option>
                {ejerciciosUsados.map((e) => (
                  <option key={e} value={e}>{e} ({analisis.filter((a) => a.ejercicio === e).length})</option>
                ))}
              </select>
            </label>
          </div>
          <div className="lista-analisis">
            {visibles.map((a) => (
              <button key={a.carpeta} className="fila-analisis" onClick={() => onAbrirAnalisis(a)}>
                <span className="fa-fecha">{fechaCorta(a.fecha)}</span>
                <strong className="fa-ejercicio">{a.ejercicio}</strong>
                <span className="fa-resumen">
                  {a.resumen?.principales > 0 && <span className="chip mini prio-c-principal">{a.resumen.principales} principal{a.resumen.principales > 1 ? 'es' : ''}</span>}
                  {a.resumen?.secundarias > 0 && <span className="chip mini prio-c-secundaria">{a.resumen.secundarias} secundaria{a.resumen.secundarias > 1 ? 's' : ''}</span>}
                  {a.resumen?.positivos > 0 && <span className="chip mini prio-c-positivo">{a.resumen.positivos} positivo{a.resumen.positivos > 1 ? 's' : ''}</span>}
                  {a.resumen?.cadencia && <span className="chip mini">{Math.round(a.resumen.cadencia)} ppm</span>}
                  {a.resumen?.salto && (
                    <span className="chip mini">
                      {nombreTipoSalto(a.resumen.salto.tipo)} {a.resumen.salto.mejor.toFixed(1).replace('.', ',')} cm
                      {a.resumen.salto.rsi != null ? ` · RSI ${a.resumen.salto.rsi.toFixed(2).replace('.', ',')}` : ''}
                    </span>
                  )}
                  {a.resumen?.barra?.rir != null && <span className="chip mini">RIR anotado {a.resumen.barra.rir}</span>}
                  {a.resumen?.barra && (
                    <span className="chip mini">
                      {a.resumen.barra.reps} reps{a.resumen.barra.perdida != null ? ` · pérdida ${Math.round(a.resumen.barra.perdida)} %` : ''}
                    </span>
                  )}
                </span>
                <span className="fa-abrir">Abrir →</span>
              </button>
            ))}
          </div>

          <Evolucion analisis={visibles} />
        </>
      )}
    </div>
  );
}

/** Formulario para crear un análisis: vídeo, fecha y ejercicio. Copia el vídeo a la carpeta del cliente. */
function NuevoAnalisis({ cliente, docVacio, onCancelar, onCreado }) {
  const soloCarrera = cliente.disciplinas?.length === 1 && cliente.disciplinas[0] === 'carrera';
  const [archivo, setArchivo] = useState(null);
  const [fecha, setFecha] = useState(hoy());
  const [ejercicio, setEjercicio] = useState(soloCarrera ? 'Carrera' : '');
  const [progreso, setProgreso] = useState(null);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const crear = async (e) => {
    e.preventDefault();
    if (!archivo) return setError('Elige el vídeo.');
    if (!ejercicio.trim()) return setError('Escribe o elige el ejercicio.');
    setError(null);
    setProgreso(0);
    try {
      // Si este vídeo ya se analizó antes sin carpeta, se aprovecha ese trabajo.
      const previo = cargarAnalisis(claveVideo(archivo));
      const tipo = tipoDeEjercicio(ejercicio);
      const doc = previo?.doc ? { ...docVacio, ...previo.doc, tipo } : { ...docVacio, tipo };
      const a = await crearAnalisis(cliente, { fecha, ejercicio: ejercicio.trim(), archivo, doc, alProgresar: setProgreso });
      onCreado(a);
    } catch (err) {
      setError('No se ha podido crear el análisis en la carpeta. ' + (err?.message || ''));
      setProgreso(null);
    }
  };

  return (
    <form className="tarjeta form-cliente" onSubmit={crear}>
      <h2>Nuevo análisis</h2>
      <div>
        <span>Vídeo</span>
        <div className="fila" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn-sec" onClick={() => inputRef.current.click()}>
            {archivo ? 'Cambiar vídeo' : 'Elegir vídeo'}
          </button>
          {archivo && <span className="tenue">{archivo.name} · {(archivo.size / 1048576).toFixed(0)} MB</span>}
        </div>
        <input ref={inputRef} type="file" accept="video/*,.mov,.mp4,.m4v" hidden onChange={(e) => setArchivo(e.target.files[0] || null)} />
      </div>
      <div className="fila" style={{ justifyContent: 'flex-start', alignItems: 'flex-end' }}>
        <label>
          <span>Fecha</span>
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
        </label>
        <label style={{ flex: 1 }}>
          <span>Ejercicio</span>
          <input list="lista-ejercicios" value={ejercicio} onChange={(e) => setEjercicio(e.target.value)} placeholder="Elige o escribe" />
          <datalist id="lista-ejercicios">{EJERCICIOS.map((e) => <option key={e} value={e} />)}</datalist>
        </label>
      </div>
      <p className="ayuda">Se creará la carpeta «{fecha}_{(ejercicio || 'ejercicio').toLowerCase()}» con una copia del vídeo.</p>
      {error && <p className="error-texto">{error}</p>}
      {progreso != null && (
        <div className="progreso"><div style={{ width: `${Math.round(progreso * 100)}%` }} /><span>Copiando vídeo… {Math.round(progreso * 100)} %</span></div>
      )}
      <div className="fila">
        <button className="btn-primario" type="submit" disabled={progreso != null}>Crear y abrir</button>
        <button className="btn-sec" type="button" onClick={onCancelar} disabled={progreso != null}>Cancelar</button>
      </div>
    </form>
  );
}

/** Evolución: gráficas de carrera y seguimiento de correcciones por ejercicio. */
function Evolucion({ analisis }) {
  const cronologico = [...analisis].sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  const cadencia = cronologico.filter((a) => a.resumen?.cadencia).map((a) => ({ fecha: a.fecha, valor: a.resumen.cadencia, etiqueta: a.ejercicio }));
  const overstride = cronologico
    .filter((a) => a.resumen?.medidas?.overstride)
    .map((a) => ({ fecha: a.fecha, valor: a.resumen.medidas.overstride.media }));
  const tibia = cronologico.filter((a) => a.resumen?.medidas?.tibia).map((a) => ({ fecha: a.fecha, valor: a.resumen.medidas.tibia.media }));

  // Correcciones agrupadas por ejercicio.
  const porEjercicio = {};
  for (const a of cronologico) (porEjercicio[a.ejercicio] = porEjercicio[a.ejercicio] || []).push(a);

  // Velocidad de la barra: una gráfica por ejercicio (no tiene sentido mezclar sentadilla y press banca).
  const graficasBarra = [];
  for (const [ej, lista] of Object.entries(porEjercicio)) {
    const conBarra = lista.filter((a) => a.resumen?.barra);
    const perdida = conBarra.filter((a) => a.resumen.barra.perdida != null).map((a) => ({ fecha: a.fecha, valor: a.resumen.barra.perdida, etiqueta: `${a.resumen.barra.reps} reps` }));
    const v1 = conBarra.filter((a) => a.resumen.barra.v1 != null).map((a) => ({ fecha: a.fecha, valor: a.resumen.barra.v1 }));
    if (perdida.length) graficasBarra.push(<GraficaEvolucion key={`p-${ej}`} titulo={`Pérdida de velocidad · ${ej}`} unidad="%" puntos={perdida} />);
    if (v1.length) graficasBarra.push(<GraficaEvolucion key={`v-${ej}`} titulo={`Velocidad rep. más rápida · ${ej}`} unidad="m/s" decimales={2} puntos={v1} ayuda="Con el mismo peso, más velocidad = más fuerte." />);
  }

  // Saltos: una gráfica por tipo (altura del mejor salto), más RSI y asimetría si los hay.
  const graficasSalto = [];
  const conSalto = cronologico.filter((a) => a.resumen?.salto);
  for (const tipo of [...new Set(conSalto.map((a) => a.resumen.salto.tipo))]) {
    const lista = conSalto.filter((a) => a.resumen.salto.tipo === tipo);
    graficasSalto.push(<GraficaEvolucion key={`s-${tipo}`} titulo={`${nombreTipoSalto(tipo)} · mejor salto`} unidad="cm" decimales={1}
      puntos={lista.map((a) => ({ fecha: a.fecha, valor: a.resumen.salto.mejor }))} ayuda="Una bajada de más de un 5 % respecto a lo habitual puede indicar fatiga." />);
    const rsi = lista.filter((a) => a.resumen.salto.rsi != null);
    if (rsi.length) graficasSalto.push(<GraficaEvolucion key={`r-${tipo}`} titulo="RSI (índice de fuerza reactiva)" unidad="" decimales={2} puntos={rsi.map((a) => ({ fecha: a.fecha, valor: a.resumen.salto.rsi }))} />);
    const asim = lista.filter((a) => a.resumen.salto.asimetria != null);
    if (asim.length) graficasSalto.push(<GraficaEvolucion key={`a-${tipo}`} titulo="Asimetría en salto a una pierna" unidad="%" puntos={asim.map((a) => ({ fecha: a.fecha, valor: a.resumen.salto.asimetria }))} ayuda="Más bajo = más igualadas. Más de un 10 %, a vigilar." />);
  }

  const hayGraficas = cadencia.length || overstride.length || tibia.length || graficasBarra.length || graficasSalto.length;
  const hayCorrecciones = cronologico.some((a) => a.resumen && Object.keys(a.resumen.etiquetas || {}).length);
  if (!hayGraficas && !hayCorrecciones) return null;

  return (
    <section className="evolucion">
      <h2>Evolución</h2>
      {hayGraficas ? (
        <div className="rejilla-graficas">
          {cadencia.length > 0 && <GraficaEvolucion titulo="Cadencia" unidad="ppm" puntos={cadencia} />}
          {overstride.length > 0 && (
            <GraficaEvolucion titulo="Overstriding" unidad="% pierna" puntos={overstride} ayuda="Más bajo = el pie apoya más cerca de la vertical de la cadera." />
          )}
          {tibia.length > 0 && <GraficaEvolucion titulo="Ángulo de la tibia en el contacto" unidad="°" puntos={tibia} />}
          {graficasBarra}
          {graficasSalto}
        </div>
      ) : null}
      {hayCorrecciones && Object.entries(porEjercicio).map(([ej, lista]) => <Correcciones key={ej} ejercicio={ej} lista={lista} />)}
    </section>
  );
}

/** Qué correcciones (etiquetas) se repiten y cuáles han dejado de aparecer, para un ejercicio. */
function Correcciones({ ejercicio, lista }) {
  const ultimo = lista[lista.length - 1];
  const filas = {};
  lista.forEach((a) => {
    for (const [etq, c] of Object.entries(a.resumen?.etiquetas || {})) {
      const f = (filas[etq] = filas[etq] || { etq, fechas: [], positivo: 0, correccion: 0 });
      f.fechas.push(a.fecha);
      f.positivo += c.positivo || 0;
      f.correccion += (c.principal || 0) + (c.secundaria || 0);
    }
  });
  const correcciones = Object.values(filas).filter((f) => f.correccion > 0);
  const positivos = Object.values(filas).filter((f) => f.positivo > 0 && f.correccion === 0);
  if (!correcciones.length && !positivos.length) return null;

  const estado = (f) => {
    const enUltimo = f.fechas.includes(ultimo.fecha) && (ultimo.resumen?.etiquetas?.[f.etq]);
    if (enUltimo) return f.fechas.length > 1 ? { texto: `Se repite (${f.fechas.length} de ${lista.length})`, clase: 'repite' } : { texto: 'Nueva', clase: 'nueva' };
    return { texto: `Ya no aparece (última vez: ${fechaCorta(f.fechas[f.fechas.length - 1])})`, clase: 'resuelta' };
  };
  const orden = { repite: 0, nueva: 1, resuelta: 2 };
  correcciones.sort((a, b) => orden[estado(a).clase] - orden[estado(b).clase] || b.fechas.length - a.fechas.length);

  return (
    <div className="tarjeta correcciones">
      <h3>{ejercicio} <span className="tenue">· {lista.length} análisis</span></h3>
      {correcciones.length > 0 && (
        <ul>
          {correcciones.map((f) => {
            const e = estado(f);
            return (
              <li key={f.etq}>
                <span>{f.etq}</span>
                <span className={`estado-correccion ${e.clase}`}>{e.clase === 'resuelta' ? '✓ ' : e.clase === 'repite' ? '↻ ' : '• '}{e.texto}</span>
              </li>
            );
          })}
        </ul>
      )}
      {positivos.length > 0 && (
        <p className="tenue">Puntos positivos: {positivos.map((f) => `${f.etq} (${f.fechas.length})`).join(', ')}</p>
      )}
      <p className="ayuda">Se basa en las etiquetas rápidas de las notas. «Ya no aparece» = no se marcó en el último análisis de este ejercicio.</p>
    </div>
  );
}
