'use strict';
// Ayuda de cada herramienta: se abre con Alt+clic sobre su botón.

const TOOL_HELP = {
  move: {
    what: 'Mueve el contenido de la capa activa, o solo lo seleccionado si hay una selección.',
    how: ['Clic en una imagen: aparecen asas en las esquinas y en los lados. Arrastra una esquina para cambiar el tamaño sin deformarla (Mayús: deformar), un lado para estirarla, el círculo de arriba para girarla y el interior para moverla. Doble clic: tamaño exacto en %.', 'Arrastra sobre la imagen para mover la capa entera.', 'Con una selección hecha, mueve solo esa parte (lo de alrededor queda intacto).', 'Clic en una figura o un texto: aparecen sus asas. Arrastra el interior para moverlo, una esquina para cambiar el tamaño (Mayús: deformar) y el círculo de arriba para girarlo (Mayús: de 15 en 15°).', 'Doble clic en una figura o texto (o Enter): cambiar la figura, sus colores, el giro o el texto.', 'Las flechas del teclado mueven 1 px; con Mayús, 10 px.'],
    keys: [['Supr', 'Borrar la figura o texto seleccionado'], ['Esc', 'Ocultar sus asas']],
    tips: ['Si quieres mover un objeto sin tocar el resto, ponlo antes en su propia capa.', 'Una capa bloqueada (candado) no se puede mover.'],
  },
  rectSelect: {
    what: 'Selecciona una zona rectangular. Lo que hagas después (pintar, borrar, filtros) solo afecta a esa zona.',
    how: ['Arrastra para dibujar el rectángulo.', 'Mayús+arrastrar: añadir a la selección.', 'Alt+arrastrar: quitar de la selección.'],
    keys: [['Ctrl+A', 'Seleccionar todo'], ['Ctrl+D', 'Quitar la selección'], ['Supr', 'Borrar lo seleccionado']],
  },
  ellipseSelect: {
    what: 'Selecciona una zona con forma de elipse o círculo.',
    how: ['Arrastra para dibujar la elipse.', 'Mayús+arrastrar: añadir · Alt+arrastrar: quitar.'],
    keys: [['Ctrl+D', 'Quitar la selección']],
  },
  lasso: {
    what: 'Selecciona a mano alzada: rodea lo que quieres seleccionar.',
    how: ['Mantén pulsado y dibuja el contorno; al soltar se cierra solo.', 'Mayús: añadir a la selección · Alt: quitar.'],
  },
  wand: {
    what: 'Selecciona con un clic las zonas de un color parecido (por ejemplo, un fondo liso).',
    how: ['Haz clic sobre el color que quieres seleccionar.', 'Mayús+clic añade más zonas; Alt+clic las quita.'],
    opts: [['Tolerancia', 'Cuánto puede variar el color: poca = solo ese tono exacto; mucha = tonos parecidos.'], ['Contiguo', 'Solo la zona unida al clic, o todos los píxeles de ese color.'], ['Todas las capas', 'Mira la imagen completa en lugar de solo la capa activa.']],
  },
  crop: {
    what: 'Recorta la imagen al rectángulo que marques.',
    how: ['Arrastra para marcar el área que se queda.', 'Arrastra dentro del área para moverla.', 'Enter o doble clic: aplicar · Esc: cancelar.'],
  },
  brush: {
    what: 'Pinta trazos suaves con el color principal.',
    how: ['Arrastra para pintar.', 'Clic derecho: pinta con el color secundario.', 'Mayús+clic: línea recta desde el último punto pintado.'],
    opts: [['Tamaño', 'Grosor del pincel ( [ y ] lo cambian).'], ['Opacidad', 'Transparencia del trazo.'], ['Dureza', 'Bordes nítidos (100 %) o difuminados (0 %).']],
    tips: ['Si hay una selección, solo se pinta dentro de ella.', 'No se puede pintar en una capa bloqueada.'],
  },
  pencil: {
    what: 'Pinta píxel a píxel, sin suavizado. Ideal para pixel art y retoques finos.',
    how: ['Arrastra para pintar; clic derecho usa el color secundario.', 'Mayús+clic: línea recta.'],
  },
  eraser: {
    what: 'Borra (deja transparente) la capa activa.',
    how: ['Arrastra sobre lo que quieres borrar.', 'Mayús+clic: borra en línea recta.'],
    opts: [['Tamaño / Opacidad / Dureza', 'Igual que en el pincel.']],
  },
  fill: {
    what: 'Rellena con el color principal una zona de color parecido.',
    how: ['Haz clic dentro de la zona a rellenar.', 'Clic derecho: rellena con el color secundario.'],
    opts: [['Tolerancia', 'Cuánto se parecen los colores que se rellenan.'], ['Contiguo', 'Solo la zona unida al clic.'], ['Todas las capas', 'Detecta los bordes mirando todas las capas (útil para colorear un dibujo que está en otra capa).']],
  },
  gradient: {
    what: 'Pinta un degradado de un color a otro.',
    how: ['Arrastra desde donde empieza hasta donde termina.', 'Mayús: ángulos de 45°.'],
    opts: [['Tipo', 'Lineal o radial (desde el centro).'], ['Colores', 'Del principal al secundario, o del principal a transparente.']],
  },
  text: {
    what: 'Escribe texto en la capa activa.',
    how: ['Haz clic donde quieres el texto y escríbelo en la ventana; se crea en su propia capa.', 'Elige fuente, tamaño, negrita, cursiva, alineación y el código del color; verás el resultado al momento.', 'Clic sobre un texto ya escrito: volver a editarlo. Arrastra sus esquinas para agrandarlo o el círculo para girarlo.'],
    tips: ['El texto sigue siendo editable aunque lo muevas o lo agrandes; con Mover (V) también puedes colocarlo.'],
  },
  shape: {
    what: 'Dibuja formas básicas: rectángulo, rectángulo redondeado, elipse y línea.',
    how: ['Arrastra para dibujar la forma.', 'Mayús: cuadrado o círculo perfecto (o línea a 45°).'],
    opts: [['Estilo', 'Relleno, contorno o ambos (relleno con el principal, contorno con el secundario).'], ['Grosor', 'Grosor del contorno.'], ['Radio', 'Redondeo de las esquinas.']],
    tips: ['Para calendarios, árboles, herramientas y más dibujos usa Figuras (F).'],
  },
  figure: {
    what: 'Inserta figuras ya dibujadas para pósters y presentaciones: calendario, informe, gráfico, herramientas, árboles, iconos, cintas, bocadillos…',
    how: ['Pulsa «Elegir figura…» y escoge una en la galería (doble clic la coloca en el centro).', 'O arrastra sobre la imagen para colocarla del tamaño que quieras.', 'Mayús mientras arrastras: deformarla libremente (sin mantener la proporción).', 'Después sigue siendo editable: clic sobre ella para ver sus asas (mover, tamaño, giro) y doble clic para cambiar de figura, colores u opacidad. Un clic fuera solo la deselecciona.'],
    opts: [['Colores', '«Originales» usa los colores de la figura; «Mis colores» la tiñe con tu color principal (y el secundario para los detalles).'], ['Capa nueva', 'Cada figura va en su propia capa, para poder moverla y cambiarla después.']],
    tips: ['Combínalas con Texto para hacer un póster: fondo con Degradado, figuras, y títulos en capas separadas.', 'Se redibujan en vectorial al agrandarlas: no pierden calidad. Si pintas encima con el pincel o aplicas un filtro, pasan a ser una imagen normal (Ctrl+Z lo deshace).'],
  },
  line: {
    what: 'Traza líneas que se pueden curvar después, como en los programas de animación clásicos. Perfecta para calcar.',
    how: ['Arrastra: línea recta. Desde el extremo de otra línea, la continúa unida.', 'Arrastra el medio de una línea para curvarla.', 'Ctrl+arrastrar sobre una línea: crea una esquina.', 'Alt+arrastrar un extremo: moverlo (las líneas unidas lo siguen).', 'Doble clic en una curva: enderezarla.'],
    keys: [['Enter', 'Aplicar las líneas a la capa'], ['Esc', 'Descartarlas'], ['Supr', 'Borrar la línea bajo el ratón'], ['Ctrl+Z', 'Deshacer la última edición']],
    tips: ['Para calcar: baja la opacidad de la capa con la imagen y crea una capa nueva encima para las líneas.'],
  },
  eyedropper: {
    what: 'Toma un color de la imagen y lo pone como color principal.',
    how: ['Haz clic sobre el color (puedes arrastrar para buscarlo).', 'Clic derecho o Alt+clic: lo pone como color secundario.', '«Tomar de la pantalla» coge un color de cualquier sitio: otra ventana, una web, un logo…'],
    tips: ['El código del color (#RRGGBB) aparece en la barra de estado y en el panel Muestras, y se puede copiar.'],
  },
  hand: {
    what: 'Desplaza la vista sin cambiar la imagen.',
    how: ['Arrastra para moverte.', 'Con cualquier herramienta: mantén Espacio y arrastra, o usa el botón central del ratón.'],
  },
  zoom: {
    what: 'Acerca o aleja la vista.',
    how: ['Clic: acercar · Alt+clic o clic derecho: alejar.', 'La rueda del ratón hace zoom con cualquier herramienta.'],
    keys: [['Ctrl+0', 'Ajustar a la ventana'], ['Ctrl+1', 'Tamaño real']],
  },
};

const ANIM_TOOL_HELP = {
  select: { what: 'Selecciona, mueve, gira y escala objetos del escenario.', how: ['Clic para seleccionar; arrastra para mover.', 'Usa las asas para escalar y girar.', 'Doble clic en un símbolo o personaje para editarlo por dentro.'] },
  rotate: { what: 'Gira la selección alrededor de su punto de giro.', how: ['Arrastra en cualquier parte del escenario para girar.', 'Mayús: gira de 15 en 15 grados.', 'Arrastra el punto central para cambiar el punto de giro.'] },
  brush: { what: 'Dibuja a mano alzada en el fotograma clave actual, con varios tipos de pincel.', how: ['Elige el tipo arriba: redondo, marcador, lápiz, tinta, caligrafía, aerógrafo, carboncillo, acuarela, spray o textura.', 'Textura: elige cualquier imagen como punta (hojas, estrellas, hierba…); puede girar con el trazo y usar sus colores.', 'Con lápiz digital, la presión cambia el grosor. Activa el papel cebolla para ver los fotogramas vecinos.'] },
  eraser: { what: 'Borra partes de un dibujo.', how: ['Arrastra sobre el dibujo.'] },
  shape: { what: 'Dibuja rectángulos, elipses y líneas como objetos.', how: ['Arrastra para dibujar; elige forma, relleno y grosor arriba.'] },
  pose: { what: 'Mueve los huesos de un personaje.', how: ['Arrastra una mano o un pie y el resto del brazo o la pierna se acomoda solo (cinemática inversa).', 'Alt+arrastrar gira un solo hueso.'] },
  bone: { what: 'Crea los huesos de un personaje.', how: ['Arrastra para crear un hueso; empieza en la punta de otro para encadenarlos.'] },
  lasso: { what: 'Recorta una pieza de la imagen del personaje.', how: ['Rodea la parte (brazo, cabeza…) para convertirla en una pieza.'] },
  path: { what: 'Dibuja la trayectoria que seguirá un objeto en su interpolación.', how: ['Dibuja la curva en una capa guía y vincula la capa del objeto.'] },
  camera: { what: 'Mueve, acerca y gira la cámara de la escena.', how: ['Arrastra para moverla; la rueda acerca o aleja. Cada cambio crea un fotograma clave de cámara.'] },
  hand: { what: 'Desplaza la vista del escenario.', how: ['Arrastra (o mantén Espacio con cualquier herramienta).'] },
  zoom: { what: 'Acerca o aleja la vista del escenario.', how: ['Clic: acercar · Alt+clic: alejar.'] },
};

function showToolHelp(t, anim = false) {
  const h = (anim ? ANIM_TOOL_HELP : TOOL_HELP)[t.id];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let html = '';
  if (!h) html = `<p>${esc(t.hint || 'Sin ayuda para esta herramienta.')}</p>`;
  else {
    html += `<p class="th-what">${esc(h.what)}</p>`;
    if (h.how) html += `<div class="th-sub">Cómo se usa</div><ul>${h.how.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (h.opts) html += `<div class="th-sub">Opciones</div><table class="th-table">${h.opts.map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join('')}</table>`;
    if (h.keys) html += `<div class="th-sub">Atajos</div><table class="th-table">${h.keys.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table>`;
    if (h.tips) html += `<div class="th-sub">Consejos</div><ul>${h.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }
  const key = t.key ? ` <span class="th-key">Tecla ${esc(t.key)}</span>` : '';
  html = `<div class="tool-help"><div class="th-head"><span class="th-icon">${anim ? esc(t.icon) : t.icon}</span><b>${esc(t.name)}</b>${key}</div>${html}<p class="muted th-foot">Consejo: Alt+clic sobre cualquier herramienta muestra su ayuda.</p></div>`;
  Dialog.info('Ayuda de la herramienta', html);
}
