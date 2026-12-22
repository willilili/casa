import { html, render, useState, useEffect } from './lib.js';
import * as L from './logica.js';
import { sb, S as estado, TABLAS, useDatos, arrancar, sincronizar, reintentar, salir, actualizar, operacion, aviso, textoError } from './datos.js';
import { Icono, Boton, Pestanas, Formulario, Seccion, Hojas, hoja, cerrarTodas, h5 } from './ui.js';
import { Inicio } from './inicio.js';
import { Calendario, hojaFijos } from './calendario.js';
import { Comidas } from './comidas.js';
import { Compra } from './compra.js';
import { Casa } from './casa.js';
import { Despensa } from './despensa.js';
import { Gastos } from './gastos.js';

const SECC = [['inicio', 'Inicio', Inicio], ['calendario', 'Calendario', Calendario], ['comidas', 'Comidas', Comidas], ['compra', 'Compra', Compra], ['casa', 'Casa', Casa], ['despensa', 'Despensa', Despensa], ['gastos', 'Gastos', Gastos]];
const TITULO = { casa: 'Casa y limpieza', gastos: 'Gastos y movilidad', compra: 'Lista de la compra' };
const CODIGO = 'nuestra-casa:codigo';
const enlaceCodigo = () => { const m = location.hash.match(/^#unirse\/([\w-]+)/); if (m) { sessionStorage.setItem(CODIGO, m[1]); history.replaceState(null, '', location.pathname); } return sessionStorage.getItem(CODIGO) || ''; };

// ---------- Entrada ----------
const Puerta = ({ titulo, texto, children }) => html`<main class="puerta"><img src="iconos/icono-180.png" width="72" height="72" alt="" /><h1>${titulo}</h1>${texto && html`<p>${texto}</p>`}${children}</main>`;
function Acceso() {
  const cod = enlaceCodigo(), [modo, setM] = useState(cod ? 'crear' : 'entrar'), [correo, setC] = useState(''), [clave, setK] = useState(''), [nombre, setN] = useState(''), [err, setE] = useState(''), [oc, setO] = useState(false);
  const enviar = async e => {
    e.preventDefault(); if (oc) return; setE('');
    if (modo === 'crear' && !nombre.trim()) return setE('Escribe tu nombre.');
    if (modo === 'crear' && clave.length < 10) return setE('La contraseña necesita al menos 10 caracteres.');
    setO(true);
    try {
      const { data, error } = modo === 'crear' ? await sb.auth.signUp({ email: correo.trim(), password: clave, options: { data: { nombre: nombre.trim() } } }) : await sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
      if (error) setE(textoError(error));
      else if (!data.session) setE('Supabase pide confirmar el correo. Desactiva «Confirm email» como indica la guía, o abre el enlace que te ha llegado.');
      else if (nombre.trim()) sessionStorage.setItem('nuestra-casa:nombre', nombre.trim());
    } catch (x) { setE(textoError(x)); }
    setO(false);
  };
  return html`<${Puerta} titulo="Nuestra casa" texto=${cod ? 'Te han invitado. Crea tu cuenta para entrar.' : 'Horarios, comidas, compra y gastos de los dos.'}>
    <${Pestanas} et="Acceso" op=${[['entrar', 'Entrar'], ['crear', 'Crear cuenta']]} v=${modo} set=${m => { setM(m); setE(''); }} />
    <form class="form" onSubmit=${enviar}>
      ${modo === 'crear' && html`<div class="campo"><label for="n">Tu nombre</label><input id="n" autocomplete="given-name" value=${nombre} onInput=${e => setN(e.target.value)} /></div>`}
      <div class="campo"><label for="e">Correo</label><input id="e" type="email" required autocomplete="username" autocapitalize="none" value=${correo} onInput=${e => setC(e.target.value)} /></div>
      <div class="campo"><label for="k">Contraseña</label><input id="k" type="password" required autocomplete=${modo === 'crear' ? 'new-password' : 'current-password'} value=${clave} onInput=${e => setK(e.target.value)} />${modo === 'crear' && html`<small>Mínimo 10 caracteres.</small>`}</div>
      ${err && html`<p class="error" role="alert">${err}</p>`}<button class="btn pri" disabled=${oc}>${oc ? 'Un momento…' : modo === 'crear' ? 'Crear cuenta' : 'Entrar'}</button></form><//>`;
}
function SinHogar() {
  const S = useDatos(), cod = enlaceCodigo(), n0 = sessionStorage.getItem('nuestra-casa:nombre') || '', [m, setM] = useState(cod ? 'unir' : 'crear');
  const fin = async r => { if (r.ok) { sessionStorage.removeItem(CODIGO); await sincronizar(); } return false; };
  return html`<${Puerta} titulo="Vuestro hogar" texto="Uno de los dos lo crea y el otro entra con un código.">
    <${Pestanas} et="Hogar" op=${[['crear', 'Crear hogar'], ['unir', 'Tengo un código']]} v=${m} set=${setM} />
    ${m === 'crear' ? html`<${Formulario} key="a" cerrar=${() => { }} boton="Crear hogar" valores=${{ nombre: n0 }} campos=${[{ k: 'nombre', et: 'Tu nombre' }]} guardar=${async v => fin(await operacion('crear_hogar', { p_nombre: v.nombre }))} />`
      : html`<${Formulario} key="b" cerrar=${() => { }} boton="Entrar en el hogar" valores=${{ nombre: n0, codigo: cod }} campos=${[{ k: 'codigo', et: 'Código de invitación' }, { k: 'nombre', et: 'Tu nombre' }]} guardar=${async v => fin(await operacion('unirse', { p_codigo: v.codigo, p_nombre: v.nombre }))} />`}
    <p class="nota">Has entrado como ${S.correo}. <button type="button" class="enlace" onClick=${salir}>Salir</button></p><//>`;
}

// ---------- Ajustes ----------
const hojaPersona = m => hoja(m.nombre, cerrar => html`<${Formulario} cerrar=${cerrar} valores=${{ ...m, hora_desde: h5(m.hora_desde), hora_hasta: h5(m.hora_hasta), horas: String(m.estudio_min_semana / 60).replace('.', ',') }} campos=${[
  { k: 'nombre', et: 'Nombre' }, { k: 'tiene_coche', et: 'Se mueve en coche', tipo: 'si' }, { k: 'traslado_min', et: 'Minutos de trayecto habitual (ida)', tipo: 'num' },
  { k: 'hora_desde', et: 'Nada antes de las', tipo: 'hora', medio: true }, { k: 'hora_hasta', et: 'Nada después de las', tipo: 'hora', medio: true },
  { k: 'max_min_dia', et: 'Máximo de tareas al día (min)', tipo: 'num', nota: 'En días de trabajo la app propone menos, y nunca más del 40 % del tiempo libre.' },
  { k: 'horas', et: 'Horas de estudio flexible por semana', tipo: 'num', nota: '0 si no quieres que se propongan.' }]}
  guardar=${v => {
    if (L.min(v.hora_hasta) <= L.min(v.hora_desde)) return 'La hora final tiene que ser posterior a la inicial.';
    if (v.traslado_min > 180 || v.max_min_dia > 480 || v.horas > 60) return 'Algún número es demasiado alto.';
    return actualizar('miembros', m.id, { nombre: v.nombre.slice(0, 40), tiene_coche: v.tiene_coche, traslado_min: Math.round(v.traslado_min), hora_desde: v.hora_desde, hora_hasta: v.hora_hasta, max_min_dia: Math.round(v.max_min_dia), estudio_min_semana: Math.round(v.horas * 60) });
  }} />`);
const hojaClave = () => hoja('Cambiar contraseña', cerrar => {
  const enviar = async e => { e.preventDefault(); const k = e.target.k.value; if (k.length < 10) return aviso('Necesita al menos 10 caracteres.', true); const { error } = await sb.auth.updateUser({ password: k }); if (error) return aviso(textoError(error), true); aviso('Contraseña cambiada'); cerrar(); };
  return html`<form class="form" onSubmit=${enviar}><div class="campo"><label for="k">Contraseña nueva</label><input id="k" name="k" type="password" autocomplete="new-password" required /><small>Mínimo 10 caracteres.</small></div><button class="btn pri">Cambiar contraseña</button></form>`;
});
async function exportar() {
  const nombre = `nuestra-casa-${L.hoy()}.json`, f = new File([JSON.stringify(Object.fromEntries(TABLAS.map(t => [t, estado[t]])), null, 1)], nombre, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* cancelado */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function Ajustes() {
  const S = useDatos(), [cod, setC] = useState(''), falta = S.miembros.some(m => !m.user_id), url = `${location.origin}${location.pathname}#unirse/${cod}`;
  const invitar = async () => { const r = await operacion('crear_invitacion'); if (r.ok) setC(r.data); };
  const enviar = async () => { if (navigator.share) { try { await navigator.share({ title: 'Nuestra casa', text: `Entra en nuestra casa. Código: ${cod}`, url }); } catch { /* cancelado */ } } else { await navigator.clipboard.writeText(url); aviso('Enlace copiado'); } };
  return html`${falta && html`<${Seccion} titulo="Invitar a tu pareja">${cod ? html`<p class="codigo">${cod}</p><p class="nota">Vale durante 7 días y para una sola persona. Al crear otro, este deja de servir.</p><${Boton} tipo="pri" onClick=${enviar}>Enviar invitación<//>` : html`<${Boton} tipo="pri" onClick=${invitar}>Crear código de invitación<//>`}<//>`}
    <${Seccion} titulo="Personas"><div class="lista">${[...S.miembros].sort((a, b) => a.persona - b.persona).map(m => html`<button type="button" class="fila" onClick=${() => hojaPersona(m)}><span class=${`barra p${m.persona}`}></span><span class="crece"><strong>${m.nombre}${m.persona === S.yo ? ' (tú)' : ''}</strong><small>${m.user_id ? 'Con cuenta' : 'Todavía sin cuenta'} · ${m.tiene_coche ? 'en coche' : 'andando o en bus'} · ${m.traslado_min} min de trayecto</small></span><${Icono} n="der" t="18" /></button>`)}</div><//>
    <${Seccion} titulo="Más"><div class="lista"><button type="button" class="fila" onClick=${hojaFijos}><span class="crece"><strong>Horarios fijos y vacaciones</strong></span><${Icono} n="der" t="18" /></button>
      <button type="button" class="fila" onClick=${exportar}><span class="crece"><strong>Guardar copia de los datos</strong><small>Descarga un archivo con todo.</small></span></button><button type="button" class="fila" onClick=${hojaClave}><span class="crece"><strong>Cambiar mi contraseña</strong></span><${Icono} n="der" t="18" /></button>
      <button type="button" class="fila" onClick=${async () => { cerrarTodas(); await salir(); }}><span class="crece"><strong>Cerrar sesión</strong><small>${S.correo || ''}</small></span></button></div><//>`;
}

// ---------- Aplicación ----------
const leerHash = () => { const [s, ...r] = location.hash.slice(1).split('/'); const fecha = r.find(x => /^\d{4}-\d\d-\d\d$/.test(x)), vista = r.find(x => /^[a-z]+$/.test(x)); return { s: SECC.some(x => x[0] === s) ? s : 'inicio', par: { lunes: fecha && L.lunesDe(fecha), vista }, k: location.hash }; };
function App() {
  const S = useDatos(), [ruta, setR] = useState(leerHash), [, dia] = useState(L.hoy());
  useEffect(() => { const f = () => { setR(leerHash()); scrollTo(0, 0); }; addEventListener('hashchange', f); const t = setInterval(() => dia(L.hoy() + Math.floor(L.ahoraMin() / 5)), 60000); return () => { removeEventListener('hashchange', f); clearInterval(t); }; }, []);
  if (S.estado === 'cargando') return html`<main class="puerta"><p>Cargando…</p></main>`;
  if (S.estado === 'sinConfig') return html`<${Puerta} titulo="Falta conectar la base de datos" texto="Abre config.js y pega la dirección y la clave pública de tu proyecto de Supabase. Está explicado en la guía." />`;
  if (S.estado === 'error') return html`<${Puerta} titulo="No se ha podido cargar" texto=${S.error}><${Boton} tipo="pri" onClick=${reintentar}>Reintentar<//><${Boton} onClick=${salir}>Cerrar sesión<//><//>`;
  if (S.estado === 'fuera') return html`<${Acceso} />`;
  if (S.estado === 'sinHogar') return html`<${SinHogar} />`;
  const [, nombre, Vista] = SECC.find(x => x[0] === ruta.s);
  return html`<header class="cabecera"><div><h1>${ruta.s === 'inicio' ? L.fechaLarga(L.hoy()) : TITULO[ruta.s] || nombre}</h1></div><button type="button" class="redondo" aria-label="Ajustes" onClick=${() => hoja('Ajustes', () => html`<${Ajustes} />`)}><${Icono} n="ajustes" /></button></header>
    ${!S.enLinea && html`<button type="button" class="franja sinred" onClick=${sincronizar}>Sin conexión. Puedes consultar, pero no guardar. Toca para reintentar.</button>`}
    <main class="vista" key=${ruta.k}><${Vista} par=${ruta.par} /></main>
    <nav class="barra-nav" aria-label="Secciones">${SECC.map(([k, t]) => html`<a href=${'#' + k} aria-current=${k === ruta.s ? 'page' : undefined}><${Icono} n=${k} /><span>${t}</span></a>`)}</nav>`;
}
enlaceCodigo();
render(html`<${App} /><${Hojas} />`, document.getElementById('app'));
arrancar();
if ('serviceWorker' in navigator && !window.SIN_SW) navigator.serviceWorker.register('sw.js').catch(() => { });
