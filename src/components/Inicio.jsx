// Pantalla de inicio: carpeta de trabajo y lista de clientes.
// En navegadores sin acceso a carpetas (iPhone, Safari, Firefox) solo permite analizar un vídeo suelto.
import React, { useCallback, useEffect, useState } from 'react';
import {
  carpetasDisponibles, carpetaRecordada, elegirCarpeta, pedirPermiso, listarClientes, crearCliente,
} from '../lib/carpeta.js';
import FormCliente from './FormCliente.jsx';

export default function Inicio({ onAbrirCliente, onAbrirSuelto }) {
  const [estado, setEstado] = useState(carpetasDisponibles ? 'cargando' : 'no-soportado');
  const [raiz, setRaiz] = useState(null);
  const [clientes, setClientes] = useState([]);
  const [verArchivados, setVerArchivados] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(null);

  const cargarClientes = useCallback(async (r) => {
    try {
      setClientes(await listarClientes(r));
      setEstado('lista');
    } catch (e) {
      // Si la carpeta se ha borrado o movido, hay que elegirla de nuevo.
      setError('No se puede leer la carpeta. ¿La has movido o borrado? Elígela de nuevo.');
      setEstado('sin-carpeta');
    }
  }, []);

  // Al entrar: ¿hay una carpeta recordada y con permiso?
  useEffect(() => {
    if (!carpetasDisponibles) return;
    carpetaRecordada().then(({ raiz: r, permiso }) => {
      if (!r) return setEstado('sin-carpeta');
      setRaiz(r);
      if (permiso === 'granted') cargarClientes(r);
      else setEstado('permiso');
    });
  }, [cargarClientes]);

  const elegir = async () => {
    setError(null);
    try {
      const r = await elegirCarpeta();
      setRaiz(r);
      cargarClientes(r);
    } catch (e) {
      if (e?.name !== 'AbortError') setError('No se ha podido usar esa carpeta. Prueba con otra.');
    }
  };

  const darPermiso = async () => {
    if (await pedirPermiso(raiz)) cargarClientes(raiz);
    else setError('Sin permiso no se puede leer la carpeta. Pulsa de nuevo y elige «Permitir».');
  };

  const nuevoCliente = async (datos) => {
    const c = await crearCliente(raiz, datos);
    setCreando(false);
    onAbrirCliente(c);
  };

  const filtrados = clientes
    .filter((c) => verArchivados || !c.archivado)
    .filter((c) => c.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()));
  const numArchivados = clientes.filter((c) => c.archivado).length;

  // ---------------- Navegador sin carpetas ----------------
  if (estado === 'no-soportado') {
    return (
      <div className="bienvenida">
        <h1>Analiza un vídeo de entrenamiento</h1>
        <p>Abre un vídeo de tu dispositivo. Nada se sube a internet: todo ocurre en este navegador.</p>
        <button className="btn-primario grande" onClick={onAbrirSuelto}>Abrir vídeo</button>
        <p className="tenue">
          En este navegador no se puede usar la carpeta de clientes ni el historial. Para eso, abre la app en el ordenador
          con Chrome o Edge. Aquí puedes analizar el vídeo y, más adelante, descargar el resultado.
        </p>
      </div>
    );
  }

  if (estado === 'cargando') return <div className="bienvenida"><p className="tenue">Cargando…</p></div>;

  // ---------------- Primera vez: elegir carpeta ----------------
  if (estado === 'sin-carpeta') {
    return (
      <div className="bienvenida">
        <h1>Elige tu carpeta de clientes</h1>
        <p>
          Todo se guardará ahí: una subcarpeta por cliente y, dentro, una por cada análisis con el vídeo, los dibujos y las notas.
          Si eliges una carpeta dentro de <strong>Google Drive para ordenador</strong>, se sincronizará sola en la nube.
        </p>
        {error && <p className="error-texto">{error}</p>}
        <button className="btn-primario grande" onClick={elegir}>Elegir carpeta</button>
        <p className="tenue">Chrome te preguntará si permites que la app vea y edite esa carpeta: pulsa «Ver archivos» y luego «Guardar cambios».</p>
        <button className="btn-sec" onClick={onAbrirSuelto}>O analizar un vídeo suelto, sin guardar</button>
      </div>
    );
  }

  // ---------------- La carpeta necesita permiso otra vez ----------------
  if (estado === 'permiso') {
    return (
      <div className="bienvenida">
        <h1>Tu carpeta de clientes</h1>
        <p>Por seguridad, el navegador pide confirmar el acceso a la carpeta <strong>«{raiz?.name}»</strong>.</p>
        {error && <p className="error-texto">{error}</p>}
        <button className="btn-primario grande" onClick={darPermiso}>Dar permiso a «{raiz?.name}»</button>
        <p className="tenue">
          Consejo: si Chrome ofrece «Permitir en cada visita», elígelo y no volverá a preguntar.
        </p>
        <div className="fila centrada">
          <button className="btn-sec" onClick={elegir}>Elegir otra carpeta</button>
          <button className="btn-sec" onClick={onAbrirSuelto}>Analizar un vídeo suelto</button>
        </div>
      </div>
    );
  }

  // ---------------- Lista de clientes ----------------
  return (
    <div className="pantalla">
      <div className="pantalla-cabecera">
        <h1>Clientes</h1>
        <span className="tenue">Carpeta: {raiz?.name}</span>
        <button className="enlace" onClick={elegir}>Cambiar carpeta</button>
        <div className="espacio" />
        <button className="btn-sec" onClick={onAbrirSuelto}>Analizar vídeo suelto</button>
        <button className="btn-primario" onClick={() => setCreando(true)}>+ Nuevo cliente</button>
      </div>

      {creando && (
        <div className="tarjeta">
          <h2>Nuevo cliente</h2>
          <FormCliente onGuardar={nuevoCliente} onCancelar={() => setCreando(false)} textoBoton="Crear cliente" />
        </div>
      )}

      <div className="fila filtros">
        <input
          className="buscador"
          type="search"
          placeholder="Buscar cliente…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        {numArchivados > 0 && (
          <label className="grupo">
            <input type="checkbox" checked={verArchivados} onChange={(e) => setVerArchivados(e.target.checked)} />
            <span>Ver archivados ({numArchivados})</span>
          </label>
        )}
      </div>

      {clientes.length === 0 && !creando && (
        <div className="vacio grande">
          <p>Aún no hay clientes en esta carpeta.</p>
          <button className="btn-primario" onClick={() => setCreando(true)}>Crear el primero</button>
        </div>
      )}

      <div className="rejilla-clientes">
        {filtrados.map((c) => (
          <button key={c.carpeta} className={'tarjeta-cliente' + (c.archivado ? ' archivado' : '')} onClick={() => onAbrirCliente(c)}>
            <strong>{c.nombre}</strong>
            <span className="tenue">
              {c.disciplinas.length ? c.disciplinas.map((d) => (d === 'carrera' ? 'Carrera' : 'Fuerza')).join(' · ') : '—'}
              {c.archivado && ' · Archivado'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
