import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, where, getDocs, getDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCz5xhghCSSQjqqY24dBl2xVs6G_qFNDFk",
  authDomain: "cevicheria-kangrejo.firebaseapp.com",
  projectId: "cevicheria-kangrejo",
  storageBucket: "cevicheria-kangrejo.firebasestorage.app",
  messagingSenderId: "284631791732",
  appId: "1:284631791732:web:5d244a5f1bbdb81b13b921"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let usuarioActual = null, mesas = [], productos = [], comandaItems = [];
let comandasAbiertas = [], comandasCerradas = [], gastos = [], inventario = [], usuarios = [];
let mesaSeleccionada = null, estacionFiltro = "todas", categoriaMenuFiltro = "todas";
let textoBusquedaMenu = "", textoBusquedaMenuAdmin = "", ordenVista = "desc", subtotalMesaActual = 0;

const Q = (n) => `Q${Number(n || 0).toFixed(2)}`;
const fechaLocalStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const obtenerFechaComanda = (c) => c.fecha_corte || (c.cerrada_en?.toDate ? fechaLocalStr(c.cerrada_en.toDate()) : "");

const puedeEditarPrecioEspecial = () => {
  const p = usuarioActual?.permisos || {};
  return !!(p.admin || p.editar_precio);
};

const INVENTARIO_BASE = [
  { area: "DON KANGREJO", nombre: "Agua Pura", unidad: "ud", stock_actual: 1, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "C. fanta naraja 500ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "C. fanta roja 500ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "C. fanta uva 500ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "C. Gaseosa coca lata", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "C. Gaseosa Coca-Cola", unidad: "ud", stock_actual: 10, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "C. sprite 500ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "Cigarros", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "Descuentos empleados", unidad: "ud", stock_actual: 24, stock_minimo: 0, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Arizona Sabores", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Bacardi", unidad: "ud", stock_actual: 46, stock_minimo: 5, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. cerveza artesanal", unidad: "ud", stock_actual: 4, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza cabro extra", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Cabro reserva", unidad: "ud", stock_actual: 6, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Dorada Draff", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Gallo Bock", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Gallo Lata", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Gallo Vidrio", unidad: "ud", stock_actual: 58, stock_minimo: 10, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Heyneken", unidad: "ud", stock_actual: 5, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Cerveza Monte Carlo", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. cerveza tecate", unidad: "ud", stock_actual: 106, stock_minimo: 12, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Gaseosa Lemon", unidad: "ud", stock_actual: 25, stock_minimo: 4, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Gaseosa Orange", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Gaseosa Tiky", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. Marinero", unidad: "ud", stock_actual: 4, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "G. mineral lata", unidad: "ud", stock_actual: 6, stock_minimo: 2, pedir_mas: 2 },
  { area: "DON KANGREJO", nombre: "G. VUDÚ", unidad: "ud", stock_actual: 7, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. California y Té", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Cerveza Corona", unidad: "ud", stock_actual: 11, stock_minimo: 3, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Cerveza corona Lata", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Cerveza coronita vidrio", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Cerveza modelo black", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Cerveza Modelo lata", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Cerveza Stella Artois", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Chispuditas", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Ting Toronja", unidad: "ud", stock_actual: 14, stock_minimo: 3, pedir_mas: 1 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa 7up", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Grapete", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa mineral", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa mirinda", unidad: "ud", stock_actual: 7, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Naranjada con Soda 600", unidad: "ud", stock_actual: 4, stock_minimo: 2, pedir_mas: 1 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Pepsi-Cola", unidad: "ud", stock_actual: 23, stock_minimo: 4, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Pespi black", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Pet Grapete 600ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Pet ting 600ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa Rica piña 600ml", unidad: "ud", stock_actual: 15, stock_minimo: 3, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa rica roja 600ml", unidad: "ud", stock_actual: 0, stock_minimo: 1, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Gaseosa salutari de Toronja", unidad: "ud", stock_actual: 4, stock_minimo: 2, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. Octavo", unidad: "ud", stock_actual: 38, stock_minimo: 5, pedir_mas: 0 },
  { area: "DON KANGREJO", nombre: "P. zacapa", unidad: "ud", stock_actual: 6, stock_minimo: 2, pedir_mas: 0 },
  { area: "FOOD", nombre: "camarones con cascara", unidad: "ud", stock_actual: 12, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "camarones sin cascar", unidad: "ud", stock_actual: 10, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "caldos de marisco P", unidad: "ud", stock_actual: 16, stock_minimo: 5, pedir_mas: 0 },
  { area: "FOOD", nombre: "caldos de Marisco M", unidad: "ud", stock_actual: 13, stock_minimo: 5, pedir_mas: 0 },
  { area: "FOOD", nombre: "filete de pescado", unidad: "ud", stock_actual: 4, stock_minimo: 5, pedir_mas: 5 },
  { area: "FOOD", nombre: "Deditos de pescado", unidad: "ud", stock_actual: 6, stock_minimo: 3, pedir_mas: 0 },
  { area: "FOOD", nombre: "Mojaras", unidad: "ud", stock_actual: 9, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "Mejiones", unidad: "ud", stock_actual: 3, stock_minimo: 12, pedir_mas: 12 },
  { area: "FOOD", nombre: "Puyaso 6.5 onz", unidad: "ud", stock_actual: 0, stock_minimo: 8, pedir_mas: 8 },
  { area: "FOOD", nombre: "Puyaso 5 onz", unidad: "ud", stock_actual: 0, stock_minimo: 8, pedir_mas: 8 },
  { area: "FOOD", nombre: "lomito 6.5 onz", unidad: "ud", stock_actual: 3, stock_minimo: 6, pedir_mas: 6 },
  { area: "FOOD", nombre: "Lomito de Pincho", unidad: "ud", stock_actual: 39, stock_minimo: 8, pedir_mas: 0 },
  { area: "FOOD", nombre: "Fajitas", unidad: "ud", stock_actual: 33, stock_minimo: 8, pedir_mas: 0 },
  { area: "FOOD", nombre: "Filete de Adobado", unidad: "ud", stock_actual: 10, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "Adobado de taco", unidad: "ud", stock_actual: 13, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "Filete de pollo", unidad: "ud", stock_actual: 5, stock_minimo: 6, pedir_mas: 6 },
  { area: "FOOD", nombre: "Deditos de pollo", unidad: "ud", stock_actual: 6, stock_minimo: 3, pedir_mas: 0 },
  { area: "FOOD", nombre: "Chorizo Parilleros", unidad: "ud", stock_actual: 9, stock_minimo: 10, pedir_mas: 10 },
  { area: "FOOD", nombre: "caldo de pata", unidad: "ud", stock_actual: 12, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "chorizos y longaniza", unidad: "ud", stock_actual: 12, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "papas fritas", unidad: "ud", stock_actual: 30, stock_minimo: 8, pedir_mas: 0 },
  { area: "FOOD", nombre: "Alitas", unidad: "ud", stock_actual: 5, stock_minimo: 10, pedir_mas: 10 },
  { area: "FOOD", nombre: "Tortas de hamburgues", unidad: "ud", stock_actual: 39, stock_minimo: 8, pedir_mas: 0 },
  { area: "FOOD", nombre: "Nachos", unidad: "ud", stock_actual: 7, stock_minimo: 4, pedir_mas: 0 },
  { area: "FOOD", nombre: "Pan Hamburguesa", unidad: "ud", stock_actual: 36, stock_minimo: 8, pedir_mas: 0 },
  { area: "FOOD", nombre: "base de boloñesa", unidad: "ud", stock_actual: 1, stock_minimo: 1, pedir_mas: 0 },
  { area: "FOOD", nombre: "base de frijoles charos", unidad: "ud", stock_actual: 2, stock_minimo: 1, pedir_mas: 0 },
  { area: "FOOD", nombre: "base de caldo de marisco", unidad: "ud", stock_actual: 4, stock_minimo: 2, pedir_mas: 0 }
];

// --- SESIÓN PARA TELÉFONO COMPARTIDO (sessionStorage + 4 horas) ---
const SESSION_KEY = "kangrejo_session";
const SESSION_HOURS = 4;

function guardarSesion(usuario) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      usuario,
      expira: Date.now() + SESSION_HOURS * 60 * 60 * 1000
    }));
  } catch {}
}

function leerSesion() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.usuario?.id || Date.now() > data.expira) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return data.usuario;
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function cerrarSesion() {
  sessionStorage.removeItem(SESSION_KEY);
  usuarioActual = null;
  mesaSeleccionada = null;
  location.reload();
}

// Tema
const THEME_KEY = "kangrejo_theme";
function aplicarTema(tema) {
  const dark = tema === "dark";
  document.documentElement.classList.toggle("dark", dark);
  const label = dark ? "☀️ Claro" : "🌙 Oscuro";
  ["btn-theme-login", "btn-theme-app"].forEach((id) => { const el = document.getElementById(id); if (el) el.textContent = label; });
}
function toggleTema() {
  const next = localStorage.getItem(THEME_KEY) === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  aplicarTema(next);
}
aplicarTema(localStorage.getItem(THEME_KEY) || "light");
document.getElementById("btn-theme-login")?.addEventListener("click", toggleTema);
document.getElementById("btn-theme-app")?.addEventListener("click", toggleTema);

// Corte diario
let fechaCorteFiltro = fechaLocalStr();
const inputCorteFecha = document.getElementById("corte-fecha");
if (inputCorteFecha) {
  inputCorteFecha.value = fechaCorteFiltro;
  inputCorteFecha.addEventListener("change", (e) => { fechaCorteFiltro = e.target.value; renderResumenAdmin(); });
}
document.getElementById("btn-corte-hoy")?.addEventListener("click", () => { fechaCorteFiltro = fechaLocalStr(); if (inputCorteFecha) inputCorteFecha.value = fechaCorteFiltro; renderResumenAdmin(); });
document.getElementById("btn-corte-todo")?.addEventListener("click", () => { fechaCorteFiltro = ""; if (inputCorteFecha) inputCorteFecha.value = ""; renderResumenAdmin(); });

// Login
document.getElementById("btn-login").addEventListener("click", async () => {
  const pin = document.getElementById("login-pin").value.trim();
  const errEl = document.getElementById("login-error");
  errEl.classList.add("hidden");
  if (!pin) return;
  try {
    const snap = await getDocs(query(collection(db, "usuarios"), where("pin", "==", pin), where("activo", "==", true)));
    if (snap.empty) { errEl.textContent = "PIN inválido o usuario desactivado."; errEl.classList.remove("hidden"); return; }
    usuarioActual = { id: snap.docs[0].id, ...snap.docs[0].data() };
    guardarSesion(usuarioActual);
    document.getElementById("login-pin").value = "";
    iniciarApp();
  } catch (err) {
    console.error("Login error:", err);
    errEl.textContent = "Error al conectar con Firebase.";
    errEl.classList.remove("hidden");
  }
});
document.getElementById("btn-logout").addEventListener("click", cerrarSesion);

async function refrescarPermisosUsuario() {
  if (!usuarioActual?.id) return;
  try {
    const snap = await getDoc(doc(db, "usuarios", usuarioActual.id));
    if (snap.exists()) {
      usuarioActual = { id: snap.id, ...snap.data() };
      guardarSesion(usuarioActual);
      document.getElementById("header-user").textContent = usuarioActual.nombre;
    }
  } catch {}
}

function aplicarPermisosUI() {
  const p = usuarioActual?.permisos || {};
  document.querySelector('[data-tab="mesas"]').classList.toggle("hidden", !(p.mesas || p.admin));
  document.querySelector('[data-tab="cocina"]').classList.toggle("hidden", !(p.cocina || p.admin));
  document.querySelector('[data-tab="admin"]').classList.toggle("hidden", !(p.admin || p.gastos || p.inventario || p.caja));

  const precioEsp = document.getElementById("input-precio-especial");
  if (precioEsp) {
    const permitido = puedeEditarPrecioEspecial();
    precioEsp.disabled = !permitido;
    precioEsp.value = "";
    precioEsp.placeholder = permitido ? "Precio esp. Q" : "Solo Admin";
    precioEsp.classList.toggle("opacity-50", !permitido);
    precioEsp.classList.toggle("cursor-not-allowed", !permitido);
  }
}

function iniciarApp() {
  document.getElementById("view-login").classList.add("hidden");
  document.getElementById("view-app").classList.remove("hidden");
  document.getElementById("header-user").textContent = usuarioActual?.nombre || "";
  aplicarPermisosUI();

  const p = usuarioActual?.permisos || {};
  if (p.cocina && !p.admin && !p.mesas) mostrarTab("cocina");
  else if (p.admin || p.mesas) mostrarTab("mesas");
  else mostrarTab("admin");

  suscribirTiempoReal();
  setTimeout(async () => {
    await refrescarPermisosUsuario();
    aplicarPermisosUI();
    renderMesas();
    renderCocina();
    renderInventarioAdmin();
    renderResumenAdmin();
  }, 150);
}

const sesionGuardada = leerSesion();
if (sesionGuardada) {
  usuarioActual = sesionGuardada;
  window.addEventListener("DOMContentLoaded", iniciarApp, { once: true });
  if (document.readyState !== "loading") iniciarApp();
}

document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => mostrarTab(b.dataset.tab)));
function mostrarTab(tab) {
  ["mesas", "cocina", "admin"].forEach((t) => document.getElementById(`section-${t}`).classList.toggle("hidden", t !== tab));
  document.querySelectorAll(".nav-btn").forEach((b) => {
    const act = b.dataset.tab === tab;
    b.classList.toggle("bg-amber-500", act); b.classList.toggle("text-slate-950", act); b.classList.toggle("text-slate-200", !act);
  });
}

document.querySelectorAll(".admin-tab-btn").forEach((b) => b.addEventListener("click", () => {
  const t = b.dataset.admintab;
  ["resumen", "inventario", "usuarios", "mesasadmin", "menu"].forEach((x) => document.getElementById(`admin-${x}`).classList.toggle("hidden", x !== t));
  document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
    const act = btn.dataset.admintab === t;
    btn.classList.toggle("bg-amber-500", act); btn.classList.toggle("text-slate-950", act);
  });
}));

let suscrito = false;
function suscribirTiempoReal() {
  if (suscrito) return;
  suscrito = true;
  const gridMesas = document.getElementById("grid-mesas");
  if (gridMesas && !mesas.length) {
    gridMesas.innerHTML = `<p class="text-sm text-slate-400 col-span-full py-6">Cargando mesas...</p>`;
  }

  const onErr = (col) => (err) => {
    console.error(`Snapshot ${col}:`, err);
    if (col === "mesas" && gridMesas) {
      gridMesas.innerHTML = `<p class="text-sm text-rose-400 col-span-full py-4">No se pudieron cargar las mesas. <button type="button" onclick="location.reload()" class="underline font-bold">Reintentar</button></p>`;
    }
  };

  onSnapshot(collection(db, "mesas"), (s) => { mesas = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.orden || 0) - (b.orden || 0)); renderMesas(); renderMesasAdmin(); }, onErr("mesas"));
  onSnapshot(collection(db, "productos"), (s) => { productos = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderSelectProductos(); renderMenuAdmin(); }, onErr("productos"));
  onSnapshot(collection(db, "comandas"), (s) => {
    const all = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    comandasAbiertas = all.filter((c) => c.estado === "abierta");
    comandasCerradas = all.filter((c) => c.estado === "cerrada");
    renderMesas(); renderMesasAdmin(); renderResumenAdmin();
  }, onErr("comandas"));
  onSnapshot(collection(db, "comanda_items"), (s) => { comandaItems = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderCocina(); if (mesaSeleccionada) renderDetalleMesa(); renderResumenAdmin(); }, onErr("comanda_items"));
  onSnapshot(collection(db, "gastos"), (s) => { gastos = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderResumenAdmin(); }, onErr("gastos"));
  onSnapshot(collection(db, "inventario"), (s) => { inventario = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderInventarioAdmin(); }, onErr("inventario"));
  onSnapshot(collection(db, "usuarios"), (s) => {
    usuarios = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    const yo = usuarios.find((u) => u.id === usuarioActual?.id);
    if (yo) {
      usuarioActual = yo;
      guardarSesion(usuarioActual);
      aplicarPermisosUI();
    }
    renderUsuariosAdmin();
  }, onErr("usuarios"));
}

// Mesas
function renderMesas() {
  const grid = document.getElementById("grid-mesas");
  if (!grid) return;
  if (!mesas.length) {
    grid.innerHTML = `<p class="text-sm text-slate-400 col-span-full py-6">No hay mesas registradas todavía.</p>`;
    return;
  }
  grid.innerHTML = mesas.map((m) => {
    const ab = comandasAbiertas.find((c) => c.mesa_id === m.id);
    return `<button onclick="window.abrirMesa('${m.id}')" class="p-5 rounded-2xl border-2 text-left shadow-sm ${ab ? "bg-amber-50 dark:bg-amber-950/35 border-amber-500" : "bg-white dark:bg-slate-900 border-emerald-500/70"}">
      <div class="flex justify-between"><span class="font-extrabold text-lg">${m.numero}</span><span class="text-xs px-2 py-0.5 rounded-full font-bold ${ab ? "bg-amber-200 text-amber-950" : "bg-emerald-100 text-emerald-900"}">${ab ? "Ocupada" : "Libre"}</span></div>
      <p class="text-xs text-slate-500 mt-2">${ab ? "Ver / agregar orden" : "Abrir mesa"}</p>
    </button>`;
  }).join("");
}

window.abrirMesa = (id) => {
  mesaSeleccionada = mesas.find((m) => m.id === id);
  if (!mesaSeleccionada) return;
  aplicarPermisosUI();
  document.getElementById("modal-mesa-titulo").textContent = `⚓ ${mesaSeleccionada.numero}`;
  document.getElementById("modal-mesa").classList.remove("hidden");
  renderDetalleMesa();
};
document.getElementById("btn-cerrar-modal-mesa").addEventListener("click", () => { document.getElementById("modal-mesa").classList.add("hidden"); mesaSeleccionada = null; });

function renderSelectProductos() {
  const filtrados = productos
    .filter((p) => categoriaMenuFiltro === "todas" || p.estacion === categoriaMenuFiltro)
    .filter((p) => !textoBusquedaMenu || p.nombre.toLowerCase().includes(textoBusquedaMenu))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  document.getElementById("select-producto").innerHTML = filtrados.length
    ? filtrados.map((p) => `<option value="${p.id}">${p.nombre} — ${Q(p.precio)} (${p.estacion})</option>`).join("")
    : `<option value="">Sin resultados</option>`;
}
document.querySelectorAll(".menu-cat-btn").forEach((b) => b.addEventListener("click", () => {
  categoriaMenuFiltro = b.dataset.cat;
  document.querySelectorAll(".menu-cat-btn").forEach((x) => { const act = x.dataset.cat === categoriaMenuFiltro; x.classList.toggle("bg-amber-500", act); x.classList.toggle("text-slate-950", act); });
  renderSelectProductos();
}));
document.getElementById("input-buscar-prod").addEventListener("input", (e) => { textoBusquedaMenu = e.target.value.trim().toLowerCase(); renderSelectProductos(); });

// Pagos personalizados (Marlon / Juan)
function crearFilaPagoPersona(nombre = "", monto = "", metodo = "Efectivo") {
  const div = document.createElement("div");
  div.className = "pago-persona-row grid grid-cols-12 gap-1.5 items-center";
  div.innerHTML = `
    <input type="text" value="${nombre}" placeholder="Nombre (ej. Marlon)" class="col-span-5 px-2 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900 pago-nombre" />
    <input type="number" step="0.01" min="0" value="${monto}" placeholder="Q" class="col-span-3 px-2 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900 pago-monto" />
    <select class="col-span-3 px-1.5 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900 pago-metodo">
      <option ${metodo === "Efectivo" ? "selected" : ""}>Efectivo</option>
      <option ${metodo === "Tarjeta" ? "selected" : ""}>Tarjeta</option>
    </select>
    <button type="button" class="col-span-1 text-rose-600 font-bold text-xs" onclick="this.parentElement.remove(); window.actualizarTotalesCobro();">✕</button>`;
  div.querySelectorAll("input,select").forEach((el) => el.addEventListener("input", actualizarTotalesCobro));
  return div;
}

document.getElementById("btn-agregar-pago-persona").addEventListener("click", () => {
  document.getElementById("lista-pagos-persona").appendChild(crearFilaPagoPersona());
  actualizarTotalesCobro();
});

function obtenerPagosPersona() {
  return [...document.querySelectorAll(".pago-persona-row")].map((row) => ({
    persona: row.querySelector(".pago-nombre").value.trim() || "Cliente",
    monto: Number(row.querySelector(".pago-monto").value || 0),
    metodo: row.querySelector(".pago-metodo").value
  }));
}

function actualizarTotalesCobro() {
  const tipo = document.getElementById("cobro-tipo-pago").value;
  const propina = Math.max(0, Number(document.getElementById("cobro-propina").value || 0));
  const totalConPropina = subtotalMesaActual + propina;
  const panelPer = document.getElementById("panel-pagos-persona");
  panelPer.classList.toggle("hidden", tipo !== "Mixto");

  if (tipo === "Mixto" && !document.querySelector(".pago-persona-row")) {
    const mitad = Number((totalConPropina / 2).toFixed(2));
    const list = document.getElementById("lista-pagos-persona");
    list.appendChild(crearFilaPagoPersona("Marlon", mitad, "Efectivo"));
    list.appendChild(crearFilaPagoPersona("Juan", Number((totalConPropina - mitad).toFixed(2)), "Tarjeta"));
  }

  let info = `Subtotal ${Q(subtotalMesaActual)} + Propina ${Q(propina)} = Total ${Q(totalConPropina)}`;
  if (tipo === "Mixto") {
    const suma = obtenerPagosPersona().reduce((s, p) => s + p.monto, 0);
    const diff = Number((totalConPropina - suma).toFixed(2));
    info += ` • Asignado: ${Q(suma)} ${diff === 0 ? "✓" : `(Diferencia: ${Q(diff)})`}`;
  }
  document.getElementById("cobro-division-info").textContent = info;
  document.getElementById("mesa-total").textContent = Q(totalConPropina);
}
window.actualizarTotalesCobro = actualizarTotalesCobro;

document.getElementById("cobro-tipo-pago").addEventListener("change", actualizarTotalesCobro);
document.getElementById("cobro-propina").addEventListener("input", actualizarTotalesCobro);

function renderDetalleMesa() {
  if (!mesaSeleccionada) return;
  const comanda = comandasAbiertas.find((c) => c.mesa_id === mesaSeleccionada.id);
  const items = comanda ? comandaItems.filter((i) => i.comanda_id === comanda.id) : [];
  const listos = items.filter((i) => i.estado === "listo").length;
  subtotalMesaActual = items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0);

  document.getElementById("mesa-info-items").textContent = items.reduce((s, i) => s + Number(i.cantidad || 0), 0);
  document.getElementById("mesa-info-listos").textContent = `${listos}/${items.length}`;
  document.getElementById("mesa-info-subtotal").textContent = Q(subtotalMesaActual);

  document.getElementById("mesa-items-list").innerHTML = items.length
    ? items.map((i) => `<div class="bg-slate-50 dark:bg-slate-950/80 p-2.5 rounded-lg border flex justify-between text-xs">
        <div><p class="font-bold">${i.cantidad}x ${i.producto_nombre} ${i.precio_especial ? '<span class="text-amber-600">(Especial)</span>' : ''}</p>
        <p class="text-slate-500">Por: ${i.mesero_nombre} ${i.notas ? "• " + i.notas : ""} • <span class="font-semibold">${i.estado}</span></p></div>
        <span class="font-bold">${Q(i.cantidad * i.precio_unitario)}</span></div>`).join("")
    : `<p class="text-xs text-slate-500 italic">Sin pedidos aún.</p>`;

  actualizarTotalesCobro();
  const puedeCobrar = usuarioActual?.permisos?.caja || usuarioActual?.permisos?.admin;
  document.getElementById("panel-cobro-mesa").classList.toggle("hidden", !(comanda && puedeCobrar));
}

document.getElementById("btn-enviar-pedido").addEventListener("click", async () => {
  if (!mesaSeleccionada) return;
  const prod = productos.find((p) => p.id === document.getElementById("select-producto").value);
  if (!prod) return;
  const cantidad = Math.max(1, Number(document.getElementById("input-cantidad").value || 1));
  const precioEspEl = document.getElementById("input-precio-especial");
  const precioEspRaw = precioEspEl.value.trim();
  const usoEspecial = precioEspRaw !== "" && puedeEditarPrecioEspecial();
  if (precioEspRaw !== "" && !puedeEditarPrecioEspecial()) {
    alert("Solo Admin (o quien tenga permiso de precio especial) puede cambiar el precio.");
    precioEspEl.value = "";
    return;
  }
  const precioUnit = usoEspecial ? Math.max(0, Number(precioEspRaw)) : Number(prod.precio);
  const notas = document.getElementById("input-notas").value.trim();

  let comanda = comandasAbiertas.find((c) => c.mesa_id === mesaSeleccionada.id);
  let comandaId = comanda?.id;
  if (!comandaId) {
    const ref = await addDoc(collection(db, "comandas"), { mesa_id: mesaSeleccionada.id, mesa_numero: mesaSeleccionada.numero, estado: "abierta", abierta_en: serverTimestamp(), total: 0 });
    comandaId = ref.id;
  }
  await addDoc(collection(db, "comanda_items"), {
    comanda_id: comandaId, mesa_numero: mesaSeleccionada.numero, producto_nombre: prod.nombre, estacion: prod.estacion,
    cantidad, precio_unitario: precioUnit, precio_especial: usoEspecial, notas,
    mesero_id: usuarioActual.id, mesero_nombre: usuarioActual.nombre,
    estado: "pendiente", descontado_inv: false, creado_en: Date.now()
  });
  precioEspEl.value = "";
  document.getElementById("input-notas").value = "";
  document.getElementById("input-cantidad").value = "1";
});

function imprimirVoucherMesa({ mesa, items, subtotal, propina, total, tipoPago, pagosPersona, observaciones, cobradoPor }) {
  const win = window.open("", "_blank", "width=380,height=640");
  if (!win) return;
  const filas = items.map((i) => `<tr><td>${i.cantidad}x ${i.producto_nombre}</td><td style="text-align:right">${Q(i.cantidad * i.precio_unitario)}</td></tr>`).join("");
  const desglose = pagosPersona?.length
    ? pagosPersona.map((p) => `${p.persona} (${p.metodo}): ${Q(p.monto)}`).join("<br>")
    : `Pago: ${tipoPago}`;
  win.document.write(`<html><head><title>Voucher ${mesa}</title><style>body{font-family:monospace;width:280px;margin:0 auto;padding:12px}h2,p{margin:4px 0;text-align:center}table{width:100%;border-collapse:collapse;font-size:12px}.line{border-top:1px dashed #000;margin:8px 0}@media print{.no-print{display:none}}</style></head><body>
    <h2>DON KANGREJO</h2><p>Voucher de Cancelación</p><div class="line"></div>
    <p style="text-align:left;font-size:12px">Mesa: ${mesa}<br>Fecha: ${new Date().toLocaleString()}<br>Cobró: ${cobradoPor}</p>
    <table>${filas}</table><div class="line"></div>
    <p style="text-align:left;font-size:12px">Subtotal: ${Q(subtotal)}<br>Propina: ${Q(propina)}<br>${desglose}<br>${observaciones ? "Obs: " + observaciones + "<br>" : ""}<strong>TOTAL: ${Q(total)}</strong></p>
    <button class="no-print" onclick="window.print()" style="width:100%;padding:8px;margin-top:8px">Imprimir / Guardar PDF</button></body></html>`);
  win.document.close(); win.focus(); win.print();
}

document.getElementById("btn-cobrar-mesa").addEventListener("click", async () => {
  const comanda = comandasAbiertas.find((c) => c.mesa_id === mesaSeleccionada.id);
  if (!comanda) return;
  const items = comandaItems.filter((i) => i.comanda_id === comanda.id);
  const subtotal = items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0);
  const propina = Math.max(0, Number(document.getElementById("cobro-propina").value || 0));
  const total = Number((subtotal + propina).toFixed(2));
  const tipoPago = document.getElementById("cobro-tipo-pago").value;
  const pagosPersona = tipoPago === "Mixto" ? obtenerPagosPersona() : [];
  const observaciones = document.getElementById("cobro-observaciones").value.trim();

  await updateDoc(doc(db, "comandas", comanda.id), {
    estado: "cerrada", fecha_corte: fechaLocalStr(), subtotal, propina, total,
    tipo_pago: tipoPago, pagos_persona: pagosPersona, observaciones_pago: observaciones,
    cobrado_por: usuarioActual.nombre, meseros: [...new Set(items.map((i) => i.mesero_nombre).filter(Boolean))],
    cerrada_en: serverTimestamp()
  });

  imprimirVoucherMesa({ mesa: comanda.mesa_numero, items, subtotal, propina, total, tipoPago, pagosPersona, observaciones, cobradoPor: usuarioActual.nombre });
  document.getElementById("cobro-propina").value = "0";
  document.getElementById("lista-pagos-persona").innerHTML = "";
  document.getElementById("cobro-observaciones").value = "";
  document.getElementById("modal-mesa").classList.add("hidden");
  mesaSeleccionada = null;
});

// Órdenes + descuento automático al despachar
document.getElementById("select-orden-vista").addEventListener("change", (e) => { ordenVista = e.target.value; renderCocina(); });
document.querySelectorAll(".est-btn").forEach((b) => b.addEventListener("click", () => {
  estacionFiltro = b.dataset.estacion;
  document.querySelectorAll(".est-btn").forEach((x) => { const act = x.dataset.estacion === estacionFiltro; x.classList.toggle("bg-amber-500", act); x.classList.toggle("text-slate-950", act); });
  renderCocina();
}));

function renderCocina() {
  const esCocina = !!(usuarioActual?.permisos?.cocina);
  const activos = comandaItems
    .filter((i) => i.estado === "pendiente" || i.estado === "en_preparacion")
    .filter((i) => estacionFiltro === "todas" || i.estacion === estacionFiltro)
    .sort((a, b) => ordenVista === "mesa" ? String(a.mesa_numero).localeCompare(String(b.mesa_numero)) : ordenVista === "asc" ? (a.creado_en || 0) - (b.creado_en || 0) : (b.creado_en || 0) - (a.creado_en || 0));

  document.getElementById("grid-cocina").innerHTML = activos.length
    ? activos.map((i) => `<div class="rounded-2xl p-4 border-2 ${i.estado === "en_preparacion" ? "bg-amber-50 dark:bg-amber-950/40 border-amber-500" : "bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700"}">
        <div class="flex justify-between mb-2"><span class="font-extrabold text-lg">${i.mesa_numero}</span><span class="text-xs uppercase px-2 py-0.5 rounded bg-sky-100 dark:bg-slate-800 text-sky-900 dark:text-sky-300 font-semibold">${i.estacion}</span></div>
        <p class="text-xl font-extrabold text-amber-700 dark:text-amber-300">${i.cantidad}x ${i.producto_nombre}</p>
        ${i.notas ? `<p class="text-sm text-rose-600 mt-1">Nota: ${i.notas}</p>` : ""}
        <div class="mt-4">${esCocina
          ? (i.estado === "pendiente"
            ? `<button onclick="window.cambiarEstadoItem('${i.id}','en_preparacion')" class="w-full min-h-[42px] bg-amber-500 text-slate-950 font-extrabold rounded-xl text-sm">Preparar</button>`
            : `<button onclick="window.cambiarEstadoItem('${i.id}','listo')" class="w-full min-h-[42px] bg-emerald-600 text-white font-extrabold rounded-xl text-sm">Despachar / Marcar Listo</button>`)
          : `<p class="text-xs text-slate-500 italic text-center py-2">Solo Cocina puede marcar listo (Admin verifica al cerrar).</p>`}</div>
      </div>`).join("")
    : `<p class="text-slate-500 text-sm col-span-full">No hay órdenes pendientes.</p>`;
}

async function descontarInventarioPorItem(item) {
  if (!item || item.descontado_inv) return;
  const cant = Number(item.cantidad || 0);
  if (cant <= 0) return;
  const nombreObj = String(item.producto_nombre || "").trim().toLowerCase();
  const invMatch = inventario.find((x) =>
    (item.inventario_id && x.id === item.inventario_id) ||
    String(x.nombre || "").trim().toLowerCase() === nombreObj
  );
  if (!invMatch) return;
  const nuevoStock = Math.max(0, Number(invMatch.stock_actual || 0) - cant);
  await updateDoc(doc(db, "inventario", invMatch.id), { stock_actual: nuevoStock });
}

window.cambiarEstadoItem = async (id, estado) => {
  if (!usuarioActual?.permisos?.cocina) return alert("Solo el perfil de Cocina puede marcar listo.");
  const item = comandaItems.find((x) => x.id === id);
  const updates = { estado };
  if (estado === "listo" && item && !item.descontado_inv) {
    await descontarInventarioPorItem(item);
    updates.descontado_inv = true;
    updates.despachado_en = Date.now();
  }
  await updateDoc(doc(db, "comanda_items", id), updates);
};

// Admin Resumen + Editar/Eliminar órdenes + Excel resumido
document.getElementById("form-gasto").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "gastos"), { fecha: fechaCorteFiltro || fechaLocalStr(), categoria: document.getElementById("gasto-cat").value, descripcion: document.getElementById("gasto-desc").value.trim(), monto: Number(document.getElementById("gasto-monto").value), registrado_por: usuarioActual.nombre });
  e.target.reset();
});

function obtenerDatosFiltradosCorte() {
  return {
    cerradas: fechaCorteFiltro ? comandasCerradas.filter((c) => obtenerFechaComanda(c) === fechaCorteFiltro) : comandasCerradas,
    gastosDia: fechaCorteFiltro ? gastos.filter((g) => g.fecha === fechaCorteFiltro) : gastos
  };
}

function renderResumenAdmin() {
  const { cerradas, gastosDia } = obtenerDatosFiltradosCorte();
  const totalVentas = cerradas.reduce((s, c) => s + Number(c.total || 0), 0);
  const totalPropinas = cerradas.reduce((s, c) => s + Number(c.propina || 0), 0);
  const totalGastos = gastosDia.reduce((s, g) => s + Number(g.monto || 0), 0);
  const sumPago = (t) => cerradas.filter((c) => (c.tipo_pago || "Efectivo") === t).reduce((s, c) => s + Number(c.total || 0), 0);

  document.getElementById("kpi-ventas").textContent = Q(totalVentas);
  document.getElementById("kpi-propinas").textContent = Q(totalPropinas);
  document.getElementById("kpi-gastos").textContent = Q(totalGastos);
  document.getElementById("kpi-utilidad").textContent = Q(totalVentas - totalGastos);
  document.getElementById("kpi-efectivo").textContent = Q(sumPago("Efectivo"));
  document.getElementById("kpi-tarjeta").textContent = Q(sumPago("Tarjeta"));
  document.getElementById("kpi-mixto").textContent = Q(sumPago("Mixto"));

  document.getElementById("lista-gastos").innerHTML = gastosDia.length
    ? gastosDia.map((g) => `<div class="py-2.5 flex justify-between"><div><p class="font-semibold">${g.descripcion} <span class="text-xs text-slate-500">(${g.categoria})</span></p><p class="text-xs text-slate-500">${g.fecha} • ${g.registrado_por}</p></div><span class="font-bold text-rose-600">-${Q(g.monto)}</span></div>`).join("")
    : `<p class="text-xs text-slate-500 italic">Sin gastos en esta fecha.</p>`;

  const esAdmin = !!usuarioActual?.permisos?.admin;
  document.getElementById("lista-cobros").innerHTML = cerradas.length
    ? cerradas.map((c) => {
        const pagosTxt = c.pagos_persona?.length ? c.pagos_persona.map((p) => `${p.persona}: ${Q(p.monto)} (${p.metodo})`).join(", ") : (c.tipo_pago || "Efectivo");
        return `<div class="py-2.5 flex justify-between items-start gap-2">
          <div><p class="font-semibold">${c.mesa_numero} • <span class="text-sky-600">${c.tipo_pago || "Efectivo"}</span></p>
          <p class="text-xs text-slate-500">${pagosTxt} • Propina: ${Q(c.propina || 0)}</p></div>
          <div class="text-right space-y-1">
            <p class="font-bold text-emerald-600">${Q(c.total)}</p>
            ${esAdmin ? `<div class="space-x-1"><button onclick="window.abrirEditarOrden('${c.id}')" class="px-2 py-0.5 rounded bg-amber-100 text-amber-950 text-xs font-bold">Editar</button><button onclick="window.eliminarOrden('${c.id}')" class="px-2 py-0.5 rounded bg-rose-100 text-rose-900 text-xs font-bold">Eliminar</button></div>` : ""}
          </div>
        </div>`;
      }).join("")
    : `<p class="text-xs text-slate-500 italic">Sin órdenes cerradas en esta fecha.</p>`;
}

window.abrirEditarOrden = (id) => {
  const c = comandasCerradas.find((x) => x.id === id);
  if (!c) return;
  document.getElementById("edit-orden-id").value = c.id;
  document.getElementById("edit-orden-total").value = c.total ?? 0;
  document.getElementById("edit-orden-propina").value = c.propina ?? 0;
  document.getElementById("edit-orden-pago").value = c.tipo_pago || "Efectivo";
  document.getElementById("edit-orden-obs").value = c.observaciones_pago || "";
  document.getElementById("modal-edit-orden").classList.remove("hidden");
};
document.getElementById("btn-cerrar-modal-orden").addEventListener("click", () => document.getElementById("modal-edit-orden").classList.add("hidden"));
document.getElementById("form-edit-orden").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("edit-orden-id").value;
  await updateDoc(doc(db, "comandas", id), {
    total: Number(document.getElementById("edit-orden-total").value),
    propina: Number(document.getElementById("edit-orden-propina").value),
    tipo_pago: document.getElementById("edit-orden-pago").value,
    observaciones_pago: document.getElementById("edit-orden-obs").value.trim()
  });
  document.getElementById("modal-edit-orden").classList.add("hidden");
});
window.eliminarOrden = async (id) => { if (!confirm("¿Eliminar esta orden cerrada?")) return; await deleteDoc(doc(db, "comandas", id)); };

// Excel Resumen (CSV con separador ; para Excel en español)
document.getElementById("btn-exportar-csv").addEventListener("click", () => {
  const { cerradas, gastosDia } = obtenerDatosFiltradosCorte();
  const ventas = cerradas.reduce((s, c) => s + Number(c.total || 0), 0);
  const propinas = cerradas.reduce((s, c) => s + Number(c.propina || 0), 0);
  const gTotal = gastosDia.reduce((s, g) => s + Number(g.monto || 0), 0);
  const ef = cerradas.filter((c) => (c.tipo_pago || "Efectivo") === "Efectivo").reduce((s, c) => s + Number(c.total || 0), 0);
  const tj = cerradas.filter((c) => c.tipo_pago === "Tarjeta").reduce((s, c) => s + Number(c.total || 0), 0);
  const mx = cerradas.filter((c) => c.tipo_pago === "Mixto").reduce((s, c) => s + Number(c.total || 0), 0);
  const sep = ";";
  const filas = [
    ["RESUMEN CORTE", fechaCorteFiltro || "COMPLETO"],
    ["Concepto", "Monto (Q)"],
    ["Ventas Cerradas", ventas.toFixed(2)],
    ["Efectivo", ef.toFixed(2)],
    ["Tarjeta", tj.toFixed(2)],
    ["Personalizado", mx.toFixed(2)],
    ["Propinas", propinas.toFixed(2)],
    ["Gastos", (-gTotal).toFixed(2)],
    ["Utilidad Neta", (ventas - gTotal).toFixed(2)],
    [],
    ["Mesa", "Fecha", "Pago", "Propina", "Total"]
  ];
  cerradas.forEach((c) => filas.push([c.mesa_numero, obtenerFechaComanda(c), c.tipo_pago || "Efectivo", Number(c.propina || 0).toFixed(2), Number(c.total || 0).toFixed(2)]));
  const blob = new Blob(["\uFEFF" + filas.map((r) => r.join(sep)).join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `Resumen_DonKangrejo_${fechaCorteFiltro || "TODO"}.csv`; a.click();
});

// Inventario (solo Admin ve y edita "Pedir más" + seed base)
document.getElementById("btn-seed-inventario")?.addEventListener("click", async () => {
  if (!usuarioActual?.permisos?.admin) return alert("Solo Admin puede cargar el inventario base.");
  if (!confirm("¿Cargar los insumos de Don Kangrejo y Food que aún no existan en inventario?")) return;
  const existentes = new Set(inventario.map((i) => String(i.nombre || "").trim().toLowerCase()));
  let creados = 0;
  for (const item of INVENTARIO_BASE) {
    if (existentes.has(item.nombre.toLowerCase())) continue;
    await addDoc(collection(db, "inventario"), item);
    creados++;
  }
  alert(`Listo: se agregaron ${creados} insumos nuevos.`);
});

document.getElementById("form-inv").addEventListener("submit", async (e) => {
  e.preventDefault();
  const esAdmin = !!usuarioActual?.permisos?.admin;
  const pedirMasPrompt = esAdmin ? Number(prompt("Cantidad para pedir más (0 si no aplica):", "0") || 0) : 0;
  await addDoc(collection(db, "inventario"), {
    nombre: document.getElementById("inv-nombre").value.trim(),
    unidad: document.getElementById("inv-unidad").value.trim(),
    stock_actual: Number(document.getElementById("inv-actual").value),
    stock_minimo: Number(document.getElementById("inv-min").value),
    pedir_mas: Math.max(0, pedirMasPrompt)
  });
  e.target.reset();
});

function renderInventarioAdmin() {
  const esAdmin = !!usuarioActual?.permisos?.admin;
  const bajos = inventario.filter((i) => Number(i.stock_actual) <= Number(i.stock_minimo));
  document.getElementById("badge-stock-nav").classList.toggle("hidden", !bajos.length);
  document.getElementById("badge-stock-tab").classList.toggle("hidden", !bajos.length);
  const banner = document.getElementById("alerta-stock-banner");
  if (bajos.length) {
    banner.classList.remove("hidden");
    banner.textContent = `⚠️ Stock bajo: ${bajos.map((b) => `${b.nombre} (${b.stock_actual} ${b.unidad}${esAdmin && Number(b.pedir_mas || 0) > 0 ? ` • Pedir: ${b.pedir_mas}` : ""})`).join(", ")}`;
  } else {
    banner.classList.add("hidden");
  }

  document.getElementById("lista-inventario").innerHTML = `<table class="w-full text-sm text-left">
    <thead><tr><th class="p-2">Insumo</th><th class="p-2">Actual</th><th class="p-2">Mín.</th>${esAdmin ? '<th class="p-2">Pedir más</th>' : ''}<th class="p-2 text-right">Acciones</th></tr></thead>
    <tbody>${inventario.map((i) => {
      const pedir = Number(i.pedir_mas || 0);
      return `<tr>
        <td class="p-2 font-semibold">${i.nombre}</td>
        <td class="p-2">${i.stock_actual} ${i.unidad}</td>
        <td class="p-2">${i.stock_minimo} ${i.unidad}</td>
        ${esAdmin ? `<td class="p-2 font-bold text-amber-700 dark:text-amber-300">${pedir > 0 ? `${pedir} ${i.unidad}` : "-"}</td>` : ""}
        <td class="p-2 text-right space-x-1">
          <button onclick="window.ajustarStock('${i.id}',${Number(i.stock_actual) - 1})" class="px-2 py-1 bg-slate-200 dark:bg-slate-800 rounded font-bold">-</button>
          <button onclick="window.ajustarStock('${i.id}',${Number(i.stock_actual) + 1})" class="px-2 py-1 bg-amber-500 text-slate-950 rounded font-bold">+</button>
          ${esAdmin ? `<button onclick="window.abrirEditarInventario('${i.id}')" class="px-2 py-1 bg-sky-100 text-sky-900 rounded text-xs font-bold">Editar</button><button onclick="window.eliminarInventario('${i.id}')" class="px-2 py-1 bg-rose-100 text-rose-900 rounded text-xs font-bold">Eliminar</button>` : ""}
        </td>
      </tr>`;
    }).join("")}</tbody></table>`;
}

window.ajustarStock = async (id, n) => updateDoc(doc(db, "inventario", id), { stock_actual: Math.max(0, n) });

window.abrirEditarInventario = (id) => {
  if (!usuarioActual?.permisos?.admin) return alert("Solo Admin puede editar inventario.");
  const x = inventario.find((i) => i.id === id);
  if (!x) return;
  document.getElementById("edit-inv-id").value = x.id;
  document.getElementById("edit-inv-nombre").value = x.nombre;
  document.getElementById("edit-inv-unidad").value = x.unidad;
  document.getElementById("edit-inv-actual").value = x.stock_actual;
  document.getElementById("edit-inv-min").value = x.stock_minimo;
  const form = document.getElementById("form-edit-inv");
  let pedirInput = document.getElementById("edit-inv-pedir");
  if (!pedirInput) {
    pedirInput = document.createElement("input");
    pedirInput.id = "edit-inv-pedir";
    pedirInput.type = "number";
    pedirInput.step = "0.1";
    pedirInput.min = "0";
    pedirInput.placeholder = "Cantidad para pedir más";
    pedirInput.className = "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-950 text-sm gold-ring";
    form.insertBefore(pedirInput, form.querySelector("button"));
  }
  pedirInput.value = x.pedir_mas ?? 0;
  document.getElementById("modal-edit-inv").classList.remove("hidden");
};

document.getElementById("btn-cerrar-modal-inv").addEventListener("click", () => document.getElementById("modal-edit-inv").classList.add("hidden"));
document.getElementById("form-edit-inv").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!usuarioActual?.permisos?.admin) return;
  const pedir = Math.max(0, Number(document.getElementById("edit-inv-pedir")?.value || 0));
  await updateDoc(doc(db, "inventario", document.getElementById("edit-inv-id").value), {
    nombre: document.getElementById("edit-inv-nombre").value.trim(),
    unidad: document.getElementById("edit-inv-unidad").value.trim(),
    stock_actual: Number(document.getElementById("edit-inv-actual").value),
    stock_minimo: Number(document.getElementById("edit-inv-min").value),
    pedir_mas: pedir
  });
  document.getElementById("modal-edit-inv").classList.add("hidden");
});
window.eliminarInventario = async (id) => { if (!usuarioActual?.permisos?.admin) return; if (!confirm("¿Eliminar insumo?")) return; await deleteDoc(doc(db, "inventario", id)); };

// Usuarios con toggle de permiso para editar precio especial
document.getElementById("form-usuario").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "usuarios"), {
    nombre: document.getElementById("usr-nombre").value.trim(),
    pin: document.getElementById("usr-pin").value.trim(),
    activo: true,
    permisos: {
      mesas: document.getElementById("perm-mesas").checked,
      cocina: document.getElementById("perm-cocina").checked,
      caja: document.getElementById("perm-caja").checked,
      gastos: document.getElementById("perm-gastos").checked,
      inventario: document.getElementById("perm-inventario").checked,
      admin: document.getElementById("perm-admin").checked,
      editar_precio: false
    }
  });
  e.target.reset();
});

function renderUsuariosAdmin() {
  const esAdmin = !!usuarioActual?.permisos?.admin;
  document.getElementById("lista-usuarios").innerHTML = usuarios.map((u) => {
    const canPrice = !!(u.permisos?.admin || u.permisos?.editar_precio);
    return `<div class="py-2.5 flex flex-wrap justify-between items-center gap-2">
      <div>
        <p class="font-bold">${u.nombre} <span class="text-xs text-amber-600">PIN ${u.pin}</span></p>
        <p class="text-[11px] text-slate-500">Precio especial: ${canPrice ? "Habilitado" : "Bloqueado"}</p>
      </div>
      <div class="flex gap-1.5 items-center">
        ${esAdmin && !u.permisos?.admin ? `<button onclick="window.togglePermisoPrecio('${u.id}', ${!u.permisos?.editar_precio})" class="px-2.5 py-1 rounded bg-amber-100 text-amber-950 text-xs font-bold">${u.permisos?.editar_precio ? "Quitar precio esp." : "Dar precio esp."}</button>` : ""}
        ${usuarioActual?.id !== u.id ? `<button onclick="window.eliminarUsuario('${u.id}')" class="px-3 py-1 rounded bg-rose-100 text-rose-900 text-xs font-bold">Eliminar</button>` : `<span class="text-xs text-slate-400">Sesión actual</span>`}
      </div>
    </div>`;
  }).join("");
}

window.togglePermisoPrecio = async (id, valor) => {
  if (!usuarioActual?.permisos?.admin) return;
  const u = usuarios.find((x) => x.id === id);
  if (!u) return;
  await updateDoc(doc(db, "usuarios", id), { permisos: { ...(u.permisos || {}), editar_precio: !!valor } });
};

window.eliminarUsuario = async (id) => { if (confirm("¿Eliminar usuario?")) await deleteDoc(doc(db, "usuarios", id)); };

document.getElementById("form-mesa").addEventListener("submit", async (e) => { e.preventDefault(); await addDoc(collection(db, "mesas"), { numero: document.getElementById("mesa-nueva-nombre").value.trim(), orden: Number(document.getElementById("mesa-nueva-orden").value || mesas.length + 1) }); e.target.reset(); });
function renderMesasAdmin() { document.getElementById("lista-mesas-admin").innerHTML = mesas.map((m) => `<div class="py-2.5 flex justify-between items-center"><span class="font-bold">${m.numero}</span><button onclick="window.eliminarMesa('${m.id}')" class="px-3 py-1 rounded bg-rose-100 text-rose-900 text-xs font-bold">Eliminar</button></div>`).join(""); }
window.eliminarMesa = async (id) => { if (!comandasAbiertas.some((c) => c.mesa_id === id) && confirm("¿Eliminar mesa?")) await deleteDoc(doc(db, "mesas", id)); };

document.getElementById("form-prod").addEventListener("submit", async (e) => { e.preventDefault(); await addDoc(collection(db, "productos"), { nombre: document.getElementById("prod-nombre").value.trim(), precio: Number(document.getElementById("prod-precio").value), estacion: document.getElementById("prod-estacion").value }); e.target.reset(); });
document.getElementById("input-buscar-menu-admin").addEventListener("input", (e) => { textoBusquedaMenuAdmin = e.target.value.trim().toLowerCase(); renderMenuAdmin(); });
function renderMenuAdmin() {
  const list = productos.filter((p) => !textoBusquedaMenuAdmin || p.nombre.toLowerCase().includes(textoBusquedaMenuAdmin));
  document.getElementById("lista-menu").innerHTML = list.map((p) => `<div class="py-2.5 flex justify-between items-center"><div><p class="font-semibold">${p.nombre}</p><p class="text-xs text-slate-500">${p.estacion}</p></div><div class="flex items-center gap-3"><span class="font-bold">${Q(p.precio)}</span><button onclick="window.borrarProd('${p.id}')" class="text-xs text-rose-600">Eliminar</button></div></div>`).join("");
}
window.borrarProd = async (id) => deleteDoc(doc(db, "productos", id));