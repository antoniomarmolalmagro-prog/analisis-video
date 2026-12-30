// Datos y colores de cada centro. Para un centro nuevo: copia este archivo, cambia los valores
// y ejecuta  node montaje/capturar.cjs <id>  y  CENTRO=<id> node montaje/render.cjs salida/<id>.mp4
window.CENTRO = {
  id: 'levsport',
  nombre: 'Levsport',
  logo: '../marca/levsport/logo.png',        // respecto a montaje/ y formulario/
  logoAncho: 500,
  // Colores: azul (#306985) y gris carbón (#353535) del logo, leídos con su perfil de color, sobre blanco como en su web.
  tema: {
    fondo: '#F4F7F9', brillo1: 'rgba(48,105,133,.30)', brillo2: 'rgba(48,105,133,.22)',
    texto: '#262A2E', texto2: '#4A545D',
    acento: '#306985', sobreAcento: '#FFFFFF', sombra: '#ABC6D3', fuerte: '#265A74',
    resalte: '#E07A1F',
  },
  // Réplicas de hojas y formulario
  hojas: { navy:'#353535', blue:'#306985', lav:'#E4ECF2', num:'#B9D2E4', ex:'#265A74', linea:'#DFE8EE', calor:'48,105,133',
           grafica:['#306985','#7FB0D3','#E07A1F','#353535'], bloque1:'#306985', bloque2:'#353535', formFondo:'#E9EFF4' },
  ventaja: null,   // null = sin esta línea; texto = línea propia; sin definir = línea general
  meConocen: true,   // no presenta a Antonio como a un desconocido
  banca: true,   // clip real de Antonio en press banca; sin él, panel de velocidad de la app
  objetivo: {
    titulo: 'Implantar un<br>servicio de<br><span class="box">entrenamiento</span><br><span class="box">online de calidad</span>', top: 720,
    destacado: 'Sin costes', puntos: ['Sin contratar personal', 'Sin invertir en tecnología', 'Sin cuotas fijas'],
  },
  // Lo que ya tiene el centro y lo que se suma
  idea: {
    tuyo: ['LevTrainer', 'En el gimnasio: sesiones con vuestros entrenadores y grupos reducidos'],
    nuevo: ['Entrenamiento online', 'Para quien entrena por su cuenta en sala y quiere un plan y un seguimiento'],
    cierre: 'No compite con LevTrainer.<br><b>Lo completa.</b>',
  },
};
