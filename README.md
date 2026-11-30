<p align="center">
  <img src="build/icon.png" width="128" alt="Icono de Lienzo">
</p>

<h1 align="center">Lienzo</h1>

<p align="center">
  <b>Editor de imágenes, video y animación para Windows. Gratis, en español y de código abierto.</b>
</p>

<p align="center">
  <a href="https://github.com/monteroz96/Mylienzo/releases/latest"><img src="https://img.shields.io/github/v/release/monteroz96/Mylienzo?label=descargar&color=4f6bf6" alt="Descargar"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4" alt="Windows 10 y 11">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-2e8b57" alt="Licencia MIT"></a>
</p>

Lienzo recupera la idea de aquellos editores que funcionaban en el navegador con Flash: abrir, dibujar y crear sin complicaciones, pero ahora como programa de escritorio y con edición de video y animación incluidas. Todo funciona sin conexión: tus archivos nunca salen de tu equipo.

<p align="center">
  <img src="docs/capturas/reel.gif" width="270" alt="Fragmento de un reel hecho con Lienzo">
  <br><sub>Fragmento de un reel hecho de principio a fin con Lienzo (animación, subtítulos, voz y música).</sub>
</p>

---

## ⬇️ Descargar

| | Para quién | Cómo |
|---|---|---|
| 🧩 **Instalador** | Quien solo quiere usar Lienzo | Descarga **`Lienzo-Setup-x.x.x.exe`** de la [última versión](https://github.com/monteroz96/Mylienzo/releases/latest) y ábrelo. Crea accesos directos y asocia los proyectos de Lienzo para abrirlos con doble clic. |
| 📦 **Portable** | Usarlo sin instalar (o desde una memoria USB) | Descarga **`Lienzo-win-x64.zip`** de la [última versión](https://github.com/monteroz96/Mylienzo/releases/latest), descomprímelo y abre `Lienzo.exe`. |
| 👩‍💻 **Proyecto (código fuente)** | Quien quiere ver, modificar o mejorar Lienzo | Botón verde **Code › Download ZIP**, o `git clone https://github.com/monteroz96/Mylienzo.git`. Mira [Ejecutar desde el código](#-ejecutar-desde-el-código). |

> **¿Windows dice «Windows protegió su PC» o el antivirus lo bloquea?** Es un falso positivo: el instalador todavía no tiene firma digital y, al ser nuevo, Windows no le tiene «reputación». Pulsa **Más información › Ejecutar de todas formas**. Si lo detecta un antivirus, puedes usar la versión portable o revisar tú mismo el código en este repositorio.

---

## ✨ Qué puedes hacer

### 🖼️ Imagen
<img src="docs/capturas/imagen.png" alt="Editor de imágenes de Lienzo">

- **Capas** con modos de fusión, opacidad, bloqueo y reordenación.
- **Pinceles, lápiz, borrador, relleno y degradados** con trazo fluido y sin retraso.
- **Selecciones** rectangular, elíptica, a mano alzada y varita mágica.
- **Líneas editables al estilo Flash**: dibuja y luego dobla las líneas arrastrándolas, ideal para calcar.
- **Más de 40 figuras para carteles** (calendario, informe, herramientas, árbol…) y **texto** que siguen siendo editables después de insertarlos.
- **Cuentagotas, código de color** (#hex o rgb) y colores recientes.
- **Filtros y ajustes**: brillo, contraste, tono, desenfoque y más.
- **Alt + clic** sobre cualquier herramienta muestra una ayuda de cómo usarla.

### 🎞️ Animación
<img src="docs/capturas/animacion.png" alt="Modo de animación de Lienzo">

- **Línea de tiempo con fotogramas clave, interpolaciones y papel cebolla**, como en Flash.
- **Personajes con huesos** y movimientos listos: caminar, correr, saltar, saludar, sentarse, bailar, aplaudir…
- **Cámara programable**: seguir a un personaje, acercar y alejar sobre escenarios más grandes que el lienzo.
- **Varias escenas**, **símbolos** reutilizables y **trayectorias** de movimiento (con la trayectoria completa visible).
- **Capas avanzadas:** máscaras (con borde suave e inversión), relacionar capas (una capa sigue a otra o al hueso de un personaje), modos de fusión y opacidad.
- **Luces y sombras:** luz puntual, foco, direccional y ambiental; las capas proyectan sombra según las luces y los objetos pueden brillar y emitir luz.
- **Partículas y simulaciones:** fuego, humo, chispas, lluvia, nieve, chorro de agua, salpicaduras, cascada, ondas, burbujas, confeti, magia, explosiones y hojas al viento.
- **Física:** pelo, capas y colas que se balancean solas con el movimiento del cuerpo, y telas (banderas, cortinas) que ondean con el viento.
- **Pinceles:** redondo, marcador, lápiz, tinta, caligrafía, aerógrafo, carboncillo, acuarela, spray y **pinceles de textura** hechos con cualquier imagen (con presión del lápiz digital).
- **Recorte automático:** quitar el fondo y separar un dibujo en piezas.
- **Sonido** en capas de audio, con **velocidad ajustable** (manteniendo el tono de la voz) y **sincronía labial** automática.
- Exporta a **MP4, GIF o secuencia PNG**.

### 🎬 Video
<img src="docs/capturas/video.png" alt="Editor de video de Lienzo">

- **Línea de tiempo con varias pistas** de video, imagen, texto y audio.
- **Velocidad**: cámara lenta, rápida, curvas de velocidad, al revés y congelar fotograma.
- **Reducir ruido de fondo** de voces y videos (ventilador, aire, zumbido), con vista previa antes y después.
- **Seguimiento de movimiento:** pega un texto, sticker o imagen a algo que se mueve en el video.
- **Subtítulos automáticos** con reconocimiento de voz local (sin internet, después de descargar el modelo una vez).
- **Grabar voz** con el micrófono, **transiciones**, **efectos**, **stickers** y **plantillas**.
- **Música y efectos de sonido originales** generados por el propio Lienzo: libres de derechos.
- Exporta a **MP4** fotograma a fotograma, sin perder cuadros.

---

## 👩‍💻 Ejecutar desde el código

Necesitas [Node.js](https://nodejs.org/) 22 o posterior.

```bash
git clone https://github.com/monteroz96/Mylienzo.git
cd Mylienzo
npm install
npm start
```

En Windows también puedes hacer doble clic en **`Lienzo.bat`**.

### Crear el instalador o la versión portable

| Comando | Archivo .bat | Genera |
|---|---|---|
| `npm run instalador` | `Crear instalador.bat` | `dist-instalador/Lienzo-Setup-x.x.x.exe` |
| `npm run dist` | `Crear ejecutable.bat` | `dist/Lienzo-win-x64/` y su `.zip` |
| `npm run icono` | — | Vuelve a dibujar el icono (`build/icon.png` y `build/icon.ico`) |

**Firma digital:** si tienes un certificado de firma de código, crea un `firma.json` y los dos comandos firman los ejecutables automáticamente. Todo está explicado en [docs/FIRMA.md](docs/FIRMA.md).

### Estructura

```
main.js, preload.js     Proceso principal de Electron (ventana, archivos, portapapeles)
stt-worker.js           Reconocimiento de voz local (Whisper vía transformers.js)
index.html, css/        Interfaz
js/                     Editor de imágenes (capas, herramientas, filtros, figuras…)
js/anim/                Animador (línea de tiempo, huesos, cámara, audio, exportación)
js/video/               Editor de video (pistas, velocidad, ruido, subtítulos, sonido, exportación)
scripts/                Construcción del ejecutable, firma digital e icono
build/                  Icono de la aplicación
```

Lienzo está hecho con [Electron](https://www.electronjs.org/) y JavaScript sin frameworks. Usa [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) para crear los MP4 y [transformers.js](https://github.com/huggingface/transformers.js) para los subtítulos automáticos.

---

## 🤝 Contribuir

¿Encontraste un error o tienes una idea? Abre un [issue](https://github.com/monteroz96/Mylienzo/issues). Si quieres aportar código, haz un fork, crea una rama y envía un pull request.

## 📄 Licencia

Lienzo es software libre bajo la [licencia MIT](LICENSE): puedes usarlo, copiarlo, modificarlo y compartirlo gratis, también en proyectos comerciales, siempre que conserves el aviso de copyright.

Hecho con ❤️ por **[Monteroz](https://github.com/monteroz96)**.
