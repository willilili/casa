import { html, useState } from './lib.js';
import * as L from './logica.js';
import { S as estado, useDatos, insertar, actualizar, borrar, operacion, aviso } from './datos.js';
import { Icono, Boton, Seccion, Vacio, Pestanas, NavSemana, Formulario, Borrar, hoja, numero, opPersonas, CATEGORIAS, UNIDADES } from './ui.js';

const NOMBRE = { desayuno: 'Desayuno', comida: 'Comida', merienda: 'Merienda', cena: 'Cena' };
const DONDE = { casa: 'en casa', taper: 'táper', fuera: 'fuera' };
const cambiarPresencia = (S, f, m, p) => {
  const x = S.presencias.find(q => q.fecha === f && q.momento === m && q.persona === p);
  const sig = { casa: 'taper', taper: 'fuera', fuera: 'casa' }[L.presencia(S, f, m, p).donde];
  return x ? actualizar('presencias', x.id, { donde: sig }) : insertar('presencias', { fecha: f, momento: m, persona: p, donde: sig });
};
export const Quien = ({ S, f, m }) => html`<span class="quien">${[1, 2].map(p => { const x = L.presencia(S, f, m, p); return html`<button type="button" class=${`chip p${p} ${x.donde} ${x.auto ? 'auto' : ''}`} aria-label=${`${L.nombreDe(S, p)}: ${DONDE[x.donde]}${x.auto ? ', según su horario' : ''}. Toca para cambiar`} onClick=${() => cambiarPresencia(S, f, m, p)}>${L.nombreDe(S, p).slice(0, 10)}<small>${DONDE[x.donde]}</small></button>`; })}</span>`;

// ---------- Recetas ----------
function EditorReceta({ r, cerrar }) {
  const inicial = r?.ingredientes?.length ? r.ingredientes : [{ nombre: '', cantidad: '', unidad: 'g', categoria: 'despensa' }];
  const [ing, setI] = useState(inicial.map(g => ({ ...g, cantidad: String(g.cantidad).replace('.', ',') })));
  const cambia = (i, c) => setI(ing.map((g, j) => i === j ? { ...g, ...c } : g));
  const conoce = n => { const k = L.clave(n); if (!k) return {}; for (const q of estado.recetas) for (const g of q.ingredientes) if (L.clave(g.nombre) === k) return { unidad: g.unidad, categoria: g.categoria || 'otros' }; const v = estado.inventario.find(q => L.clave(q.nombre) === k); return v && v.unidad !== 'ración' ? { unidad: v.unidad, categoria: v.categoria } : {}; };
  return html`<${Formulario} cerrar=${cerrar} valores=${{ nombre: '', raciones: 2, minutos: 25, momentos: ['comida', 'cena'], conserva_dias: 2, pasos: '', habitual: false, ...r }} campos=${[
    { k: 'nombre', et: 'Nombre' }, { k: 'raciones', et: 'Raciones', tipo: 'num', medio: true }, { k: 'minutos', et: 'Minutos', tipo: 'num', medio: true },
    { k: 'momentos', et: 'Va bien para', tipo: 'opciones', varios: true, op: L.MOMENTOS.map(m => [m, NOMBRE[m]]) },
    { k: 'conserva_dias', et: 'Días que aguantan las sobras', tipo: 'num', nota: '0 si no se puede guardar.' },
    { k: 'habitual', et: 'Receta habitual', tipo: 'si', nota: 'Se propone más a menudo.' }, { k: 'pasos', et: 'Preparación', tipo: 'area', opcional: true }]}
    extra=${() => html`<fieldset class="campo"><legend>Ingredientes para esas raciones</legend>${ing.map((g, i) => html`<div class="ingrediente"><input aria-label="Ingrediente" placeholder="Ingrediente" value=${g.nombre} onInput=${e => cambia(i, { nombre: e.target.value })} onBlur=${e => cambia(i, conoce(e.target.value))} /><button type="button" class="redondo peq" aria-label="Quitar ingrediente" onClick=${() => setI(ing.filter((_, j) => j !== i))}><${Icono} n="cerrar" t="18" /></button>
      <input aria-label="Cantidad" inputmode="decimal" placeholder="Cant." value=${g.cantidad} onInput=${e => cambia(i, { cantidad: e.target.value })} /><select aria-label="Unidad" value=${g.unidad} onChange=${e => cambia(i, { unidad: e.target.value })}>${UNIDADES.map(([k, t]) => html`<option value=${k} selected=${k === g.unidad}>${t}</option>`)}</select><select aria-label="Categoría" value=${g.categoria} onChange=${e => cambia(i, { categoria: e.target.value })}>${CATEGORIAS.map(([k, t]) => html`<option value=${k} selected=${k === g.categoria}>${t}</option>`)}</select></div>`)}
      <button type="button" class="enlace" onClick=${() => setI([...ing, { nombre: '', cantidad: '', unidad: 'g', categoria: 'despensa' }])}>Añadir ingrediente</button></fieldset>`}
    guardar=${async v => {
      const lista = ing.filter(g => g.nombre.trim()).map(g => ({ nombre: g.nombre.trim(), cantidad: numero(g.cantidad), unidad: g.unidad, categoria: g.categoria }));
      const mal = lista.find(g => !(g.cantidad > 0)); if (mal) return `Falta la cantidad de «${mal.nombre}».`;
      if (v.raciones < 1 || v.raciones > 30) return 'Las raciones tienen que estar entre 1 y 30.';
      const f = { nombre: v.nombre, raciones: Math.round(v.raciones), minutos: Math.round(v.minutos), momentos: v.momentos, conserva_dias: Math.round(v.conserva_dias), pasos: v.pasos || '', habitual: v.habitual, ingredientes: lista };
      return !!(r?.id ? await actualizar('recetas', r.id, f) : await insertar('recetas', f));
    }} borrar=${r?.id && (() => borrar('recetas', r.id))} />`;
}
const hojaReceta = r => hoja(r ? 'Editar receta' : 'Nueva receta', cerrar => html`<${EditorReceta} r=${r} cerrar=${cerrar} />`);

// ---------- Añadir y ver una comida ----------
const fuentesSobras = (S, f, m) => S.comidas.filter(c => { const r = S.recetas.find(q => q.id === c.receta_id), d = L.diasEntre(c.fecha, f); return r && !c.sobras_de && r.conserva_dias > 0 && d >= 0 && d <= r.conserva_dias && (d > 0 || L.MOMENTOS.indexOf(c.momento) < L.MOMENTOS.indexOf(m)) && (c.hecha ? S.inventario.some(i => i.origen_comida === c.id && +i.cantidad > 0) : c.fecha >= L.hoy()); });
function Elegir({ f, m, cerrar }) {
  const S = useDatos(), [q, setQ] = useState(''), [quien, setP] = useState(() => { const x = [1, 2].filter(p => L.presencia(S, f, m, p).donde !== 'fuera'); return x.length ? x : [1, 2]; });
  const poner = async fila => { if (!quien.length) return aviso('Elige quién lo come.', true); if (await insertar('comidas', { fecha: f, momento: m, personas: quien, ...fila })) cerrar(); };
  const rs = S.recetas.filter(r => !q || L.clave(r.nombre).includes(L.clave(q)) || r.ingredientes.some(g => L.clave(g.nombre).includes(L.clave(q)))).sort((a, b) => (b.momentos.includes(m) - a.momentos.includes(m)) || (b.habitual - a.habitual) || a.nombre.localeCompare(b.nombre));
  const so = fuentesSobras(S, f, m);
  return html`<div class="form"><fieldset class="campo"><legend>Quién lo come</legend><div class="opciones">${opPersonas(S, false).map(([p, n]) => html`<button type="button" class=${'p' + p} aria-pressed=${quien.includes(p)} onClick=${() => setP(quien.includes(p) ? quien.filter(x => x !== p) : [...quien, p].sort())}>${n}</button>`)}</div></fieldset>
    ${so.length > 0 && html`<h3>Aprovechar sobras</h3><div class="lista">${so.map(c => html`<button type="button" class="fila" onClick=${() => poner({ titulo: c.titulo, receta_id: c.receta_id, sobras_de: c.id })}><span class="crece"><strong>${c.titulo}</strong><small>De la ${c.momento} del ${L.nombreDia(c.fecha)}</small></span><${Icono} n="mas" t="20" /></button>`)}</div>`}
    <div class="campo"><label for="busca">Receta o plato</label><input id="busca" type="search" placeholder="Busca por plato o ingrediente" value=${q} onInput=${e => setQ(e.target.value)} /></div>
    ${q.trim() && html`<${Boton} onClick=${() => poner({ titulo: q.trim() })}>Poner «${q.trim()}» sin receta<//>`}
    <div class="lista">${rs.map(r => html`<button type="button" class="fila" key=${r.id} onClick=${() => poner({ titulo: r.nombre, receta_id: r.id })}><span class="crece"><strong>${r.nombre}</strong><small>${r.minutos} min${r.conserva_dias ? ` · aguanta ${r.conserva_dias} días` : ''}</small></span><${Icono} n="mas" t="20" /></button>`)}</div></div>`;
}
const hojaElegir = (f, m) => hoja(`${NOMBRE[m]} del ${L.nombreDia(f)}`, cerrar => html`<${Elegir} f=${f} m=${m} cerrar=${cerrar} />`);

function Detalle({ id, cerrar }) {
  const S = useDatos(), c = S.comidas.find(x => x.id === id); if (!c) return html`<${Vacio}>Esta comida ya no está en el menú.<//>`;
  const r = S.recetas.find(x => x.id === c.receta_id), n = L.raciones(S, c), com = L.comensales(S, c), g = L.consumos(S, c), o = c.sobras_de && S.comidas.find(x => x.id === c.sobras_de);
  const hecha = async () => {
    const sobras = !c.sobras_de && r && g.sobran > 0 ? { nombre: `Sobras: ${c.titulo}`, raciones: g.sobran, fecha: L.hoy(), caduca: L.sumar(L.hoy(), Math.max(1, r.conserva_dias)) } : null;
    const x = await operacion('preparar_comida', { p_comida: c.id, p_consumos: g.usa.map(u => ({ id: u.id, cantidad: u.cantidad })), p_sobras: sobras }, ['comidas', 'inventario']);
    if (x.ok) { aviso(sobras ? 'Hecha. Sobras guardadas en la nevera' : 'Hecha. Despensa actualizada'); cerrar(); }
  };
  return html`<div class="form"><p class="nota">${NOMBRE[c.momento]} del ${L.fechaLarga(c.fecha)}${o ? ` · sobras de la ${o.momento} del ${L.nombreDia(o.fecha)}` : r ? ` · ${r.minutos} min` : ''}</p>
    <fieldset class="campo"><legend>Quién lo come</legend><div class="opciones">${opPersonas(S, false).map(([p, t]) => html`<button type="button" disabled=${c.hecha} class=${'p' + p} aria-pressed=${c.personas.includes(p)} onClick=${() => { const x = c.personas.includes(p) ? c.personas.filter(q => q !== p) : [...c.personas, p].sort(); x.length ? actualizar('comidas', c.id, { personas: x }) : aviso('Tiene que comerlo alguien.', true); }}>${t}</button>`)}</div>${com.length < c.personas.length && html`<small>${c.personas.filter(p => !com.includes(p)).map(p => L.nombreDe(S, p)).join(' y ')} come fuera, así que no cuenta para las cantidades.</small>`}</fieldset>
    ${!c.sobras_de && !c.hecha && html`<div class="fila-entre"><span>Raciones de más, para guardar</span><span class="contador"><button type="button" class="redondo peq" aria-label="Menos" disabled=${!c.raciones_extra} onClick=${() => actualizar('comidas', c.id, { raciones_extra: c.raciones_extra - 1 })}>−</button><b>${c.raciones_extra}</b><button type="button" class="redondo peq" aria-label="Más" disabled=${c.raciones_extra >= 20} onClick=${() => actualizar('comidas', c.id, { raciones_extra: c.raciones_extra + 1 })}>+</button></span></div>`}
    ${r && !c.sobras_de && html`<h3>Para ${n} ${n === 1 ? 'ración' : 'raciones'}</h3><ul class="simple">${r.ingredientes.map(i => { const f = g.falta.find(x => x.nombre === i.nombre); return html`<li><span class="crece">${i.nombre}</span><span>${L.cantidadTexto(i.cantidad * n / r.raciones, i.unidad)}${!c.hecha && f ? html` <small class="alerta">faltan ${L.cantidadTexto(f.cantidad, f.unidad)}</small>` : ''}</span></li>`; })}</ul>${r.pasos && html`<p class="nota">${r.pasos}</p>`}`}
    ${!c.hecha && g.usa.length > 0 && html`<p class="nota">Al marcarla como hecha se descuenta: ${g.usa.map(u => `${L.cantidadTexto(u.cantidad, u.unidad)} de ${u.nombre.toLowerCase()}`).join(', ')}.${g.sobran > 0 ? ` Se guardan ${L.cantidadTexto(g.sobran, 'ración')} en la nevera.` : ''}</p>`}
    <div class="acciones">${c.hecha ? html`<p class="nota">Ya está hecha.</p>` : html`<${Boton} tipo="pri" onClick=${hecha}>Marcar como hecha<//>`}<${Borrar} texto="Quitar del menú" onClick=${async () => { if (await borrar('comidas', c.id)) cerrar(); }} /></div></div>`;
}
export const hojaComida = c => hoja(c.titulo, cerrar => html`<${Detalle} id=${c.id} cerrar=${cerrar} />`);

// ---------- ¿Qué hacemos hoy? ----------
function QueHacemos({ cerrar }) {
  const S = useDatos(), H = L.hoy(), [m, setM] = useState(L.ahoraMin() <= 960 ? 'comida' : 'cena');
  const ya = S.comidas.filter(c => c.fecha === H && c.momento === m), puestos = ya.flatMap(c => c.personas);
  const casa = [1, 2].filter(p => L.presencia(S, H, m, p).donde !== 'fuera'), quien = casa.filter(p => !puestos.includes(p)), ideas = quien.length ? L.ideasPara(S, H, m, quien) : [];
  const elegir = async o => { const x = await insertar('comidas', { fecha: H, momento: m, personas: quien, ...o.fila }); if (x?.[0]) { cerrar(); hojaComida(x[0]); } };
  return html`<div class="form"><${Pestanas} et="Momento" op=${[['comida', 'Comida'], ['cena', 'Cena']]} v=${m} set=${setM} />
    <div class="fila-entre"><span>Quién come en casa</span><${Quien} S=${S} f=${H} m=${m} /></div>
    ${!casa.length ? html`<${Vacio}>Según vuestros horarios hoy no hay nadie en casa. Si no es así, toca el nombre.<//>`
      : !quien.length ? html`<${Vacio}>Ya habéis elegido: ${ya.map(c => c.titulo).join(', ')}.<//>`
        : ideas.length ? html`<p class="nota">Para ${quien.length === 2 ? 'los dos' : L.nombreDe(S, quien[0])}, con lo que hay en la despensa.</p>${ideas.map(o => html`<div class="propuesta suelta" key=${o.fila.sobras_de || o.fila.receta_id}><strong>${o.sobras ? 'Sobras: ' : ''}${o.fila.titulo}</strong><small>${o.minutos ? `${o.minutos} min · ` : ''}${o.motivo}</small><${Boton} tipo=${o.falta.length ? '' : 'pri'} onClick=${() => elegir(o)}>Hacemos esto<//></div>`)}`
          : html`<${Vacio}>No hay nada en la despensa para vuestras recetas. Al registrar la compra se llena sola.<//>`}
    ${quien.length > 0 && html`<button type="button" class="enlace" onClick=${() => { cerrar(); hojaElegir(H, m); }}>Elegir otro plato</button>`}</div>`;
}
export const hojaHoy = () => hoja('¿Qué hacemos hoy?', cerrar => html`<${QueHacemos} cerrar=${cerrar} />`);

// ---------- Propuesta de menú ----------
function ProponerMenu({ lunes, cerrar }) {
  const S = useDatos(), [todo, setT] = useState(false), [ps, setP] = useState(() => L.proponerMenu(S, lunes));
  const quitar = ids => setP(x => x.filter(o => !ids.includes(o.clave)));
  const aceptar = async o => {
    const orig = o.fila.sobras_de && ps.find(q => q.clave === o.fila.sobras_de);
    if (orig && !await insertar('comidas', orig.fila)) return;
    if (await insertar('comidas', o.fila)) quitar([o.clave, orig?.clave]);
  };
  const cambiar = (o, id) => { const r = S.recetas.find(x => x.id === id); setP(ps.filter(q => q.fila.sobras_de !== o.clave).map(q => q.clave === o.clave ? { ...q, sobras: false, motivo: 'Elegida por ti.', fila: { ...q.fila, receta_id: r.id, titulo: r.nombre, sobras_de: null } } : q)); };
  const rehacer = t => { setT(t); setP(L.proponerMenu(S, lunes, t ? L.MOMENTOS : undefined)); };
  return html`<div class="form"><label class="campo-si"><span>Incluir desayunos</span><input type="checkbox" role="switch" checked=${todo} onChange=${e => rehacer(e.target.checked)} /></label>
    ${!ps.length ? html`<${Vacio}>No quedan huecos que rellenar. Si falta algo, revisa quién come en casa.<//>` : html`<p class="nota">Solo aparecen las comidas en casa o de táper que faltan. Nada se guarda sin que lo aceptes.</p>
    ${ps.map(o => html`<div class="propuesta suelta" key=${o.clave}><small>${NOMBRE[o.fila.momento]} · ${L.fechaLarga(o.fila.fecha)} · ${o.fila.personas.length === 2 ? 'los dos' : L.nombreDe(S, o.fila.personas[0])}</small><strong>${o.sobras ? 'Sobras: ' : ''}${o.fila.titulo}</strong><small>${o.motivo}</small>
      <div class="tres"><${Boton} tipo="pri" onClick=${() => aceptar(o)}>${o.fila.sobras_de && ps.some(q => q.clave === o.fila.sobras_de) ? 'Aceptar las dos' : 'Aceptar'}<//><select aria-label="Cambiar receta" onChange=${e => e.target.value && cambiar(o, e.target.value)}><option value="" selected>Cambiar</option>${S.recetas.filter(r => r.momentos.includes(o.fila.momento)).map(r => html`<option value=${r.id}>${r.nombre}</option>`)}</select><${Boton} onClick=${() => quitar([o.clave, ...ps.filter(q => q.fila.sobras_de === o.clave).map(q => q.clave)])}>No<//></div></div>`)}
    <div class="acciones pega"><${Boton} tipo="pri" onClick=${async () => { const a = ps.filter(o => !o.fila.sobras_de), b = ps.filter(o => o.fila.sobras_de); if ((!a.length || await insertar('comidas', a.map(o => o.fila))) && (!b.length || await insertar('comidas', b.map(o => o.fila)))) { aviso('Menú guardado'); cerrar(); } }}>Aceptar las ${ps.length}<//></div>`}</div>`;
}

export function Comidas({ par }) {
  const S = useDatos(), [v, setV] = useState('menu'), [lunes, setL] = useState(par.lunes || L.lunesDe(L.hoy())), [q, setQ] = useState(''), [verPas, setVP] = useState(false);
  const dias = L.semanaDe(lunes), H = L.hoy();
  return html`<${Pestanas} et="Vista" op=${[['menu', 'Menú semanal'], ['recetas', 'Recetas']]} v=${v} set=${setV} />
    ${v === 'menu' ? html`<${NavSemana} lunes=${lunes} set=${setL} />
      ${dias[6] >= H && html`<div class="dos"><${Boton} tipo="pri" onClick=${() => hoja('Propuesta de menú', c => html`<${ProponerMenu} lunes=${lunes} cerrar=${c} />`)}>Proponer menú<//><a class="btn" href=${`#compra/${lunes}`}>Ver la compra</a></div>`}
      <p class="nota">Toca un nombre para cambiar entre casa, táper y fuera. Sin borde: se deduce del horario. Con borde: lo habéis elegido.</p>
      ${!verPas && dias[0] < H && dias[6] >= H && html`<button type="button" class="enlace" onClick=${() => setVP(true)}>Ver los días anteriores</button>`}
      ${(verPas || dias[6] < H ? dias : dias.filter(f => f >= H)).map(f => html`<section class=${`dia-menu ${f === H ? 'hoy' : ''} ${f < H ? 'pasado' : ''}`} key=${f}><h2>${L.fechaLarga(f)}</h2>${L.MOMENTOS.map(m => { const cs = S.comidas.filter(c => c.fecha === f && c.momento === m); return html`<div class="momento"><div class="fila-entre"><h3>${NOMBRE[m]}</h3><${Quien} S=${S} f=${f} m=${m} /></div>
        ${cs.map(c => html`<button type="button" class=${`plato ${c.hecha ? 'hecha' : ''}`} key=${c.id} onClick=${() => hojaComida(c)}><span class="crece">${c.sobras_de ? 'Sobras: ' : ''}${c.titulo}</span><small>${c.hecha ? 'hecha' : `${L.comensales(S, c).length ? L.cantidadTexto(L.raciones(S, c), 'ración') : 'nadie en casa'}`}</small></button>`)}
        <button type="button" class="enlace" onClick=${() => hojaElegir(f, m)}>${cs.length ? 'Añadir otro plato' : 'Elegir plato'}</button></div>`; })}</section>`)}`
      : html`<div class="campo"><input type="search" aria-label="Buscar receta" placeholder="Buscar receta" value=${q} onInput=${e => setQ(e.target.value)} /></div><div class="lista">${S.recetas.filter(r => L.clave(r.nombre).includes(L.clave(q))).sort((a, b) => a.nombre.localeCompare(b.nombre)).map(r => html`<button type="button" class="fila" key=${r.id} onClick=${() => hojaReceta(r)}><span class="crece"><strong>${r.nombre}</strong><small>${r.minutos} min · ${L.cantidadTexto(r.raciones, 'ración')} · ${r.ingredientes.length} ingredientes${r.habitual ? ' · habitual' : ''}</small></span><${Icono} n="der" t="18" /></button>`)}</div><${Boton} tipo="pri" onClick=${() => hojaReceta()}>Nueva receta<//>`}`;
}
