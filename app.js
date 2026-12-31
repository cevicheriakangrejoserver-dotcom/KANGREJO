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
let textoBusquedaMenu = "", textoBusquedaMenuAdmin = "", textoBusquedaInv = "", filtroInv = "todos";
let ordenVista = "desc", subtotalMesaActual = 0, alertaStockExpandida = false;

const Q = (n) => `Q${Number(n || 0).toFixed(2)}`;
const fechaLocalStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const obtenerFechaComanda = (c) => c.fecha_corte || (c.cerrada_en?.toDate ? fechaLocalStr(c.cerrada_en.toDate()) : "");

const puedeEditarPrecioEspecial = () => {
  const p = usuarioActual?.permisos || {};
  return !!(p.admin || p.editar_precio);
};

// Evitar que un Service Worker viejo congele el refresh en móvil
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => r.unregister().catch(() => {}));
  }).catch(() => {});
}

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
  document.querySelector('[data-tab="mesas"]')?.classList.toggle("hidden", !(p.mesas || p.admin));
  document.querySelector('[data-tab="cocina"]')?.classList.toggle("hidden", !(p.cocina || p.admin));
  document.querySelector('[data-tab="admin"]')?.classList.toggle("hidden", !(p.admin || p.gastos || p.inventario || p.caja));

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
  renderMesas();
  renderCocina();
  renderInventarioAdmin();
  renderResumenAdmin();
  setTimeout(async () => {
    await refrescarPermisosUsuario();
    aplicarPermisosUI();
  }, 150);
}

async function restaurarSesionSegura() {
  const sesion = leerSesion();
  if (!sesion) return;

  usuarioActual = sesion;
  document.getElementById("view-login")?.classList.add("hidden");
  document.getElementById("view-app")?.classList.remove("hidden");
  document.getElementById("header-user").textContent = usuarioActual.nombre || "";

  const gridMesas = document.getElementById("grid-mesas");
  if (gridMesas) {
    gridMesas.innerHTML = `<p class="text-sm text-slate-400 col-span-full py-6">Reconectando mesas...</p>`;
  }

  try {
    const snap = await Promise.race([
      getDocs(collection(db, "mesas")),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))
    ]);
    mesas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.orden || 0) - (b.orden || 0));
    iniciarApp();
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    usuarioActual = null;
    document.getElementById("view-app")?.classList.add("hidden");
    document.getElementById("view-login")?.classList.remove("hidden");
  }
}

document.getElementById("btn-recargar-mesas")?.addEventListener("click", () => {
  suscrito = false;
  restaurarSesionSegura();
});

if (leerSesion()) {
  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", restaurarSesionSegura, { once: true });
  } else {
    restaurarSesionSegura();
  }
}

document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => mostrarTab(b.dataset.tab)));
function mostrarTab(tab) {
  ["mesas", "cocina", "admin"].forEach((t) => document.getElementById(`section-${t}`)?.classList.toggle("hidden", t !== tab));
  document.querySelectorAll(".nav-btn").forEach((b) => {
    const act = b.dataset.tab === tab;
    b.classList.toggle("bg-amber-500", act); b.classList.toggle("text-slate-950", act); b.classList.toggle("text-slate-200", !act);
  });
}

document.querySelectorAll(".admin-tab-btn").forEach((b) => b.addEventListener("click", () => {
  const t = b.dataset.admintab;
  ["resumen", "inventario", "usuarios", "mesasadmin", "menu"].forEach((x) => document.getElementById(`admin-${x}`)?.classList.toggle("hidden", x !== t));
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
    if (col === "mesas" && gridMesas && !mesas.length) {
      gridMesas.innerHTML = `<div class="col-span-full p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs space-y-2">
        <p class="font-bold">Error leyendo mesas (${err?.code || "red"}): ${err?.message || "sin detalle"}</p>
        <button type="button" onclick="sessionStorage.removeItem('kangrejo_session');location.reload();" class="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold">Volver al PIN</button>
      </div>`;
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
    return `<button onclick="window.abrirMesa('${m.id}')" class="p-4 sm:p-5 rounded-2xl border-2 text-left shadow-sm active:scale-[0.98] ${ab ? "bg-amber-50 dark:bg-amber-950/35 border-amber-500" : "bg-white dark:bg-slate-900 border-emerald-500/70"}">
      <div class="flex justify-between items-center gap-1"><span class="font-extrabold text-base sm:text-lg">${m.numero}</span><span class="text-[11px] px-2 py-0.5 rounded-full font-bold ${ab ? "bg-amber-200 text-amber-950" : "bg-emerald-100 text-emerald-900"}">${ab ? "Ocupada" : "Libre"}</span></div>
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
    <input type="text" value="${nombre}" placeholder="Nombre (ej. Marlon)" class="col-span-5 px-2 py-2 rounded-lg border text-xs bg-white dark:bg-slate-900 pago-nombre" />
    <input type="number" step="0.01" min="0" value="${monto}" placeholder="Q" class="col-span-3 px-2 py-2 rounded-lg border text-xs bg-white dark:bg-slate-900 pago-monto" />
    <select class="col-span-3 px-1.5 py-2 rounded-lg border text-xs bg-white dark:bg-slate-900 pago-metodo">
      <option ${metodo === "Efectivo" ? "selected" : ""}>Efectivo</option>
      <option ${metodo === "Tarjeta" ? "selected" : ""}>Tarjeta</option>
    </select>
    <button type="button" class="col-span-1 text-rose-600 font-bold text-sm" onclick="this.parentElement.remove(); window.actualizarTotalesCobro();">✕</button>`;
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

// Admin Resumen + Editar/Eliminar órdenes + Excel por columnas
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
            ${esAdmin ? `<div class="space-x-1"><button onclick="window.abrirEditarOrden('${c.id}')" class="px-2.5 py-1 rounded bg-amber-100 text-amber-950 text-xs font-bold">Editar</button><button onclick="window.eliminarOrden('${c.id}')" class="px-2.5 py-1 rounded bg-rose-100 text-rose-900 text-xs font-bold">Eliminar</button></div>` : ""}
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

// Excel real por columnas (abre separado en Excel móvil y PC)
document.getElementById("btn-exportar-csv").addEventListener("click", () => {
  const { cerradas, gastosDia } = obtenerDatosFiltradosCorte();
  const ventas = cerradas.reduce((s, c) => s + Number(c.total || 0), 0);
  const propinas = cerradas.reduce((s, c) => s + Number(c.propina || 0), 0);
  const gTotal = gastosDia.reduce((s, g) => s + Number(g.monto || 0), 0);
  const ef = cerradas.filter((c) => (c.tipo_pago || "Efectivo") === "Efectivo").reduce((s, c) => s + Number(c.total || 0), 0);
  const tj = cerradas.filter((c) => c.tipo_pago === "Tarjeta").reduce((s, c) => s + Number(c.total || 0), 0);
  const mx = cerradas.filter((c) => c.tipo_pago === "Mixto").reduce((s, c) => s + Number(c.total || 0), 0);
  const fechaLabel = fechaCorteFiltro || "COMPLETO";

  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const fila = (cols, isHeader = false) =>
    `<tr>${cols.map((c) => `<${isHeader ? "th" : "td"}>${esc(c)}</${isHeader ? "th" : "td"}>`).join("")}</tr>`;

  const resumenRows = [
    ["Corte", fechaLabel],
    ["Ventas Cerradas", ventas.toFixed(2)],
    ["Efectivo", ef.toFixed(2)],
    ["Tarjeta", tj.toFixed(2)],
    ["Personalizado", mx.toFixed(2)],
    ["Propinas", propinas.toFixed(2)],
    ["Gastos", (-gTotal).toFixed(2)],
    ["Utilidad Neta", (ventas - gTotal).toFixed(2)]
  ].map((r) => fila(r)).join("");

  const ordenesRows = cerradas
    .map((c) => fila([
      c.mesa_numero || "",
      obtenerFechaComanda(c),
      c.tipo_pago || "Efectivo",
      Number(c.propina || 0).toFixed(2),
      Number(c.total || 0).toFixed(2)
    ]))
    .join("");

  const gastosRows = gastosDia
    .map((g) => fila([
      g.fecha || "",
      g.categoria || "",
      g.descripcion || "",
      Number(g.monto || 0).toFixed(2)
    ]))
    .join("");

  const html = `<html><head><meta charset="utf-8" /><style>
    table{border-collapse:collapse;margin-bottom:18px;font-family:Calibri,Arial,sans-serif;font-size:11pt}
    th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}
    th{background:#0f172a;color:#fbbf24;font-weight:700}
  </style></head><body>
    <table>${fila(["RESUMEN", "MONTO (Q)"], true)}${resumenRows}</table>
    <table>${fila(["MESA", "FECHA", "PAGO", "PROPINA (Q)", "TOTAL (Q)"], true)}${ordenesRows}</table>
    <table>${fila(["FECHA", "CATEGORIA", "GASTO", "MONTO (Q)"], true)}${gastosRows}</table>
  </body></html>`;

  const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Resumen_DonKangrejo_${fechaLabel}.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
});

// Inventario: buscador, filtro, banner compacto y control de stock (sin agregar)
document.getElementById("input-buscar-inv")?.addEventListener("input", (e) => {
  textoBusquedaInv = e.target.value.trim().toLowerCase();
  renderInventarioAdmin();
});
document.getElementById("select-filtro-inv")?.addEventListener("change", (e) => {
  filtroInv = e.target.value;
  renderInventarioAdmin();
});
window.toggleAlertaStock = () => {
  alertaStockExpandida = !alertaStockExpandida;
  renderInventarioAdmin();
};

function renderInventarioAdmin() {
  const esAdmin = !!usuarioActual?.permisos?.admin;
  const bajos = inventario.filter((i) => Number(i.stock_actual) <= Number(i.stock_minimo));
  document.getElementById("badge-stock-nav")?.classList.toggle("hidden", !bajos.length);
  const badgeTab = document.getElementById("badge-stock-tab");
  if (badgeTab) {
    badgeTab.textContent = String(bajos.length);
    badgeTab.classList.toggle("hidden", !bajos.length);
  }

  const banner = document.getElementById("alerta-stock-banner");
  if (banner) {
    if (bajos.length) {
      banner.classList.remove("hidden");
      const detalle = bajos.map((b) => `${b.nombre} (${b.stock_actual} ${b.unidad}${esAdmin && Number(b.pedir_mas || 0) > 0 ? ` • Pedir: ${b.pedir_mas}` : ""})`).join(" • ");
      banner.innerHTML = `<div class="flex items-center justify-between gap-2">
        <span>⚠️ <strong>${bajos.length}</strong> insumos en stock bajo o agotados.</span>
        <button type="button" onclick="window.toggleAlertaStock()" class="px-2.5 py-1 rounded-lg bg-rose-900/15 dark:bg-rose-500/20 font-bold text-xs whitespace-nowrap">${alertaStockExpandida ? "Ocultar" : "Ver lista"}</button>
      </div>${alertaStockExpandida ? `<p class="mt-2 text-xs leading-relaxed">${detalle}</p>` : ""}`;
    } else {
      banner.classList.add("hidden");
    }
  }

  const lista = inventario
    .filter((i) => !textoBusquedaInv || String(i.nombre || "").toLowerCase().includes(textoBusquedaInv) || String(i.area || "").toLowerCase().includes(textoBusquedaInv))
    .filter((i) => filtroInv === "todos" || (filtroInv === "bajos" && Number(i.stock_actual) <= Number(i.stock_minimo)) || (filtroInv === "pedir" && Number(i.pedir_mas || 0) > 0))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || "")));

  const cont = document.getElementById("lista-inventario");
  if (!cont) return;

  cont.innerHTML = `<table class="w-full text-xs sm:text-sm text-left min-w-[360px]">
    <thead><tr class="border-b border-slate-200 dark:border-slate-800">
      <th class="p-2">Insumo</th><th class="p-2">Actual</th><th class="p-2">Mín.</th>
      ${esAdmin ? '<th class="p-2">Pedir más</th>' : ""}
      <th class="p-2 text-right">Stock</th>
    </tr></thead>
    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">${lista.map((i) => {
      const pedir = Number(i.pedir_mas || 0);
      const bajo = Number(i.stock_actual) <= Number(i.stock_minimo);
      return `<tr class="${bajo ? "bg-rose-50/60 dark:bg-rose-950/20" : ""}">
        <td class="p-2 font-semibold">${i.nombre}</td>
        <td class="p-2 whitespace-nowrap font-bold ${bajo ? "text-rose-600 dark:text-rose-400" : ""}">${i.stock_actual} ${i.unidad}</td>
        <td class="p-2 whitespace-nowrap">${i.stock_minimo} ${i.unidad}</td>
        ${esAdmin ? `<td class="p-2 whitespace-nowrap font-bold text-amber-700 dark:text-amber-300">${pedir > 0 ? `${pedir} ${i.unidad}` : "-"}</td>` : ""}
        <td class="p-2 text-right">
          <div class="inline-flex flex-wrap justify-end gap-1">
            <button onclick="window.ajustarStock('${i.id}',${Number(i.stock_actual) - 1})" class="min-w-[36px] min-h-[36px] bg-slate-200 dark:bg-slate-800 rounded-lg font-extrabold">-</button>
            <button onclick="window.ajustarStock('${i.id}',${Number(i.stock_actual) + 1})" class="min-w-[36px] min-h-[36px] bg-amber-500 text-slate-950 rounded-lg font-extrabold">+</button>
            ${esAdmin ? `<button onclick="window.abrirEditarInventario('${i.id}')" class="min-h-[36px] px-2.5 bg-sky-100 text-sky-900 rounded-lg text-xs font-bold">Editar</button><button onclick="window.eliminarInventario('${i.id}')" class="min-h-[36px] px-2.5 bg-rose-100 text-rose-900 rounded-lg text-xs font-bold">Eliminar</button>` : ""}
          </div>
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
        ${esAdmin && !u.permisos?.admin ? `<button onclick="window.togglePermisoPrecio('${u.id}', ${!u.permisos?.editar_precio})" class="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-950 text-xs font-bold">${u.permisos?.editar_precio ? "Quitar precio esp." : "Dar precio esp."}</button>` : ""}
        ${usuarioActual?.id !== u.id ? `<button onclick="window.eliminarUsuario('${u.id}')" class="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-900 text-xs font-bold">Eliminar</button>` : `<span class="text-xs text-slate-400">Sesión actual</span>`}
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
function renderMesasAdmin() { document.getElementById("lista-mesas-admin").innerHTML = mesas.map((m) => `<div class="py-2.5 flex justify-between items-center"><span class="font-bold">${m.numero}</span><button onclick="window.eliminarMesa('${m.id}')" class="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-900 text-xs font-bold">Eliminar</button></div>`).join(""); }
window.eliminarMesa = async (id) => { if (!comandasAbiertas.some((c) => c.mesa_id === id) && confirm("¿Eliminar mesa?")) await deleteDoc(doc(db, "mesas", id)); };

document.getElementById("form-prod").addEventListener("submit", async (e) => { e.preventDefault(); await addDoc(collection(db, "productos"), { nombre: document.getElementById("prod-nombre").value.trim(), precio: Number(document.getElementById("prod-precio").value), estacion: document.getElementById("prod-estacion").value }); e.target.reset(); });
document.getElementById("input-buscar-menu-admin").addEventListener("input", (e) => { textoBusquedaMenuAdmin = e.target.value.trim().toLowerCase(); renderMenuAdmin(); });
function renderMenuAdmin() {
  const list = productos.filter((p) => !textoBusquedaMenuAdmin || p.nombre.toLowerCase().includes(textoBusquedaMenuAdmin));
  document.getElementById("lista-menu").innerHTML = list.map((p) => `<div class="py-2.5 flex justify-between items-center"><div><p class="font-semibold">${p.nombre}</p><p class="text-xs text-slate-500">${p.estacion}</p></div><div class="flex items-center gap-3"><span class="font-bold">${Q(p.precio)}</span><button onclick="window.borrarProd('${p.id}')" class="text-xs text-rose-600">Eliminar</button></div></div>`).join("");
}
window.borrarProd = async (id) => deleteDoc(doc(db, "productos", id));