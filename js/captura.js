// Lee los turnos de una captura con forma de tabla (una fila por persona, siete columnas de lunes a domingo).
// Todo ocurre en el móvil: la imagen no se envía ni se guarda.
import { html, useState, useEffect } from './lib.js';
import { Boton, Vacio } from './ui.js';

const CDN = 'https://cdn.jsdelivr.net/npm/';
let lector;
const cargarLector = () => lector ||= (async () => {
  if (!window.Tesseract) await new Promise((si, no) => {
    const s = document.createElement('script');
    s.src = CDN + 'tesseract.js@7.0.0/dist/tesseract.min.js'; s.crossOrigin = 'anonymous'; s.integrity = 'sha256-AAwn2c0N72Vfd7NscqOJwKsTeTqjHLTXqrVtCcCvvH4=';
    s.onload = si; s.onerror = () => { s.remove(); no(Error('sin lector')); }; document.head.append(s);
  });
  const w = await Tesseract.createWorker('eng', 1, { workerPath: CDN + 'tesseract.js@7.0.0/dist/worker.min.js', corePath: CDN + 'tesseract.js-core@7.0.0', langPath: CDN + '@tesseract.js-data/eng@1.0.0/4.0.0_best_int' });
  await w.setParameters({ tessedit_pageseg_mode: '6' });
  return w;
})().catch(e => { lector = null; throw e; });

export async function abrirImagen(archivo) {
  const b = await createImageBitmap(archivo), k = Math.min(1, 4000 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close?.();
  return c;
}
// Claridad de cada punto. Se usa el canal más alto: el texto negro queda oscuro aunque la casilla esté resaltada en color.
const claridad = (c, x, y, w, h) => { const d = c.getContext('2d').getImageData(x, y, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return g; };
// Tramos entre líneas: posiciones seguidas en las que no hay línea
const tramos = (es, n, min) => { const r = []; let a = null; for (let i = 0; i <= n; i++) { if (i < n && !es(i)) a ??= i; else if (a != null) { if (i - a >= min) r.push([a, i]); a = null; } } return r; };

// Filas de la tabla con un nombre y siete columnas de ancho parecido. Una línea es un trazo fino más oscuro que lo que tiene a cada lado;
// así sirven las líneas grises y no se confunden con casillas resaltadas.
export function filasDe(c) {
  const { width: w, height: h } = c, g = claridad(c, 0, 0, w, h), dist = [Math.max(2, Math.round(w / 600)), Math.max(3, Math.round(w / 350))], v = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 255 : g[y * w + x];
  const trazo = (x, y, dx, dy) => dist.some(s => Math.min(v(x - dx * s, y - dy * s), v(x + dx * s, y + dy * s)) - v(x, y) > 35);
  const lineaH = y => { let n = 0; for (let x = 0; x < w; x++) if (trazo(x, y, 0, 1)) n++; return n > w * .6; };
  const r = [];
  for (const [y0, y1] of tramos(lineaH, h, 10)) {
    const lineaV = x => { let n = 0; for (let y = y0; y < y1; y++) if (trazo(x, y, 1, 0)) n++; return n > (y1 - y0) * .8; };
    const cs = tramos(lineaV, w, w * .02);
    for (let i = cs.length - 7; i > 0; i--) {
      const dias = cs.slice(i, i + 7), an = dias.map(([a, b]) => b - a);
      if (Math.max(...an) < Math.min(...an) * 1.6) { r.push({ y0, y1, dias, nombre: [cs[Math.max(0, i - 2)][0], dias[0][0]] }); break; }
    }
  }
  return r;
}
// Quita el resaltado: los puntos de color se comparan con el tono del resaltado y los demás con el blanco.
function aplanar(c, x, y, w, h) {
  const o = document.createElement('canvas'); o.width = w; o.height = h;
  const im = c.getContext('2d').getImageData(x, y, w, h), d = im.data, color = [], v = i => Math.max(d[i], d[i + 1], d[i + 2]), vivo = i => v(i) - Math.min(d[i], d[i + 1], d[i + 2]) > v(i) * .35;
  for (let i = 0; i < d.length; i += 4) if (vivo(i) && v(i) > 40) color.push(v(i));
  const tono = color.length > w * h * .04 ? color.sort((p, q) => p - q)[Math.floor(color.length * .8)] : 255;
  for (let i = 0; i < d.length; i += 4) { const q = Math.max(0, Math.min(255, (v(i) / (vivo(i) ? tono : 255) - .2) * 340)); d[i] = d[i + 1] = d[i + 2] = q; }
  o.getContext('2d').putImageData(im, 0, 0); return o;
}
function recorte(c, [x0, x1], y0, y1, k, limpio) {
  const w = x1 - x0, h = y1 - y0, m = 12, o = document.createElement('canvas'); o.width = Math.round(w * k) + m * 2; o.height = Math.round(h * k) + m * 2;
  const t = o.getContext('2d'); t.fillStyle = '#fff'; t.fillRect(0, 0, o.width, o.height); t.imageSmoothingQuality = 'high';
  if (limpio) t.drawImage(aplanar(c, x0, y0, w, h), 0, 0, w, h, m, m, o.width - m * 2, o.height - m * 2); else t.drawImage(c, x0, y0, w, h, m, m, o.width - m * 2, o.height - m * 2);
  return o;
}
export const nombreFila = (c, f) => recorte(c, f.nombre, f.y0, f.y1, 2).toDataURL();

const p2 = n => String(n).padStart(2, '0');
export function horasDe(texto) {
  const t = texto.replace(/[oO](?=[\d:.])/g, '0').replace(/([\d:.])([oO]+)/g, (_, a, b) => a + '0'.repeat(b.length)).replace(/[lI|](?=[\d:.])/g, '1').replace(/([\d:.])[lI|]/g, (_, a) => a + '1'), r = [];
  for (const [, a, b, c, d] of t.matchAll(/(\d{1,2})\s?[:.h]\s?(\d{2})(?:\s*[-–—~]\s*|[^\d\n]{1,5}?)(\d{1,2})\s?[:.h]\s?(\d{2})/g)) {
    if (+a > 24 || +c > 24 || +b > 59 || +d > 59) continue;
    const x = { inicio: `${p2(a % 24)}:${b}`, fin: `${p2(c % 24)}:${d}` }; if (x.inicio !== x.fin) r.push(x);
  }
  return r;
}
// Devuelve siete días: [{ turnos: [{inicio, fin}], dudoso }]
export async function leerFila(c, f) {
  const w = await cargarLector(), dias = [];
  for (const [x0, x1] of f.dias) {
    const cel = [x0 + 1, x1 - 1], y0 = f.y0 + 1, y1 = f.y1 - 1, g = claridad(c, cel[0], y0, cel[1] - cel[0], y1 - y0);
    if (g.reduce((n, v) => n + (v < 110), 0) < 12) { dias.push({ turnos: [], dudoso: false }); continue; }
    let turnos = [];
    for (const k of [4, 3, 2].map(k => c.width > 2200 ? k / 2 : k)) { const { data } = await w.recognize(recorte(c, cel, y0, y1, k, true)); turnos = horasDe(data.text); if (turnos.length) break; }
    const largo = ({ inicio: a, fin: b }) => (b.slice(0, 2) * 60 + +b.slice(3) - a.slice(0, 2) * 60 - a.slice(3) + 1440) % 1440 > 720;
    dias.push({ turnos, dudoso: !turnos.length || turnos.some(largo) });
  }
  return dias;
}

export function Captura({ archivo, alLeer, cancelar }) {
  const [e, set] = useState({}), [n, setN] = useState(false);
  useEffect(() => { let vivo = true; (async () => {
    try { const c = await abrirImagen(archivo), fs = filasDe(c); if (vivo) set({ c, fs: fs.map(f => ({ f, img: nombreFila(c, f) })) }); }
    catch { if (vivo) set({ error: 'No se ha podido abrir la imagen. Prueba con una captura de pantalla.' }); }
  })(); return () => { vivo = false; }; }, []);
  const elegir = async f => { setN(true); try { alLeer(await leerFila(e.c, f)); } catch { setN(false); set({ ...e, error: 'No se ha podido leer. La primera vez hace falta conexión; inténtalo otra vez.' }); } };
  return html`<div class="form">${n ? html`<p class="nota" role="status">Leyendo los turnos… La primera vez puede tardar un poco.</p>` : html`
    ${e.error && html`<p class="error" role="alert">${e.error}</p>`}
    ${!e.fs && !e.error && html`<p class="nota" role="status">Buscando la tabla…</p>`}
    ${e.fs && (e.fs.length ? html`<h3>¿Cuál es la fila?</h3><p class="nota">La imagen no sale del móvil. Las siete últimas columnas se leen de lunes a domingo.</p><div class="lista">${e.fs.map(({ f, img }, i) => html`<button type="button" class="fila fila-captura" key=${i} aria-label=${`Fila ${i + 1}`} onClick=${() => elegir(f)}><img src=${img} alt="" /></button>`)}</div>`
      : html`<${Vacio}>No encuentro una tabla con siete días. La captura tiene que incluir la fila entera, con sus líneas.<//>`)}
    <div class="acciones"><${Boton} onClick=${cancelar}>Cancelar<//></div>`}</div>`;
}
