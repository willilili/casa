// Piezas de interfaz compartidas
import { html, useState, useEffect, useRef } from './lib.js';
import { useDatos, alAvisar } from './datos.js';
import { nombreDe, sumar, lunesDe, hoy, fechaCorta } from './logica.js';

const TRAZOS = {
  inicio: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  calendario: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 11h16M8 3v4M16 3v4',
  comidas: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 4-3 7 0 2 1 3 3 3zM17 13v8',
  compra: 'M3 4h2l2.4 11h10.2L20 7H6M9 20h.01M17 20h.01',
  casa: 'M14 3 9.500 12M7 12h7l2 8H5zM9 20v-3M12.500 20v-3',
  despensa: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM5 10h14M9 6v1.500M9 13v3',
  gastos: 'M4 7h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h12M16 13h.01',
  mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7', ok: 'M5 12.500 10 17.500 19 7', cerrar: 'M6 6l12 12M18 6 6 18',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', aviso: 'M12 4 3 20h18zM12 10v4M12 17h.01', chispa: 'M12 3v5M12 16v5M3 12h5M16 12h5'
};
export const Icono = ({ n, t = 24 }) => html`<svg width=${t} height=${t} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${TRAZOS[n]} /></svg>`;

export const Boton = ({ children, tipo = '', cls = '', ...r }) => {
  const [ocupado, set] = useState(false), vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);
  const clic = async e => { if (ocupado) return; const x = r.onClick?.(e); if (x?.then) { set(true); try { await x; } finally { if (vivo.current) set(false); } } };
  return html`<button type="button" ...${r} onClick=${clic} disabled=${r.disabled || ocupado} class=${`btn ${tipo} ${cls}`}>${children}</button>`;
};
export const Persona = ({ S, p, corto }) => html`<span class=${`persona p${p}`}>${corto ? nombreDe(S, p).slice(0, 1).toUpperCase() : nombreDe(S, p)}</span>`;
export const Seccion = ({ titulo, accion, children }) => html`<section class="seccion"><header><h2>${titulo}</h2>${accion}</header>${children}</section>`;
export const Vacio = ({ children }) => html`<p class="vacio">${children}</p>`;
export const Pestanas = ({ op, v, set, et }) => html`<div class="pestanas" role="group" aria-label=${et}>${op.map(([k, t]) => html`<button type="button" aria-pressed=${k === v} onClick=${() => set(k)}>${t}</button>`)}</div>`;
export const NavSemana = ({ lunes, set }) => {
  const a = lunesDe(hoy());
  return html`<div class="navsem"><button type="button" class="redondo" aria-label="Semana anterior" onClick=${() => set(sumar(lunes, -7))}><${Icono} n="izq" /></button>
    <button type="button" class="actual" onClick=${() => set(a)}><strong>${lunes === a ? 'Esta semana' : lunes === sumar(a, 7) ? 'Semana que viene' : lunes === sumar(a, -7) ? 'Semana pasada' : 'Semana del'}</strong><span>${fechaCorta(lunes)} – ${fechaCorta(sumar(lunes, 6))}</span></button>
    <button type="button" class="redondo" aria-label="Semana siguiente" onClick=${() => set(sumar(lunes, 7))}><${Icono} n="der" /></button></div>`;
};
export const Marca = ({ hecho, onClick, et, p }) => html`<button type="button" class=${`marca ${hecho ? 'si' : ''} p${p ?? ''}`} role="checkbox" aria-checked=${!!hecho} aria-label=${et} onClick=${onClick}><span>${hecho && html`<${Icono} n="ok" t="18" />`}</span></button>`;

// ---------- Hojas (paneles inferiores) ----------
let pila = [], pintar = () => { };
export function hoja(titulo, contenido) { pila = [...pila, { k: Math.random(), titulo, contenido }]; pintar(); }
const cerrarHoja = k => { pila = pila.filter(h => h.k !== k); pintar(); };
export const cerrarTodas = () => { pila = []; pintar(); };
function Hoja({ h }) {
  const ref = useRef(), cerrar = () => cerrarHoja(h.k);
  useEffect(() => { ref.current.showModal(); }, []);
  return html`<dialog ref=${ref} class="hoja" aria-label=${h.titulo} onCancel=${e => { e.preventDefault(); cerrar(); }} onMouseDown=${e => { ref.current._f = e.target === ref.current; }} onClick=${e => { if (e.target === ref.current && ref.current._f && !ref.current.querySelector('form')) cerrar(); }}>
    <div class="hoja-in"><header><h2>${h.titulo}</h2><button type="button" class="redondo" aria-label="Cerrar" onClick=${cerrar}><${Icono} n="cerrar" /></button></header><div class="hoja-cuerpo">${h.contenido(cerrar)}</div></div></dialog>`;
}
export function Hojas() {
  const [, set] = useState(0), [t, setT] = useState(null), ref = useRef();
  useDatos();
  useEffect(() => { pintar = () => set(n => n + 1); let r; alAvisar((texto, malo) => { clearTimeout(r); setT({ texto, malo, k: Date.now() }); r = setTimeout(() => setT(null), malo ? 6000 : 2600); }); }, []);
  // El aviso usa popover para verse también encima de las hojas abiertas
  useEffect(() => { const e = ref.current; if (t && e?.showPopover) { try { e.hidePopover(); } catch { } e.showPopover(); } }, [t?.k]);
  return html`${pila.map(h => html`<${Hoja} key=${h.k} h=${h} />`)}
    ${t && html`<div ref=${ref} popover="manual" class=${`aviso ${t.malo ? 'malo' : ''}`} role="status">${t.texto}</div>`}`;
}

// ---------- Formularios ----------
export const numero = v => { if (v === '' || v == null) return null; const n = Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
export const h5 = t => t ? t.slice(0, 5) : '';
let nId = 0;
function Campo({ c, v, set, S }) {
  const [id] = useState(() => 'c' + ++nId), x = v[c.k], on = e => set(c.k, e.target.value);
  const et = html`<label for=${id}>${c.et}</label>`;
  if (c.tipo === 'si') return html`<label class="campo-si"><span>${c.et}${c.nota && html`<small>${c.nota}</small>`}</span><input type="checkbox" role="switch" checked=${!!x} onChange=${e => set(c.k, e.target.checked)} /></label>`;
  if (c.tipo === 'opciones' || c.tipo === 'dias') {
    const varios = c.tipo === 'dias' || c.varios, op = c.tipo === 'dias' ? [[1, 'L'], [2, 'M'], [3, 'X'], [4, 'J'], [5, 'V'], [6, 'S'], [7, 'D']] : typeof c.op === 'function' ? c.op(S, v) : c.op;
    return html`<fieldset class="campo"><legend>${c.et}</legend><div class=${`opciones ${c.tipo}`}>${op.map(([k, t]) => {
      const si = varios ? (x || []).includes(k) : x === k;
      return html`<button type="button" aria-pressed=${si} class=${c.persona && k != null ? 'p' + k : ''} onClick=${() => set(c.k, varios ? (si ? x.filter(q => q !== k) : [...(x || []), k].sort()) : k)}>${t}</button>`;
    })}</div>${c.nota && html`<small>${c.nota}</small>`}</fieldset>`;
  }
  const comun = { id, value: x ?? '', onInput: on };
  const op = c.tipo === 'select' ? (typeof c.op === 'function' ? c.op(S, v) : c.op) : null;
  return html`<div class=${`campo ${c.medio ? 'medio' : ''}`}>${et}${c.tipo === 'area' ? html`<textarea rows="4" ...${comun}></textarea>`
    : op ? html`<select id=${id} value=${x ?? ''} onChange=${on}>${op.map(([k, t]) => html`<option value=${k} selected=${String(k) === String(x ?? '')}>${t}</option>`)}</select>`
      : html`<input ...${comun} type=${{ fecha: 'date', hora: 'time' }[c.tipo] || 'text'} inputmode=${c.tipo === 'num' ? 'decimal' : undefined} autocomplete="off" list=${c.lista ? id + 'l' : undefined} />${c.lista && html`<datalist id=${id + 'l'}>${c.lista.map(q => html`<option value=${q} />`)}</datalist>`}`}
    ${c.nota && html`<small>${c.nota}</small>`}</div>`;
}
// campos: [{k, et, tipo, op, opcional, medio, ver(v)}]. guardar(valores) devuelve true si se cierra.
export function Formulario({ campos, valores, guardar, borrar, cerrar, boton = 'Guardar', extra }) {
  const S = useDatos(), [v, setV] = useState(valores), [err, setErr] = useState('');
  const set = (k, x) => { setErr(''); setV(a => ({ ...a, [k]: x, ...(campos.find(c => c.k === k)?.al?.(x, a) || {}) })); };
  const ver = campos.filter(c => !c.ver || c.ver(v));
  const enviar = async () => {
    const r = { ...v };
    for (const c of ver) {
      if (c.tipo === 'num') { r[c.k] = numero(v[c.k]); if (Number.isNaN(r[c.k]) || r[c.k] < 0) return setErr(`Revisa «${c.et}»: tiene que ser un número.`); }
      if (typeof r[c.k] === 'string') r[c.k] = r[c.k].trim();
      if (['fecha', 'hora', 'select'].includes(c.tipo) && r[c.k] === '') r[c.k] = null;
      const falta = r[c.k] == null || r[c.k] === '' || (Array.isArray(r[c.k]) && !r[c.k].length);
      if (falta && !c.opcional) return setErr(`Falta «${c.et}».`);
      if (r[c.k] === '' && c.opcional && c.tipo !== 'area' && !c.vacio) r[c.k] = null;
    }
    const x = await guardar(r);
    if (typeof x === 'string') return setErr(x);
    if (x) cerrar();
  };
  return html`<form class="form" onSubmit=${e => { e.preventDefault(); e.target.querySelector('.guardar').click(); }}>
    ${ver.map(c => html`<${Campo} key=${c.k} c=${c} v=${v} set=${set} S=${S} />`)}
    ${extra?.(v, set)}
    ${err && html`<p class="error" role="alert">${err}</p>`}
    <div class="acciones"><${Boton} tipo="pri" cls="guardar" onClick=${enviar}>${boton}<//>${borrar && html`<${Borrar} onClick=${async () => { if (await borrar()) cerrar(); }} />`}</div>
    <button type="submit" hidden></button></form>`;
}
export function Borrar({ onClick, texto = 'Borrar' }) {
  const [s, set] = useState(false);
  useEffect(() => { if (!s) return; const t = setTimeout(() => set(false), 4000); return () => clearTimeout(t); }, [s]);
  return html`<${Boton} tipo="peligro" onClick=${() => s ? onClick() : set(true)}>${s ? '¿Seguro? Toca otra vez' : texto}<//>`;
}
export const opPersonas = (S, dos = true) => [[1, nombreDe(S, 1)], [2, nombreDe(S, 2)], ...(dos ? [[0, 'Los dos']] : [])];
export const CATEGORIAS = [['fruta', 'Fruta y verdura'], ['carne', 'Carne y pescado'], ['lacteos', 'Lácteos y huevos'], ['congelados', 'Congelados'], ['despensa', 'Despensa'], ['limpieza', 'Limpieza'], ['higiene', 'Higiene'], ['otros', 'Otros']];
export const UNIDADES = [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['l', 'l'], ['ud', 'unidades']];
export const UBICACIONES = [['nevera', 'Nevera'], ['congelador', 'Congelador'], ['despensa', 'Despensa'], ['baño', 'Baño'], ['otro', 'Otro sitio']];
export const ubicacionDe = { fruta: 'nevera', carne: 'nevera', lacteos: 'nevera', congelados: 'congelador', despensa: 'despensa', limpieza: 'otro', higiene: 'baño', otros: 'despensa' };
