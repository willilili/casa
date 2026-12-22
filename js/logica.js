// Lógica de la casa: funciones puras, sin pantalla ni red.
// S = { miembros, horarios_fijos, pausas, eventos, tareas, sesiones, recetas, presencias, comidas,
//       inventario, lista, compras, gastos, liquidaciones, movilidad, decisiones }

// ---------- Fechas y horas ----------
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const hoy = () => iso(new Date());
export const ahoraMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const aFecha = f => new Date(f + 'T12:00:00');
export const sumar = (f, n) => { const d = aFecha(f); d.setDate(d.getDate() + n); return iso(d); };
export const diaSemana = f => (aFecha(f).getDay() + 6) % 7 + 1;
export const lunesDe = f => sumar(f, 1 - diaSemana(f));
export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 864e5);
export const semanaDe = lunes => [0, 1, 2, 3, 4, 5, 6].map(i => sumar(lunes, i));
export const min = t => { const [h, m] = t.split(':'); return +h * 60 + +m; };
export const hora = m => { m = ((m % 1440) + 1440) % 1440; return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; };
const fmt = (o) => new Intl.DateTimeFormat('es-ES', o);
const F1 = fmt({ weekday: 'long' }), F2 = fmt({ day: 'numeric', month: 'long' }), F3 = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), F4 = fmt({ month: 'long', year: 'numeric' });
export const nombreDia = f => F1.format(aFecha(f));
export const fechaCorta = f => F2.format(aFecha(f));
export const fechaLarga = f => F3.format(aFecha(f));
export const nombreMes = f => F4.format(aFecha(f));

// ---------- Textos y cantidades ----------
export const clave = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
  .split(/\s+/).filter(w => w && !['de', 'del', 'la', 'el', 'en', 'con'].includes(w))
  .map(w => w.length > 3 ? w.replace(/(es|s|e)$/, '') : w).join(' ');
const FACTOR = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000], ud: ['ud', 1], 'ración': ['ración', 1] };
export const aBase = (c, u) => ({ c: +c * FACTOR[u][1], u: FACTOR[u][0] });
export const desdeBase = (c, u) => c / FACTOR[u][1];
const redondo = (n, d = 3) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;
export const cantidadTexto = (c, u) => {
  c = +c;
  if (u === 'g' && c >= 1000) { c /= 1000; u = 'kg'; }
  if (u === 'ml' && c >= 1000) { c /= 1000; u = 'l'; }
  const n = c.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  return u === 'ración' ? `${n} ${c === 1 ? 'ración' : 'raciones'}` : `${n} ${u}`;
};
const paraComprar = (c, u) => {
  c = u === 'ud' ? Math.ceil(redondo(c, 2)) : Math.ceil(redondo(c, 1));
  if (u === 'g' && c >= 1000) return { cantidad: c / 1000, unidad: 'kg' };
  if (u === 'ml' && c >= 1000) return { cantidad: c / 1000, unidad: 'l' };
  return { cantidad: c, unidad: u };
};
export const euros = n => (+n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });

// ---------- Horarios ----------
const FIRMES = ['trabajo', 'clase', 'cita'];
const FLEXIBLES = ['estudio', 'compra', 'cocina', 'descanso', 'pareja'];
export const miembro = (S, p) => S.miembros.find(m => m.persona === p) || { persona: p, nombre: p === 1 ? 'Persona 1' : 'Mi pareja', traslado_min: 20, hora_desde: '08:30', hora_hasta: '22:00', max_min_dia: 75, estudio_min_semana: 0 };
export const nombreDe = (S, p) => p === 0 ? 'Los dos' : miembro(S, p).nombre;

const finDe = (i, f) => { const a = min(i), b = min(f); return b <= a ? b + 1440 : b; };
const pausado = (S, h, f) => S.pausas.some(x => x.horario_id === h.id && x.desde <= f && x.hasta >= f);

// Bloques que empiezan ese día para una persona (0 = todos)
export function bloquesDia(S, f, p = 0) {
  const out = [], d = diaSemana(f), va = x => !p || x === 0 || x === p;
  for (const h of S.horarios_fijos)
    if (va(h.persona) && h.dias.includes(d) && !(h.desde && f < h.desde) && !(h.hasta && f > h.hasta) && !pausado(S, h, f))
      out.push({ fuente: 'fijo', ref: h, id: h.id, persona: h.persona, tipo: h.tipo, titulo: h.titulo, ini: min(h.inicio), fin: finDe(h.inicio, h.fin), traslado: h.traslado_min });
  for (const e of S.eventos)
    if (e.fecha === f && va(e.persona))
      out.push({ fuente: 'evento', ref: e, id: e.id, persona: e.persona, tipo: e.tipo, titulo: e.titulo, ini: min(e.inicio), fin: finDe(e.inicio, e.fin), traslado: e.traslado_min });
  for (const s of S.sesiones)
    if (s.fecha === f && s.inicio && va(s.persona)) {
      const t = S.tareas.find(x => x.id === s.tarea_id);
      if (t) out.push({ fuente: 'sesion', ref: s, id: s.id, persona: s.persona, tipo: 'tarea', titulo: t.nombre, ini: min(s.inicio), fin: min(s.inicio) + t.minutos, hecha: s.hecha });
    }
  return out.sort((a, b) => a.ini - b.ini);
}
const trasladoDe = (S, b, p) => b.traslado ?? (FIRMES.includes(b.tipo) ? miembro(S, p).traslado_min : 0);

function ocupado(S, f, p, colchon = 0) {
  const r = [];
  for (const b of bloquesDia(S, f, p)) {
    const t = trasladoDe(S, b, p), des = ['trabajo', 'clase'].includes(b.tipo) ? colchon : 0;
    r.push([b.ini - t, b.fin + t + des]);
  }
  for (const b of bloquesDia(S, sumar(f, -1), p)) {
    const fin = b.fin + trasladoDe(S, b, p) - 1440;
    if (fin > 0) r.push([0, fin]);
  }
  return r.sort((a, b) => a[0] - b[0]);
}
const restar = (a, b, occ) => {
  const out = []; let c = a;
  for (const [x, y] of occ) { if (x > c) out.push([c, Math.min(x, b)]); c = Math.max(c, y); if (c >= b) break; }
  if (c < b) out.push([c, b]);
  return out.filter(([x, y]) => y - x >= 15);
};

// Huecos utilizables: horario de actividad de la persona, sin trabajo, traslados,
// 30 min de descanso al volver y 9 h de sueño si el turno anterior acabó tarde.
export function huecos(S, f, p) {
  if (p === 0) {
    const a = huecos(S, f, 1), b = huecos(S, f, 2), out = [];
    for (const [x, y] of a) for (const [u, v] of b) { const i = Math.max(x, u), j = Math.min(y, v); if (j - i >= 15) out.push([i, j]); }
    return out;
  }
  const m = miembro(S, p); let ini = min(m.hora_desde);
  for (const b of bloquesDia(S, sumar(f, -1), p))
    if (FIRMES.includes(b.tipo)) { const fin = b.fin + trasladoDe(S, b, p); if (fin > 1380) ini = Math.max(ini, fin - 1440 + 540); }
  if (f === hoy()) ini = Math.max(ini, Math.ceil(ahoraMin() / 15) * 15 + 15);
  const fin = min(m.hora_hasta);
  return ini >= fin ? [] : restar(ini, fin, ocupado(S, f, p, 30));
}
export function minutosFirmes(S, f, p) {
  return bloquesDia(S, f, p).filter(b => FIRMES.includes(b.tipo)).reduce((t, b) => t + b.fin - b.ini + 2 * trasladoDe(S, b, p), 0);
}
export const carga = (S, f, p) => { const m = minutosFirmes(S, f, p); return m === 0 ? 'libre' : m < 300 ? 'ligero' : m < 480 ? 'normal' : 'cargado'; };
const minTareas = (S, f, p) => S.sesiones.filter(s => s.fecha === f && (s.persona === 0 || s.persona === p))
  .reduce((t, s) => { const x = S.tareas.find(q => q.id === s.tarea_id); return t + (x && x.grupo !== 'diaria' ? x.minutos : 0); }, 0);
// Minutos razonables de tareas: nunca todo el tiempo libre.
export function capacidad(S, f, p) {
  const libre = huecos(S, f, p).reduce((t, [a, b]) => t + b - a, 0);
  const max = miembro(S, p).max_min_dia * { libre: 1, ligero: .8, normal: .5, cargado: 0 }[carga(S, f, p)];
  return Math.max(0, Math.round(Math.min(max, libre * .4)) - minTareas(S, f, p));
}
const redondear15 = n => Math.ceil(n / 15) * 15;
function encajar(hs, dur, pref) {
  let mejor = null;
  for (const [a, b] of hs) {
    const i0 = redondear15(a), max = Math.floor((b - dur) / 15) * 15;
    if (max < i0) continue;
    const i = Math.min(Math.max(pref, i0), max), d = Math.abs(i - pref);
    if (!mejor || d < mejor.d) mejor = { i, d };
  }
  return mejor && mejor.i;
}

// ---------- Tareas ----------
export function estadoTarea(S, t) {
  const ses = S.sesiones.filter(s => s.tarea_id === t.id);
  const hechas = ses.filter(s => s.hecha).map(s => s.fecha).sort();
  const pend = ses.filter(s => !s.hecha).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  const ultima = hechas.at(-1) || null;
  const proxima = t.grupo === 'unica' && ultima ? null : ultima ? sumar(ultima, t.cada_dias) : t.creada;
  return { ultima, proxima, pendiente: pend[0] || null, pendientes: pend, historial: hechas.reverse() };
}
export function turnoDiario(S, t, f) {
  if (t.asignada != null) return t.asignada;
  const a = minutosFirmes(S, f, 1), b = minutosFirmes(S, f, 2);
  if (Math.abs(a - b) > 120) return a < b ? 1 : 2;
  const n = S.tareas.filter(x => x.grupo === 'diaria').map(x => x.id).sort().indexOf(t.id);
  return (diasEntre('2026-01-01', f) + n) % 2 ? 2 : 1;
}

// ---------- Propuesta semanal ----------
export function proponerSemana(S0, lunes) {
  const H = hoy(), dias = semanaDe(lunes).filter(f => f >= H), out = [];
  if (!dias.length) return out;
  const todos = semanaDe(lunes), dom = todos[6];
  const S = { ...S0, eventos: [...S0.eventos], sesiones: [...S0.sesiones] };
  const rechazada = c => S0.decisiones.some(d => d.clave === c);
  const N = p => nombreDe(S, p);
  const libreDos = f => carga(S, f, 1) === 'libre' && carga(S, f, 2) === 'libre';
  const hay = (tipo, p) => S.eventos.some(e => e.tipo === tipo && e.fecha >= lunes && e.fecha <= dom && (p === undefined || e.persona === p || e.persona === 0));

  // 1. Lo ya aceptado que ahora choca con un turno, o tareas que se quedaron sin hacer
  for (const f of dias) for (const p of [1, 2]) {
    const bs = bloquesDia(S, f, p), firmes = bs.filter(b => FIRMES.includes(b.tipo));
    for (const b of bs) {
      if (b.hecha || (b.fuente === 'evento' ? !FLEXIBLES.includes(b.tipo) : b.fuente !== 'sesion')) continue;
      const x = firmes.find(q => { const t = trasladoDe(S, q, p); return q.ini - t < b.fin && b.ini < q.fin + t; });
      if (!x || out.some(o => o.refId === b.id)) continue;
      const tabla = b.fuente === 'evento' ? 'eventos' : 'sesiones';
      S[tabla] = S[tabla].filter(e => e.id !== b.id);
      mover(b, tabla, `Ahora coincide con «${x.titulo}» de ${N(p)}.`, dias.filter(d => d >= f).concat(dias.filter(d => d < f)));
    }
  }
  if (dias[0] === H) for (const s of S0.sesiones) {
    const t = S.tareas.find(q => q.id === s.tarea_id);
    if (!t || !t.activa || s.hecha || s.fecha >= H || t.grupo === 'diaria') continue;
    S.sesiones = S.sesiones.filter(e => e.id !== s.id);
    mover({ id: s.id, titulo: t.nombre, persona: s.persona, ini: s.inicio ? min(s.inicio) : 660, fin: (s.inicio ? min(s.inicio) : 660) + t.minutos }, 'sesiones', `Quedó pendiente el ${nombreDia(s.fecha)}.`, dias);
  }
  function mover(b, tabla, motivo, ds) {
    const dur = b.fin - b.ini;
    for (const f of ds) {
      const i = encajar(huecos(S, f, b.persona), dur, b.ini);
      if (i == null) continue;
      const cambios = tabla === 'eventos' ? { fecha: f, inicio: hora(i), fin: hora(i + dur) } : { fecha: f, inicio: hora(i) };
      const orig = S0[tabla].find(e => e.id === b.id), c = `mover:${b.id}:${orig.fecha}:${f}`;
      S[tabla].push({ ...orig, ...cambios });
      if (!rechazada(c)) out.push({ clave: c, refId: b.id, tipo: 'mover', titulo: `Mover: ${b.titulo}`, fecha: f, ini: i, fin: i + dur, persona: b.persona, motivo, tabla, id: b.id, fila: cambios });
      return;
    }
  }
  const evento = (c, tipo, titulo, f, i, dur, p, motivo) => {
    const fila = { tipo, titulo, fecha: f, inicio: hora(i), fin: hora(i + dur), persona: p, traslado_min: 0, nota: '' };
    S.eventos.push({ id: 'tmp' + c, ...fila });
    out.push({ clave: c, tipo, titulo, fecha: f, ini: i, fin: i + dur, persona: p, motivo, tabla: 'eventos', fila });
  };
  const elegir = (ds, p, dur, pref, puntos) => {
    let m = null;
    for (const f of ds) { const i = encajar(huecos(S, f, p), dur, pref); if (i == null) continue; const s = puntos(f, i); if (!m || s > m.s) m = { f, i, s }; }
    return m;
  };

  // 2. Primero se reserva la vida: tiempo juntos y descanso
  let c = `pareja:${lunes}`;
  if (!hay('pareja') && !rechazada(c)) {
    const m = elegir(dias, 0, 120, 1200, (f, i) => (libreDos(f) ? 3 : 0) + (diaSemana(f) >= 5 ? 1 : 0) + (i >= 1080 ? 2 : 0));
    if (m) evento(c, 'pareja', 'Tiempo juntos', m.f, m.i, 120, 0, libreDos(m.f) ? 'Los dos tenéis el día libre.' : 'Coincidís libres a esa hora.');
  }
  for (const p of [1, 2]) {
    c = `descanso:${p}:${lunes}`;
    if (hay('descanso', p) || rechazada(c)) continue;
    const m = elegir(dias, p, 120, 1020, f => -minutosFirmes(S, f, p) / 60 - (S.eventos.some(e => e.fecha === f && e.tipo === 'pareja') ? 3 : 0));
    if (m) evento(c, 'descanso', 'Descanso', m.f, m.i, 120, p, `Dos horas sin tareas, reservadas para ${N(p)}.`);
  }

  // 3. Compra
  c = `compra:${lunes}`;
  if (!hay('compra') && !rechazada(c)) {
    const antes = f => -dias.indexOf(f) * .7;
    let m = elegir(dias, 0, 75, 660, f => 6 + (libreDos(f) ? 3 : 0) + antes(f)), p = 0;
    for (const q of [1, 2]) {
      const n = elegir(dias, q, 75, 660, f => (miembro(S, q).tiene_coche ? 3 : 0) + { libre: 3, ligero: 2, normal: 0, cargado: -4 }[carga(S, f, q)] + antes(f));
      if (n && (!m || n.s > m.s)) { m = n; p = q; }
    }
    if (m) evento(c, 'compra', 'Hacer la compra', m.f, m.i, 75, p,
      p === 0 ? (libreDos(m.f) ? 'Tenéis los dos el día libre: podéis ir juntos.' : 'Coincidís libres y podéis ir juntos.')
        : `${N(p)} tiene un hueco amplio${miembro(S, p).tiene_coche ? ' y va en coche' : ''}.`);
  }

  // 4. Cocinar para varios días
  c = `cocina:${lunes}`;
  if (!hay('cocina') && !rechazada(c)) {
    const compra = S.eventos.filter(e => e.tipo === 'compra' && e.fecha >= lunes && e.fecha <= dom).map(e => e.fecha).sort()[0];
    let m = null, p = 0;
    for (const q of [1, 2]) {
      const n = elegir(dias, q, 90, 1080, f => ({ libre: 3, ligero: 2, normal: 0, cargado: -5 }[carga(S, f, q)]) + (compra && f >= compra ? 2 : 0) - Math.abs(dias.indexOf(f) - Math.max(0, dias.indexOf(compra))) * .5 - (S.eventos.some(e => e.fecha === f && e.tipo === 'compra' && (e.persona === q)) ? .6 : 0));
      if (n && (!m || n.s > m.s)) { m = n; p = q; }
    }
    if (m) evento(c, 'cocina', 'Cocinar para varios días', m.f, m.i, 90, p, compra && m.f >= compra ? 'Después de la compra y con tiempo suficiente.' : 'Es el hueco más tranquilo para cocinar.');
  }

  // 5. Estudio flexible
  for (const p of [1, 2]) {
    let faltan = miembro(S, p).estudio_min_semana - S.eventos.filter(e => e.tipo === 'estudio' && e.persona === p && e.fecha >= lunes && e.fecha <= dom)
      .reduce((t, e) => t + finDe(e.inicio, e.fin) - min(e.inicio), 0);
    for (let n = 0; faltan >= 45 && n < 7; n++) {
      const dur = faltan >= 90 ? 90 : 60; c = `estudio:${p}:${lunes}:${n}`; faltan -= dur;
      if (rechazada(c)) continue;
      const m = elegir(dias.filter(f => !S.eventos.some(e => e.fecha === f && e.tipo === 'estudio' && e.persona === p)), p, dur, 600, f => -minutosFirmes(S, f, p) / 60);
      if (m) evento(c, 'estudio', 'Estudiar', m.f, m.i, dur, p, `Objetivo semanal de estudio de ${N(p)}.`);
    }
  }

  // 6. Limpieza: por urgencia, repartida según la capacidad de cada uno
  const cap = { 1: 30, 2: 30 }, hecho = { 1: 0, 2: 0 };
  for (const p of [1, 2]) for (const f of todos) { cap[p] += f >= H ? capacidad(S, f, p) : 0; hecho[p] += minTareas(S, f, p); }
  const lista = [];
  for (const t of S.tareas) {
    if (!t.activa || t.grupo === 'diaria') continue;
    const e = estadoTarea(S, t); if (!e.proxima) continue;
    let d = e.pendientes.length ? sumar(e.pendientes.at(-1).fecha, t.cada_dias) : e.proxima;
    if (t.grupo === 'unica' && e.pendientes.length) continue;
    for (let n = 0; d <= dom && n < 7; n++) {
      const meta = d < dias[0] ? dias[0] : d;
      lista.push({ t, n, meta, urg: (diasEntre(d, dom) + 1) / t.cada_dias + (t.cada_dias <= 7 ? 1 : 0) });
      if (t.grupo === 'unica') break;
      d = sumar(meta, t.cada_dias);
    }
  }
  lista.sort((a, b) => b.urg - a.urg || b.t.minutos - a.t.minutos);
  for (const { t, n, meta } of lista) {
    c = `tarea:${t.id}:${lunes}:${n}`;
    if (rechazada(c)) continue;
    const ligera = (hecho[1] / cap[1]) <= (hecho[2] / cap[2]) ? [1, 2] : [2, 1];
    const opciones = t.asignada == null ? ligera : t.asignada === 0 ? [0, ...ligera] : [t.asignada];
    for (const p of opciones) {
      const quienes = p ? [p] : [1, 2];
      const ds = dias.filter(f => quienes.every(q => capacidad(S, f, q) >= t.minutos) && !S.sesiones.some(s => s.tarea_id === t.id && s.fecha === f));
      const m = elegir(ds, p, t.minutos, 660, f => -Math.abs(diasEntre(meta, f)) * .3 - quienes.reduce((x, q) => x + minTareas(S, f, q), 0) / 30);
      if (!m) continue;
      const fila = { tarea_id: t.id, fecha: m.f, inicio: hora(m.i), persona: p, hecha: false };
      S.sesiones.push({ id: 'tmp' + c, ...fila });
      quienes.forEach(q => hecho[q] += t.minutos);
      const ult = estadoTarea(S0, t).ultima;
      out.push({ clave: c, tipo: 'tarea', titulo: t.nombre, fecha: m.f, ini: m.i, fin: m.i + t.minutos, persona: p, tabla: 'sesiones', fila,
        motivo: (ult ? `Última vez: ${fechaCorta(ult)}. ` : '') + (p === 0 ? 'Para hacerla juntos.' : t.asignada == null ? 'Le queda más margen esta semana.' : `Asignada a ${N(p)}.`) });
      break;
    }
  }
  return out.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.ini - b.ini);
}

// ---------- Comidas ----------
export const MOMENTOS = ['desayuno', 'comida', 'cena'];   // la base de datos admite también 'merienda', que no se muestra
const VENTANA = { desayuno: [420, 630, 20], comida: [780, 960, 40], merienda: [1020, 1170, 15], cena: [1200, 1410, 30] };
export function presencia(S, f, m, p) {
  const x = S.presencias.find(q => q.fecha === f && q.momento === m && q.persona === p);
  if (x) return { donde: x.donde, auto: false };
  const [a, b, d] = VENTANA[m];
  return { donde: restar(a, b, ocupado(S, f, p)).some(([i, j]) => j - i >= d) ? 'casa' : 'fuera', auto: true };
}
export const comensales = (S, c) => c.personas.filter(p => presencia(S, c.fecha, c.momento, p).donde !== 'fuera');
export const raciones = (S, c) => comensales(S, c).length + (c.raciones_extra || 0) +
  S.comidas.filter(x => x.sobras_de === c.id && !x.hecha).reduce((t, x) => t + comensales(S, x).length, 0);
const receta = (S, c) => S.recetas.find(r => r.id === c.receta_id);
const ordenComida = (a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : MOMENTOS.indexOf(a.momento) - MOMENTOS.indexOf(b.momento);
const crearLotes = S => S.inventario.map(i => ({ i, k: clave(i.nombre), ...aBase(i.cantidad, i.unidad) }))
  .sort((a, b) => (a.i.caduca || '9999') < (b.i.caduca || '9999') ? -1 : 1);
const sirve = (l, f) => !l.i.caduca || l.i.preferente || l.i.caduca >= f;
function gastar(lotes, nombre, c, u, f) {
  const k = clave(nombre), usos = [];
  for (const l of lotes) {
    if (c <= 1e-9) break;
    if (l.k !== k || l.u !== u || l.c <= 0 || !sirve(l, f)) continue;
    const x = Math.min(c, l.c); l.c -= x; c -= x; usos.push({ l, x });
  }
  return { falta: c > 1e-6 ? c : 0, usos };
}
// Qué se descontará de la despensa al marcar una comida como hecha
export function consumos(S, c) {
  const lotes = crearLotes(S), usa = [], falta = [];
  const apunta = usos => usos.forEach(({ l, x }) => usa.push({ id: l.i.id, nombre: l.i.nombre, unidad: l.i.unidad, cantidad: redondo(desdeBase(x, l.i.unidad)) }));
  if (c.sobras_de) {
    let n = comensales(S, c).length;
    for (const l of lotes) if (n > 0 && l.i.origen_comida === c.sobras_de && l.c > 0) { const x = Math.min(n, l.c); l.c -= x; n -= x; apunta([{ l, x }]); }
    return { usa, falta: n > 0 ? [{ nombre: 'Sobras', cantidad: n, unidad: 'ración' }] : [], sobran: 0 };
  }
  const r = receta(S, c), n = raciones(S, c);
  if (r) for (const g of r.ingredientes) {
    const b = aBase(g.cantidad * n / r.raciones, g.unidad), z = gastar(lotes, g.nombre, b.c, b.u, c.fecha);
    apunta(z.usos); if (z.falta) falta.push({ nombre: g.nombre, cantidad: redondo(z.falta), unidad: b.u });
  }
  return { usa, falta, sobran: n - comensales(S, c).length };
}

// ---------- Compra ----------
export function necesidades(S, semana) {
  const H = hoy(), dom = sumar(semana, 6), lotes = crearLotes(S), nec = new Map();
  const pon = (nombre, categoria, u, c, motivo) => {
    const k = clave(nombre) + '|' + u, x = nec.get(k) || { k, nombre, categoria, u, c: 0, motivos: new Set() };
    x.c += c; x.motivos.add(motivo); nec.set(k, x);
  };
  for (const c of S.comidas.filter(x => !x.hecha && !x.sobras_de && x.fecha >= H && x.fecha <= dom).sort(ordenComida)) {
    const r = receta(S, c); if (!r) continue;
    const n = raciones(S, c); if (!n) continue;
    for (const g of r.ingredientes) {
      const b = aBase(g.cantidad * n / r.raciones, g.unidad), z = gastar(lotes, g.nombre, b.c, b.u, c.fecha);
      if (z.falta && c.fecha >= semana) pon(g.nombre, g.categoria || 'otros', b.u, z.falta, c.titulo);
    }
  }
  const min_ = new Map();
  for (const l of lotes) {
    const k = l.k + '|' + l.u, x = min_.get(k) || { l, total: 0, minimo: null, reponer: 0 };
    if (sirve(l, H)) x.total += l.c;
    if (l.i.minimo != null) { x.minimo = Math.max(x.minimo ?? 0, aBase(l.i.minimo, l.i.unidad).c); x.reponer = Math.max(x.reponer, aBase(l.i.reponer || Math.max(+l.i.minimo, 1), l.i.unidad).c); x.l = l; }
    min_.set(k, x);
  }
  for (const x of min_.values()) if (x.minimo != null && x.total <= x.minimo) pon(x.l.i.nombre, x.l.i.categoria, x.l.u, x.reponer, 'Se está terminando');
  return [...nec.values()].map(x => {
    const otro = lotes.find(l => l.k === x.k.split('|')[0] && l.u !== x.u && l.c > 0);
    return { k: x.k, nombre: x.nombre, categoria: x.categoria, ...paraComprar(x.c, x.u), motivo: [...x.motivos].slice(0, 3).join(', ') + (otro ? ` · En casa hay ${cantidadTexto(otro.c, otro.u)}: compruébalo` : '') };
  });
}
export const deSemana = (S, semana) => S.lista.filter(x => x.semana === semana && !x.compra_id);
export function cambiosLista(S, semana) {
  const items = deSemana(S, semana), anadir = [], cambiar = [], vistos = new Set();
  const kDe = i => clave(i.nombre) + '|' + aBase(1, i.unidad).u;
  if (sumar(semana, 6) < hoy()) return { anadir, cambiar, quitar: [], total: 0 };
  for (const n of necesidades(S, semana)) {
    const suyos = items.filter(i => kDe(i) === n.k);
    suyos.forEach(i => vistos.add(i.id));
    if (!suyos.length) { anadir.push(n); continue; }
    const i = suyos.find(x => x.auto && !x.fijado && x.estado === 'pendiente');
    if (i && Math.abs(aBase(i.cantidad, i.unidad).c - aBase(n.cantidad, n.unidad).c) > .5e-2) cambiar.push({ item: i, ...n });
  }
  const quitar = items.filter(i => i.auto && !i.fijado && i.estado === 'pendiente' && !vistos.has(i.id));
  return { anadir, cambiar, quitar, total: anadir.length + cambiar.length + quitar.length };
}

// ---------- Propuesta de menú ----------
export function proponerMenu(S0, lunes, momentos = ['comida', 'cena']) {
  const H = hoy(), out = [], lotes = crearLotes(S0), S = { ...S0, comidas: [...S0.comidas] }, usadas = new Map(), ingr = new Set();
  const dom = sumar(lunes, 6);
  for (const c of S.comidas) if (diasEntre(c.fecha, lunes) <= 4 && c.fecha <= dom && c.receta_id && !c.sobras_de) {
    usadas.set(c.receta_id, (usadas.get(c.receta_id) || 0) + (c.fecha >= lunes ? 1 : .5));
    if (!c.hecha) receta(S, c)?.ingredientes.forEach(g => ingr.add(clave(g.nombre)));
  }
  for (const c of S.comidas.filter(x => !x.hecha && x.fecha >= H && !x.sobras_de && x.fecha <= dom).sort(ordenComida)) {
    const r = receta(S, c); if (r) for (const g of r.ingredientes) { const b = aBase(g.cantidad * raciones(S, c) / r.raciones, g.unidad); gastar(lotes, g.nombre, b.c, b.u, c.fecha); }
  }
  for (const f of semanaDe(lunes)) for (const m of momentos) {
    if (f < H || (f === H && ahoraMin() > VENTANA[m][1])) continue;
    const ya = S.comidas.filter(c => c.fecha === f && c.momento === m).flatMap(c => c.personas);
    const quien = [1, 2].filter(p => !ya.includes(p) && presencia(S, f, m, p).donde !== 'fuera');
    if (!quien.length) continue;
    const liados = quien.every(p => ['cargado', 'normal'].includes(carga(S, f, p)));
    const limite = m === 'desayuno' || m === 'merienda' ? 15 : liados ? 20 : quien.some(p => carga(S, f, p) === 'libre') ? 75 : 45;
    let mejor = null;
    const prueba = (s, x) => { if (!mejor || s > mejor.s) mejor = { s, ...x }; };
    // Sobras: raciones que ya están en la nevera o platos recientes que aguantan
    if (m === 'comida' || m === 'cena') for (const o of S.comidas) {
      const r = receta(S, o), d = diasEntre(o.fecha, f);
      if (!r || o.sobras_de || d < 0 || (d === 0 && ordenComida(o, { fecha: f, momento: m }) >= 0) || d > r.conserva_dias || !r.conserva_dias) continue;
      const reservadas = S.comidas.filter(c => c.sobras_de === o.id && !c.hecha).reduce((t, c) => t + comensales(S, c).length, 0);
      if (o.hecha) {
        const hay = S.inventario.filter(i => i.origen_comida === o.id && sirve({ i }, f)).reduce((t, i) => t + +i.cantidad, 0) - reservadas;
        if (hay >= quien.length) prueba(20, { o, r, motivo: 'Hay raciones guardadas en la nevera.' });
      } else if (o.fecha >= H && !reservadas && raciones(S, o) + quien.length <= Math.max(4, r.raciones))
        prueba(liados ? 7.5 : r.raciones > raciones(S, o) ? 4.5 : 1, { o, r, motivo: liados ? `Día con poco tiempo: aprovecháis lo del ${nombreDia(o.fecha)}.` : `Salen más raciones de «${r.nombre}» y no se tira nada.` });
    }
    for (const r of S.recetas) {
      if (!r.momentos.includes(m)) continue;
      let s = (r.habitual ? 1 : 0) - 5 * (usadas.get(r.id) || 0) + (r.id.charCodeAt(0) % 7) / 20, cubre = 0, comun = 0, cad = null;
      if (r.minutos > limite) s -= 9; else if (liados) s += (limite - r.minutos) / 20;
      for (const g of r.ingredientes) {
        const k = clave(g.nombre), l = lotes.find(q => q.k === k && q.c > 0 && sirve(q, f));
        if (l) { cubre++; if (l.i.caduca && diasEntre(H, l.i.caduca) <= 5) { s += 5; if (!cad) cad = l.i; } }
        if (ingr.has(k)) comun++;
      }
      if (r.ingredientes.length) s += 3 * cubre / r.ingredientes.length + Math.min(1.5, comun * .5);
      prueba(s, { r, motivo: cad ? `Usa ${cad.nombre.toLowerCase()}, que caduca el ${fechaCorta(cad.caduca)}.` : liados && r.minutos <= limite ? `Día con poco tiempo: se hace en ${r.minutos} min.` : cubre && cubre === r.ingredientes.length ? 'Ya tenéis todos los ingredientes.' : comun > 1 ? 'Comparte ingredientes con otras comidas.' : `${r.minutos} min de cocina.` });
    }
    if (!mejor || mejor.s < -8) continue;
    const fila = { id: crypto.randomUUID(), fecha: f, momento: m, personas: quien, receta_id: mejor.r.id, titulo: mejor.r.nombre, raciones_extra: 0, sobras_de: mejor.o?.id || null, hecha: false };
    S.comidas.push(fila);
    out.push({ clave: fila.id, fila, motivo: mejor.motivo, sobras: !!mejor.o });
    if (!mejor.o) {
      usadas.set(mejor.r.id, (usadas.get(mejor.r.id) || 0) + 1);
      for (const g of mejor.r.ingredientes) { ingr.add(clave(g.nombre)); const b = aBase(g.cantidad * quien.length / mejor.r.raciones, g.unidad); gastar(lotes, g.nombre, b.c, b.u, f); }
    }
  }
  return out;
}

// ---------- Sin menú: compra para la semana e ideas para hoy ----------
// Raciones que se comerán en casa y todavía no tienen plato ni sobras guardadas
export function racionesEnCasa(S, semana) {
  const H = hoy(), r = { 1: 0, 2: 0, total: 0, guardadas: 0 };
  for (const f of semanaDe(semana)) for (const m of ['comida', 'cena']) {
    if (f < H || (f === H && ahoraMin() > VENTANA[m][1])) continue;
    const ya = S.comidas.filter(c => c.fecha === f && c.momento === m).flatMap(c => c.personas);
    for (const p of [1, 2]) if (!ya.includes(p) && presencia(S, f, m, p).donde !== 'fuera') { r[p]++; r.total++; }
  }
  const f = semana > H ? semana : H, prometidas = S.comidas.filter(c => c.sobras_de && !c.hecha).reduce((t, c) => t + comensales(S, c).length, 0);
  r.guardadas = Math.min(r.total, Math.max(0, Math.floor(S.inventario.filter(i => i.unidad === 'ración' && sirve({ i }, f)).reduce((t, i) => t + +i.cantidad, 0)) - prometidas));
  r.total -= r.guardadas;
  return r;
}
// Despensa más lo apuntado en la lista de esa semana, menos lo que gastará el menú que ya haya
function lotesSemana(S, semana) {
  const lotes = [...crearLotes(S), ...deSemana(S, semana).filter(i => i.estado !== 'descartado').map(i => ({ i, k: clave(i.nombre), ...aBase(i.cantidad, i.unidad) }))], dom = sumar(semana, 6);
  for (const c of S.comidas.filter(x => !x.hecha && !x.sobras_de && x.fecha >= hoy() && x.fecha <= dom).sort(ordenComida)) {
    const r = receta(S, c); if (r) for (const g of r.ingredientes) { const b = aBase(g.cantidad * raciones(S, c) / r.raciones, g.unidad); gastar(lotes, g.nombre, b.c, b.u, c.fecha); }
  }
  return lotes;
}
const gastarPlato = (lotes, r, n, f) => r.ingredientes.map(g => { const b = aBase(g.cantidad * n / r.raciones, g.unidad); return { g, u: b.u, pide: b.c, ...gastar(lotes, g.nombre, b.c, b.u, f) }; });
const principal = r => r.momentos.some(m => m === 'comida' || m === 'cena') && r.ingredientes.length > 0;
// Platos sin día asignado, sin pasarse nunca de las raciones que se comerán en casa
export function platosSemana(S, semana, vuelta = 0, parte = 1) {
  const H = hoy(), f = semana > H ? semana : H, lotes = lotesSemana(S, semana), out = new Map(), carnes = new Set(), ingr = new Set();
  let queda = Math.ceil(racionesEnCasa(S, semana).total * parte);
  const buenas = S.recetas.filter(principal), rs = buenas.some(r => r.habitual) ? buenas.filter(r => r.habitual) : buenas;
  const liada = semanaDe(semana).filter(d => d >= H).every(d => [1, 2].some(p => ['cargado', 'normal'].includes(carga(S, d, p))));
  const giro = Math.round(diasEntre('2026-01-05', semana) / 7) + vuelta * 3;
  while (queda > 0) {
    let mejor = null;
    rs.forEach((r, i) => {
      const n = r.raciones >= 4 && r.conserva_dias >= 3 ? r.raciones : Math.min(2, queda), veces = out.get(r.id)?.veces || 0;
      if (n > queda || veces >= 2) return;
      let s = -4 * veces + ((i * 5 + giro * 3) % 7) / 3;
      if (S.comidas.some(c => c.receta_id === r.id && c.fecha < f && diasEntre(c.fecha, f) <= 4)) s -= 3;
      if (liada && r.minutos <= 20) s += 1;
      let hay = 0;
      for (const g of r.ingredientes) {
        const k = clave(g.nombre), l = lotes.find(q => q.k === k && q.c > 0 && sirve(q, f));
        if (l) { hay++; if (l.i.caduca && diasEntre(f, l.i.caduca) <= 5) s += 4; }
        if (g.categoria === 'carne') { if (carnes.has(k)) s -= 2; } else if (ingr.has(k)) s += .5;
      }
      s += 4 * hay / r.ingredientes.length;
      if (!mejor || s > mejor.s) mejor = { r, n, s };
    });
    if (!mejor) break;
    const { r, n } = mejor, x = out.get(r.id) || { id: r.id, n: 0, veces: 0 };
    x.n += n; x.veces++; out.set(r.id, x); queda -= n;
    gastarPlato(lotes, r, n, f);
    for (const g of r.ingredientes) (g.categoria === 'carne' ? carnes : ingr).add(clave(g.nombre));
  }
  return [...out.values()].map(({ id, n }) => ({ id, n }));
}
// Lo que falta comprar para esos platos
export function faltaPara(S, semana, platos) {
  const H = hoy(), f = semana > H ? semana : H, lotes = lotesSemana(S, semana), nec = new Map();
  for (const { id, n } of platos) {
    const r = S.recetas.find(x => x.id === id); if (!r || !n) continue;
    for (const { g, u, falta } of gastarPlato(lotes, r, n, f)) if (falta) {
      const k = clave(g.nombre) + '|' + u, x = nec.get(k) || { k, nombre: g.nombre, categoria: g.categoria || 'otros', u, c: 0, para: new Set() };
      x.c += falta; x.para.add(r.nombre); nec.set(k, x);
    }
  }
  return [...nec.values()].map(x => {
    const item = deSemana(S, semana).find(i => i.estado === 'pendiente' && clave(i.nombre) + '|' + aBase(1, i.unidad).u === x.k);
    return { k: x.k, nombre: x.nombre, categoria: x.categoria, item, faltan: paraComprar(x.c, x.u), ...paraComprar(x.c + (item ? aBase(item.cantidad, item.unidad).c : 0), x.u), motivo: x.para.size > 2 ? `${[...x.para].slice(0, 2).join(', ')} y ${x.para.size - 2} más` : [...x.para].join(', ') };
  });
}
// Hasta tres ideas para una comida de hoy: primero sobras, luego lo que se puede hacer con lo que hay
export function ideasPara(S, f, m, quien) {
  const n = quien.length, out = [], limite = quien.every(p => ['cargado', 'normal'].includes(carga(S, f, p))) ? 25 : 90;
  for (const o of S.comidas) {
    const r = o.hecha && !o.sobras_de && receta(S, o); if (!r) continue;
    const ls = S.inventario.filter(i => i.origen_comida === o.id && +i.cantidad > 0 && sirve({ i }, f));
    const hay = ls.reduce((t, i) => t + +i.cantidad, 0) - S.comidas.filter(c => c.sobras_de === o.id && !c.hecha).reduce((t, c) => t + comensales(S, c).length, 0);
    if (hay >= n) out.push({ s: 50, falta: [], motivo: `Hay ${cantidadTexto(hay, 'ración')} en la nevera.`, sobras: true, fila: { titulo: o.titulo, receta_id: o.receta_id, sobras_de: o.id, raciones_extra: 0 } });
  }
  for (const r of S.recetas) {
    if (!r.momentos.includes(m) || !r.ingredientes.length) continue;
    const base = lotesSemana({ ...S, lista: [] }, lunesDe(f)), copia = () => base.map(l => ({ ...l }));
    const z = gastarPlato(copia(), r, n, f), falta = z.filter(x => x.falta).map(x => x.g.nombre), hay = z.length - falta.length;
    if (!hay) continue;
    const cad = z.flatMap(x => x.usos).map(u => u.l.i).filter(i => i.caduca && diasEntre(f, i.caduca) <= 4).sort((a, b) => a.caduca < b.caduca ? -1 : 1)[0];
    const extra = r.raciones >= 4 && r.raciones > n && r.conserva_dias > 0 && !falta.length && gastarPlato(copia(), r, r.raciones, f).every(x => !x.falta) ? r.raciones - n : 0;
    const s = -6 * falta.length + (cad ? 5 : 0) + (r.habitual ? 2 : 0) - (r.minutos > limite ? 5 : 0) - (S.comidas.some(c => c.receta_id === r.id && c.fecha < f && diasEntre(c.fecha, f) <= 3) ? 3 : 0) - r.minutos / 60;
    out.push({ s, falta, minutos: r.minutos, motivo: (cad ? `Aprovecha ${cad.nombre.toLowerCase()}, que ${caducaTexto(cad)}. ` : '') + (falta.length ? `Falta: ${falta.join(', ').toLowerCase()}.` : 'Tenéis todo.') + (extra ? ` Salen ${extra} raciones más para guardar.` : ''), fila: { titulo: r.nombre, receta_id: r.id, sobras_de: null, raciones_extra: extra } });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 3);
}

export function porCaducar(S, dias = 3) {
  const lim = sumar(hoy(), dias);
  return S.inventario.filter(i => +i.cantidad > 0 && i.caduca && i.caduca <= lim).sort((a, b) => a.caduca < b.caduca ? -1 : 1);
}
export const caducaTexto = i => {
  const d = diasEntre(hoy(), i.caduca), v = i.preferente ? 'consumo preferente' : 'caduca';
  return d < 0 ? (i.preferente ? `Preferente pasado hace ${-d} d` : `Caducado hace ${-d} d`) : d === 0 ? `${v} hoy` : d === 1 ? `${v} mañana` : d < 8 ? `${v} en ${d} días` : `${v} ${fechaCorta(i.caduca)}`;
};

// ---------- Economía (en céntimos para no perder decimales) ----------
const cent = n => Math.round(+n * 100);
export function resumen(S, desde, hasta) {
  const g = S.gastos.filter(x => x.fecha >= desde && x.fecha <= hasta);
  const r = { total: 0, compartido: 0, pagado: { 1: 0, 2: 0 }, compartidoPor: { 1: 0, 2: 0 }, personal: { 1: 0, 2: 0 }, cat: {}, gastos: g };
  for (const x of g) {
    const c = cent(x.importe); r.total += c; r.pagado[x.pagador] += c; r.cat[x.categoria] = (r.cat[x.categoria] || 0) + c;
    if (x.compartido) { r.compartido += c; r.compartidoPor[x.pagador] += c; } else r.personal[x.pagador] += c;
  }
  const e = o => { for (const k in o) o[k] /= 100; };
  e(r.pagado); e(r.compartidoPor); e(r.personal); e(r.cat); r.total /= 100; r.compartido /= 100;
  return r;
}
// > 0: la persona 2 debe a la 1. < 0: al revés.
export function saldo(S) {
  let d = 0, l = 0;
  for (const g of S.gastos) if (g.compartido) d += g.pagador === 1 ? cent(g.importe) : -cent(g.importe);
  for (const x of S.liquidaciones) l += x.de === 1 ? cent(x.importe) : -cent(x.importe);
  const t = d / 2 + l;
  return (t < 0 ? -Math.floor(-t) : Math.floor(t)) / 100;
}
export function resumenMovilidad(S, desde, hasta) {
  const r = { gasolina: 0, coche: 0, bus: 0, total: 0, litros: 0, viajesBus: 0, llevadas: 0, consumo: null, km: 0 };
  const m = S.movilidad.filter(x => x.fecha >= desde && x.fecha <= hasta);
  for (const x of m) {
    if (x.tipo === 'llevada') r.llevadas++;
    if (x.tipo === 'bus') r.viajesBus++;
    if (x.tipo === 'gasolina') r.litros += +x.litros || 0;
  }
  for (const g of S.gastos.filter(x => x.fecha >= desde && x.fecha <= hasta)) {
    const x = S.movilidad.find(q => q.id === g.movilidad_id), tipo = x ? x.tipo : g.categoria === 'gasolina' ? 'gasolina' : g.categoria === 'transporte' ? 'bus' : null;
    if (!tipo) continue;
    const c = cent(g.importe); r.total += c;
    if (tipo === 'gasolina') r.gasolina += c;
    if (tipo === 'bus') r.bus += c; else r.coche += c;
  }
  for (const k of ['gasolina', 'coche', 'bus', 'total']) r[k] /= 100;
  // Consumo: litros entre el primer y el último repostaje con kilómetros
  const rep = S.movilidad.filter(x => x.tipo === 'gasolina' && x.km && x.litros).sort((a, b) => a.km - b.km);
  if (rep.length > 1 && rep.at(-1).km > rep[0].km) { r.km = rep.at(-1).km - rep[0].km; r.consumo = rep.slice(1).reduce((t, x) => t + +x.litros, 0) / r.km * 100; }
  return r;
}
