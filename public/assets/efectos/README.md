# Imágenes de las animaciones de combate

| Archivo | Se usa en |
| --- | --- |
| `ataque.png` (o `.svg` / `.webp`) | Ataque normal de cualquier personaje |
| `definitiva.png` (o `.svg` / `.webp`) | Ataque especial (definitiva) |

Usa imágenes cuadradas con fondo transparente, de 256×256 px o más. Al
desplegar en Vercel se sirven desde `/assets/efectos/`.

Si un archivo no existe, el juego usa la animación propia del movimiento
(`public/attack-animations.js`), así que no se rompe nada.

Las imágenes no se incluyen en el repositorio. Si usan logos de terceros
(por ejemplo de ChatGPT o Gemini), son marcas de sus dueños. Solo deben usarse
en este proyecto académico y conforme a sus normas de marca.
