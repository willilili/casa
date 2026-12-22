import { html, useState } from './lib.js';
import * as L from './logica.js';
import { S as estado, useDatos, insertar, actualizar, borrar, aviso } from './datos.js';
import { Icono, Boton, Seccion, Vacio, Pestanas, Marca, Formulario, hoja, h5, opPersonas } from './ui.js';

const GRUPOS = [['diaria', 'Diaria'], ['semanal', 'Semanal'], ['quincenal', 'Quincenal'], ['mensual', 'Mensual'], ['otra', 'Otra'], ['unica', 'Una vez']];
const DIAS = { diaria: 1, semanal: 7, quincenal: 14, mensual: 30 };

export const completar = async (s, S) => {
  const hecha = !s.hecha;
  const ok = await actualizar('sesiones', s.id, { hecha, hecha_en: hecha ? new Date().toISOString() : null, hecha_por: hecha ? (s.persona === 0 ? 0 : S.yo) : null, ...(hecha && s.fecha !== L.hoy() ? { fecha: L.hoy() } : {}) });
  if (ok) aviso(hecha ? 'Hecho' : 'Marcada como pendiente');
};
const hacerAhora = (t, S) => insertar('sesiones', { tarea_id: t.id, fecha: L.hoy(), persona: S.yo, hecha: true, hecha_en: new Date().toISOString(), hecha_por: S.yo });

export function hojaSesion(s) {
  const t = estado.tareas.find(x => x.id === s.tarea_id); if (!t) return;
  hoja(t.nombre, cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ fecha: s.fecha, inicio: h5(s.inicio), persona: s.persona, hecha: s.hecha }} campos=${[
    { k: 'fecha', et: 'Día', tipo: 'fecha', medio: true }, { k: 'inicio', et: 'Hora', tipo: 'hora', opcional: true, medio: true },
    { k: 'persona', et: 'Quién', tipo: 'opciones', persona: true, op: S => opPersonas(S) }, { k: 'hecha', et: 'Ya está hecha', tipo: 'si' }]}
    guardar=${v => actualizar('sesiones', s.id, { fecha: v.fecha, inicio: v.inicio, persona: v.persona, hecha: v.hecha, hecha_en: v.hecha ? s.hecha_en || new Date().toISOString() : null, hecha_por: v.hecha ? s.hecha_por ?? v.persona : null })}
    borrar=${() => borrar('sesiones', s.id)} />`);
}
const hojaProgramar = t => hoja(`Programar: ${t.nombre}`, cerrar => html`<${Formulario} cerrar=${cerrar} boton="Programar" valores=${{ fecha: L.hoy(), inicio: '', persona: t.asignada ?? estado.yo }} campos=${[
  { k: 'fecha', et: 'Día', tipo: 'fecha', medio: true }, { k: 'inicio', et: 'Hora (opcional)', tipo: 'hora', opcional: true, medio: true }, { k: 'persona', et: 'Quién', tipo: 'opciones', persona: true, op: S => opPersonas(S) }]}
  guardar=${async v => !!await insertar('sesiones', { ...v, tarea_id: t.id })} />`);
export const hojaTarea = t => hoja(t ? 'Editar tarea' : 'Nueva tarea', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ nombre: '', grupo: 'semanal', cada_dias: 7, minutos: 20, activa: true, asignada: null, ...t }} campos=${[
  { k: 'nombre', et: 'Tarea' }, { k: 'grupo', et: 'Frecuencia', tipo: 'opciones', op: GRUPOS, al: x => DIAS[x] ? { cada_dias: DIAS[x] } : {} },
  { k: 'cada_dias', et: 'Repetir cada (días)', tipo: 'num', medio: true, ver: v => !['diaria', 'unica'].includes(v.grupo) }, { k: 'minutos', et: 'Minutos', tipo: 'num', medio: true },
  { k: 'asignada', et: 'Quién la hace', tipo: 'opciones', persona: true, opcional: true, op: S => [...opPersonas(S), [null, 'Se reparte']], nota: '«Se reparte»: la app propone a quien tenga más margen esa semana.' },
  { k: 'activa', et: 'Activa', tipo: 'si', nota: 'Apágala si no quieres que se proponga.' }]}
  guardar=${async v => {
    const f = { nombre: v.nombre, grupo: v.grupo, cada_dias: Math.round(v.cada_dias), minutos: Math.round(v.minutos), asignada: v.asignada, activa: v.activa };
    if (f.cada_dias < 1 || f.cada_dias > 730) return 'La frecuencia tiene que estar entre 1 y 730 días.';
    if (f.minutos < 1 || f.minutos > 480) return 'La duración tiene que estar entre 1 y 480 minutos.';
    return !!(t ? await actualizar('tareas', t.id, f) : await insertar('tareas', { ...f, creada: L.hoy() }));
  }} borrar=${t && (() => borrar('tareas', t.id))} />`);

// Tareas de hoy: diarias, programadas y las que se quedaron pendientes
export function TareasHoy({ S }) {
  const H = L.hoy(), de = id => S.tareas.find(t => t.id === id);
  const diarias = S.tareas.filter(t => t.activa && t.grupo === 'diaria').map(t => ({ t, s: S.sesiones.find(s => s.tarea_id === t.id && s.fecha === H) }));
  const prog = S.sesiones.filter(s => de(s.tarea_id) && de(s.tarea_id).grupo !== 'diaria' && (s.fecha === H || (s.fecha < H && !s.hecha))).sort((a, b) => (a.fecha + (a.inicio || '99')) < (b.fecha + (b.inicio || '99')) ? -1 : 1);
  if (!diarias.length && !prog.length) return html`<${Vacio}>Nada pendiente hoy.<//>`;
  return html`<div class="lista">${prog.map(s => html`<div class=${`fila ${s.hecha ? 'hecha' : ''}`} key=${s.id}><${Marca} hecho=${s.hecha} p=${s.persona} et=${`Hecha: ${de(s.tarea_id).nombre}`} onClick=${() => completar(s, S)} />
      <button type="button" class="crece plano" onClick=${() => hojaSesion(s)}><strong>${de(s.tarea_id).nombre}</strong><small class=${s.fecha < H ? 'alerta' : ''}>${L.nombreDe(S, s.persona)} · ${s.fecha < H ? `pendiente del ${L.nombreDia(s.fecha)}` : s.inicio ? h5(s.inicio) : 'hoy'}</small></button></div>`)}
    ${diarias.map(({ t, s }) => { const p = s ? s.hecha_por ?? s.persona : L.turnoDiario(S, t, H); return html`<div class=${`fila ${s?.hecha ? 'hecha' : ''}`} key=${t.id}><${Marca} hecho=${s?.hecha} p=${p} et=${`Hecha: ${t.nombre}`} onClick=${() => s ? borrar('sesiones', s.id) : hacerAhora(t, S)} />
      <span class="crece"><strong>${t.nombre}</strong><small>${s ? `Hecha por ${L.nombreDe(S, p)}` : `${L.nombreDe(S, p)} · ${t.minutos} min`}</small></span></div>`; })}</div>`;
}
const hojaDetalle = id => {
  const t = estado.tareas.find(x => x.id === id);
  hoja(t.nombre, cerrar => { const S = estado, x = S.tareas.find(q => q.id === id); if (!x) return null; const e = L.estadoTarea(S, x);
    return html`<p class="nota">${x.grupo === 'unica' ? 'Una sola vez' : x.cada_dias === 1 ? 'Cada día' : `Cada ${x.cada_dias} días`} · ${x.minutos} min · ${x.asignada == null ? 'se reparte' : L.nombreDe(S, x.asignada)}</p>
      <div class="pila"><${Boton} tipo="pri" onClick=${async () => { const ok = e.pendiente ? await completar(e.pendiente, S) !== false : await hacerAhora(x, S); if (ok) cerrar(); }}>Hecha hoy<//>
      <${Boton} onClick=${() => { cerrar(); e.pendiente ? hojaSesion(e.pendiente) : hojaProgramar(x); }}>${e.pendiente ? `Reprogramar (${L.fechaCorta(e.pendiente.fecha)})` : 'Programar un día'}<//><${Boton} onClick=${() => { cerrar(); hojaTarea(x); }}>Editar tarea<//></div>
      <h3>Cuándo se hizo</h3>${e.historial.length ? html`<ul class="simple">${S.sesiones.filter(s => s.tarea_id === id && s.hecha).sort((a, b) => a.fecha < b.fecha ? 1 : -1).slice(0, 20).map(s => html`<li>${L.fechaLarga(s.fecha)} · ${L.nombreDe(S, s.hecha_por ?? s.persona)}</li>`)}</ul>` : html`<${Vacio}>Todavía no se ha registrado.<//>`}`; });
};
export function Casa() {
  const S = useDatos(), [v, setV] = useState('hoy'), H = L.hoy(), lunes = L.lunesDe(H), dom = L.sumar(lunes, 6);
  const estadoTexto = t => { const e = L.estadoTarea(S, t);
    if (!t.activa) return 'Desactivada'; if (e.pendiente) return `Programada: ${L.nombreDia(e.pendiente.fecha)} ${+e.pendiente.fecha.slice(8)}`;
    if (!e.proxima) return 'Terminada'; const d = L.diasEntre(H, e.proxima), u = e.ultima ? `Última: ${L.fechaCorta(e.ultima)} · ` : '';
    return u + (d < 0 ? `lleva ${-d} ${d === -1 ? 'día' : 'días'} de retraso` : d === 0 ? 'toca hoy' : `toca en ${d} ${d === 1 ? 'día' : 'días'}`); };
  const min = { 0: 0, 1: 0, 2: 0 }; S.sesiones.filter(s => s.hecha && s.fecha >= lunes && s.fecha <= dom).forEach(s => { const t = S.tareas.find(x => x.id === s.tarea_id); if (t) min[s.hecha_por ?? s.persona] += t.minutos; });
  const a = min[1] + min[0], b = min[2] + min[0];
  const prox = S.sesiones.filter(s => !s.hecha && s.fecha > H).sort((x, y) => x.fecha < y.fecha ? -1 : 1);
  return html`<${Pestanas} et="Vista" op=${[['hoy', 'Pendiente'], ['todas', 'Todas las tareas']]} v=${v} set=${setV} />
    ${v === 'hoy' ? html`<${Seccion} titulo="Hoy"><${TareasHoy} S=${S} /><//>
      <${Seccion} titulo="Próximos días" accion=${html`<a class="enlace" href="#calendario/organizar">Proponer reparto</a>`}><div class="lista">${prox.length ? prox.map(s => html`<button type="button" class="fila" key=${s.id} onClick=${() => hojaSesion(s)}><span class=${`barra p${s.persona}`}></span><span class="crece"><strong>${S.tareas.find(t => t.id === s.tarea_id)?.nombre}</strong><small>${L.fechaLarga(s.fecha)}${s.inicio ? `, ${h5(s.inicio)}` : ''} · ${L.nombreDe(S, s.persona)}</small></span><${Icono} n="der" t="18" /></button>`) : html`<${Vacio}>No hay limpieza programada.<//>`}</div><//>
      <${Seccion} titulo="Reparto de esta semana"><div class="reparto"><div class="barra-doble" role="img" aria-label=${`${L.nombreDe(S, 1)} ${a} minutos, ${L.nombreDe(S, 2)} ${b} minutos`}><i class="p1" style=${{ flexGrow: a || .001 }}></i><i class="p2" style=${{ flexGrow: b || .001 }}></i></div><div class="fila-entre"><span>${L.nombreDe(S, 1)}: <strong>${a} min</strong></span><span>${L.nombreDe(S, 2)}: <strong>${b} min</strong></span></div></div><//>`
      : html`${GRUPOS.map(([g, n]) => { const ts = S.tareas.filter(t => t.grupo === g).sort((x, y) => x.nombre.localeCompare(y.nombre)); return ts.length > 0 && html`<${Seccion} key=${g} titulo=${n}><div class="lista">${ts.map(t => html`<button type="button" class=${`fila ${t.activa ? '' : 'hecha'}`} key=${t.id} onClick=${() => hojaDetalle(t.id)}><span class=${`barra p${t.asignada ?? ''}`}></span><span class="crece"><strong>${t.nombre}</strong><small>${estadoTexto(t)}</small></span><${Icono} n="der" t="18" /></button>`)}</div><//>`; })}
        <${Boton} tipo="pri" onClick=${() => hojaTarea()}>Nueva tarea<//>`}`;
}
