// Datos compartidos: carga, copia local para leer sin conexión, escritura y sincronización en vivo.
import { useState, useEffect } from './lib.js';

export const TABLAS = ['hogares', 'miembros', 'horarios_fijos', 'pausas', 'eventos', 'tareas', 'sesiones', 'recetas', 'presencias',
  'comidas', 'inventario', 'compras', 'lista', 'habituales', 'movilidad', 'gastos', 'liquidaciones', 'decisiones'];
const vacio = () => Object.fromEntries(TABLAS.map(t => [t, []]));
const CACHE = 'nuestra-casa:datos', PAGINA = 1000;

export let S = { ...vacio(), estado: 'cargando', usuario: null, yo: 0, enLinea: true };
const oyentes = new Set();
const poner = cambios => { S = { ...S, ...cambios }; oyentes.forEach(f => f()); };
export function useDatos() {
  const [, set] = useState(0), pintado = S;
  useEffect(() => {
    const f = () => set(n => n + 1); oyentes.add(f);
    if (S !== pintado) f();   // algo cambió entre el primer pintado y este momento
    return () => oyentes.delete(f);
  }, []);
  return S;
}

// ---------- Avisos breves ----------
let avisar = () => { };
export const alAvisar = f => { avisar = f; };
export const aviso = (texto, malo) => avisar(texto, malo);

const cfg = window.CONFIG || {};
export const sb = cfg.url && cfg.clave ? window.supabase.createClient(cfg.url, cfg.clave) : null;

const TRADUCE = [
  [/invalid login/i, 'El correo o la contraseña no son correctos.'],
  [/already registered|already exists/i, 'Ese correo ya tiene cuenta. Entra con tu contraseña.'],
  [/password.*(6|characters|weak)|weak.*password/i, 'La contraseña es demasiado corta o fácil de adivinar.'],
  [/not confirmed/i, 'Falta confirmar el correo. Desactiva «Confirm email» en Supabase (está en la guía) o abre el correo de confirmación.'],
  [/signups? not allowed|signup.*disabled/i, 'El registro de cuentas nuevas está cerrado en Supabase.'],
  [/rate limit/i, 'Demasiados intentos seguidos. Espera un poco y vuelve a probar.'],
  [/fetch|network|load failed/i, 'Sin conexión. El cambio no se ha guardado.'],
  [/could not find|does not exist/i, 'La base de datos no está preparada. Ejecuta 1-esquema.sql en Supabase.'],
  [/row-level|permission denied/i, 'No tienes permiso para hacer ese cambio.'],
  [/violates check/i, 'Hay un valor que no es válido. Revisa los datos.']
];
export const textoError = e => { const m = e?.message || String(e); return (TRADUCE.find(([r]) => r.test(m)) || [0, m])[1]; };
const falla = e => { if (/fetch|network|load failed/i.test(e?.message || '')) poner({ enLinea: false }); aviso(textoError(e), true); };

// ---------- Copia local ----------
let tGuardar;
function guardarCopia() {
  clearTimeout(tGuardar);
  tGuardar = setTimeout(() => {
    if (S.estado !== 'listo') return;
    try { localStorage.setItem(CACHE, JSON.stringify({ usuario: S.usuario, datos: Object.fromEntries(TABLAS.map(t => [t, S[t]])) })); } catch { /* sin espacio: solo se pierde la lectura sin conexión */ }
  }, 400);
}
const leerCopia = () => { try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; } };
const quienSoy = (miembros, u) => miembros.find(m => m.user_id === u)?.persona || 0;

// ---------- Carga ----------
async function leerTabla(t) {
  const filas = [];
  for (let i = 0; ; i += PAGINA) {
    const { data, error } = await sb.from(t).select('*').order('id').range(i, i + PAGINA - 1);
    if (error) throw error;
    filas.push(...data);
    if (data.length < PAGINA) return filas;
  }
}
export async function recargar(tablas = TABLAS) {
  const filas = await Promise.all(tablas.map(leerTabla));
  poner({ ...Object.fromEntries(tablas.map((t, i) => [t, filas[i]])), enLinea: true });
  guardarCopia();
}
let cargando = null, canal = null;
export function sincronizar() {
  if (!S.usuario) return Promise.resolve();
  return cargando ||= (async () => {
    try {
      const miembros = await leerTabla('miembros'), yo = quienSoy(miembros, S.usuario);
      if (!yo) { poner({ ...vacio(), estado: 'sinHogar', yo: 0, enLinea: true }); return; }
      await recargar();
      poner({ estado: 'listo', yo });
      guardarCopia(); escuchar();
    } catch (e) {
      if (S.estado === 'cargando') poner({ estado: 'error', error: textoError(e) });
      poner({ enLinea: false });
    } finally { cargando = null; }
  })();
}
function aplicar(t, tipo, nueva, vieja) {
  const id = nueva?.id || vieja?.id; if (!id || !S[t]) return;
  const resto = S[t].filter(x => x.id !== id);
  poner({ [t]: tipo === 'DELETE' ? resto : S[t].some(x => x.id === id) ? S[t].map(x => x.id === id ? nueva : x) : [...resto, nueva] });
  guardarCopia();
}
function escuchar() {
  if (canal) return;
  let primera = true;
  canal = sb.channel('casa').on('postgres_changes', { event: '*', schema: 'public' }, m => aplicar(m.table, m.eventType, m.new, m.old))
    .subscribe(estado => {
      if (estado === 'SUBSCRIBED') { if (!primera) sincronizar(); primera = false; }
    });
}

// ---------- Escritura ----------
export async function insertar(t, filas) {
  filas = [].concat(filas); if (!filas.length) return [];
  const { data, error } = await sb.from(t).insert(filas).select();
  if (error) { if (error.code === '23505' && (t === 'decisiones' || t === 'presencias')) { await recargar([t]).catch(() => { }); return []; } falla(error); return null; }
  const ids = new Set(data.map(x => x.id));
  poner({ [t]: [...S[t].filter(x => !ids.has(x.id)), ...data], enLinea: true }); guardarCopia();
  return data;
}
export async function actualizar(t, id, cambios) {
  const antes = S[t].find(x => x.id === id);
  poner({ [t]: S[t].map(x => x.id === id ? { ...x, ...cambios } : x) });
  const { data, error } = await sb.from(t).update(cambios).eq('id', id).select();
  if (error || !data.length) {
    poner({ [t]: antes ? S[t].map(x => x.id === id ? antes : x) : S[t] });
    if (error) falla(error); else { aviso('Eso ya se había borrado en el otro móvil.', true); recargar([t]).catch(() => { }); }
    return false;
  }
  poner({ [t]: S[t].map(x => x.id === id ? data[0] : x), enLinea: true }); guardarCopia();
  return true;
}
// Borrar una fila puede borrar o soltar otras: se recargan las tablas relacionadas
const ARRASTRA = { horarios_fijos: ['pausas'], tareas: ['sesiones'], recetas: ['comidas'], comidas: ['comidas', 'inventario'], compras: ['lista', 'gastos'], movilidad: ['gastos'] };
export async function borrar(t, id) {
  const antes = S[t].find(x => x.id === id);
  poner({ [t]: S[t].filter(x => x.id !== id) });
  const { error } = await sb.from(t).delete().eq('id', id);
  if (error) { poner({ [t]: antes ? [...S[t], antes] : S[t] }); falla(error); return false; }
  poner({ enLinea: true });
  if (ARRASTRA[t]) await recargar(ARRASTRA[t]).catch(falla);
  guardarCopia();
  return true;
}
export async function operacion(nombre, args, tablas = []) {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) { falla(error); return { ok: false }; }
  if (tablas.length) await recargar(tablas).catch(falla);
  return { ok: true, data };
}

// ---------- Sesión ----------
export async function arrancar() {
  if (!sb) { poner({ estado: 'sinConfig' }); return; }
  sb.auth.onAuthStateChange((ev, sesion) => {
    // Fuera de la llamada de Supabase, para no bloquear su propio cierre interno
    setTimeout(() => {
      const u = sesion?.user?.id || null;
      if (ev === 'SIGNED_OUT') { if (S.usuario) limpiar(); return; }
      if (u && u !== S.usuario) entrar(u, sesion.user.email);
    }, 0);
  });
  const { data } = await sb.auth.getSession().catch(() => ({ data: {} }));
  if (data?.session) { if (S.usuario !== data.session.user.id) entrar(data.session.user.id, data.session.user.email); }
  else {
    const c = leerCopia();
    if (!navigator.onLine && c) poner({ ...c.datos, usuario: c.usuario, yo: quienSoy(c.datos.miembros, c.usuario), estado: 'listo', enLinea: false });
    else poner({ estado: 'fuera' });
  }
  const volver = () => { if (document.visibilityState === 'visible') sincronizar(); };
  document.addEventListener('visibilitychange', volver);
  addEventListener('online', volver);
  addEventListener('offline', () => poner({ enLinea: false }));
}
function entrar(usuario, correo) {
  const c = leerCopia();
  if (c?.usuario === usuario && quienSoy(c.datos.miembros || [], usuario)) poner({ ...vacio(), ...c.datos, usuario, correo, yo: quienSoy(c.datos.miembros, usuario), estado: 'listo' });
  else poner({ ...vacio(), usuario, correo, estado: 'cargando' });
  return sincronizar();
}
function limpiar() {
  clearTimeout(tGuardar);
  try { localStorage.removeItem(CACHE); } catch { }
  if (canal) { sb.removeChannel(canal); canal = null; }
  poner({ ...vacio(), estado: 'fuera', usuario: null, yo: 0 });
}
export async function salir() { await sb.auth.signOut({ scope: 'local' }); limpiar(); }
export const reintentar = () => { poner({ estado: 'cargando' }); return sincronizar(); };
