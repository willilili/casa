import { html, useState, useMemo } from './lib.js';
import * as L from './logica.js';
import { useDatos, insertar, actualizar, borrar, aviso } from './datos.js';
import { Icono, Boton, Persona, Seccion, Vacio, Pestanas, NavSemana, Formulario, Borrar, hoja, h5, opPersonas } from './ui.js';
import { hojaSesion } from './casa.js';
import { Captura } from './captura.js';

const TIPOS = [['trabajo', 'Trabajo'], ['clase', 'Clase'], ['estudio', 'Estudio'], ['cita', 'Cita'], ['personal', 'Personal'], ['compra', 'Compra'], ['cocina', 'Cocinar'], ['descanso', 'Descanso'], ['pareja', 'Tiempo juntos'], ['otro', 'Otro']];
const rango = b => `${L.hora(b.ini)}–${L.hora(b.fin)}${b.fin > 1440 ? ' (+1)' : ''}`;

export function hojaEvento(S, valores, alGuardar) {
  const e = { persona: S.yo, tipo: 'cita', titulo: '', fecha: L.hoy(), inicio: '10:00', fin: '11:00', traslado_min: null, nota: '', ...valores };
  e.inicio = h5(e.inicio); e.fin = h5(e.fin);
  hoja(e.id ? 'Editar actividad' : 'Nueva actividad', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${e} campos=${[
    { k: 'tipo', et: 'Tipo', tipo: 'select', op: TIPOS },
    { k: 'titulo', et: 'Título', opcional: true, nota: 'Si lo dejas vacío se usa el tipo.' },
    { k: 'persona', et: 'Para', tipo: 'opciones', persona: true, op: S => opPersonas(S) },
    { k: 'fecha', et: 'Día', tipo: 'fecha' },
    { k: 'inicio', et: 'Empieza', tipo: 'hora', medio: true }, { k: 'fin', et: 'Termina', tipo: 'hora', medio: true, nota: 'Si es menor, acaba al día siguiente.' },
    { k: 'traslado_min', et: 'Minutos de trayecto (ida)', tipo: 'num', opcional: true, nota: 'Vacío: en trabajo, clases y citas se usa tu trayecto habitual.' },
    { k: 'nota', et: 'Nota', tipo: 'area', opcional: true }]}
    guardar=${async v => {
      const f = { persona: v.persona, tipo: v.tipo, titulo: v.titulo || TIPOS.find(t => t[0] === v.tipo)[1], fecha: v.fecha, inicio: v.inicio, fin: v.fin, traslado_min: v.traslado_min == null ? null : Math.round(v.traslado_min), nota: v.nota || '' };
      if (v.inicio === v.fin) return 'La hora de fin tiene que ser distinta a la de inicio.';
      const ok = e.id ? await actualizar('eventos', e.id, f) : await insertar('eventos', f);
      if (ok) { alGuardar?.(); aviso('Guardado'); } return !!ok;
    }} borrar=${e.id && (() => borrar('eventos', e.id))} />`);
}

// ---------- Turnos de la semana ----------
function Turnos({ lunes: l0, persona, cerrar }) {
  const S = useDatos(), [lunes, setL] = useState(l0), [p, setP] = useState(persona || 1), [filas, setF] = useState(null), [err, setErr] = useState(''), [foto, setFoto] = useState(null), [dudas, setD] = useState([]);
  const dias = L.semanaDe(lunes);
  const guardados = l => S.eventos.filter(e => e.tipo === 'trabajo' && e.persona === p && e.fecha >= l && e.fecha <= L.sumar(l, 6)).sort((a, b) => a.inicio < b.inicio ? -1 : 1);
  const lista = filas || guardados(lunes).map(e => ({ id: e.id, titulo: e.titulo, fecha: e.fecha, inicio: h5(e.inicio), fin: h5(e.fin) }));
  const cambiar = (i, c) => { setErr(''); setF(lista.map((x, j) => i === j ? { ...x, ...c } : x)); };
  const anadir = f => { const u = lista.at(-1); setF([...lista, { fecha: f, titulo: u?.titulo || 'Trabajo', inicio: u?.inicio || '09:00', fin: u?.fin || '15:00' }]); };
  const total = lista.reduce((t, x) => { if (!x.inicio || !x.fin) return t; const d = L.min(x.fin) - L.min(x.inicio); return t + (d <= 0 ? d + 1440 : d); }, 0);
  const copiar = () => { const prev = guardados(L.sumar(lunes, -7)); if (!prev.length) return aviso('La semana anterior no tiene turnos.', true); setF(prev.map(e => ({ fecha: L.sumar(e.fecha, 7), titulo: e.titulo, inicio: h5(e.inicio), fin: h5(e.fin) }))); };
  // Lo leído sustituye a los turnos de la semana en pantalla; no se guarda hasta pulsar el botón
  const leido = (ds, semana) => {
    const l = semana || lunes, dias = L.semanaDe(l), otra = l !== lunes; setFoto(null); setL(l); const antes = guardados(l), n = ds.reduce((t, d) => t + d.turnos.length, 0);
    setD(dias.filter((_, i) => ds[i].dudoso)); if (!n) return aviso('No he encontrado horas en esa fila.', true);
    setErr(''); setF(ds.flatMap((d, i) => d.turnos.map(t => ({ titulo: 'Trabajo', fecha: dias[i], ...t, ...(e => e && { id: e.id, titulo: e.titulo })(antes.find(e => e.fecha === dias[i] && h5(e.inicio) === t.inicio && h5(e.fin) === t.fin)) }))));
    aviso(`${n} ${n === 1 ? 'turno leído' : 'turnos leídos'}${otra ? `, semana del ${L.fechaCorta(l)}` : ''}. Revísalos antes de guardar`);
  };
  if (foto) return html`<${Captura} archivo=${foto} alLeer=${leido} cancelar=${() => setFoto(null)} />`;
  const guardar = async () => {
    if (lista.some(x => !x.inicio || !x.fin || x.inicio === x.fin)) return setErr('Revisa las horas: falta alguna o el inicio y el fin son iguales.');
    const antes = guardados(lunes); let ok = true;
    for (const e of antes) if (!lista.some(x => x.id === e.id)) ok = await borrar('eventos', e.id) && ok;
    for (const x of lista.filter(x => x.id)) { const e = antes.find(q => q.id === x.id); if (e && (h5(e.inicio) !== x.inicio || h5(e.fin) !== x.fin || e.titulo !== x.titulo)) ok = await actualizar('eventos', x.id, { inicio: x.inicio, fin: x.fin, titulo: x.titulo || 'Trabajo' }) && ok; }
    ok = await insertar('eventos', lista.filter(x => !x.id).map(x => ({ persona: p, tipo: 'trabajo', titulo: x.titulo || 'Trabajo', fecha: x.fecha, inicio: x.inicio, fin: x.fin }))) && ok;
    if (ok) { aviso('Turnos guardados'); cerrar(); } else setF(null);
  };
  return html`<div class="form"><${Pestanas} et="Persona" op=${opPersonas(S, false)} v=${p} set=${x => { setP(x); setF(null); setD([]); }} />
    <${NavSemana} lunes=${lunes} set=${x => { setL(x); setF(null); setD([]); }} />
    <label class="btn">Leer de una captura<input type="file" accept="image/*" class="oculto" onChange=${e => { const a = e.target.files[0]; e.target.value = ''; if (a) setFoto(a); }} /></label>
    ${dudas.length > 0 && html`<p class="franja"><span>Comprueba en la captura: ${dudas.map(L.nombreDia).join(', ')}. Hay algo escrito que no he leído bien.</span></p>`}
    <div class="fila-entre"><span><strong>${(total / 60).toLocaleString('es-ES', { maximumFractionDigits: 1 })} h</strong> de turnos</span><button type="button" class="enlace" onClick=${copiar}>Copiar semana anterior</button></div>
    <div class="lista">${dias.map(f => html`<div class="turno-dia" key=${f}><div class="fila-entre"><strong>${L.nombreDia(f)} ${+f.slice(8)}</strong><button type="button" class="redondo peq" aria-label=${`Añadir turno el ${L.nombreDia(f)}`} onClick=${() => anadir(f)}><${Icono} n="mas" t="20" /></button></div>
      ${lista.map((x, i) => x.fecha === f && html`<div class="turno"><input type="time" aria-label="Empieza" value=${x.inicio} onInput=${e => cambiar(i, { inicio: e.target.value })} /><span>a</span><input type="time" aria-label="Termina" value=${x.fin} onInput=${e => cambiar(i, { fin: e.target.value })} /><button type="button" class="redondo peq" aria-label="Quitar turno" onClick=${() => setF(lista.filter((_, j) => j !== i))}><${Icono} n="cerrar" t="18" /></button></div>`)}</div>`)}</div>
    ${err && html`<p class="error" role="alert">${err}</p>`}
    <div class="acciones"><${Boton} tipo="pri" onClick=${guardar}>Guardar turnos<//></div></div>`;
}
export const hojaTurnos = (lunes, persona) => hoja('Turnos de trabajo', cerrar => html`<${Turnos} lunes=${lunes} persona=${persona} cerrar=${cerrar} />`);

// ---------- Horarios fijos ----------
function hojaFijo(h) {
  const v = { persona: 1, titulo: '', tipo: 'trabajo', dias: [1, 2, 3, 4, 5], desde: null, hasta: null, traslado_min: null, ...h, inicio: h5(h?.inicio) || '09:00', fin: h5(h?.fin) || '14:00' };
  hoja(h ? 'Horario habitual' : 'Nuevo horario fijo', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${v} campos=${[
    { k: 'persona', et: 'De quién es', tipo: 'opciones', persona: true, op: S => opPersonas(S, false) },
    { k: 'titulo', et: 'Nombre' }, { k: 'tipo', et: 'Tipo', tipo: 'opciones', op: [['trabajo', 'Trabajo'], ['clase', 'Clase'], ['estudio', 'Estudio'], ['otro', 'Otro']] },
    { k: 'dias', et: 'Días', tipo: 'dias' }, { k: 'inicio', et: 'Empieza', tipo: 'hora', medio: true }, { k: 'fin', et: 'Termina', tipo: 'hora', medio: true },
    { k: 'desde', et: 'Desde (opcional)', tipo: 'fecha', opcional: true, medio: true }, { k: 'hasta', et: 'Hasta (opcional)', tipo: 'fecha', opcional: true, medio: true },
    { k: 'traslado_min', et: 'Minutos de trayecto (ida)', tipo: 'num', opcional: true }]}
    guardar=${async r => {
      if (r.inicio === r.fin) return 'La hora de fin tiene que ser distinta a la de inicio.';
      if (r.desde && r.hasta && r.hasta < r.desde) return 'La fecha final es anterior a la inicial.';
      const f = Object.fromEntries(['persona', 'titulo', 'tipo', 'dias', 'inicio', 'fin', 'desde', 'hasta', 'traslado_min'].map(k => [k, r[k]]));
      return !!(h?.id ? await actualizar('horarios_fijos', h.id, f) : await insertar('horarios_fijos', f));
    }} borrar=${h?.id && (() => borrar('horarios_fijos', h.id))} />`);
}
const hojaPausa = (h, f) => hoja('Pausar por vacaciones', cerrar => html`<${Formulario} cerrar=${cerrar} boton="Pausar" valores=${{ desde: f, hasta: f, motivo: 'Vacaciones' }} campos=${[
  { k: 'desde', et: 'Primer día sin este horario', tipo: 'fecha' }, { k: 'hasta', et: 'Último día sin este horario', tipo: 'fecha' }, { k: 'motivo', et: 'Motivo' }]}
  guardar=${async v => v.hasta < v.desde ? 'El último día es anterior al primero.' : !!await insertar('pausas', { ...v, horario_id: h.id })} />`);
function OpcionesFijo({ b, f, cerrar }) {
  const h = b.ref;
  return html`<p class="nota">${L.fechaLarga(f)}, ${rango(b)}</p><div class="pila">
    <${Boton} onClick=${async () => { if (await insertar('pausas', { horario_id: h.id, desde: f, hasta: f, motivo: 'Cambio de un día' })) { cerrar(); aviso('Quitado solo ese día'); } }}>Quitar solo este día<//>
    <${Boton} onClick=${() => { cerrar(); hojaEvento({ yo: h.persona }, { tipo: h.tipo, titulo: h.titulo, fecha: f, inicio: h.inicio, fin: h.fin, traslado_min: h.traslado_min }, () => insertar('pausas', { horario_id: h.id, desde: f, hasta: f, motivo: 'Cambio de un día' })); }}>Cambiar la hora solo este día<//>
    <${Boton} onClick=${() => { cerrar(); hojaPausa(h, f); }}>Pausar varios días (vacaciones)<//>
    <${Boton} onClick=${() => { cerrar(); hojaFijo(h); }}>Editar el horario habitual<//></div>`;
}
function Fijos() {
  const S = useDatos();
  return html`<p class="nota">Se repiten cada semana. Las pausas los quitan durante unos días y luego vuelven solos.</p>
    ${S.horarios_fijos.map(h => html`<div class="bloque-fijo" key=${h.id}><button type="button" class="fila" onClick=${() => hojaFijo(h)}><span class=${`barra p${h.persona}`}></span><span class="crece"><strong>${h.titulo}</strong><small>${h.dias.map(d => 'LMXJVSD'[d - 1]).join(' ')} · ${h5(h.inicio)}–${h5(h.fin)}</small></span><${Icono} n="der" t="18" /></button>
      ${S.pausas.filter(x => x.horario_id === h.id && x.hasta >= L.hoy()).map(x => html`<div class="fila sub"><span class="crece"><small>${x.motivo}: ${L.fechaCorta(x.desde)}${x.hasta !== x.desde ? ` – ${L.fechaCorta(x.hasta)}` : ''}</small></span><button type="button" class="enlace" onClick=${() => borrar('pausas', x.id)}>Quitar pausa</button></div>`)}
      <button type="button" class="enlace" onClick=${() => hojaPausa(h, L.hoy())}>Añadir pausa</button></div>`)}
    <div class="acciones"><${Boton} tipo="pri" onClick=${() => hojaFijo()}>Nuevo horario fijo<//></div>`;
}
export const hojaFijos = () => hoja('Horarios fijos', () => html`<${Fijos} />`);

export function abrirBloque(S, b, f) {
  if (b.fuente === 'evento') hojaEvento(S, b.ref);
  else if (b.fuente === 'sesion') hojaSesion(b.ref);
  else hoja(b.titulo, cerrar => html`<${OpcionesFijo} b=${b} f=${f} cerrar=${cerrar} />`);
}
export const FilaBloque = ({ S, b, f }) => html`<button type="button" class=${`fila ${b.hecha ? 'hecha' : ''}`} onClick=${() => abrirBloque(S, b, f)}><span class=${`barra p${b.persona}`}></span><span class="hora">${L.hora(b.ini)}<small>${L.hora(b.fin)}</small></span><span class="crece"><strong>${b.titulo}</strong><small>${L.nombreDe(S, b.persona)}${b.fuente === 'fijo' ? ' · fijo' : ''}</small></span></button>`;

// ---------- Rejilla semanal ----------
const DESDE = 360, HASTA = 1500, ALTO = 340, y = m => (Math.min(Math.max(m, DESDE), HASTA) - DESDE) / (HASTA - DESDE) * ALTO;
function Rejilla({ S, dias, sel, set }) {
  return html`<div class="rejilla"><div class="horas" style=${{ height: ALTO + 'px' }}>${[8, 12, 16, 20, 24].map(h => html`<span style=${{ top: y(h * 60) + 'px' }}>${h === 24 ? 0 : h}</span>`)}</div>
    ${dias.map(f => html`<button type="button" key=${f} class=${`col ${f === sel ? 'sel' : ''} ${f === L.hoy() ? 'hoy' : ''}`} aria-pressed=${f === sel} aria-label=${`${L.fechaLarga(f)}, ${L.bloquesDia(S, f).length} actividades`} onClick=${() => set(f)}>
      <span class="cab"><i>${'LMXJVSD'[L.diaSemana(f) - 1]}</i><b>${+f.slice(8)}</b></span>
      <span class="cuerpo" style=${{ height: ALTO + 'px' }}>${[8, 12, 16, 20, 24].map(h => html`<u style=${{ top: y(h * 60) + 'px' }}></u>`)}
      ${L.bloquesDia(S, f).map(b => html`<em class=${`p${b.persona} ${['trabajo', 'clase', 'cita'].includes(b.tipo) ? 'firme' : 'flex'}`} style=${{ top: y(b.ini) + 'px', height: Math.max(5, y(b.fin) - y(b.ini) - 1) + 'px' }}></em>`)}</span></button>`)}</div>`;
}
const CARGA = { libre: 'día libre', ligero: 'día ligero', normal: 'día completo', cargado: 'día muy cargado' };
const horasTexto = hs => hs.length ? hs.map(([a, b]) => `${L.hora(a)}–${L.hora(b)}`).join(', ') : 'sin huecos';
function Dia({ S, f }) {
  const bs = L.bloquesDia(S, f), j = L.huecos(S, f, 0);
  return html`<${Seccion} titulo=${L.fechaLarga(f)} accion=${html`<button type="button" class="enlace" onClick=${() => hojaEvento(S, { fecha: f })}>Añadir</button>`}>
    <div class="lista">${bs.length ? bs.map(b => html`<${FilaBloque} key=${b.id} S=${S} b=${b} f=${f} />`) : html`<${Vacio}>Nada apuntado.<//>`}</div>
    ${f >= L.hoy() && html`<dl class="huecos">${[1, 2].map(p => html`<div><dt><${Persona} S=${S} p=${p} /> ${CARGA[L.carga(S, f, p)]}</dt><dd>Huecos: ${horasTexto(L.huecos(S, f, p))}. Tareas razonables: ${L.capacidad(S, f, p)} min.</dd></div>`)}
      <div><dt>Coincidís</dt><dd>${horasTexto(j)}</dd></div></dl>`}<//>`;
}

// ---------- Propuesta ----------
const guardarPropuesta = async o => o.tipo === 'mover' ? actualizar(o.tabla, o.id, o.fila) : !!await insertar(o.tabla, o.fila);
const hojaCambiar = o => hoja('Cambiar propuesta', cerrar => html`<${Formulario} cerrar=${cerrar} boton="Aceptar así" valores=${{ fecha: o.fecha, inicio: L.hora(o.ini), persona: o.persona, dur: o.fin - o.ini }} campos=${[
  { k: 'fecha', et: 'Día', tipo: 'fecha' }, { k: 'inicio', et: 'Empieza', tipo: 'hora', medio: true }, ...(o.tabla === 'eventos' ? [{ k: 'dur', et: 'Minutos', tipo: 'num', medio: true }] : []),
  { k: 'persona', et: 'Quién', tipo: 'opciones', persona: true, op: S => opPersonas(S) }]}
  guardar=${async v => {
    const f = { ...o.fila, fecha: v.fecha, inicio: v.inicio, persona: v.persona };
    if (o.tabla === 'eventos') { if (!v.dur || v.dur > 720) return 'La duración tiene que estar entre 1 y 720 minutos.'; f.fin = L.hora(L.min(v.inicio) + v.dur); }
    const ok = await guardarPropuesta({ ...o, fila: f }); if (ok) aviso('Añadido al calendario'); return ok;
  }} />`);
export function Propuesta({ S, lunes }) {
  const ps = useMemo(() => L.proponerSemana(S, lunes), [S, lunes]);
  const rech = S.decisiones.filter(d => d.clave.includes(lunes));
  const turnos = [1, 2].filter(p => !S.eventos.some(e => e.tipo === 'trabajo' && e.persona === p && e.fecha >= lunes && e.fecha <= L.sumar(lunes, 6)));
  const recuperar = async () => { for (const d of rech) await borrar('decisiones', d.id); };
  if (L.sumar(lunes, 6) < L.hoy()) return html`<${Vacio}>Esta semana ya ha pasado.<//>`;
  return html`${turnos.length > 0 && html`<div class="franja"><${Icono} n="aviso" t="20" /><span class="crece">Sin turnos de ${turnos.map(p => L.nombreDe(S, p)).join(' ni de ')}. Añádelos primero para que la propuesta sea realista.</span><button type="button" class="enlace" onClick=${() => hojaTurnos(lunes, turnos[0])}>Añadir</button></div>`}
    ${ps.length > 0 && html`<div class="fila-entre alto"><p class="nota">${ps.length} propuestas. No se guarda nada hasta que lo aceptes.</p><${Boton} tipo="pri peq" onClick=${async () => { for (const o of ps) if (!await guardarPropuesta(o)) return; aviso('Semana organizada'); }}>Aceptar todas<//></div>`}
    ${L.semanaDe(lunes).map(f => { const d = ps.filter(o => o.fecha === f); return d.length > 0 && html`<${Seccion} key=${f} titulo=${L.fechaLarga(f)}><div class="lista">${d.map(o => html`<div class="propuesta" key=${o.clave}>
      <div class="fila"><span class=${`barra p${o.persona}`}></span><span class="hora">${L.hora(o.ini)}<small>${L.hora(o.fin)}</small></span><span class="crece"><strong>${o.titulo}</strong><small>${L.nombreDe(S, o.persona)} · ${o.motivo}</small></span></div>
      <div class="tres"><${Boton} tipo="pri" onClick=${async () => { if (await guardarPropuesta(o)) aviso('Añadido al calendario'); }}>Aceptar<//><${Boton} onClick=${() => hojaCambiar(o)}>Cambiar<//><${Boton} onClick=${() => insertar('decisiones', { clave: o.clave })}>No<//></div></div>`)}</div><//>`; })}
    ${!ps.length && html`<${Vacio}>No hay nada más que proponer para esta semana.<//>`}
    ${rech.length > 0 && html`<${Boton} onClick=${recuperar}>Recuperar ${rech.length} rechazadas<//>`}`;
}

export function Calendario({ par }) {
  const S = useDatos(), [vista, setV] = useState(par.vista || 'horarios'), [lunes, setL] = useState(par.lunes || L.lunesDe(L.hoy())), [sel, setSel] = useState(par.lunes || L.hoy());
  const nav = l => { setL(l); setSel(l === L.lunesDe(L.hoy()) ? L.hoy() : l); };
  return html`<${NavSemana} lunes=${lunes} set=${nav} />
    <${Pestanas} et="Vista" op=${[['horarios', 'Horarios'], ['organizar', 'Organizar semana']]} v=${vista} set=${setV} />
    ${vista === 'horarios' ? html`<div class="leyenda"><${Persona} S=${S} p=${1} /><${Persona} S=${S} p=${2} /><${Persona} S=${S} p=${0} /></div>
      <${Rejilla} S=${S} dias=${L.semanaDe(lunes)} sel=${sel} set=${setSel} />
      <div class="dos"><${Boton} tipo="pri" onClick=${() => hojaTurnos(lunes, S.yo)}>Poner turnos<//><${Boton} onClick=${hojaFijos}>Horarios fijos<//></div>
      <${Dia} S=${S} f=${sel} />` : html`<${Propuesta} S=${S} lunes=${lunes} />`}`;
}
