import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, where, getDocs, serverTimestamp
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

let usuarioActual = null;
let mesas = [];
let productos = [];
let comandaItems = [];
let comandasAbiertas = [];
let comandasCerradas = [];
let gastos = [];
let inventario = [];
let usuarios = [];
let mesaSeleccionada = null;
let estacionFiltro = "todas";
let categoriaMenuFiltro = "todas";
let textoBusquedaMenu = "";
let totalMesaActual = 0;

const Q = (n) => `Q${Number(n || 0).toFixed(2)}`;

// --- TEMA OSCURO / CLARO ---
const THEME_KEY = "kangrejo_theme";

function aplicarTema(tema) {
  const esOscuro = tema === "dark";
  document.documentElement.classList.toggle("dark", esOscuro);
  const label = esOscuro ? "☀️ Claro" : "🌙 Oscuro";
  const bLogin = document.getElementById("btn-theme-login");
  const bApp = document.getElementById("btn-theme-app");
  if (bLogin) bLogin.textContent = label;
  if (bApp) bApp.textContent = label;
}

function toggleTema() {
  const actual = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  const siguiente = actual === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, siguiente);
  aplicarTema(siguiente);
}

aplicarTema(localStorage.getItem(THEME_KEY) || "light");
document.getElementById("btn-theme-login")?.addEventListener("click", toggleTema);
document.getElementById("btn-theme-app")?.addEventListener("click", toggleTema);

// --- LOGIN Y DATOS INICIALES ---
document.getElementById("btn-login").addEventListener("click", async () => {
  const pin = document.getElementById("login-pin").value.trim();
  const errEl = document.getElementById("login-error");
  errEl.classList.add("hidden");

  if (!pin) return;
  try {
    const q = query(collection(db, "usuarios"), where("pin", "==", pin), where("activo", "==", true));
    const snap = await getDocs(q);

    if (snap.empty) {
      errEl.textContent = "PIN inválido o usuario desactivado.";
      errEl.classList.remove("hidden");
      return;
    }

    usuarioActual = { id: snap.docs[0].id, ...snap.docs[0].data() };
    document.getElementById("login-pin").value = "";
    iniciarApp();
  } catch (err) {
    console.error("Error en login:", err);
    errEl.textContent = "Error conectando a Firestore. Revisa la consola (F12).";
    errEl.classList.remove("hidden");
  }
});

document.getElementById("btn-seed").addEventListener("click", async () => {
  const errEl = document.getElementById("login-error");
  errEl.classList.add("hidden");

  try {
    const existing = await getDocs(collection(db, "usuarios"));
    if (!existing.empty) {
      alert("Ya existen usuarios en Firebase. Usa tu PIN (ej. 0000).");
      return;
    }

    await addDoc(collection(db, "usuarios"), {
      nombre: "Dueño / Admin", pin: "0000", activo: true,
      permisos: { mesas: true, cocina: true, caja: true, gastos: true, inventario: true, admin: true }
    });
    await addDoc(collection(db, "usuarios"), {
      nombre: "Mesero 1 (Carlos)", pin: "1111", activo: true,
      permisos: { mesas: true, cocina: false, caja: false, gastos: false, inventario: false, admin: false }
    });
    await addDoc(collection(db, "usuarios"), {
      nombre: "Mesero 2 (Ana)", pin: "2222", activo: true,
      permisos: { mesas: true, cocina: false, caja: false, gastos: false, inventario: false, admin: false }
    });
    await addDoc(collection(db, "usuarios"), {
      nombre: "Cocina", pin: "3333", activo: true,
      permisos: { mesas: false, cocina: true, caja: false, gastos: false, inventario: false, admin: false }
    });

    for (let i = 1; i <= 8; i++) {
      await addDoc(collection(db, "mesas"), { numero: `Mesa ${i}`, orden: i });
    }

    const menuInicial = [
      { nombre: "Ceviche Camarón 10 onz", precio: 45, estacion: "ceviches" },
      { nombre: "Ceviche Camarón 12 onz", precio: 50, estacion: "ceviches" },
      { nombre: "Ceviche Camarón 14 onz", precio: 55, estacion: "ceviches" },
      { nombre: "Ceviche Camarón 16 onz", precio: 65, estacion: "ceviches" },
      { nombre: "Ceviche Camarón Familiar 32 onz", precio: 120, estacion: "ceviches" },
      { nombre: "Ceviche Mixto 10 onz", precio: 40, estacion: "ceviches" },
      { nombre: "Ceviche Mixto 12 onz", precio: 45, estacion: "ceviches" },
      { nombre: "Ceviche Mixto 14 onz", precio: 50, estacion: "ceviches" },
      { nombre: "Ceviche Mixto 16 onz", precio: 60, estacion: "ceviches" },
      { nombre: "Ceviche Mixto Familiar 32 onz", precio: 115, estacion: "ceviches" },
      { nombre: "Cóctel Mediano", precio: 60, estacion: "ceviches" },
      { nombre: "Cóctel Grande", precio: 80, estacion: "ceviches" },
      { nombre: "Aguacate Marino", precio: 50, estacion: "ceviches" },
      { nombre: "Conchas Preparadas (Media)", precio: 45, estacion: "ceviches" },
      { nombre: "Conchas Preparadas (Docena)", precio: 80, estacion: "ceviches" },
      { nombre: "Tostada de Mariscos", precio: 30, estacion: "ceviches" },
      { nombre: "Ensalada Verde", precio: 30, estacion: "ceviches" },
      { nombre: "Ensalada Verde con Pollo", precio: 40, estacion: "ceviches" },
      { nombre: "Ensalada Verde con Atún", precio: 45, estacion: "ceviches" },
      { nombre: "Camarones al Ajillo (Pequeño)", precio: 50, estacion: "caliente" },
      { nombre: "Camarones al Ajillo (Grande)", precio: 90, estacion: "caliente" },
      { nombre: "Camarones a la Diabla (Pequeño)", precio: 55, estacion: "caliente" },
      { nombre: "Camarones a la Diabla (Grande)", precio: 90, estacion: "caliente" },
      { nombre: "Camarones Empanizados (Pequeño)", precio: 75, estacion: "caliente" },
      { nombre: "Camarones Empanizados (Grande)", precio: 135, estacion: "caliente" },
      { nombre: "Mojarra Frita (1 lb)", precio: 75, estacion: "caliente" },
      { nombre: "Caldo de Mariscos (Pequeño)", precio: 30, estacion: "caliente" },
      { nombre: "Caldo de Mariscos (Mediano)", precio: 50, estacion: "caliente" },
      { nombre: "Caldo de Mariscos (Grande)", precio: 70, estacion: "caliente" },
      { nombre: "Mejillones Tradicional (Media)", precio: 50, estacion: "caliente" },
      { nombre: "Mejillones Tradicional (Docena)", precio: 85, estacion: "caliente" },
      { nombre: "Mejillones Especial (Media)", precio: 65, estacion: "caliente" },
      { nombre: "Mejillones Especial (Docena)", precio: 95, estacion: "caliente" },
      { nombre: "Hamburguesa Tradicional", precio: 35, estacion: "caliente" },
      { nombre: "Hamburguesa Torito", precio: 40, estacion: "caliente" },
      { nombre: "Hamburguesa Hawaiana", precio: 40, estacion: "caliente" },
      { nombre: "Hamburguesa Tejana", precio: 45, estacion: "caliente" },
      { nombre: "Hamburguesa Carnívora", precio: 50, estacion: "caliente" },
      { nombre: "Hamburguesa Mar y Tierra", precio: 55, estacion: "caliente" },
      { nombre: "Hamburguesa Premium", precio: 65, estacion: "caliente" },
      { nombre: "La Devoradora de Hombres", precio: 100, estacion: "caliente" },
      { nombre: "Puyazo o Lomito (8 onz)", precio: 80, estacion: "caliente" },
      { nombre: "Tablazo Fillmore", precio: 65, estacion: "caliente" },
      { nombre: "Parrillada", precio: 250, estacion: "caliente" },
      { nombre: "Filete de Pollo", precio: 45, estacion: "caliente" },
      { nombre: "Adobado", precio: 45, estacion: "caliente" },
      { nombre: "Fajitas de Carne", precio: 30, estacion: "caliente" },
      { nombre: "Pincho de Lomito", precio: 70, estacion: "caliente" },
      { nombre: "Pincho de Camarón", precio: 65, estacion: "caliente" },
      { nombre: "Pincho Mixto", precio: 105, estacion: "caliente" },
      { nombre: "Caldo de Pata", precio: 50, estacion: "caliente" },
      { nombre: "Sopa Instantánea Especial", precio: 20, estacion: "caliente" },
      { nombre: "Tacos al Pastor (3 u.)", precio: 30, estacion: "caliente" },
      { nombre: "Nachos Premium", precio: 55, estacion: "frituras" },
      { nombre: "Nachos Fillmore", precio: 30, estacion: "frituras" },
      { nombre: "Nachos Simples", precio: 20, estacion: "frituras" },
      { nombre: "Alitas Empanizadas", precio: 50, estacion: "frituras" },
      { nombre: "Deditos de Pollo", precio: 40, estacion: "frituras" },
      { nombre: "Deditos de Pescado", precio: 40, estacion: "frituras" },
      { nombre: "Tortillas con Queso (3 u.)", precio: 25, estacion: "frituras" },
      { nombre: "Tortillas con Chorizo/Longaniza (2 u.)", precio: 35, estacion: "frituras" },
      { nombre: "Tortillas con Adobado (2 u.)", precio: 40, estacion: "frituras" },
      { nombre: "Picaflor", precio: 45, estacion: "frituras" },
      { nombre: "Papas Fritas", precio: 25, estacion: "frituras" },
      { nombre: "Aros de Cebolla", precio: 25, estacion: "frituras" },
      { nombre: "Agua Pura", precio: 6, estacion: "bebidas" },
      { nombre: "Gaseosa", precio: 8, estacion: "bebidas" },
      { nombre: "Refresco Natural", precio: 10, estacion: "bebidas" },
      { nombre: "Limonada", precio: 15, estacion: "bebidas" },
      { nombre: "Limonada con Soda", precio: 20, estacion: "bebidas" },
      { nombre: "Michelada Virgen", precio: 20, estacion: "bebidas" },
      { nombre: "Cimarrona", precio: 20, estacion: "bebidas" },
      { nombre: "Jugo Preparado", precio: 20, estacion: "bebidas" },
      { nombre: "Levanta Muertos", precio: 25, estacion: "bebidas" },
      { nombre: "Balazo Ostión/Concha (1 u.)", precio: 12, estacion: "bebidas" },
      { nombre: "Balazo Ostión/Concha (3 u.)", precio: 30, estacion: "bebidas" },
      { nombre: "Balazo Ostión/Concha (6 u.)", precio: 50, estacion: "bebidas" },
      { nombre: "Cerveza Gallo / Dorada", precio: 10, estacion: "bebidas" },
      { nombre: "Cerveza Stella Artois", precio: 15, estacion: "bebidas" },
      { nombre: "Cerveza Corona", precio: 15, estacion: "bebidas" },
      { nombre: "Cerveza Premium", precio: 18, estacion: "bebidas" },
      { nombre: "Cerveza Artesanal Zapote", precio: 20, estacion: "bebidas" },
      { nombre: "Promo 3x Tecate", precio: 25, estacion: "bebidas" },
      { nombre: "Promo 3x Modelo", precio: 25, estacion: "bebidas" },
      { nombre: "Michelada Modelo / Tecate", precio: 20, estacion: "bebidas" },
      { nombre: "Picosita Modelo / Tecate", precio: 10, estacion: "bebidas" },
      { nombre: "Michelada Gallo / Dorada", precio: 25, estacion: "bebidas" },
      { nombre: "Picosita Gallo / Dorada", precio: 12, estacion: "bebidas" },
      { nombre: "Michelada Corona", precio: 30, estacion: "bebidas" },
      { nombre: "Picosita Corona", precio: 18, estacion: "bebidas" },
      { nombre: "Michelada Premium", precio: 35, estacion: "bebidas" },
      { nombre: "Picosita Premium", precio: 20, estacion: "bebidas" },
      { nombre: "Super Miche Kangrejo", precio: 50, estacion: "bebidas" },
      { nombre: "Octavo Variedad", precio: 13, estacion: "bebidas" },
      { nombre: "Chispudita", precio: 13, estacion: "bebidas" },
      { nombre: "Volteadita Chapina", precio: 25, estacion: "bebidas" },
      { nombre: "Banderita", precio: 25, estacion: "bebidas" },
      { nombre: "Zococo", precio: 55, estacion: "bebidas" },
      { nombre: "Tequila (1 trago)", precio: 10, estacion: "bebidas" },
      { nombre: "Tequila (3 tragos)", precio: 25, estacion: "bebidas" },
      { nombre: "Venado Light 1/2 bot. + 1 gaseosa", precio: 65, estacion: "bebidas" },
      { nombre: "Venado Light Botella + 2 gaseosas", precio: 120, estacion: "bebidas" },
      { nombre: "Ron Botrán 5 (1/2 bot. + 1 gaseosa)", precio: 75, estacion: "bebidas" },
      { nombre: "Vino Variedad (Botella)", precio: 90, estacion: "bebidas" },
      { nombre: "Tequila (Botella)", precio: 275, estacion: "bebidas" }
    ];
    for (const p of menuInicial) await addDoc(collection(db, "productos"), p);

    await addDoc(collection(db, "inventario"), { nombre: "Camarón limpio", unidad: "lb", stock_actual: 4, stock_minimo: 5 });
    await addDoc(collection(db, "inventario"), { nombre: "Limón", unidad: "red", stock_actual: 3, stock_minimo: 2 });

    alert("Datos creados. Inicia sesión con:\nAdmin: 0000\nMesero 1: 1111\nMesero 2: 2222\nCocina: 3333");
  } catch (err) {
    console.error("Error inicializando datos:", err);
    errEl.textContent = "No se pudo inicializar en Firestore. Revisa las reglas o la consola (F12).";
    errEl.classList.remove("hidden");
  }
});

document.getElementById("btn-logout").addEventListener("click", () => {
  usuarioActual = null;
  document.getElementById("view-app").classList.add("hidden");
  document.getElementById("view-login").classList.remove("hidden");
});

function iniciarApp() {
  document.getElementById("view-login").classList.add("hidden");
  document.getElementById("view-app").classList.remove("hidden");
  document.getElementById("header-user").textContent = usuarioActual.nombre;

  const p = usuarioActual.permisos || {};
  document.querySelector('[data-tab="mesas"]').classList.toggle("hidden", !(p.mesas || p.admin));
  document.querySelector('[data-tab="cocina"]').classList.toggle("hidden", !(p.cocina || p.admin));
  document.querySelector('[data-tab="admin"]').classList.toggle("hidden", !(p.admin || p.gastos || p.inventario || p.caja));

  if (p.admin || p.mesas) mostrarTab("mesas");
  else if (p.cocina) mostrarTab("cocina");
  else mostrarTab("admin");

  suscribirTiempoReal();
}

// --- NAVEGACIÓN ---
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => mostrarTab(btn.dataset.tab));
});

function mostrarTab(tab) {
  ["mesas", "cocina", "admin"].forEach(t => {
    document.getElementById(`section-${t}`).classList.toggle("hidden", t !== tab);
  });
  document.querySelectorAll(".nav-btn").forEach(b => {
    const activo = b.dataset.tab === tab;
    b.classList.toggle("bg-amber-500", activo);
    b.classList.toggle("text-slate-950", activo);
    b.classList.toggle("text-slate-200", !activo);
  });
}

document.querySelectorAll(".admin-tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const t = btn.dataset.admintab;
    ["resumen", "inventario", "usuarios", "mesasadmin", "menu"].forEach(x => {
      document.getElementById(`admin-${x}`).classList.toggle("hidden", x !== t);
    });
    document.querySelectorAll(".admin-tab-btn").forEach(b => {
      const activo = b.dataset.admintab === t;
      b.classList.toggle("bg-amber-500", activo);
      b.classList.toggle("text-slate-950", activo);
      b.classList.toggle("bg-slate-100", !activo);
      b.classList.toggle("dark:bg-slate-800", !activo);
      b.classList.toggle("text-slate-800", !activo);
      b.classList.toggle("dark:text-slate-200", !activo);
    });
  });
});

// --- TIEMPO REAL (FIRESTORE) ---
let suscrito = false;
function suscribirTiempoReal() {
  if (suscrito) return;
  suscrito = true;

  onSnapshot(collection(db, "mesas"), snap => {
    mesas = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.orden || 0) - (b.orden || 0));
    renderMesas();
    renderMesasAdmin();
  });

  onSnapshot(collection(db, "productos"), snap => {
    productos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderSelectProductos();
    renderMenuAdmin();
  });

  onSnapshot(collection(db, "comandas"), snap => {
    const todas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    comandasAbiertas = todas.filter(c => c.estado === "abierta");
    comandasCerradas = todas.filter(c => c.estado === "cerrada");
    renderMesas();
    renderMesasAdmin();
    renderResumenAdmin();
  });

  onSnapshot(collection(db, "comanda_items"), snap => {
    comandaItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderCocina();
    if (mesaSeleccionada) renderDetalleMesa();
    renderResumenAdmin();
  });

  onSnapshot(collection(db, "gastos"), snap => {
    gastos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderResumenAdmin();
  });

  onSnapshot(collection(db, "inventario"), snap => {
    inventario = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderInventarioAdmin();
  });

  onSnapshot(collection(db, "usuarios"), snap => {
    usuarios = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderUsuariosAdmin();
  });
}

// --- MESAS ---
function renderMesas() {
  const grid = document.getElementById("grid-mesas");
  grid.innerHTML = mesas.map(m => {
    const abierta = comandasAbiertas.find(c => c.mesa_id === m.id);
    return `
      <button onclick="window.abrirMesa('${m.id}')"
        class="p-5 rounded-2xl border-2 text-left transition hover:scale-[1.02] shadow-sm
        ${abierta
          ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-500'
          : 'bg-white dark:bg-slate-900 border-emerald-500/70 hover:border-amber-500'}">
        <div class="flex justify-between items-center gap-2">
          <span class="font-extrabold text-lg text-slate-900 dark:text-slate-100">${m.numero}</span>
          <span class="text-xs px-2 py-0.5 rounded-full font-bold
            ${abierta
              ? 'bg-amber-200 dark:bg-amber-500/20 text-amber-950 dark:text-amber-300'
              : 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300'}">
            ${abierta ? 'Ocupada' : 'Libre'}
          </span>
        </div>
        <p class="text-xs text-slate-600 dark:text-slate-400 mt-2">${abierta ? 'Tocar para ver / agregar pedido' : 'Tocar para abrir cuenta'}</p>
      </button>`;
  }).join("");
}

window.abrirMesa = (mesaId) => {
  mesaSeleccionada = mesas.find(m => m.id === mesaId);
  if (!mesaSeleccionada) return;
  document.getElementById("modal-mesa-titulo").textContent = `⚓ ${mesaSeleccionada.numero}`;
  document.getElementById("modal-mesa").classList.remove("hidden");
  renderDetalleMesa();
};

document.getElementById("btn-cerrar-modal-mesa").addEventListener("click", () => {
  document.getElementById("modal-mesa").classList.add("hidden");
  mesaSeleccionada = null;
});

function renderSelectProductos() {
  const sel = document.getElementById("select-producto");
  const filtrados = productos
    .filter(p => categoriaMenuFiltro === "todas" || p.estacion === categoriaMenuFiltro)
    .filter(p => !textoBusquedaMenu || p.nombre.toLowerCase().includes(textoBusquedaMenu))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  if (!filtrados.length) {
    sel.innerHTML = `<option value="">Sin resultados</option>`;
    return;
  }

  sel.innerHTML = filtrados
    .map(p => `<option value="${p.id}">${p.nombre} — ${Q(p.precio)} (${p.estacion})</option>`)
    .join("");
}

document.querySelectorAll(".menu-cat-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    categoriaMenuFiltro = btn.dataset.cat;
    document.querySelectorAll(".menu-cat-btn").forEach(b => {
      const activo = b.dataset.cat === categoriaMenuFiltro;
      b.classList.toggle("bg-amber-500", activo);
      b.classList.toggle("text-slate-950", activo);
      b.classList.toggle("bg-white", !activo);
      b.classList.toggle("dark:bg-slate-800", !activo);
      b.classList.toggle("text-slate-800", !activo);
      b.classList.toggle("dark:text-slate-200", !activo);
    });
    renderSelectProductos();
  });
});

document.getElementById("input-buscar-prod").addEventListener("input", (e) => {
  textoBusquedaMenu = e.target.value.trim().toLowerCase();
  renderSelectProductos();
});

function actualizarCalculoDivision() {
  const divInput = document.getElementById("cobro-divisiones");
  const infoEl = document.getElementById("cobro-division-info");
  const n = Math.max(1, parseInt(divInput.value || "1", 10));
  const cuota = totalMesaActual / n;
  infoEl.textContent = n === 1
    ? `1 pago de ${Q(totalMesaActual)}`
    : `${n} divisiones de ${Q(cuota)} c/u`;
}

document.getElementById("cobro-divisiones").addEventListener("input", actualizarCalculoDivision);

function renderDetalleMesa() {
  if (!mesaSeleccionada) return;
  const comanda = comandasAbiertas.find(c => c.mesa_id === mesaSeleccionada.id);
  const items = comanda ? comandaItems.filter(i => i.comanda_id === comanda.id) : [];
  const listEl = document.getElementById("mesa-items-list");

  if (!items.length) {
    listEl.innerHTML = `<p class="text-xs text-slate-500 italic">Aún no hay pedidos en esta mesa.</p>`;
  } else {
    listEl.innerHTML = items.map(i => `
      <div class="bg-slate-50 dark:bg-slate-950/80 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-start text-xs">
        <div>
          <p class="font-bold text-slate-900 dark:text-slate-100">${i.cantidad}x ${i.producto_nombre}</p>
          <p class="text-slate-600 dark:text-slate-400">Por: <span class="font-medium text-sky-700 dark:text-sky-300">${i.mesero_nombre}</span> ${i.notas ? '• ' + i.notas : ''}</p>
          <span class="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 dark:bg-slate-800 text-amber-900 dark:text-amber-300">${i.estado}</span>
        </div>
        <span class="font-bold text-slate-900 dark:text-amber-300">${Q(i.cantidad * i.precio_unitario)}</span>
      </div>`).join("");
  }

  totalMesaActual = items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0);
  document.getElementById("mesa-total").textContent = Q(totalMesaActual);
  actualizarCalculoDivision();

  const panelCobro = document.getElementById("panel-cobro-mesa");
  const puedeCobrar = usuarioActual?.permisos?.caja || usuarioActual?.permisos?.admin;
  panelCobro.classList.toggle("hidden", !(comanda && puedeCobrar));
}

document.getElementById("btn-enviar-pedido").addEventListener("click", async () => {
  if (!mesaSeleccionada) return;
  const prodId = document.getElementById("select-producto").value;
  const prod = productos.find(p => p.id === prodId);
  const cantidad = Number(document.getElementById("input-cantidad").value || 1);
  const notas = document.getElementById("input-notas").value.trim();
  if (!prod) return;

  let comanda = comandasAbiertas.find(c => c.mesa_id === mesaSeleccionada.id);
  let comandaId = comanda?.id;

  if (!comandaId) {
    const ref = await addDoc(collection(db, "comandas"), {
      mesa_id: mesaSeleccionada.id,
      mesa_numero: mesaSeleccionada.numero,
      estado: "abierta",
      abierta_en: serverTimestamp(),
      total: 0
    });
    comandaId = ref.id;
  }

  await addDoc(collection(db, "comanda_items"), {
    comanda_id: comandaId,
    mesa_numero: mesaSeleccionada.numero,
    producto_nombre: prod.nombre,
    estacion: prod.estacion,
    cantidad,
    precio_unitario: Number(prod.precio),
    notas,
    mesero_id: usuarioActual.id,
    mesero_nombre: usuarioActual.nombre,
    estado: "pendiente",
    creado_en: Date.now()
  });

  document.getElementById("input-notas").value = "";
  document.getElementById("input-cantidad").value = "1";
});

document.getElementById("btn-cobrar-mesa").addEventListener("click", async () => {
  const comanda = comandasAbiertas.find(c => c.mesa_id === mesaSeleccionada.id);
  if (!comanda) return;
  const items = comandaItems.filter(i => i.comanda_id === comanda.id);
  const total = items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0);

  const tipoPago = document.getElementById("cobro-tipo-pago").value;
  const divisiones = Math.max(1, parseInt(document.getElementById("cobro-divisiones").value || "1", 10));
  const montoPorDivision = Number((total / divisiones).toFixed(2));
  const observaciones = document.getElementById("cobro-observaciones").value.trim();
  const meserosUnicos = [...new Set(items.map(i => i.mesero_nombre).filter(Boolean))];

  await updateDoc(doc(db, "comandas", comanda.id), {
    estado: "cerrada",
    total,
    tipo_pago: tipoPago,
    divisiones,
    monto_por_division: montoPorDivision,
    observaciones_pago: observaciones,
    cobrado_por: usuarioActual.nombre,
    meseros: meserosUnicos,
    cerrada_en: serverTimestamp()
  });

  document.getElementById("cobro-divisiones").value = "1";
  document.getElementById("cobro-observaciones").value = "";
  document.getElementById("cobro-tipo-pago").value = "Efectivo";
  document.getElementById("modal-mesa").classList.add("hidden");
  mesaSeleccionada = null;
});

// --- COCINA (KDS) ---
document.querySelectorAll(".est-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    estacionFiltro = btn.dataset.estacion;
    document.querySelectorAll(".est-btn").forEach(b => {
      const activo = b.dataset.estacion === estacionFiltro;
      b.classList.toggle("bg-amber-500", activo);
      b.classList.toggle("text-slate-950", activo);
      b.classList.toggle("bg-slate-200", !activo);
      b.classList.toggle("dark:bg-slate-800", !activo);
      b.classList.toggle("text-slate-800", !activo);
      b.classList.toggle("dark:text-slate-200", !activo);
    });
    renderCocina();
  });
});

function renderCocina() {
  const grid = document.getElementById("grid-cocina");
  const activos = comandaItems
    .filter(i => i.estado === "pendiente" || i.estado === "en_preparacion")
    .filter(i => estacionFiltro === "todas" || i.estacion === estacionFiltro)
    .sort((a, b) => (a.creado_en || 0) - (b.creado_en || 0));

  if (!activos.length) {
    grid.innerHTML = `<p class="text-slate-500 dark:text-slate-400 text-sm col-span-full">No hay pedidos pendientes en esta estación.</p>`;
    return;
  }

  grid.innerHTML = activos.map(i => `
    <div class="rounded-2xl p-4 border-2 ${i.estado === 'en_preparacion'
      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500'
      : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'}">
      <div class="flex justify-between items-center mb-2">
        <span class="font-extrabold text-lg text-slate-900 dark:text-white">${i.mesa_numero}</span>
        <span class="text-xs uppercase px-2 py-0.5 rounded bg-sky-100 dark:bg-slate-800 text-sky-900 dark:text-sky-300 font-semibold">${i.estacion}</span>
      </div>
      <p class="text-xl font-extrabold text-amber-700 dark:text-amber-300">${i.cantidad}x ${i.producto_nombre}</p>
      ${i.notas ? `<p class="text-sm text-rose-700 dark:text-rose-300 mt-1">Nota: ${i.notas}</p>` : ''}
      <p class="text-xs text-slate-600 dark:text-slate-400 mt-2">Mesero: ${i.mesero_nombre}</p>
      <div class="mt-4 flex gap-2">
        ${i.estado === 'pendiente'
          ? `<button onclick="window.cambiarEstadoItem('${i.id}','en_preparacion')" class="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2 rounded-xl text-sm">Preparar</button>`
          : `<button onclick="window.cambiarEstadoItem('${i.id}','listo')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-2 rounded-xl text-sm">Marcar Listo</button>`
        }
      </div>
    </div>`).join("");
}

window.cambiarEstadoItem = async (id, estado) => {
  await updateDoc(doc(db, "comanda_items", id), { estado });
};

// --- ADMIN: RESUMEN, DESGLOSE Y GASTOS ---
document.getElementById("form-gasto").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "gastos"), {
    fecha: new Date().toISOString().slice(0, 10),
    categoria: document.getElementById("gasto-cat").value,
    descripcion: document.getElementById("gasto-desc").value.trim(),
    monto: Number(document.getElementById("gasto-monto").value),
    registrado_por: usuarioActual.nombre
  });
  e.target.reset();
});

function obtenerMeserosMesa(comanda) {
  if (Array.isArray(comanda.meseros) && comanda.meseros.length) {
    return comanda.meseros.join(", ");
  }
  const itemsMesa = comandaItems.filter(i => i.comanda_id === comanda.id);
  const nombres = [...new Set(itemsMesa.map(i => i.mesero_nombre).filter(Boolean))];
  return nombres.length ? nombres.join(", ") : "Sin registro";
}

function renderResumenAdmin() {
  const totalVentas = comandasCerradas.reduce((s, c) => s + Number(c.total || 0), 0);
  const totalGastos = gastos.reduce((s, g) => s + Number(g.monto || 0), 0);

  const sumPago = (tipo) => comandasCerradas
    .filter(c => (c.tipo_pago || "Efectivo") === tipo)
    .reduce((s, c) => s + Number(c.total || 0), 0);

  document.getElementById("kpi-ventas").textContent = Q(totalVentas);
  document.getElementById("kpi-gastos").textContent = Q(totalGastos);
  document.getElementById("kpi-utilidad").textContent = Q(totalVentas - totalGastos);
  document.getElementById("kpi-efectivo").textContent = Q(sumPago("Efectivo"));
  document.getElementById("kpi-tarjeta").textContent = Q(sumPago("Tarjeta"));
  document.getElementById("kpi-mixto").textContent = Q(sumPago("Mixto"));

  document.getElementById("lista-gastos").innerHTML = gastos.length
    ? gastos.map(g => `
        <div class="py-2.5 flex justify-between items-center">
          <div>
            <p class="font-semibold text-slate-900 dark:text-slate-100">${g.descripcion} <span class="text-xs text-slate-500 dark:text-slate-400">(${g.categoria})</span></p>
            <p class="text-xs text-slate-500 dark:text-slate-400">${g.fecha} • Por ${g.registrado_por}</p>
          </div>
          <span class="font-bold text-rose-700 dark:text-rose-400">-${Q(g.monto)}</span>
        </div>`).join("")
    : `<p class="text-xs text-slate-500 italic py-2">Sin gastos registrados.</p>`;

  document.getElementById("lista-cobros").innerHTML = comandasCerradas.length
    ? comandasCerradas.map(c => {
        const divs = Number(c.divisiones || 1);
        const cuota = Number(c.monto_por_division || (Number(c.total || 0) / divs));
        const atendio = obtenerMeserosMesa(c);
        const cobro = c.cobrado_por || "Caja / Admin";
        return `
          <div class="py-2.5 flex justify-between items-start gap-3">
            <div>
              <p class="font-semibold text-slate-900 dark:text-slate-100">${c.mesa_numero} • <span class="text-sky-700 dark:text-sky-300">${c.tipo_pago || "Efectivo"}</span></p>
              <p class="text-xs text-slate-700 dark:text-slate-300">Atendió: <span class="font-medium">${atendio}</span> • Cobró: <span class="font-medium">${cobro}</span></p>
              <p class="text-xs text-slate-500 dark:text-slate-400">${divs > 1 ? `${divs} divisiones de ${Q(cuota)} c/u` : "Pago único"}</p>
              ${c.observaciones_pago ? `<p class="text-xs text-amber-700 dark:text-amber-300 mt-0.5">Obs: ${c.observaciones_pago}</p>` : ""}
            </div>
            <span class="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">${Q(c.total)}</span>
          </div>`;
      }).join("")
    : `<p class="text-xs text-slate-500 italic py-2">Aún no hay mesas cerradas.</p>`;
}

// --- EXPORTAR RESPALDO A EXCEL (CSV) ---
document.getElementById("btn-exportar-csv").addEventListener("click", () => {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

  const filas = [
    ["TIPO", "FECHA", "DETALLE / MESA", "CATEGORIA / PAGO", "ATENDIO / COBRO", "DIVISIONES", "MONTO POR DIV", "OBSERVACIONES / RESPONSABLE", "MONTO (Q)"]
  ];

  comandasCerradas.forEach(c => {
    const fecha = c.cerrada_en?.toDate ? c.cerrada_en.toDate().toISOString().slice(0, 10) : "";
    const divs = Number(c.divisiones || 1);
    const cuota = Number(c.monto_por_division || (Number(c.total || 0) / divs)).toFixed(2);
    const atendio = obtenerMeserosMesa(c);
    const cobro = c.cobrado_por || "Caja / Admin";
    filas.push([
      "VENTA",
      fecha,
      c.mesa_numero,
      c.tipo_pago || "Efectivo",
      `Atendió: ${atendio} | Cobró: ${cobro}`,
      divs,
      cuota,
      c.observaciones_pago || "",
      Number(c.total || 0).toFixed(2)
    ]);
  });

  gastos.forEach(g => {
    filas.push([
      "GASTO",
      g.fecha || "",
      g.descripcion || "",
      g.categoria || "",
      g.registrado_por || "",
      "",
      "",
      g.registrado_por || "",
      (-Number(g.monto || 0)).toFixed(2)
    ]);
  });

  const csv = "\uFEFF" + filas.map(r => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Respaldo_DonKangrejo_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

// --- ADMIN: INVENTARIO Y ALERTAS ---
document.getElementById("form-inv").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "inventario"), {
    nombre: document.getElementById("inv-nombre").value.trim(),
    unidad: document.getElementById("inv-unidad").value.trim(),
    stock_actual: Number(document.getElementById("inv-actual").value),
    stock_minimo: Number(document.getElementById("inv-min").value)
  });
  e.target.reset();
});

function renderInventarioAdmin() {
  const bajos = inventario.filter(i => Number(i.stock_actual) <= Number(i.stock_minimo));
  const navBadge = document.getElementById("badge-stock-nav");
  const tabBadge = document.getElementById("badge-stock-tab");
  const banner = document.getElementById("alerta-stock-banner");

  if (bajos.length > 0) {
    navBadge.textContent = bajos.length;
    tabBadge.textContent = bajos.length;
    navBadge.classList.remove("hidden");
    tabBadge.classList.remove("hidden");
    banner.classList.remove("hidden");
    banner.textContent = `⚠️ Alerta de stock bajo: ${bajos.map(b => `${b.nombre} (${b.stock_actual} ${b.unidad})`).join(", ")}`;
  } else {
    navBadge.classList.add("hidden");
    tabBadge.classList.add("hidden");
    banner.classList.add("hidden");
  }

  document.getElementById("lista-inventario").innerHTML = `
    <table class="w-full text-sm text-left">
      <thead class="text-xs text-slate-700 dark:text-amber-300 uppercase bg-slate-100 dark:bg-slate-950/70">
        <tr><th class="p-2.5">Insumo</th><th class="p-2.5">Actual</th><th class="p-2.5">Mínimo</th><th class="p-2.5 text-right">Ajustar</th></tr>
      </thead>
      <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
        ${inventario.map(i => {
          const bajo = Number(i.stock_actual) <= Number(i.stock_minimo);
          return `<tr class="${bajo ? 'bg-rose-50 dark:bg-rose-950/30' : ''}">
            <td class="p-2.5 font-semibold text-slate-900 dark:text-slate-100">${bajo ? '🔴 ' : ''}${i.nombre}</td>
            <td class="p-2.5 font-bold ${bajo ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'}">${i.stock_actual} ${i.unidad}</td>
            <td class="p-2.5 text-slate-600 dark:text-slate-400">${i.stock_minimo} ${i.unidad}</td>
            <td class="p-2.5 text-right space-x-1">
              <button onclick="window.ajustarStock('${i.id}', ${Number(i.stock_actual) - 1})" class="px-2.5 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 rounded font-bold">-</button>
              <button onclick="window.ajustarStock('${i.id}', ${Number(i.stock_actual) + 1})" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded font-bold">+</button>
            </td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>`;
}

window.ajustarStock = async (id, nuevo) => {
  await updateDoc(doc(db, "inventario", id), { stock_actual: Math.max(0, nuevo) });
};

// --- ADMIN: USUARIOS, ROLES, EDITAR, CAMBIAR PIN Y ELIMINAR ---
document.getElementById("form-usuario").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pinNuevo = document.getElementById("usr-pin").value.trim();

  if (!/^\d{4,6}$/.test(pinNuevo)) {
    alert("El PIN debe tener entre 4 y 6 números.");
    return;
  }

  if (usuarios.some(u => u.pin === pinNuevo && u.activo)) {
    alert("Ese PIN ya está asignado a otro usuario activo.");
    return;
  }

  await addDoc(collection(db, "usuarios"), {
    nombre: document.getElementById("usr-nombre").value.trim(),
    pin: pinNuevo,
    activo: true,
    permisos: {
      mesas: document.getElementById("perm-mesas").checked,
      cocina: document.getElementById("perm-cocina").checked,
      caja: document.getElementById("perm-caja").checked,
      gastos: document.getElementById("perm-gastos").checked,
      inventario: document.getElementById("perm-inventario").checked,
      admin: document.getElementById("perm-admin").checked
    }
  });
  e.target.reset();
});

function renderUsuariosAdmin() {
  document.getElementById("lista-usuarios").innerHTML = usuarios.map(u => {
    const perms = Object.entries(u.permisos || {}).filter(([, v]) => v).map(([k]) => k).join(", ");
    const esActual = usuarioActual && usuarioActual.id === u.id;
    return `
      <div class="py-3 flex flex-wrap justify-between items-center gap-2">
        <div>
          <p class="font-bold text-slate-900 dark:text-slate-100">${u.nombre} <span class="text-xs font-normal text-amber-700 dark:text-amber-300 ml-1">PIN: ${u.pin}</span> ${esActual ? '<span class="text-[10px] bg-sky-100 dark:bg-sky-500/20 text-sky-900 dark:text-sky-300 px-1.5 py-0.5 rounded ml-1">Tú</span>' : ''}</p>
          <p class="text-xs text-slate-600 dark:text-slate-400">Roles: ${perms || 'ninguno'}</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button onclick="window.abrirEditarUsuario('${u.id}')"
            class="px-3 py-1 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 hover:bg-amber-200 dark:hover:bg-amber-500/30">
            Editar / Roles
          </button>
          <button onclick="window.cambiarPinUsuario('${u.id}')"
            class="px-3 py-1 rounded-lg text-xs font-bold bg-sky-100 dark:bg-sky-500/20 text-sky-900 dark:text-sky-300 border border-sky-300 dark:border-sky-500/40 hover:bg-sky-200 dark:hover:bg-sky-500/30">
            PIN
          </button>
          <button onclick="window.toggleUsuario('${u.id}', ${!u.activo})"
            class="px-3 py-1 rounded-lg text-xs font-bold ${u.activo
              ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700'
              : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40'}">
            ${u.activo ? 'Desactivar' : 'Activar'}
          </button>
          <button onclick="window.eliminarUsuario('${u.id}')"
            class="px-3 py-1 rounded-lg text-xs font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-900 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40 hover:bg-rose-200 dark:hover:bg-rose-600/40">
            Eliminar
          </button>
        </div>
      </div>`;
  }).join("");
}

window.abrirEditarUsuario = (id) => {
  const u = usuarios.find(x => x.id === id);
  if (!u) return;
  document.getElementById("edit-usr-id").value = u.id;
  document.getElementById("edit-usr-nombre").value = u.nombre || "";
  document.getElementById("edit-usr-pin").value = u.pin || "";
  const p = u.permisos || {};
  document.getElementById("edit-perm-mesas").checked = !!p.mesas;
  document.getElementById("edit-perm-cocina").checked = !!p.cocina;
  document.getElementById("edit-perm-caja").checked = !!p.caja;
  document.getElementById("edit-perm-gastos").checked = !!p.gastos;
  document.getElementById("edit-perm-inventario").checked = !!p.inventario;
  document.getElementById("edit-perm-admin").checked = !!p.admin;
  document.getElementById("modal-edit-usuario").classList.remove("hidden");
};

document.getElementById("btn-cerrar-modal-usr").addEventListener("click", () => {
  document.getElementById("modal-edit-usuario").classList.add("hidden");
});

document.getElementById("form-edit-usuario").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("edit-usr-id").value;
  const nombre = document.getElementById("edit-usr-nombre").value.trim();
  const pin = document.getElementById("edit-usr-pin").value.trim();

  if (!/^\d{4,6}$/.test(pin)) {
    alert("El PIN debe tener entre 4 y 6 números.");
    return;
  }

  const duplicado = usuarios.some(u => u.id !== id && u.pin === pin && u.activo);
  if (duplicado) {
    alert("Ese PIN ya está en uso por otro usuario activo.");
    return;
  }

  const nuevosPermisos = {
    mesas: document.getElementById("edit-perm-mesas").checked,
    cocina: document.getElementById("edit-perm-cocina").checked,
    caja: document.getElementById("edit-perm-caja").checked,
    gastos: document.getElementById("edit-perm-gastos").checked,
    inventario: document.getElementById("edit-perm-inventario").checked,
    admin: document.getElementById("edit-perm-admin").checked
  };

  await updateDoc(doc(db, "usuarios", id), {
    nombre,
    pin,
    permisos: nuevosPermisos
  });

  if (usuarioActual && usuarioActual.id === id) {
    usuarioActual = { ...usuarioActual, nombre, pin, permisos: nuevosPermisos };
    document.getElementById("header-user").textContent = nombre;
  }

  document.getElementById("modal-edit-usuario").classList.add("hidden");
});

window.cambiarPinUsuario = async (id) => {
  const u = usuarios.find(x => x.id === id);
  if (!u) return;
  const nuevoPin = prompt(`Nuevo PIN (4 a 6 dígitos) para ${u.nombre}:`);
  if (nuevoPin === null) return;
  const pinLimpio = nuevoPin.trim();

  if (!/^\d{4,6}$/.test(pinLimpio)) {
    alert("El PIN debe tener entre 4 y 6 números.");
    return;
  }

  const duplicado = usuarios.some(x => x.id !== id && x.pin === pinLimpio && x.activo);
  if (duplicado) {
    alert("Ese PIN ya está en uso por otro usuario activo.");
    return;
  }

  await updateDoc(doc(db, "usuarios", id), { pin: pinLimpio });
  alert(`PIN actualizado para ${u.nombre}.`);
};

window.toggleUsuario = async (id, activo) => {
  await updateDoc(doc(db, "usuarios", id), { activo });
};

window.eliminarUsuario = async (id) => {
  const u = usuarios.find(x => x.id === id);
  if (!u) return;
  if (usuarioActual && usuarioActual.id === id) {
    alert("No puedes eliminar el usuario con el que tienes la sesión abierta.");
    return;
  }
  if (!confirm(`¿Eliminar permanentemente a "${u.nombre}"?`)) return;
  await deleteDoc(doc(db, "usuarios", id));
};

// --- ADMIN: GESTIÓN DE MESAS (AGREGAR / ELIMINAR) ---
document.getElementById("form-mesa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const numero = document.getElementById("mesa-nueva-nombre").value.trim();
  const ordenInput = document.getElementById("mesa-nueva-orden").value.trim();
  const maxOrden = mesas.reduce((max, m) => Math.max(max, Number(m.orden || 0)), 0);
  const orden = ordenInput ? Number(ordenInput) : maxOrden + 1;

  if (!numero) return;
  await addDoc(collection(db, "mesas"), { numero, orden });
  e.target.reset();
});

function renderMesasAdmin() {
  const cont = document.getElementById("lista-mesas-admin");
  if (!cont) return;

  if (!mesas.length) {
    cont.innerHTML = `<p class="text-xs text-slate-500 italic py-2">No hay mesas registradas.</p>`;
    return;
  }

  cont.innerHTML = mesas.map(m => {
    const ocupada = comandasAbiertas.some(c => c.mesa_id === m.id);
    return `
      <div class="py-3 flex justify-between items-center gap-2">
        <div>
          <p class="font-bold text-slate-900 dark:text-slate-100">${m.numero} <span class="text-xs font-normal text-slate-500 dark:text-slate-400">• Orden: ${m.orden ?? 0}</span></p>
          <p class="text-xs ${ocupada ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'}">${ocupada ? 'Ocupada (con cuenta abierta)' : 'Libre'}</p>
        </div>
        <button onclick="window.eliminarMesa('${m.id}')"
          class="px-3 py-1 rounded-lg text-xs font-bold ${ocupada
            ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
            : 'bg-rose-100 dark:bg-rose-500/20 text-rose-900 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40 hover:bg-rose-200 dark:hover:bg-rose-600/40'}">
          Eliminar
        </button>
      </div>`;
  }).join("");
}

window.eliminarMesa = async (id) => {
  const m = mesas.find(x => x.id === id);
  if (!m) return;
  const ocupada = comandasAbiertas.some(c => c.mesa_id === id);
  if (ocupada) {
    alert(`No puedes eliminar "${m.numero}" porque tiene una cuenta abierta. Ciérrala primero.`);
    return;
  }
  if (!confirm(`¿Eliminar "${m.numero}"?`)) return;
  await deleteDoc(doc(db, "mesas", id));
};

// --- ADMIN: MENÚ ---
document.getElementById("form-prod").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "productos"), {
    nombre: document.getElementById("prod-nombre").value.trim(),
    precio: Number(document.getElementById("prod-precio").value),
    estacion: document.getElementById("prod-estacion").value
  });
  e.target.reset();
});

function renderMenuAdmin() {
  document.getElementById("lista-menu").innerHTML = productos.map(p => `
    <div class="py-2.5 flex justify-between items-center">
      <div>
        <p class="font-semibold text-slate-900 dark:text-slate-100">${p.nombre}</p>
        <p class="text-xs text-slate-500 dark:text-slate-400">Estación: ${p.estacion}</p>
      </div>
      <div class="flex items-center gap-3">
        <span class="font-bold text-slate-900 dark:text-amber-300">${Q(p.precio)}</span>
        <button onclick="window.borrarProd('${p.id}')" class="text-xs text-rose-700 dark:text-rose-400 hover:underline">Eliminar</button>
      </div>
    </div>`).join("");
}

window.borrarProd = async (id) => {
  await deleteDoc(doc(db, "productos", id));
};