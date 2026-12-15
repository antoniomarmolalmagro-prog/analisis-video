// Formulario de la ficha de cliente (crear o editar).
import React, { useState } from 'react';

export default function FormCliente({ inicial = {}, onGuardar, onCancelar, textoBoton = 'Guardar' }) {
  const [nombre, setNombre] = useState(inicial.nombre || '');
  const [notas, setNotas] = useState(inicial.notas || '');
  const [disciplinas, setDisciplinas] = useState(inicial.disciplinas || ['fuerza']);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);

  const alternar = (d) => setDisciplinas((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]));

  const enviar = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) return setError('Escribe el nombre del cliente.');
    setGuardando(true);
    setError(null);
    try {
      await onGuardar({ nombre: nombre.trim(), notas, disciplinas });
    } catch {
      setError('No se ha podido guardar. Comprueba que la carpeta sigue disponible.');
      setGuardando(false);
    }
  };

  return (
    <form className="form-cliente" onSubmit={enviar}>
      <label>
        <span>Nombre</span>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus placeholder="Nombre y apellido" />
      </label>
      <div>
        <span>Entrena</span>
        <div className="grupo">
          {[['fuerza', 'Fuerza'], ['carrera', 'Carrera']].map(([d, n]) => (
            <label key={d} className="grupo">
              <input type="checkbox" checked={disciplinas.includes(d)} onChange={() => alternar(d)} /> {n}
            </label>
          ))}
        </div>
      </div>
      <label>
        <span>Notas (objetivo, lesiones, material…)</span>
        <textarea rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>
      {error && <p className="error-texto">{error}</p>}
      <div className="fila">
        <button className="btn-primario" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : textoBoton}</button>
        {onCancelar && <button className="btn-sec" type="button" onClick={onCancelar}>Cancelar</button>}
      </div>
    </form>
  );
}
