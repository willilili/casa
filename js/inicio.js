import { html, useMemo } from './lib.js';
import * as L from './logica.js';
import { useDatos } from './datos.js';
import { Icono, Boton, Persona, Seccion, Vacio } from './ui.js';
import { FilaBloque, hojaTurnos } from './calendario.js';
import { hojaComida, hojaHoy, Quien } from './comidas.js';
import { hojaProducto } from './despensa.js';
import { TareasHoy } from './casa.js';
import { textoSaldo } from './gastos.js';

const A = 360, B = 1500, pct = m => (Math.min(Math.max(m, A), B) - A) / (B - A) * 100;
// El día de los dos en paralelo: ocupado con color, coincidencias libres debajo
function DiaDeLosDos({ S, f }) {
  const ahora = L.ahoraMin(), j = L.huecos(S, f, 0);
  const prox = p => { const b = L.bloquesDia(S, f, p).filter(b => b.fin > ahora && !b.hecha)[0]; return b ? `${b.ini <= ahora ? 'Ahora' : L.hora(b.ini)}: ${b.titulo}` : 'Nada más hoy'; };
  return html`<div class="dia-dos">${[1, 2].map(p => html`<div class="linea"><div class="fila-entre"><${Persona} S=${S} p=${p} /><span>${prox(p)}</span></div><div class="carril">${L.bloquesDia(S, f, p).map(b => html`<i class=${`p${b.persona} ${['trabajo', 'clase', 'cita'].includes(b.tipo) ? 'firme' : 'flex'}`} style=${{ left: pct(b.ini) + '%', width: Math.max(1, pct(b.fin) - pct(b.ini)) + '%' }}></i>`)}${ahora >= A && html`<u style=${{ left: pct(ahora) + '%' }}></u>`}</div></div>`)}
    <div class="escala" aria-hidden="true">${[8, 12, 16, 20, 24].map(h => html`<span style=${{ left: pct(h * 60) + '%' }}>${h === 24 ? 0 : h}</span>`)}</div>
    <p>${j.length ? html`Coincidís libres: <strong>${j.map(([a, b]) => `${L.hora(a)}–${L.hora(b)}`).join(', ')}</strong>` : 'Hoy ya no coincidís libres.'}</p></div>`;
}
export function Inicio() {
  const S = useDatos(), H = L.hoy(), lunes = L.lunesDe(H), sig = L.sumar(lunes, 7), dom = L.sumar(lunes, 6);
  const mover = useMemo(() => L.proponerSemana(S, lunes).filter(o => o.tipo === 'mover').length, [S, H]);
  const cambios = useMemo(() => L.cambiosLista(S, lunes).total, [S, H]);
  const sinTurnos = l => !S.eventos.some(e => e.tipo === 'trabajo' && e.persona === S.yo && e.fecha >= l && e.fecha <= L.sumar(l, 6));
  const avisos = [];
  if (L.diaSemana(H) >= 6 && sinTurnos(sig)) avisos.push(['Añade tus turnos de la semana que viene', 'Añadir', () => hojaTurnos(sig, S.yo)]);
  else if (L.diaSemana(H) < 6 && sinTurnos(lunes)) avisos.push(['No has puesto tus turnos de esta semana', 'Añadir', () => hojaTurnos(lunes, S.yo)]);
  else if (L.diaSemana(H) === 7 && !S.eventos.some(e => ['compra', 'cocina'].includes(e.tipo) && e.fecha >= sig && e.fecha <= L.sumar(sig, 6))) avisos.push(['Ya podéis organizar la semana que viene', 'Ver', () => { location.hash = `calendario/organizar/${sig}`; }]);
  if (mover) avisos.push([`${mover} ${mover === 1 ? 'cosa pendiente o que choca' : 'cosas pendientes o que chocan'} con un horario`, 'Revisar', () => { location.hash = 'calendario/organizar'; }]);
  if (cambios) avisos.push([`${cambios} ${cambios === 1 ? 'cambio' : 'cambios'} en la compra según el menú`, 'Revisar', () => { location.hash = 'compra'; }]);
  const comidas = L.MOMENTOS.map(m => [m, S.comidas.filter(c => c.fecha === H && c.momento === m)]);
  const cad = L.porCaducar(S, 4), falta = L.deSemana(S, lunes).filter(i => i.estado === 'pendiente'), compra = S.eventos.filter(e => e.tipo === 'compra' && e.fecha >= H).sort((a, b) => a.fecha < b.fecha ? -1 : 1)[0];
  const r = L.resumen(S, lunes, dom);
  const prox = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(n => L.sumar(H, n)).flatMap(f => L.bloquesDia(S, f).filter(b => ['cita', 'personal', 'pareja'].includes(b.tipo)).map(b => ({ b, f }))).slice(0, 5);
  const manana = L.sumar(H, 1), bm = L.bloquesDia(S, manana);
  return html`<${DiaDeLosDos} S=${S} f=${H} />
    ${avisos.map(([t, b, f]) => html`<div class="franja destaca" key=${t}><span class="crece">${t}</span><button type="button" class="enlace" onClick=${f}>${b}</button></div>`)}
    <${Seccion} titulo="Qué comemos hoy" accion=${html`<a class="enlace" href="#comidas">Menú</a>`}><div class="lista">${comidas.map(([m, cs]) => (cs.length || m === 'comida' || m === 'cena') && html`<div class="fila" key=${m}><span class="crece"><small class="cap">${m}</small>${cs.length ? cs.map(c => html`<button type="button" class=${`plano ${c.hecha ? 'tachado' : ''}`} onClick=${() => hojaComida(c)}><strong>${c.sobras_de ? 'Sobras: ' : ''}${c.titulo}</strong></button>`) : html`<span class="suave">Sin planificar</span>`}</span><${Quien} S=${S} f=${H} m=${m} /></div>`)}</div><${Boton} onClick=${hojaHoy}>¿Qué hacemos hoy?<//><//>
    <${Seccion} titulo="Tareas de hoy" accion=${html`<a class="enlace" href="#casa">Casa</a>`}><${TareasHoy} S=${S} /><//>
    <${Seccion} titulo="Compra" accion=${html`<a class="enlace" href="#compra">Lista</a>`}><div class="lista"><div class="fila"><span class="crece"><strong>${falta.length ? `Faltan ${falta.length} ${falta.length === 1 ? 'producto' : 'productos'}` : 'No falta nada en la lista'}</strong>${falta.length > 0 && html`<small>${falta.slice(0, 6).map(i => i.nombre).join(', ')}${falta.length > 6 ? '…' : ''}</small>`}<small>${compra ? `Próxima compra: ${L.fechaLarga(compra.fecha)}, ${compra.inicio.slice(0, 5)} · ${L.nombreDe(S, compra.persona)}` : 'Sin día de compra asignado'}</small></span></div></div><//>
    ${cad.length > 0 && html`<${Seccion} titulo="Caduca pronto" accion=${html`<a class="enlace" href="#despensa">Despensa</a>`}><div class="lista">${cad.slice(0, 5).map(i => html`<button type="button" class="fila" key=${i.id} onClick=${() => hojaProducto(i)}><span class="crece"><strong>${i.nombre}</strong></span><small class="alerta">${L.caducaTexto(i)}</small></button>`)}</div><//>`}
    <${Seccion} titulo="Gastos de la semana" accion=${html`<a class="enlace" href="#gastos">Gastos</a>`}><div class="lista"><div class="fila"><span class="crece"><strong>${L.euros(r.total)}</strong><small>${L.euros(r.compartido)} compartidos</small></span><small>${textoSaldo(S)}</small></div></div><//>
    <${Seccion} titulo="Mañana" accion=${html`<a class="enlace" href="#calendario">Calendario</a>`}><div class="lista">${bm.length ? bm.map(b => html`<${FilaBloque} key=${b.id} S=${S} b=${b} f=${manana} />`) : html`<${Vacio}>Nada apuntado.<//>`}</div><//>
    ${prox.length > 0 && html`<${Seccion} titulo="Próximos compromisos"><div class="lista">${prox.map(({ b, f }) => html`<div class="fila" key=${b.id}><span class=${`barra p${b.persona}`}></span><span class="crece"><strong>${b.titulo}</strong><small>${L.fechaLarga(f)}, ${L.hora(b.ini)} · ${L.nombreDe(S, b.persona)}</small></span></div>`)}</div><//>`}`;
}
