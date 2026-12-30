// Datos y colores de cada centro. Para un centro nuevo: copia este archivo, cambia los valores
// y ejecuta  node montaje/capturar.cjs <id>  y  CENTRO=<id> node montaje/render.cjs salida/<id>.mp4
window.CENTRO = {
  id: 'cordillera',
  nombre: 'Club Cordillera',
  logo: '../marca/cordillera/logo.svg',        // respecto a montaje/ y formulario/
  logoAncho: 560,
  // Color: verde (#0B7842) del logo, sobre blanco como en su web.
  tema: {
    fondo: '#F5F9F6', brillo1: 'rgba(11,120,66,.26)', brillo2: 'rgba(11,120,66,.18)',
    texto: '#1E2A23', texto2: '#48574E',
    acento: '#0B7842', sobreAcento: '#FFFFFF', sombra: '#A9D3BC', fuerte: '#0A6638',
    resalte: '#E07A1F',
  },
  // Réplicas de hojas y formulario
  hojas: { navy:'#1E3227', blue:'#0B7842', lav:'#E1F0E7', num:'#B5DBC5', ex:'#0A6638', linea:'#DCEBE2', calor:'11,120,66',
           grafica:['#0B7842','#7DBF9B','#E07A1F','#1E3227'], bloque1:'#0B7842', bloque2:'#1E3227', formFondo:'#E8F1EB' },
  meConocen: false,
  banca: true,   // clip real de Antonio en press banca; sin él, panel de velocidad de la app
  objetivo: {
    titulo: 'Implantar un<br>servicio de<br><span class="box">entrenamiento</span><br><span class="box">online de calidad</span>', top: 720,
    destacado: 'Sin costes', puntos: ['Sin contratar personal', 'Sin invertir en tecnología', 'Sin cuotas fijas'],
  },
  // Lo que ya tiene el centro y lo que se suma
  idea: {
    para: 'el club',
    tuyo: ['Entrenamiento personal', 'En la Sala Experience, con vuestros entrenadores'],
    nuevo: ['Entrenamiento online', 'Para el socio que entrena por su cuenta y quiere un plan individual y un seguimiento semanal'],
    cierre: 'No compite con lo que ya ofrecéis.<br><b>Lo completa.</b>',
  },
  // Por qué online: ventajas para el socio que no puede con el presencial
  beneficios: {
    titulo: 'Cuando el presencial<br><span class="box">no encaja</span>',
    intro: 'Trabajo, turnos, familia: para muchos socios es difícil cuadrar una hora fija con un entrenador.',
    puntos: ['Entrenan a su hora, sin citas', 'Un plan que se ajusta cada semana con sus datos', 'Su técnica, corregida en vídeo', 'Seguimiento toda la semana, no solo en la sesión'],
  },
};
