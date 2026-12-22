import { html, useState } from './lib.js';
import * as L from './logica.js';
import { S as estado, useDatos, insertar, actualizar, borrar, operacion, aviso } from './datos.js';
import { Icono, Boton, Seccion, Vacio, Pestanas, Formulario, Borrar, hoja, opPersonas } from './ui.js';

export const CATG = { alquiler: 'Alquiler', alimentacion: 'Alimentación', electricidad: 'Electricidad', agua: 'Agua', internet: 'Internet', gasolina: 'Gasolina', transporte: 'Transporte', limpieza: 'Limpieza', higiene: 'Higiene', mantenimiento: 'Mantenimiento', otros: 'Otros' };
const TIPOM = { gasolina: 'Gasolina', bus: 'Autobús', llevada: 'Viaje en coche juntos', mantenimiento: 'Mantenimiento', reparacion: 'Reparación', itv: 'ITV', seguro: 'Seguro', aparcamiento: 'Aparcamiento', otro: 'Otro gasto del coche' };
const txt = n => n == null ? '' : String(+n).replace('.', ',');
const finMes = m => L.sumar(L.sumar(m, 31).slice(0, 8) + '01', -1);
export const textoSaldo = S => { const s = L.saldo(S); return s === 0 ? 'Estáis en paz' : s > 0 ? `${L.nombreDe(S, 2)} debe ${L.euros(s)} a ${L.nombreDe(S, 1)}` : `${L.nombreDe(S, 1)} debe ${L.euros(-s)} a ${L.nombreDe(S, 2)}`; };

export const hojaGasto = g => hoja(g ? 'Editar gasto' : 'Nuevo gasto', cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ concepto: '', fecha: L.hoy(), pagador: estado.yo, categoria: 'alimentacion', compartido: true, ...g, importe: txt(g?.importe) }} campos=${[
  { k: 'importe', et: 'Importe (€)', tipo: 'num', medio: true }, { k: 'fecha', et: 'Día', tipo: 'fecha', medio: true }, { k: 'concepto', et: 'Concepto', opcional: true },
  { k: 'categoria', et: 'Categoría', tipo: 'select', op: Object.entries(CATG) }, { k: 'pagador', et: 'Quién ha pagado', tipo: 'opciones', persona: true, op: S => opPersonas(S, false) },
  { k: 'compartido', et: 'Compartido al 50 %', tipo: 'si', nota: 'Apagado: es personal de quien paga y no se divide.' }]}
  guardar=${async v => { if (!(v.importe > 0)) return 'El importe tiene que ser mayor que cero.'; const f = { concepto: v.concepto || CATG[v.categoria], importe: Math.round(v.importe * 100) / 100, fecha: v.fecha, categoria: v.categoria, pagador: v.pagador, compartido: v.compartido }; return !!(g ? await actualizar('gastos', g.id, f) : await insertar('gastos', f)); }}
  borrar=${g && (() => g.movilidad_id ? borrar('movilidad', g.movilidad_id) : borrar('gastos', g.id))} />`);
const hojaPago = S => { const s = L.saldo(S); hoja('Registrar pago entre vosotros', cerrar => html`<${Formulario} cerrar=${cerrar} boton="Guardar pago" valores=${{ de: s >= 0 ? 2 : 1, importe: s ? txt(Math.abs(s)) : '', fecha: L.hoy() }} campos=${[
  { k: 'de', et: 'Quién paga al otro', tipo: 'opciones', persona: true, op: S => opPersonas(S, false) }, { k: 'importe', et: 'Importe (€)', tipo: 'num', medio: true }, { k: 'fecha', et: 'Día', tipo: 'fecha', medio: true, nota: 'La app solo lo apunta; el dinero lo mandáis vosotros.' }]}
  guardar=${async v => { if (!(v.importe > 0)) return 'El importe tiene que ser mayor que cero.'; const ok = !!await insertar('liquidaciones', { ...v, importe: Math.round(v.importe * 100) / 100 }); if (ok) aviso('Saldo actualizado'); return ok; }} />`); };

const hojaMov = (tipo, m) => hoja(m ? TIPOM[m.tipo] : { gasolina: 'Repostaje', bus: 'Viaje en autobús', llevada: 'Viaje en coche juntos', coche: 'Gasto del coche' }[tipo], cerrar => {
  const g = m && estado.gastos.find(x => x.movilidad_id === m.id), t = m ? (['gasolina', 'bus', 'llevada'].includes(m.tipo) ? m.tipo : 'coche') : tipo;
  const conductor = estado.miembros.find(x => x.tiene_coche)?.persona || 2;
  return html`<${Formulario} cerrar=${cerrar} valores=${{ tipo: t === 'coche' ? 'mantenimiento' : t, fecha: L.hoy(), persona: t === 'gasolina' || t === 'coche' || t === 'llevada' ? conductor : estado.yo, trayecto: t === 'llevada' ? 'Trabajo' : '', nota: '', ...m, litros: txt(m?.litros), km: txt(m?.km), importe: txt(g?.importe), compartido: g ? g.compartido : t !== 'bus' }} campos=${[
    ...(t === 'coche' ? [{ k: 'tipo', et: 'Tipo', tipo: 'select', op: ['mantenimiento', 'reparacion', 'itv', 'seguro', 'aparcamiento', 'otro'].map(k => [k, TIPOM[k]]) }] : []),
    ...(t !== 'llevada' ? [{ k: 'importe', et: 'Importe (€)', tipo: 'num', medio: true }] : []), { k: 'fecha', et: 'Día', tipo: 'fecha', medio: true },
    ...(t === 'gasolina' ? [{ k: 'litros', et: 'Litros', tipo: 'num', medio: true, opcional: true }] : []), ...(t === 'gasolina' || t === 'coche' ? [{ k: 'km', et: 'Kilómetros del coche', tipo: 'num', medio: true, opcional: true }] : []),
    ...(t === 'llevada' || t === 'bus' ? [{ k: 'trayecto', et: 'Trayecto', opcional: true, lista: ['Trabajo', 'Clase', 'Casa'] }] : []),
    { k: 'persona', et: t === 'llevada' ? 'Quién conduce' : 'Quién paga', tipo: 'opciones', persona: true, op: S => opPersonas(S, false) },
    ...(t !== 'llevada' ? [{ k: 'compartido', et: 'Compartido al 50 %', tipo: 'si', nota: 'Apagado: es personal y no se divide.' }] : []), { k: 'nota', et: 'Nota', opcional: true }]}
    guardar=${async v => {
      if (t !== 'llevada' && !(v.importe > 0)) return 'El importe tiene que ser mayor que cero.';
      const f = { tipo: v.tipo, fecha: v.fecha, persona: v.persona, litros: v.litros || null, km: v.km == null || v.km === '' ? null : Math.round(v.km), trayecto: v.trayecto || '', nota: v.nota || '' }, imp = Math.round((v.importe || 0) * 100) / 100;
      if (m) return await actualizar('movilidad', m.id, f) && (!g || await actualizar('gastos', g.id, { importe: imp, fecha: v.fecha, pagador: v.persona, compartido: v.compartido }));
      return (await operacion('guardar_movilidad', { p: { ...f, concepto: TIPOM[v.tipo] }, p_importe: imp, p_compartido: !!v.compartido }, ['movilidad', 'gastos'])).ok;
    }} borrar=${m && (() => borrar('movilidad', m.id))} />`;
});
export const abrirGasto = (S, g) => { const m = g.movilidad_id && S.movilidad.find(x => x.id === g.movilidad_id); m ? hojaMov(null, m) : hojaGasto(g); };
const FilaGasto = ({ S, g }) => html`<button type="button" class="fila" onClick=${() => abrirGasto(S, g)}><span class=${`barra p${g.pagador}`}></span><span class="crece"><strong>${g.concepto}</strong><small>${L.fechaCorta(g.fecha)} · ${CATG[g.categoria]} · paga ${L.nombreDe(S, g.pagador)}</small></span><span class="cant">${L.euros(g.importe)}<small>${g.compartido ? `${L.euros(g.importe / 2)} c/u` : 'personal'}</small></span></button>`;

function Periodo({ modo, setM, ini, setI }) {
  const paso = n => setI(modo === 'mes' ? (n > 0 ? L.sumar(finMes(ini), 1) : L.sumar(ini, -1).slice(0, 8) + '01') : L.sumar(ini, 7 * n));
  return html`<${Pestanas} et="Periodo" op=${[['mes', 'Mes'], ['semana', 'Semana']]} v=${modo} set=${m => { setM(m); setI(m === 'mes' ? L.hoy().slice(0, 8) + '01' : L.lunesDe(L.hoy())); }} />
    <div class="navsem"><button type="button" class="redondo" aria-label="Anterior" onClick=${() => paso(-1)}><${Icono} n="izq" /></button><div class="actual"><strong>${modo === 'mes' ? L.nombreMes(ini) : `${L.fechaCorta(ini)} – ${L.fechaCorta(L.sumar(ini, 6))}`}</strong></div><button type="button" class="redondo" aria-label="Siguiente" onClick=${() => paso(1)}><${Icono} n="der" /></button></div>`;
}
const Dato = ({ t, v, s }) => html`<div><dt>${t}</dt><dd>${v}${s && html`<small>${s}</small>`}</dd></div>`;
export function Gastos({ par }) {
  const S = useDatos(), [v, setV] = useState(par.vista || 'gastos'), [modo, setM] = useState('mes'), [ini, setI] = useState(L.hoy().slice(0, 8) + '01'), [filtro, setF] = useState('todos');
  const fin = modo === 'mes' ? finMes(ini) : L.sumar(ini, 6), r = L.resumen(S, ini, fin), s = L.saldo(S), N = p => L.nombreDe(S, p);
  const orden = xs => [...xs].sort((a, b) => a.fecha < b.fecha ? 1 : -1), max = Math.max(1, ...Object.values(r.cat));
  const gs = orden(r.gastos.filter(g => filtro === 'todos' || (filtro === 'compartidos') === g.compartido)), liq = orden(S.liquidaciones.filter(x => x.fecha >= ini && x.fecha <= fin));
  const m = L.resumenMovilidad(S, ini, fin), movs = orden(S.movilidad.filter(x => x.fecha >= ini && x.fecha <= fin));
  return html`<${Pestanas} et="Vista" op=${[['gastos', 'Gastos'], ['movilidad', 'Movilidad']]} v=${v} set=${setV} />
    ${v === 'gastos' ? html`<div class=${`saldo ${s ? 'p' + (s > 0 ? 2 : 1) : ''}`}><small>Saldo entre los dos</small><strong>${textoSaldo(S)}</strong><${Boton} tipo="peq" onClick=${() => hojaPago(S)}>Registrar pago<//></div>
      <${Boton} tipo="pri" onClick=${() => hojaGasto()}>Añadir gasto<//>
      <${Periodo} modo=${modo} setM=${setM} ini=${ini} setI=${setI} />
      <dl class="datos"><${Dato} t="Total" v=${L.euros(r.total)} /><${Dato} t="Compartido" v=${L.euros(r.compartido)} s=${`${L.euros(r.compartido / 2)} cada uno`} />
        ${[1, 2].map(p => html`<${Dato} t=${`Ha pagado ${N(p)}`} v=${L.euros(r.pagado[p])} s=${`${L.euros(r.compartidoPor[p])} compartido, ${L.euros(r.personal[p])} personal`} />`)}</dl>
      ${r.total > 0 && html`<${Seccion} titulo="Por categoría"><div class="barras">${Object.entries(r.cat).sort((a, b) => b[1] - a[1]).map(([k, x]) => html`<div><span>${CATG[k]}</span><i><b style=${{ width: x / max * 100 + '%' }}></b></i><span class="cant">${L.euros(x)}</span></div>`)}</div><//>`}
      <${Seccion} titulo="Movimientos"><div class="opciones filtro">${[['todos', 'Todos'], ['compartidos', 'Compartidos'], ['personales', 'Personales']].map(([k, t]) => html`<button type="button" aria-pressed=${filtro === k} onClick=${() => setF(k)}>${t}</button>`)}</div><div class="lista">${gs.map(g => html`<${FilaGasto} key=${g.id} S=${S} g=${g} />`)}
        ${filtro !== 'personales' && liq.map(x => html`<div class="fila" key=${x.id}><span class=${`barra p${x.de}`}></span><span class="crece"><strong>Pago a ${N(3 - x.de)}</strong><small>${L.fechaCorta(x.fecha)} · de ${N(x.de)}</small></span><span class="cant">${L.euros(x.importe)}</span><${Borrar} texto="Anular" onClick=${() => borrar('liquidaciones', x.id)} /></div>`)}</div>${!gs.length && !liq.length && html`<${Vacio}>Sin gastos en este periodo.<//>`}<//>`
      : html`<div class="cuatro">${[['gasolina', 'Repostaje'], ['bus', 'Autobús'], ['llevada', 'Me lleva'], ['coche', 'Gasto coche']].map(([k, t]) => html`<${Boton} onClick=${() => hojaMov(k)}>${t}<//>`)}</div>
      <${Periodo} modo=${modo} setM=${setM} ini=${ini} setI=${setI} />
      <dl class="datos"><${Dato} t="Movilidad en total" v=${L.euros(m.total)} /><${Dato} t="Gasolina" v=${L.euros(m.gasolina)} s=${m.litros ? `${m.litros.toLocaleString('es-ES')} l` : ''} /><${Dato} t="Mantener el coche" v=${L.euros(m.coche)} s="gasolina incluida" /><${Dato} t="Transporte público" v=${L.euros(m.bus)} s=${`${m.viajesBus} ${m.viajesBus === 1 ? 'viaje' : 'viajes'}`} /><${Dato} t="Viajes en coche juntos" v=${m.llevadas} /><${Dato} t="Consumo medio" v=${m.consumo ? `${m.consumo.toLocaleString('es-ES', { maximumFractionDigits: 1 })} l/100 km` : '–'} s=${m.consumo ? '' : 'con dos repostajes con km y litros'} /></dl>
      <${Seccion} titulo="Registros"><div class="lista">${movs.map(x => { const g = S.gastos.find(q => q.movilidad_id === x.id); return html`<button type="button" class="fila" key=${x.id} onClick=${() => hojaMov(null, x)}><span class=${`barra p${x.persona}`}></span><span class="crece"><strong>${TIPOM[x.tipo]}</strong><small>${[L.fechaCorta(x.fecha), x.trayecto, x.litros && `${(+x.litros).toLocaleString('es-ES')} l`, x.km && `${x.km.toLocaleString('es-ES')} km`, x.nota].filter(Boolean).join(' · ')}</small></span>${g && html`<span class="cant">${L.euros(g.importe)}<small>${g.compartido ? 'compartido' : 'personal'}</small></span>`}</button>`; })}</div>${!movs.length && html`<${Vacio}>Sin registros en este periodo.<//>`}<//>`}`;
}
