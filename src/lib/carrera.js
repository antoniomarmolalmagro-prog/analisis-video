// Análisis de carrera: plantillas de medidas, etiquetas, cálculos de cadencia y tiempos,
// y recomendaciones de grabación.

/** Plantillas de medidas. herramienta: qué herramienta de dibujo se usa. */
export const PLANTILLAS = {
  lateral: [
    {
      id: 'overstride', nombre: 'Overstriding', corto: 'Overstride', herramienta: 'overstride',
      ayuda: 'En el CONTACTO INICIAL: arrastra desde la cadera (trocánter) hasta el talón del pie que apoya. Luego puedes ajustar los puntos blancos.',
    },
    {
      id: 'tibia', nombre: 'Ángulo de la tibia en el contacto', corto: 'Tibia', herramienta: 'inclinacion',
      ayuda: 'En el contacto inicial: arrastra de la rodilla al tobillo. Cerca de 0° (vertical) es lo deseable; mucho más = pie muy adelantado.',
    },
    {
      id: 'rodillaContacto', nombre: 'Flexión de rodilla en el contacto', corto: 'Rodilla contacto', herramienta: 'angulo',
      ayuda: 'En el contacto inicial: toca cadera, rodilla (vértice) y tobillo.',
    },
    {
      id: 'rodillaMedio', nombre: 'Flexión de rodilla en el apoyo medio', corto: 'Rodilla apoyo', herramienta: 'angulo',
      ayuda: 'Cuando el pie está justo debajo de la cadera: toca cadera, rodilla (vértice) y tobillo.',
    },
    {
      id: 'tronco', nombre: 'Inclinación del tronco', corto: 'Tronco', herramienta: 'inclinacion',
      ayuda: 'Arrastra de la cadera al hombro. Se mide respecto a la vertical.',
    },
    {
      id: 'cadera', nombre: 'Extensión de cadera en el despegue', corto: 'Cadera despegue', herramienta: 'angulo',
      ayuda: 'Justo cuando el pie despega: toca hombro, cadera (vértice) y rodilla.',
    },
  ],
  posterior: [
    {
      id: 'pelvis', nombre: 'Caída de pelvis', corto: 'Pelvis', herramienta: 'inclinacion', referencia: 'horizontal',
      ayuda: 'En el apoyo medio: arrastra de un hoyuelo lumbar (o cresta ilíaca) al otro. Se mide respecto a la horizontal.',
    },
    {
      id: 'valgo', nombre: 'Valgo dinámico de rodilla', corto: 'Rodilla', herramienta: 'angulo',
      ayuda: 'En el apoyo medio: toca cadera, rodilla (vértice) y tobillo de la pierna que apoya.',
    },
    {
      id: 'talon', nombre: 'Ángulo del talón (eversión)', corto: 'Talón', herramienta: 'inclinacion',
      ayuda: 'En el apoyo medio: arrastra a lo largo del tendón de Aquiles, de arriba abajo. Se mide respecto a la vertical.',
    },
    {
      id: 'lineaMedia', nombre: 'Línea media (cruce de pies)', corto: 'Línea media', herramienta: 'vertical',
      ayuda: 'Toca el centro del cuerpo (columna/entre los pies) para ver si los pies cruzan la línea media.',
    },
  ],
};

export const ETIQUETAS_CARRERA_POR_DEFECTO = [
  'Overstriding',
  'Talonazo marcado',
  'Cadencia baja',
  'Caída de pelvis',
  'Cruce de la línea media',
  'Valgo de rodilla',
  'Oscilación vertical excesiva',
  'Tronco demasiado inclinado',
  'Tronco rígido',
  'Braceo cruzado',
  'Látigo de talón',
  'Buena postura',
];

/** Datos de carrera vacíos de un análisis. */
export const CARRERA_VACIA = {
  vista: 'lateral',    // 'lateral' | 'posterior'
  factorLento: 1,      // cuántas veces está ralentizado el vídeo (1 = velocidad real)
  eventos: [],         // { id, t, tipo: 'contacto' | 'despegue', lado: 'izq' | 'dcha', auto?: true (marcado por la app) }
  altura: null,        // altura del atleta en cm (para pasar de píxeles a centímetros)
  velocidad: null,     // velocidad de la cinta en km/h (para la longitud del paso)
};

/** Factores de cámara lenta habituales. */
export const FACTORES_LENTO = [
  { valor: 1, nombre: 'Velocidad real (se ve normal)' },
  { valor: 2, nombre: 'Ralentizado ×2 (60 fps)' },
  { valor: 4, nombre: 'Ralentizado ×4 (120 fps)' },
  { valor: 8, nombre: 'Ralentizado ×8 (240 fps)' },
];

const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const simetria = (izq, dcha) => (izq != null && dcha != null ? (Math.abs(izq - dcha) / ((izq + dcha) / 2)) * 100 : null);

/**
 * Calcula cadencia, tiempos de contacto y de vuelo a partir de los eventos marcados.
 * Los tiempos del vídeo se dividen por el factor de cámara lenta para obtener tiempos reales.
 */
export function calcularCarrera(carrera) {
  const f = carrera.factorLento || 1;
  const ev = [...carrera.eventos].sort((a, b) => a.t - b.t).map((e) => ({ ...e, real: e.t / f }));
  const contactos = ev.filter((e) => e.tipo === 'contacto');
  const despegues = ev.filter((e) => e.tipo === 'despegue');
  const avisos = [];

  // --- Cadencia: pasos por minuto entre el primer y el último contacto ---
  // Si falta algún contacto (un hueco de casi dos pasos), ese hueco cuenta como los pasos que caben en él.
  let cadencia = null;
  if (contactos.length >= 2) {
    const dur = contactos[contactos.length - 1].real - contactos[0].real;
    const huecos = contactos.slice(1).map((c, i) => c.real - contactos[i].real);
    const tipico = [...huecos].sort((a, b) => a - b)[huecos.length >> 1];
    const pasos = contactos.length >= 4 && tipico > 0
      ? huecos.reduce((s, h) => s + Math.max(1, Math.round(h / tipico)), 0)
      : contactos.length - 1;
    if (dur > 0) cadencia = (pasos * 60) / dur;
  }

  // ¿Se han marcado dos contactos seguidos del mismo pie? (probablemente falta uno)
  for (let i = 1; i < contactos.length; i++) {
    if (contactos[i].lado === contactos[i - 1].lado) {
      avisos.push('Hay dos contactos seguidos del mismo pie: puede faltar uno por marcar. La cadencia saldría más baja.');
      break;
    }
  }
  if (cadencia != null && cadencia < 120) {
    avisos.push('La cadencia sale muy baja. ¿El vídeo está a cámara lenta? Ajusta «Velocidad del vídeo».');
  } else if (cadencia != null && cadencia > 240) {
    avisos.push('La cadencia sale muy alta. Revisa la «Velocidad del vídeo» o si hay contactos marcados de más.');
  }

  // --- Tiempo de contacto: de cada contacto al siguiente despegue del mismo pie ---
  const contacto = { izq: [], dcha: [] };
  for (const c of contactos) {
    const sigContactoMismoPie = contactos.find((x) => x.real > c.real && x.lado === c.lado);
    const d = despegues.find((x) => x.lado === c.lado && x.real > c.real && (!sigContactoMismoPie || x.real < sigContactoMismoPie.real));
    if (d) contacto[c.lado].push((d.real - c.real) * 1000);
  }

  // --- Tiempo de vuelo: de cada despegue al siguiente contacto (de cualquier pie) ---
  const vuelo = { izq: [], dcha: [] };
  for (const d of despegues) {
    const c = contactos.find((x) => x.real > d.real);
    if (c && c.lado !== d.lado) vuelo[d.lado].push((c.real - d.real) * 1000);
  }

  const tc = { izq: media(contacto.izq), dcha: media(contacto.dcha) };
  const tv = { izq: media(vuelo.izq), dcha: media(vuelo.dcha) };

  return {
    numContactos: contactos.length,
    numDespegues: despegues.length,
    cadencia,
    contacto: { ...tc, total: media([...contacto.izq, ...contacto.dcha]), simetria: simetria(tc.izq, tc.dcha) },
    vuelo: { ...tv, total: media([...vuelo.izq, ...vuelo.dcha]), simetria: simetria(tv.izq, tv.dcha) },
    avisos,
  };
}

/** Texto para enviar a los clientes con cómo grabar la carrera. */
export const RECOMENDACIONES_GRABACION = `Cómo grabar tu vídeo de carrera en cinta 🏃

1. Pon el iPhone en CÁMARA LENTA (desliza hasta «Cámara lenta»). Si puedes, en Ajustes > Cámara > Grabar a cámara lenta elige 240 fps.
2. Móvil FIJO (trípode, banco o apoyado): no lo sujetes con la mano. Sin zoom.
3. Altura de la cadera, a 2-3 metros de la cinta.
4. Graba DOS vídeos de unos 15 segundos, ya a tu ritmo habitual (no al arrancar):
   • LATERAL: de perfil, perpendicular a la cinta, que se vea el cuerpo entero y los pies.
   • POR DETRÁS: centrado detrás de la cinta, que se vean desde la cabeza hasta los pies.
5. Ropa ajustada (mallas o pantalón corto), mejor sin prendas anchas. Buena luz.
6. Envíamelo sin recortarlo ni editarlo. Si es posible, compártelo como archivo para que no pierda calidad.

¡Gracias!`;
