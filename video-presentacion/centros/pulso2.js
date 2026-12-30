// Datos y colores de cada centro. Para un centro nuevo: copia este archivo, cambia los valores
// y ejecuta  node montaje/capturar.cjs <id>  y  CENTRO=<id> node montaje/render.cjs salida/<id>.mp4
window.CENTRO = {
  id: 'pulso2',
  nombre: 'Pulso2',
  logo: '../marca/pulso2/logo.png',        // respecto a montaje/ y formulario/
  logoAncho: 430,
  // Colores: azul (#009DDC) y blanco del logo, sobre fondo oscuro como en su web (su logo es para fondo oscuro).
  tema: {
    fondo: '#0E1317', brillo1: 'rgba(0,157,220,.34)', brillo2: 'rgba(0,157,220,.20)',
    texto: '#FFFFFF', texto2: '#B9C5CD', tarjeta: '#1A2229',
    acento: '#009DDC', sobreAcento: '#06121A', sombra: '#0B4E6B', fuerte: '#35B8EE',
    resalte: '#D9561B',
  },
  // Réplicas de hojas y formulario
  hojas: { navy:'#1A2229', blue:'#007DB0', lav:'#DFF1F9', num:'#A9DBF0', ex:'#00668F', linea:'#D9E8EF', calor:'0,157,220',
           grafica:['#009DDC','#7CCBEA','#D9561B','#1A2229'], bloque1:'#007DB0', bloque2:'#1A2229', formFondo:'#E6EFF4', bannerFondo:'#0E1317' },
  meConocen: false,
  banca: true,   // clip real de Antonio en press banca; sin él, panel de velocidad de la app
  objetivo: {
    titulo: 'Implantar un<br>servicio de<br><span class="box">entrenamiento</span><br><span class="box">online de calidad</span>', top: 720,
    destacado: 'Sin costes', puntos: ['Sin contratar personal', 'Sin invertir en tecnología', 'Sin cuotas fijas'],
  },
  // Lo que ya tiene el centro y lo que se suma
  idea: {
    tuyo: ['Vuestra sala', 'Monitores siempre cerca y rutina personalizada gratis'],
    nuevo: ['Entrenamiento online', 'Para quien quiere ir un paso más allá: plan individual, vídeos corregidos y seguimiento semanal'],
    cierre: 'No sustituye a vuestros monitores.<br><b>Los complementa.</b>',
  },
  // Por qué online: ventajas para el socio que no puede con el presencial
  beneficios: {
    titulo: 'Cuando el presencial<br><span class="box">no encaja</span>',
    intro: 'Trabajo, turnos, familia: para muchos socios es difícil cuadrar una hora fija con un entrenador.',
    puntos: ['Entrenan a su hora, sin citas', 'Un plan que se ajusta cada semana con sus datos', 'Su técnica, corregida en vídeo', 'Seguimiento toda la semana, no solo en la sesión'],
  },
};
