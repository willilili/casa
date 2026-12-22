import { html, useState, useMemo } from './lib.js';
import * as L from './logica.js';
import { S as estado, useDatos, insertar, actualizar, borrar, operacion, aviso } from './datos.js';
import { Icono, Boton, Seccion, Vacio, Pestanas, Marca, Formulario, hoja, numero, opPersonas, CATEGORIAS, UNIDADES, UBICACIONES, ubicacionDe } from './ui.js';

// Lo que ya se sabe de un producto por su nombre
export function conocido(S, nombre) {
  const k = L.clave(nombre); if (!k) return null;
  for (const x of [...S.habituales, ...S.inventario.filter(i => i.unidad !== 'ración'), ...S.recetas.flatMap(r => r.ingredientes), ...S.lista]) if (L.clave(x.nombre) === k) return { categoria: x.categoria || 'otros', unidad: x.unidad, cantidad: x.cantidad };
  return null;
}
const camposProducto = [{ k: 'nombre', et: 'Producto' }, { k: 'cantidad', et: 'Cantidad', tipo: 'num', medio: true }, { k: 'unidad', et: 'Unidad', tipo: 'select', op: UNIDADES, medio: true }, { k: 'categoria', et: 'Categoría', tipo: 'select', op: CATEGORIAS }];
const hojaItem = i => hoja('Editar producto', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ ...i, cantidad: String(+i.cantidad).replace('.', ','), habitual: estado.habituales.some(h => L.clave(h.nombre) === L.clave(i.nombre)) }} campos=${[...camposProducto, { k: 'habitual', et: 'Lo compramos habitualmente', tipo: 'si' }]}
  guardar=${async v => {
    if (!(v.cantidad > 0)) return 'La cantidad tiene que ser mayor que cero.';
    const f = { nombre: v.nombre, cantidad: v.cantidad, unidad: v.unidad, categoria: v.categoria }, h = estado.habituales.find(x => L.clave(x.nombre) === L.clave(i.nombre));
    if (v.habitual && !h) await insertar('habituales', f); if (!v.habitual && h) await borrar('habituales', h.id);
    return actualizar('lista', i.id, { ...f, fijado: i.fijado || +i.cantidad !== v.cantidad || i.unidad !== v.unidad || i.nombre !== v.nombre });
  }} borrar=${() => i.auto ? actualizar('lista', i.id, { estado: 'descartado' }) : borrar('lista', i.id)} />`);

// ---------- Cambios propuestos desde el menú ----------
const aplicarCambio = {
  anadir: (n, semana) => insertar('lista', { semana, nombre: n.nombre, cantidad: n.cantidad, unidad: n.unidad, categoria: n.categoria, motivo: n.motivo, auto: true }),
  no: (n, semana) => insertar('lista', { semana, nombre: n.nombre, cantidad: n.cantidad, unidad: n.unidad, categoria: n.categoria, motivo: n.motivo, auto: true, estado: 'descartado' }),
  cambiar: n => actualizar('lista', n.item.id, { cantidad: n.cantidad, unidad: n.unidad, motivo: n.motivo }),
  quitar: i => borrar('lista', i.id)
};
const aplicarTodo = async (S, semana) => {
  const c = L.cambiosLista(S, semana);
  if (c.anadir.length && !await insertar('lista', c.anadir.map(n => ({ semana, nombre: n.nombre, cantidad: n.cantidad, unidad: n.unidad, categoria: n.categoria, motivo: n.motivo, auto: true })))) return;
  for (const n of c.cambiar) await aplicarCambio.cambiar(n);
  for (const i of c.quitar) await aplicarCambio.quitar(i);
  aviso('Lista actualizada'); return true;
};
function Cambios({ semana, cerrar }) {
  const S = useDatos(), c = L.cambiosLista(S, semana);
  const fila = (t, sub, si, no) => html`<div class="fila"><span class="crece"><strong>${t}</strong><small>${sub}</small></span><${Boton} tipo="pri peq" onClick=${si}>Sí<//><${Boton} tipo="peq" onClick=${no}>No<//></div>`;
  if (!c.total) return html`<${Vacio}>La lista ya coincide con el menú.<//>`;
  return html`${c.anadir.length > 0 && html`<h3>Añadir</h3><div class="lista">${c.anadir.map(n => fila(`${n.nombre}, ${L.cantidadTexto(n.cantidad, n.unidad)}`, n.motivo, () => aplicarCambio.anadir(n, semana), () => aplicarCambio.no(n, semana)))}</div>`}
    ${c.cambiar.length > 0 && html`<h3>Cambiar cantidad</h3><div class="lista">${c.cambiar.map(n => fila(n.item.nombre, `De ${L.cantidadTexto(n.item.cantidad, n.item.unidad)} a ${L.cantidadTexto(n.cantidad, n.unidad)} · ${n.motivo}`, () => aplicarCambio.cambiar(n), () => actualizar('lista', n.item.id, { fijado: true })))}</div>`}
    ${c.quitar.length > 0 && html`<h3>Quitar, ya no hace falta</h3><div class="lista">${c.quitar.map(i => fila(i.nombre, L.cantidadTexto(i.cantidad, i.unidad), () => aplicarCambio.quitar(i), () => actualizar('lista', i.id, { fijado: true })))}</div>`}
    <div class="acciones pega"><${Boton} tipo="pri" onClick=${async () => { if (await aplicarTodo(S, semana)) cerrar(); }}>Aceptar todos<//></div>`;
}

// ---------- Compra sin menú ----------
function SinMenu({ semana, cerrar }) {
  const S = useDatos(), [vuelta, setV] = useState(0), [parte, setQ] = useState(.8), [platos, setP] = useState(() => L.platosSemana(S, semana, 0, .8)), [tengo, setT] = useState([]);
  const r = L.racionesEnCasa(S, semana), falta = L.faltaPara(S, semana, platos), total = platos.reduce((t, p) => t + p.n, 0), compra = falta.filter(x => !tengo.includes(x.k)), enCasa = falta.filter(x => tengo.includes(x.k));
  const cambia = (id, d) => setP(platos.map(p => p.id === id ? { ...p, n: Math.max(0, Math.min(30, p.n + d)) } : p).filter(p => p.n));
  const rehacer = (v, q) => { setV(v); setQ(q); setP(L.platosSemana(S, semana, v, q)); };
  const guardar = async () => {
    const nuevos = compra.filter(x => !x.item);
    if (nuevos.length && !await insertar('lista', nuevos.map(x => ({ semana, nombre: x.nombre, cantidad: x.cantidad, unidad: x.unidad, categoria: x.categoria, motivo: x.motivo })))) return;
    for (const x of compra.filter(x => x.item)) if (!await actualizar('lista', x.item.id, { cantidad: x.cantidad, unidad: x.unidad, fijado: true, motivo: [x.item.motivo, x.motivo].filter(Boolean).join(', ') })) return;
    if (enCasa.length && !await insertar('inventario', enCasa.map(x => ({ nombre: x.nombre, ...x.faltan, categoria: x.categoria, ubicacion: ubicacionDe[x.categoria] })))) return;
    aviso(compra.length ? 'Añadido a la lista' : 'Despensa actualizada'); cerrar();
  };
  return html`<div class="form"><p><strong>${r.total ? `Haríais ${L.cantidadTexto(r.total, 'ración')} en casa` : 'No hay comidas en casa por cubrir'}</strong> entre comidas y cenas: ${L.nombreDe(S, 1)} ${r[1]}, ${L.nombreDe(S, 2)} ${r[2]}.${r.guardadas ? ` Ya he restado ${L.cantidadTexto(r.guardadas, 'ración')} de sobras.` : ''}</p>
    <${Pestanas} et="Cuánto comprar" op=${[[.8, 'Con margen'], [1, 'Para todas']]} v=${parte} set=${q => rehacer(vuelta, q)} />
    <p class="nota">${parte < 1 ? 'Compra algo menos, por si algún día coméis fuera o improvisáis.' : 'Compra para todas las comidas en casa.'}</p>
    <h3>Platos para elegir sobre la marcha, ${total} de ${r.total}</h3>
    ${platos.length ? html`<div class="lista">${platos.map(p => { const x = S.recetas.find(q => q.id === p.id); return x && html`<div class="fila" key=${p.id}><span class="crece"><strong>${x.nombre}</strong><small>${x.minutos} min</small></span><span class="contador"><button type="button" class="redondo peq" aria-label=${`Menos raciones de ${x.nombre}`} onClick=${() => cambia(p.id, -1)}>−</button><b>${p.n}</b><button type="button" class="redondo peq" aria-label=${`Más raciones de ${x.nombre}`} onClick=${() => cambia(p.id, 1)}>+</button></span></div>`; })}</div>` : html`<${Vacio}>Ningún plato elegido.<//>`}
    ${total > r.total && html`<p class="error">Son ${L.cantidadTexto(total - r.total, 'ración')} de más: puede que sobre comida.</p>`}
    <div class="dos"><select aria-label="Añadir un plato" onChange=${e => { const id = e.target.value; e.target.value = ''; if (id) setP([...platos, { id, n: 2 }]); }}><option value="" selected>Añadir plato</option>${S.recetas.filter(q => q.ingredientes.length && q.momentos.some(m => m !== 'desayuno' && m !== 'merienda') && !platos.some(p => p.id === q.id)).sort((a, b) => a.nombre.localeCompare(b.nombre)).map(q => html`<option value=${q.id}>${q.nombre}</option>`)}</select><${Boton} onClick=${() => rehacer(vuelta + 1, parte)} disabled=${!r.total}>Otra propuesta<//></div>
    ${falta.length > 0 && html`<h3>Falta comprar</h3><p class="nota">Marca lo que ya tengáis: no se comprará y quedará apuntado en la despensa.</p><div class="lista">${falta.map(x => { const si = tengo.includes(x.k); return html`<div class=${`fila ${si ? 'hecha' : ''}`} key=${x.k}><${Marca} hecho=${si} et=${`Ya tenemos: ${x.nombre}`} onClick=${() => setT(si ? tengo.filter(k => k !== x.k) : [...tengo, x.k])} /><span class="crece"><strong>${x.nombre}</strong><small>${x.item ? 'Ya está en la lista, sube la cantidad · ' : ''}${x.motivo}</small></span><span class="cant">${L.cantidadTexto(x.cantidad, x.unidad)}</span></div>`; })}</div>`}
    ${platos.length > 0 && !falta.length && html`<p class="nota">Con lo que hay en la despensa y en la lista tenéis para todo.</p>`}
    ${compra.some(x => x.categoria === 'carne') && html`<p class="nota">Congelad el mismo día la carne que no vayáis a usar en uno o dos días.</p>`}
    ${falta.length > 0 && html`<div class="acciones pega"><${Boton} tipo="pri" onClick=${guardar}>${compra.length ? `Añadir ${compra.length} a la lista` : 'Guardar en la despensa'}<//></div>`}</div>`;
}

// ---------- Registrar compra ----------
function Registrar({ items, cerrar }) {
  const S = useDatos(), [f, setF] = useState(items.map(i => ({ id: i.id, nombre: i.nombre, cantidad: String(+i.cantidad).replace('.', ','), unidad: i.unidad, ubicacion: ubicacionDe[i.categoria], caduca: '' })));
  const cambia = (i, c) => setF(f.map((x, j) => i === j ? { ...x, ...c } : x));
  return html`<${Formulario} cerrar=${cerrar} boton="Guardar compra" valores=${{ persona: S.yo, fecha: L.hoy(), importe: '', tienda: '', compartido: true }} campos=${[
    { k: 'importe', et: 'Total del tique (€)', tipo: 'num', medio: true, opcional: true }, { k: 'fecha', et: 'Día', tipo: 'fecha', medio: true }, { k: 'tienda', et: 'Tienda', opcional: true, lista: [...new Set(S.compras.map(c => c.tienda).filter(Boolean))] },
    { k: 'persona', et: 'Quién ha comprado y pagado', tipo: 'opciones', persona: true, op: S => opPersonas(S, false) }, { k: 'compartido', et: 'Gasto compartido al 50 %', tipo: 'si' }]}
    extra=${() => html`<fieldset class="campo"><legend>Pasa a la despensa</legend>${f.map((x, i) => html`<div class="ingrediente"><strong class="ancho">${x.nombre}</strong><input aria-label=${`Cantidad de ${x.nombre}`} inputmode="decimal" value=${x.cantidad} onInput=${e => cambia(i, { cantidad: e.target.value })} /><select aria-label="Unidad" value=${x.unidad} onChange=${e => cambia(i, { unidad: e.target.value })}>${UNIDADES.map(([k, t]) => html`<option value=${k} selected=${k === x.unidad}>${t}</option>`)}</select><select aria-label="Dónde se guarda" value=${x.ubicacion} onChange=${e => cambia(i, { ubicacion: e.target.value })}>${UBICACIONES.map(([k, t]) => html`<option value=${k} selected=${k === x.ubicacion}>${t}</option>`)}</select><label class="ancho caduca">Caduca (opcional)<input type="date" value=${x.caduca} onInput=${e => cambia(i, { caduca: e.target.value })} /></label></div>`)}</fieldset>`}
    guardar=${async v => {
      const its = f.map(x => ({ ...x, cantidad: numero(x.cantidad), caduca: x.caduca || null })), mal = its.find(x => !(x.cantidad > 0)); if (mal) return `Revisa la cantidad de «${mal.nombre}».`;
      const r = await operacion('registrar_compra', { p_items: its.map(({ nombre, ...x }) => x), p_persona: v.persona, p_fecha: v.fecha, p_tienda: v.tienda || '', p_importe: v.importe || 0, p_compartido: v.compartido }, ['lista', 'compras', 'inventario', 'gastos']);
      if (r.ok) aviso('Compra guardada y despensa actualizada'); return r.ok;
    }} />`;
}

function Anadir({ S, semana }) {
  const [n, setN] = useState('');
  const nombres = [...new Set([...S.habituales, ...S.inventario.filter(i => i.unidad !== 'ración'), ...S.recetas.flatMap(r => r.ingredientes)].map(x => x.nombre))].sort();
  const poner = async () => {
    const m = n.trim().match(/^(?:(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ud|uds)?\s+(?:de\s+)?)?(.+)$/i); if (!m) return;
    const c = conocido(S, m[3]), u = m[2] ? m[2].toLowerCase().replace('uds', 'ud') : m[1] ? 'ud' : c?.unidad || 'ud', nombre = m[3][0].toUpperCase() + m[3].slice(1);
    if (L.deSemana(S, semana).some(i => i.estado !== 'descartado' && L.clave(i.nombre) === L.clave(nombre))) return aviso(`${nombre} ya está en la lista.`, true);
    if (await insertar('lista', { semana, nombre, cantidad: m[1] ? numero(m[1]) : c?.cantidad || 1, unidad: u === 'ración' ? 'ud' : u, categoria: c?.categoria || 'otros' })) setN('');
  };
  return html`<form class="anadir" onSubmit=${e => { e.preventDefault(); poner(); }}><input aria-label="Añadir producto" placeholder="Añadir: 2 kg patatas" list="productos" value=${n} onInput=${e => setN(e.target.value)} autocomplete="off" enterkeyhint="done" /><datalist id="productos">${nombres.map(x => html`<option value=${x} />`)}</datalist><button class="redondo pri" aria-label="Añadir"><${Icono} n="mas" /></button></form>`;
}
export function Compra({ par }) {
  const S = useDatos(), a = L.lunesDe(L.hoy()), [semana, setSem] = useState(par.lunes && par.lunes > a ? L.sumar(a, 7) : a), [v, setV] = useState('lista');
  const items = L.deSemana(S, semana), act = items.filter(i => i.estado !== 'descartado'), comprados = act.filter(i => i.estado === 'comprado'), desc = items.filter(i => i.estado === 'descartado');
  const c = useMemo(() => L.cambiosLista(S, semana), [S, semana]);
  const viejos = [...new Set(S.lista.filter(i => i.semana < a && i.estado === 'pendiente' && !i.compra_id && !i.auto))];
  const meter = async its => { const nuevos = its.filter(i => !act.some(x => L.clave(x.nombre) === L.clave(i.nombre))); if (!nuevos.length) return aviso('Ya estaba todo en la lista.'); if (await insertar('lista', nuevos.map(i => ({ semana, nombre: i.nombre, cantidad: i.cantidad, unidad: i.unidad, categoria: i.categoria })))) aviso(`${nuevos.length} añadidos a la lista`); };
  return html`<${Pestanas} et="Vista" op=${[['lista', 'Lista'], ['habituales', 'Habituales'], ['anteriores', 'Anteriores']]} v=${v} set=${setV} />
    <${Pestanas} et="Semana" op=${[[a, 'Esta semana'], [L.sumar(a, 7), 'La que viene']]} v=${semana} set=${setSem} />
    ${v === 'lista' && html`<${Anadir} S=${S} semana=${semana} />
      ${viejos.length > 0 && html`<div class="franja"><span class="crece">Quedaron ${viejos.length} sin comprar de otra semana.</span><button type="button" class="enlace" onClick=${async () => { for (const i of viejos) await actualizar('lista', i.id, { semana }); }}>Traer aquí</button></div>`}
      ${c.total > 0 && html`<div class="franja destaca"><span class="crece"><strong>${c.total} ${c.total === 1 ? 'cambio' : 'cambios'} según el menú y la despensa</strong></span><button type="button" class="enlace" onClick=${() => hoja('Cambios en la lista', x => html`<${Cambios} semana=${semana} cerrar=${x} />`)}>Revisar</button></div>`}
      <${Boton} onClick=${() => hoja('Preparar la compra', x => html`<${SinMenu} semana=${semana} cerrar=${x} />`)}>Preparar la compra<//>
      ${!act.length && html`<${Vacio}>La lista está vacía. Toca «Preparar la compra» o apunta algo arriba.<//>`}
      ${CATEGORIAS.map(([k, t]) => { const is = act.filter(i => i.categoria === k).sort((x, y) => (x.estado === 'comprado') - (y.estado === 'comprado') || x.nombre.localeCompare(y.nombre)); return is.length > 0 && html`<${Seccion} key=${k} titulo=${t}><div class="lista">${is.map(i => html`<div class=${`fila ${i.estado === 'comprado' ? 'hecha' : ''}`} key=${i.id}><${Marca} hecho=${i.estado === 'comprado'} et=${`Comprado: ${i.nombre}`} onClick=${() => actualizar('lista', i.id, { estado: i.estado === 'comprado' ? 'pendiente' : 'comprado' })} /><button type="button" class="crece plano" onClick=${() => hojaItem(i)}><strong>${i.nombre}</strong>${i.motivo && html`<small>${i.motivo}</small>`}</button><span class="cant">${L.cantidadTexto(i.cantidad, i.unidad)}</span></div>`)}</div><//>`; })}
      ${desc.length > 0 && html`<details class="mas"><summary>${desc.length} descartados</summary><div class="lista">${desc.map(i => html`<div class="fila"><span class="crece">${i.nombre}, ${L.cantidadTexto(i.cantidad, i.unidad)}</span><button type="button" class="enlace" onClick=${() => actualizar('lista', i.id, { estado: 'pendiente' })}>Recuperar</button></div>`)}</div></details>`}
      ${comprados.length > 0 && html`<div class="acciones pega"><${Boton} tipo="pri" onClick=${() => hoja('Registrar compra', x => html`<${Registrar} items=${comprados} cerrar=${x} />`)}>Registrar compra (${comprados.length})<//></div>`}`}
    ${v === 'habituales' && html`<p class="nota">Toca + para pasar un producto a la lista.</p><div class="lista">${[...S.habituales].sort((x, y) => x.nombre.localeCompare(y.nombre)).map(h => html`<div class="fila" key=${h.id}><button type="button" class="crece plano" onClick=${() => hojaHabitual(h)}><strong>${h.nombre}</strong><small>${L.cantidadTexto(h.cantidad, h.unidad)}</small></button><button type="button" class="redondo peq" aria-label=${`Añadir ${h.nombre}`} onClick=${() => meter([h])}><${Icono} n="mas" t="20" /></button></div>`)}</div>
      ${!S.habituales.length && html`<${Vacio}>Guarda aquí lo que compráis siempre.<//>`}<div class="dos"><${Boton} tipo="pri" onClick=${() => hojaHabitual()}>Nuevo habitual<//>${S.habituales.length > 0 && html`<${Boton} onClick=${() => meter(S.habituales)}>Añadir todos<//>`}</div>`}
    ${v === 'anteriores' && html`<div class="lista">${[...S.compras].sort((x, y) => x.fecha < y.fecha ? 1 : -1).slice(0, 60).map(q => { const is = S.lista.filter(i => i.compra_id === q.id); return html`<div class="fila" key=${q.id}><span class=${`barra p${q.persona}`}></span><span class="crece"><strong>${q.tienda || 'Compra'} · ${L.euros(q.importe)}</strong><small>${L.fechaCorta(q.fecha)} · ${L.nombreDe(S, q.persona)} · ${is.map(i => i.nombre).join(', ')}</small></span><${Boton} tipo="peq" onClick=${() => meter(is)}>Reutilizar<//></div>`; })}</div>${!S.compras.length && html`<${Vacio}>Aquí se guardan las compras que registréis.<//>`}`}`;
}
const hojaHabitual = h => hoja(h ? 'Producto habitual' : 'Nuevo habitual', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ nombre: '', unidad: 'ud', categoria: 'despensa', ...h, cantidad: h ? String(+h.cantidad).replace('.', ',') : '1' }} campos=${camposProducto}
  guardar=${async v => { if (!(v.cantidad > 0)) return 'La cantidad tiene que ser mayor que cero.'; const f = { nombre: v.nombre, cantidad: v.cantidad, unidad: v.unidad, categoria: v.categoria }; return !!(h ? await actualizar('habituales', h.id, f) : await insertar('habituales', f)); }} borrar=${h && (() => borrar('habituales', h.id))} />`);
