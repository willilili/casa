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
  const b = await createImageBitmap(archivo), k = Math.min(1, 2800 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close?.();
  return c;
}
// Claridad de cada punto. Se usa el canal más alto: el texto negro queda oscuro aunque la casilla esté resaltada en color.
const claridad = (c, x, y, w, h) => { const d = c.getContext('2d').getImageData(x, y, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return g; };
// Tramos entre líneas: posiciones seguidas en las que no hay línea
const tramos = (es, n, min) => { const r = []; let a = null; for (let i = 0; i <= n; i++) { if (i < n && !es(i)) a ??= i; else if (a != null) { if (i - a >= min) r.push([a, i]); a = null; } } return r; };

// Filas de la tabla con un nombre y siete columnas de ancho parecido. Una línea es un trazo fino más oscuro que lo que tiene a cada lado;
// así sirven las líneas grises y no se confunden con casillas resaltadas. Las columnas se deducen de las filas más claras y se aplican a
// todas: una fila con colores, iconos o casillas unidas también sale en la lista.
export function filasDe(c) {
  const { width: w, height: h } = c, g = claridad(c, 0, 0, w, h), dist = [Math.max(2, Math.round(w / 600)), Math.max(3, Math.round(w / 350))], v = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 255 : g[y * w + x];
  const lados = (x, y, dx, dy, s) => Math.min(v(x - dx * s, y - dy * s), v(x + dx * s, y + dy * s));
  const trazo = (x, y, dx, dy) => dist.some(s => lados(x, y, dx, dy, s) - v(x, y) > 35);
  // Parte de un recorrido que es línea, contando solo donde los dos lados son claros: junto a un color no se puede saber
  const parte = (n, punto, dx, dy) => { let si = 0, util = 0; for (let i = 0; i < n; i++) { const [x, y] = punto(i), t = trazo(x, y, dx, dy); if (t) si++; if (t || Math.max(...dist.map(s => lados(x, y, dx, dy, s))) > 190) util++; } return { si: si / n, util: util / n, de: util ? si / util : 0 }; };
  const esLinea = (q, min) => q.si > min || (q.util > .25 && q.si > .2 && q.de > min);
  const bandas = tramos(y => esLinea(parte(w, i => [i, y], 0, 1), .6), h, 8);
  const columnas = ([y0, y1]) => {
    const ps = Array.from({ length: w }, (_, x) => parte(y1 - y0, i => [x, y0 + i], 1, 0));
    return siete(tramos(x => ps[x].si > .8, w, w * .02)) || siete(tramos(x => esLinea(ps[x], .8), w, w * .02));
  };
  const siete = cs => {
    for (let i = cs.length - 7; i > 0; i--) { const dias = cs.slice(i, i + 7), an = dias.map(([a, b]) => b - a); if (Math.max(...an) < Math.min(...an) * 1.6) return { dias, nombre: [cs[Math.max(0, i - 2)][0], dias[0][0]], quien: cs[i > 1 && cs[i - 2][0] > 0 ? i - 2 : i - 1] }; }
  };
  const vistas = bandas.map(b => ({ b, col: columnas(b) })), buenas = vistas.filter(f => f.col); if (!buenas.length) return [];
  const medio = xs => xs.sort((p, q) => p - q)[xs.length >> 1], ref = { dias: [0, 1, 2, 3, 4, 5, 6].map(i => [0, 1].map(j => medio(buenas.map(f => f.col.dias[i][j])))), nombre: [0, 1].map(j => medio(buenas.map(f => f.col.nombre[j]))), quien: [0, 1].map(j => medio(buenas.map(f => f.col.quien[j]))) };
  const bordes = [...ref.dias.map(d => d[0] - 1), ref.dias[6][1]], cerca = Math.max(2, Math.round(w / 400));
  // ¿Pasan por aquí, a esta altura, las líneas verticales de la tabla?
  const enTabla = y => bordes.filter(x => { for (let k = -cerca; k <= cerca; k++) if (trazo(x + k, y, 1, 0)) return true; return false; }).length >= 3;
  const r = [];
  for (const { b: [y0, y1], col } of vistas) {
    if (col) { r.push({ y0, y1, ...col }); continue; }
    // Sin columnas propias: se recorta a la parte que está dentro de la tabla
    let a = y0, z = y1; while (a < z && !enTabla(a)) a++; while (z > a && !enTabla(z - 1)) z--;
    let n = 0; for (let y = a; y < z; y++) if (enTabla(y)) n++;
    if (z - a >= 8 && n > (z - a) * .5) r.push({ y0: a, y1: z, ...ref });
  }
  // Turnos partidos: si la línea que separa dos filas no cruza la casilla del nombre, son de la misma persona
  const [n0, n1] = ref.quien, corta = (a, b) => { for (let y = a - 2; y <= b + 1; y++) if (esLinea(parte(n1 - n0 - 4, i => [n0 + 2 + i, y], 0, 1), .5)) return true; return false; };
  const juntas = [];
  for (const f of r) { const u = juntas.at(-1); if (u && f.y0 - u.y1 < 8 && !corta(u.y1, f.y0)) { u.partes.push([f.y0, f.y1]); u.y1 = f.y1; } else juntas.push({ ...f, partes: [[f.y0, f.y1]] }); }
  return juntas;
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
// Lunes de la semana escrita en la cabecera, si la captura la incluye
export async function semanaDeCabecera(c, fs) {
  if (!fs.length) return null;
  const w = await cargarLector(), votos = {};
  for (const f of fs.slice(0, 3)) for (const i of [0, 1, 2, 3]) for (const k of [4, 3]) {
    const [a, b] = f.dias[i], { data } = await w.recognize(recorte(c, [a + 1, b - 1], f.y0 + 1, f.y1 - 1, c.width > 2200 ? k / 2 : k, true));
    const m = data.text.match(/(\d{1,2})\s?[\/.-]\s?(\d{1,2})\s?[\/.-]\s?(20\d{2})/); if (!m) { if (i > 1 && !Object.keys(votos).length) break; continue; }
    const d = new Date(+m[3], m[2] - 1, +m[1], 12); if (d.getDate() !== +m[1] || d.getDay() !== i + 1) continue;
    d.setDate(d.getDate() - i); const l = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    if ((votos[l] = (votos[l] || 0) + 1) === 2) return l;   // hacen falta dos lecturas iguales
  }
  return null;
}
// Parte del ancho de la casilla que ocupa lo escrito. Un horario es ancho aunque la letra sea fina; el dibujo de un comentario, no.
function anchoTinta(c, x, y, w, h) {
  const m = Math.max(2, Math.round(c.width / 500)), n = w - m * 2, k = h - m * 2; if (n < 8 || k < 4) return 0;
  const d = aplanar(c, x + m, y + m, n, k).getContext('2d').getImageData(0, 0, n, k).data, g = claridad(c, x + m, y + m, n, k), cols = new Set(), e = Math.max(1, Math.round(c.width / 1200));
  for (let q = 0; q < n * k; q++) if (d[q * 4] < 150 || g[q] < 110) for (let j = -e; j <= e; j++) cols.add(q % n + j);
  return cols.size / w;
}
// Devuelve siete días: [{ turnos: [{inicio, fin}], dudoso }]
export async function leerFila(c, f) {
  const w = await cargarLector(), partes = [];
  for (const p of f.partes) partes.push(await leerParte(w, c, f.dias, p));
  return f.dias.map((_, i) => ({ turnos: partes.flatMap(p => p[i].turnos), dudoso: partes.some(p => p[i].dudoso) }));
}
async function leerParte(w, c, columnas, [a, b]) {
  const dias = [];
  for (const [x0, x1] of columnas) {
    const cel = [x0 + 1, x1 - 1], y0 = a + 1, y1 = b - 1;
    if (anchoTinta(c, x0, a, x1 - x0, b - a) < .22) { dias.push({ turnos: [], dudoso: false }); continue; }   // vacía, o solo con el dibujo de un comentario
    // Cada casilla se lee a varios tamaños: vale si dos lecturas coinciden; si no, se marca para revisar
    const vistas = {}; let turnos = [], seguro = false;
    for (const k of [4, 3, 2, 5]) {
      const { data } = await w.recognize(recorte(c, cel, y0, y1, c.width > 2200 ? k / 2 : k, true)), hs = horasDe(data.text); if (!hs.length) continue;
      const q = JSON.stringify(hs); vistas[q] = (vistas[q] || 0) + 1; if (!turnos.length) turnos = hs;
      if (vistas[q] === 2) { turnos = hs; seguro = true; break; }
    }
    const largo = ({ inicio: a, fin: b }) => (b.slice(0, 2) * 60 + +b.slice(3) - a.slice(0, 2) * 60 - a.slice(3) + 1440) % 1440 > 720;
    dias.push({ turnos, dudoso: !seguro || turnos.some(largo) });
  }
  return dias;
}

export function Captura({ archivo, alLeer, cancelar }) {
  const [e, set] = useState({}), [n, setN] = useState(false);
  useEffect(() => { let vivo = true; (async () => {
    try { const c = await abrirImagen(archivo), fs = filasDe(c); if (vivo) set({ c, fs: fs.map(f => ({ f, img: nombreFila(c, f) })) }); }
    catch { if (vivo) set({ error: 'No se ha podido abrir la imagen. Prueba con una captura de pantalla.' }); }
  })(); return () => { vivo = false; }; }, []);
  const elegir = async f => { setN(true); try { alLeer(await leerFila(e.c, f), await semanaDeCabecera(e.c, e.fs.map(x => x.f))); } catch { setN(false); set({ ...e, error: 'No se ha podido leer. La primera vez hace falta conexión; inténtalo otra vez.' }); } };
  return html`<div class="form">${n ? html`<p class="nota" role="status">Leyendo los turnos… La primera vez puede tardar un poco.</p>` : html`
    ${e.error && html`<p class="error" role="alert">${e.error}</p>`}
    ${!e.fs && !e.error && html`<p class="nota" role="status">Buscando la tabla…</p>`}
    ${e.fs && (e.fs.length ? html`<h3>¿Cuál es la fila?</h3><p class="nota">La imagen no sale del móvil. Las siete últimas columnas se leen de lunes a domingo.</p><div class="lista">${e.fs.map(({ f, img }, i) => html`<button type="button" class="fila fila-captura" key=${i} aria-label=${`Fila ${i + 1}`} onClick=${() => elegir(f)}><img src=${img} alt="" /></button>`)}</div>`
      : html`<${Vacio}>No encuentro una tabla con siete días. La captura tiene que incluir la fila entera, con sus líneas.<//>`)}
    <div class="acciones"><${Boton} onClick=${cancelar}>Cancelar<//></div>`}</div>`;
}
