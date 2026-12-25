// Prueba de «Cargar respaldo». Se corre sola:
//   NODE_PATH=$(npm root -g) node pruebas/respaldo.js        (CAPTURAS=carpeta para guardar pantallas)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const DE_MAIN = path.join(__dirname, 'respaldo-de-main.json'); // exportado con la versión publicada
const archivo = (contenido, nombre = 'r.json') => ({
  name: nombre,
  mimeType: 'application/json',
  buffer: Buffer.from(typeof contenido === 'string' ? contenido : JSON.stringify(contenido)),
});

(async () => {
  const servidor = http.createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(fs.readFileSync(path.join(RAIZ, 'index.html')));
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${servidor.address().port}/`;
  const navegador = await chromium.launch();
  const errores = [];

  async function contexto(ancho = 390) {
    const c = await navegador.newContext({ viewport: { width: ancho, height: 844 }, locale: 'es-MX' });
    await c.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    return c;
  }
  async function pestana(c) {
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errores.push(e.message));
    p.on('dialog', (d) => { errores.push('ventana inesperada: ' + d.message()); d.dismiss(); });
    await p.goto(url);
    return p;
  }
  const guardado = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mi-lista-items-v1') || '[]'));
  const textos = async (p) => (await guardado(p)).map((i) => i.text).sort();
  const elegir = (p, f) => p.locator('#archivoRespaldo').setInputFiles(f);
  const boton = (p, name) => p.getByRole('button', { name });
  const anotar = async (p, texto) => {
    await p.fill('#itemInput', texto);
    await p.press('#itemInput', 'Enter');
  };
  const foto = async (p, nombre) => {
    if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` });
  };

  // --- El respaldo de la versión publicada carga, con teclado, y no se duplica ---
  const c = await contexto();
  const a = await pestana(c);
  await boton(a, 'Cargar respaldo').focus();
  const [selector] = await Promise.all([a.waitForEvent('filechooser'), a.keyboard.press('Enter')]);
  await selector.setFiles(DE_MAIN);
  const resumen = await a.locator('#cargarResumen').innerText();
  assert.match(resumen, /4 anotaciones \(3 pendientes y 1 hecha\)/);
  assert.match(resumen, /Compras 2/);
  assert.match(resumen, /Se guardó el \d+ de \w+ de \d{4}.*Lo último se anotó el/);
  await foto(a, '1-elegir');
  assert.equal(await a.evaluate(() => document.activeElement.id), 'btnAgregar', 'el foco no quedó en lo recomendado');
  await a.keyboard.press('Escape');
  assert.equal((await guardado(a)).length, 0, 'cancelar no debe cargar nada');
  await elegir(a, DE_MAIN);
  await a.locator('#btnAgregar').click();
  await a.getByRole('status').getByText('se agregaron 4').waitFor();
  const original = JSON.parse(fs.readFileSync(DE_MAIN, 'utf8'));
  assert.deepEqual(await guardado(a), original, 'lo cargado no es igual a lo exportado');
  await elegir(a, DE_MAIN);
  await a.locator('#btnAgregar').click();
  await a.getByRole('status').getByText('no se agregó nada').waitFor();
  assert.equal((await guardado(a)).length, 4, 'cargar dos veces duplicó');
  await a.reload();
  await a.getByText('ordenar la sala <b>hoy</b>').waitFor();
  await foto(a, '2-cargado');

  // --- Lo que no sirve no cambia nada y dice por qué ---
  const antes = await guardado(a);
  const malos = [
    ['{"a":1}', /no es un respaldo/],
    ['[{"id":"1","text":"a"', /dañado/],
    ['no soy json', /dañado/],
    ['[]', /vacío/],
    ['[1,null,{"id":"x"},{"text":"sin id"}]', /no trae anotaciones/],
    ['[' + ' '.repeat(3 * 1024 * 1024) + ']', /demasiado grande/],
    [JSON.stringify(Array.from({ length: 5001 }, (_, i) => ({ id: String(i), text: 'x' }))), /demasiadas/],
  ];
  for (const [contenido, mensaje] of malos) {
    await elegir(a, archivo(contenido));
    await a.getByRole('status').getByText(mensaje).waitFor();
    assert.equal(await a.locator('#cargarDialog[open]').count(), 0);
    assert.deepEqual(await guardado(a), antes, `cambió la lista con: ${contenido.slice(0, 40)}`);
  }
  await foto(a, '3-error');

  // --- Campos de más, HTML, categorías raras e ids repetidos ---
  await elegir(a, archivo([
    { id: '1', text: '<img src=x onerror="window.atacado=1">', category: 'constructor', priority: '__proto__', done: 'si', extra: 9 },
    { id: '1', text: 'otra con el mismo id', category: 'hogar', priority: 'alta', done: false },
    { id: '1', text: 'otra con el mismo id', category: 'hogar', priority: 'alta', done: false },
  ]));
  await a.locator('#btnAgregar').click();
  await a.getByRole('status').getByText('se agregaron 2').waitFor();
  const nuevos = (await guardado(a)).slice(0, 2);
  assert.equal(await a.evaluate(() => window.atacado), undefined, 'se ejecutó el texto');
  assert.deepEqual(Object.keys(nuevos[0]).sort(), ['category', 'done', 'id', 'priority', 'text']);
  assert.deepEqual([nuevos[0].category, nuevos[0].priority, nuevos[0].done], ['otros', 'media', false]);
  assert.notEqual(nuevos[0].id, nuevos[1].id);
  await a.getByText('<img src=x onerror="window.atacado=1">').waitFor();

  // --- Dos pestañas: agregar no pisa lo anotado en la otra mientras se decidía ---
  const b = await pestana(c);
  await elegir(a, archivo([{ id: '77', text: 'del archivo' }]));
  await anotar(b, 'anotado en la otra');
  await a.locator('#btnAgregar').click();
  await a.getByRole('status').getByText('se agregaron 1').waitFor();
  assert.ok((await textos(a)).includes('anotado en la otra') && (await textos(a)).includes('del archivo'));

  // --- Reemplazar guarda lo anterior; deshacer lo devuelve sin perder lo anotado después ---
  const previo = await textos(a);
  await elegir(a, archivo([{ id: '88', text: 'lista nueva' }]));
  await a.locator('#btnReemplazar').click();
  await a.getByText('Guardé lo que tenías').waitFor();
  assert.deepEqual(await textos(a), ['lista nueva']);
  await anotar(b, 'después de reemplazar');
  await a.reload();
  await foto(a, '4-deshacer');
  await boton(a, 'Deshacer el reemplazo').click();
  assert.deepEqual(await textos(a), [...previo, 'después de reemplazar'].sort());
  await b.getByText('del archivo').waitFor();

  // --- Si no cabe la copia de lo actual, no se reemplaza ---
  await a.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'mi-lista-antes-de-reemplazar') throw new Error('lleno');
      return real.call(this, k, v);
    };
  });
  const intacto = await textos(a);
  await elegir(a, archivo([{ id: '99', text: 'no debe entrar' }]));
  await a.locator('#btnReemplazar').click();
  await a.getByRole('status').getByText('No hay espacio').waitFor();
  assert.deepEqual(await textos(a), intacto);

  // --- Caben en el celular y en escritorio ---
  for (const ancho of [390, 1280]) {
    const p = await pestana(await contexto(ancho));
    await elegir(p, DE_MAIN);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `se desborda a ${ancho}`);
    await foto(p, `5-dialogo-${ancho}`);
    await p.locator('#btnAgregar').click();
    await foto(p, `6-lista-${ancho}`);
  }

  assert.deepEqual(errores, []);
  await navegador.close();
  servidor.close();
  console.log('Cargar respaldo: todo bien.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
