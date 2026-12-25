# Mi Lista

Lista de pendientes, compras y notas con categorización automática por palabras clave.
Aplicación de **una sola página HTML** (`index.html`), sin backend, sin build, sin
dependencias instalables: se abre directamente en el navegador.

## Qué hace

- Agrega pendientes de texto libre; se clasifican solos en **Compras, Hogar, Trabajo,
  Salud u Otros** según palabras clave.
- Prioridad Alta / Media / Baja por pendiente, con filtro por prioridad.
- Marcar como hecho, eliminar, exportar respaldo en JSON y borrar todo.
- Cargar un respaldo: agregarlo a lo que ya hay (sin duplicar) o reemplazar todo, con opción de deshacer.
  Cada dirección web guarda sus datos aparte: antes de cambiar de dirección, exporta en la anterior y carga en la nueva.
- Todo el estado vive en `localStorage` del navegador — no hay cuentas ni servidor.

## Cómo correrlo en local

No requiere instalación. Basta con abrir `index.html` en un navegador, o servirlo con
cualquier servidor estático, por ejemplo:

```bash
npx serve .
# o
python3 -m http.server 8080
```

No hay `package.json`, gestor de paquetes, framework ni paso de build: el archivo se
sirve tal cual.

## Privacidad y términos

- [Aviso de privacidad](docs/AVISO_PRIVACIDAD.md)
- [Términos y condiciones](docs/TERMINOS_Y_CONDICIONES.md)

Ambos son también accesibles desde el pie de página dentro de la propia app. **Todos los
datos que captures viven únicamente en el navegador de tu dispositivo**; el proyecto no
tiene servidor ni base de datos propia.

Antes de publicar en producción, completa los placeholders `[RAZÓN SOCIAL]`,
`[DOMICILIO]`, `[CORREO DE CONTACTO]` y `[FECHA]` en ambos documentos y en los diálogos
dentro de `index.html` (busca esos mismos placeholders en el archivo).

## Pruebas

```bash
NODE_PATH=$(npm root -g) node pruebas/respaldo.js   # necesita Playwright con Chromium
```

## 🚀 Producción

**Tipo de app**: sitio estático de una sola página (SPA mínima sin framework), 100 %
cliente. No hay backend, API, base de datos ni build step.

### Variables de entorno

**Ninguna.** La app no usa `.env`, claves de API, ni configuración por entorno. Todo el
comportamiento está definido en `index.html`.

### Build de producción

No existe un paso de build: `index.html` **es** el artefacto de producción. Basta con
subir el archivo (y la carpeta `docs/` si quieres conservar los documentos legales en el
repo) tal cual.

### Dónde desplegar

Cualquier hosting de archivos estáticos sirve, por ejemplo:

- **GitHub Pages** (recomendado, ya que el repo vive en GitHub): activar Pages en
  Settings → Pages → Deploy from branch `main` / carpeta raíz. GitHub Pages no permite
  encabezados HTTP personalizados, así que solo aplica el CSP vía `<meta>` en `index.html`.
- Netlify, Vercel, Cloudflare Pages: arrastrar la carpeta o conectar el repo, sin
  configuración de build (build command vacío, publish directory = raíz). Estos sí leen
  el archivo `_headers` incluido en el repo, que añade `frame-ancestors 'none'`,
  `X-Frame-Options`, `X-Content-Type-Options` y `Permissions-Policy` — protecciones que
  un `<meta>` no puede dar.

### Seguridad aplicada

- `Content-Security-Policy` restrictiva vía meta tag (`default-src 'self'`, sin fuentes de
  script/estilo ajenas a Google Fonts) más un archivo `_headers` con el CSP completo
  (incluye `frame-ancestors 'none'`) para hosts que sí soportan encabezados HTTP
  personalizados.
- `<meta name="referrer" content="strict-origin-when-cross-origin">`.
- Todo el texto ingresado por el usuario se inserta con `textContent` (no `innerHTML`),
  por lo que no hay vector de XSS a través de los pendientes/notas que el usuario escribe.
- No hay backend, formularios que envíen datos a un servidor, cookies, ni credenciales que
  proteger.

### Pendientes reales conocidos

- Los placeholders legales (`[RAZÓN SOCIAL]`, `[DOMICILIO]`, `[CORREO DE CONTACTO]`,
  `[FECHA]`) deben llenarse antes de publicar formalmente.
- Las tipografías se cargan desde Google Fonts (`fonts.googleapis.com` /
  `fonts.gstatic.com`); esto se declara en el aviso de privacidad. Si se quiere una app
  100 % sin dependencias externas, se podrían auto-hospedar las fuentes o usar la pila de
  fuentes del sistema.
- No hay Service Worker/manifest de PWA instalable; los meta tags `apple-mobile-web-app-*`
  ya presentes permiten "Agregar a pantalla de inicio" en iOS, pero no hay soporte offline
  explícito más allá del caché normal del navegador.
