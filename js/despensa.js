import { html, useState } from './lib.js';
import * as L from './logica.js';
import { S as estado, useDatos, insertar, actualizar, borrar } from './datos.js';
import { Boton, Seccion, Vacio, Formulario, hoja, CATEGORIAS, UNIDADES, UBICACIONES, ubicacionDe } from './ui.js';
import { conocido } from './compra.js';

const txt = n => n == null ? '' : String(+n).replace('.', ',');
export const hojaProducto = i => hoja(i ? 'Producto' : 'Añadir a la despensa', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ nombre: '', unidad: 'g', categoria: 'despensa', ubicacion: 'despensa', comprado: L.hoy(), caduca: '', preferente: false, ...i, cantidad: txt(i?.cantidad), minimo: txt(i?.minimo), reponer: txt(i?.reponer), avisa: i?.minimo != null }} campos=${[
  { k: 'nombre', et: 'Producto', lista: [...new Set([...estado.habituales, ...estado.recetas.flatMap(r => r.ingredientes)].map(x => x.nombre))], al: (x, a) => { if (a.nombre.length > x.length) return {}; const c = conocido(estado, x); return c ? { categoria: c.categoria, unidad: c.unidad, ubicacion: ubicacionDe[c.categoria] } : {}; } },
  { k: 'cantidad', et: 'Cantidad', tipo: 'num', medio: true }, { k: 'unidad', et: 'Unidad', tipo: 'select', op: [...UNIDADES, ['ración', 'raciones']], medio: true },
  { k: 'categoria', et: 'Categoría', tipo: 'select', op: CATEGORIAS, medio: true, al: x => ({ ubicacion: ubicacionDe[x] }) }, { k: 'ubicacion', et: 'Dónde está', tipo: 'select', op: UBICACIONES, medio: true },
  { k: 'comprado', et: 'Comprado', tipo: 'fecha', opcional: true, medio: true }, { k: 'caduca', et: 'Caduca', tipo: 'fecha', opcional: true, medio: true },
  { k: 'preferente', et: 'Es consumo preferente', tipo: 'si', nota: 'Se sigue contando como disponible después de esa fecha.', ver: v => !!v.caduca },
  { k: 'avisa', et: 'Avisar cuando se esté terminando', tipo: 'si' },
  { k: 'minimo', et: 'Cuando quede', tipo: 'num', medio: true, ver: v => v.avisa }, { k: 'reponer', et: 'Comprar', tipo: 'num', medio: true, ver: v => v.avisa }]}
  guardar=${async v => {
    if (v.avisa && !(v.reponer > 0)) return 'Indica cuánto hay que comprar.';
    const f = { nombre: v.nombre, cantidad: v.cantidad, unidad: v.unidad, categoria: v.categoria, ubicacion: v.ubicacion, comprado: v.comprado || null, caduca: v.caduca || null, preferente: v.preferente, minimo: v.avisa ? v.minimo : null, reponer: v.avisa ? v.reponer : null };
    return !!(i ? await actualizar('inventario', i.id, f) : await insertar('inventario', f));
  }} borrar=${i && (() => borrar('inventario', i.id))} />`);

const PASO = { g: 50, kg: .25, ml: 100, l: .25, ud: 1, 'ración': 1 };
export function Despensa() {
  const S = useDatos(), [u, setU] = useState(''), [q, setQ] = useState(''), H = L.hoy();
  const cad = L.porCaducar(S), its = S.inventario.filter(i => (!u || i.ubicacion === u) && L.clave(i.nombre).includes(L.clave(q)));
  const quita = i => actualizar('inventario', i.id, { cantidad: Math.max(0, Math.round((+i.cantidad - PASO[i.unidad]) * 1000) / 1000) });
  const Fila = i => html`<div class="fila" key=${i.id}><button type="button" class="crece plano" onClick=${() => hojaProducto(i)}><strong>${i.nombre}</strong><small class=${i.caduca && L.diasEntre(H, i.caduca) <= 3 ? 'alerta' : ''}>${[i.caduca && L.caducaTexto(i), +i.cantidad === 0 ? 'agotado' : i.minimo != null && +i.cantidad <= +i.minimo && 'se está terminando', !u && UBICACIONES.find(x => x[0] === i.ubicacion)[1]].filter(Boolean).join(' · ')}</small></button>
    <span class="contador"><button type="button" class="redondo peq" aria-label=${`Menos ${i.nombre}`} disabled=${+i.cantidad === 0} onClick=${() => quita(i)}>−</button><b class="cant">${L.cantidadTexto(i.cantidad, i.unidad)}</b><button type="button" class="redondo peq" aria-label=${`Más ${i.nombre}`} onClick=${() => actualizar('inventario', i.id, { cantidad: +i.cantidad + PASO[i.unidad] })}>+</button></span></div>`;
  return html`<div class="campo"><input type="search" aria-label="Buscar en casa" placeholder="Buscar en casa" value=${q} onInput=${e => setQ(e.target.value)} /></div>
    <div class="opciones filtro" role="group" aria-label="Ubicación">${[['', 'Todo'], ...UBICACIONES].map(([k, t]) => html`<button type="button" aria-pressed=${u === k} onClick=${() => setU(k)}>${t}</button>`)}</div>
    <${Boton} tipo="pri" onClick=${() => hojaProducto()}>Añadir producto<//>
    ${cad.length > 0 && !q && html`<${Seccion} titulo="Consumir primero" accion=${html`<a class="enlace" href="#comidas">Planificar</a>`}><div class="lista">${cad.map(Fila)}</div><//>`}
    ${CATEGORIAS.map(([k, t]) => { const x = its.filter(i => i.categoria === k).sort((a, b) => (a.caduca || '9') < (b.caduca || '9') ? -1 : (a.caduca || '9') > (b.caduca || '9') ? 1 : a.nombre.localeCompare(b.nombre)); return x.length > 0 && html`<${Seccion} key=${k} titulo=${t}><div class="lista">${x.map(Fila)}</div><//>`; })}
    ${!its.length && html`<${Vacio}>${q ? 'No hay nada con ese nombre.' : 'Empieza por lo que tengas en la nevera. Las compras que registréis se añadirán solas.'}<//>`}`;
}
