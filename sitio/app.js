import { LIMITE_HISTORIAL, LIMITE_PREGUNTAS, armarMensaje, crearMotor } from "./motor.js";
import { pintarTexto } from "./texto.js";

const CLAVE = "flp-chat";
const FUENTES = { video: "Video", notas: "Notas de clase", pdf: "Presentación", codigo: "Código" };
const ABRIR = { video: "Ver el video", notas: "Abrir las notas", pdf: "Abrir la presentación" };
const EJEMPLOS = ["¿Qué guarda una clausura?", "¿Cómo se evalúa un let?", "Diferencia entre paso por valor y por referencia", "¿Cómo funciona la inferencia de tipos?"];
const $ = (id) => document.getElementById(id);
const crear = (etiqueta, props = {}, ...hijos) => { const e = Object.assign(document.createElement(etiqueta), props); e.append(...hijos); return e; };

// ------------------------------------------------------------ Historial en este navegador
const vacio = () => ({ historial: [], preguntas: [], calificaciones: [] });
const lista = (x, sirve) => (Array.isArray(x) ? x.filter(sirve) : []);
function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE)) ?? {};
    return { historial: lista(d.historial, (x) => x && Number.isInteger(x.id) && Number.isFinite(x.fecha)), preguntas: lista(d.preguntas, (x) => x && Array.isArray(x.semillas)), calificaciones: lista(d.calificaciones, (x) => x && Number.isInteger(x.id) && Number.isInteger(x.calificacion)) };
  } catch { return vacio(); }
}
let datos = cargar(), motor, prompt = "";
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch { /* Sin permiso para guardar, el historial dura hasta cerrar la página. */ } };
const ver = (id) => { datos.historial = [{ id, fecha: Date.now() }, ...datos.historial.filter((x) => x.id !== id)].slice(0, LIMITE_HISTORIAL); guardar(); };

// ------------------------------------------------------------ Tarjetas
function enlace(f) {
  return f.url ? crear("a", { href: f.url, target: "_blank", rel: "noopener", onclick: () => ver(f.id) }, ABRIR[f.fuente]) : "";
}

function calificar(f) {
  const zona = crear("div", { className: "fila" });
  const pintar = () => {
    const actual = datos.calificaciones.find((c) => c.id === f.id)?.calificacion;
    zona.replaceChildren(...[["Me sirvió", 5], ["No me sirvió", 1]].map(([texto, nota]) => {
      const b = crear("button", { type: "button", onclick: () => {
        datos.calificaciones = datos.calificaciones.filter((c) => c.id !== f.id);
        if (actual !== nota) datos.calificaciones.push({ id: f.id, calificacion: nota });
        guardar();
        pintar();
        [...zona.querySelectorAll("button")].find((x) => x.textContent === texto).focus();
      } }, texto);
      b.setAttribute("aria-pressed", actual === nota);
      return b;
    }), enlace(f));
  };
  pintar();
  return zona;
}

const ficha = (f) => [FUENTES[f.fuente], f.tema, f.dificultad && `dificultad ${f.dificultad.toLowerCase()}`].filter(Boolean).join(", ");
function tarjeta(f, abierta) {
  const cuerpo = [crear("p", { className: "datos" }, ficha(f))];
  if (abierta) cuerpo.push(pintarTexto(f.texto), calificar(f));
  else {
    const d = crear("details", {}, crear("summary", {}, "Leer aquí"));
    d.ontoggle = () => { if (d.open && d.children.length === 1) { d.append(pintarTexto(f.texto), calificar(f)); ver(f.id); } };
    cuerpo.push(d);
  }
  return crear("article", { className: "tarjeta" }, crear("h3", {}, f.titulo), ...cuerpo);
}

// ------------------------------------------------------------ Preguntar
function aviso(resultados) {
  const otros = resultados.filter((r) => !r.coincide).length;
  return !otros ? "" : otros === resultados.length ? " Ninguno menciona esas palabras; son los más parecidos de esta fuente." : otros === 1 ? " Uno no menciona esas palabras, pero trata algo parecido." : ` ${otros} no mencionan esas palabras, pero tratan algo parecido.`;
}

function buscar() {
  const pregunta = $("pregunta").value.trim();
  if (!pregunta || !motor) return;
  const fuente = $("fuente").value, { semillas, resultados } = motor.buscar(pregunta, { fuente });
  $("aviso").textContent = "";
  $("ver").open = false;
  $("asistente").hidden = !resultados.length;
  $("estado").textContent = resultados.length ? `${resultados.length} fragmentos para "${pregunta}".${aviso(resultados)}` : "El material del curso no menciona esas palabras. Prueba con otras.";
  $("resultados").replaceChildren(...resultados.map((r, i) => tarjeta(r.fragmento, i < 2)));
  if (!resultados.length) return;
  $("mensaje").textContent = armarMensaje(prompt, pregunta, resultados.slice(0, 2).map((r) => r.fragmento), fuente);
  datos.preguntas = [{ texto: pregunta, semillas }, ...datos.preguntas.filter((p) => p.texto !== pregunta)].slice(0, LIMITE_PREGUNTAS);
  resultados.slice(0, 2).reverse().forEach((r) => ver(r.fragmento.id));
  guardar();
}
$("buscador").onsubmit = (e) => { e.preventDefault(); buscar(); };
$("ejemplos").append(...EJEMPLOS.map((t) => crear("button", { type: "button", onclick: () => { $("pregunta").value = t; $("fuente").value = ""; buscar(); } }, t)));
$("copiar").onclick = async () => {
  try { await navigator.clipboard.writeText($("mensaje").textContent); $("aviso").textContent = "Copiado."; } catch { $("ver").open = true; $("aviso").textContent = "El navegador no dejó copiar. Cópialo de abajo."; }
};

// ------------------------------------------------------------ Materiales
function pintarTemas(temas) {
  $("temas").replaceChildren(...temas.map((t) => crear("details", {}, crear("summary", {}, t.nombre), crear("p", { className: "datos" }, `${t.corte}, dificultad ${t.dificultad.toLowerCase()}. ${t.resultado.replace(/^R\.A\.\d+\.\s*/, "")}`),
    ...[["video", "Videos"], ["pdf", "Presentaciones"], ["notas", "Notas de clase"]].flatMap(([fuente, nombre]) => {
      const m = t.materiales.filter((x) => x.fuente === fuente);
      return m.length ? [crear("h4", {}, nombre), crear("ul", {}, ...m.map((x) => crear("li", {}, crear("a", { href: x.url, target: "_blank", rel: "noopener" }, x.titulo))))] : [];
    }))));
}

// ------------------------------------------------------------ Para ti
function pintarPerfil() {
  const p = motor.perfil(datos), n = (c, uno, varios) => `${c} ${c === 1 ? uno : varios}`;
  $("borrar").hidden = !(datos.historial.length || datos.preguntas.length || datos.calificaciones.length);
  if (!p.final) {
    $("resumen").textContent = "Busca algo o marca un fragmento como útil, y aquí verás qué estudiar después.";
    $("recomendaciones").replaceChildren();
    return;
  }
  $("resumen").textContent = `Con ${n(datos.historial.length, "fragmento leído", "fragmentos leídos")}, ${n(datos.preguntas.length, "pregunta", "preguntas")} y ${n(datos.calificaciones.length, "calificación", "calificaciones")}. Los que ya leíste no se repiten.`;
  const vistos = new Set(datos.historial.map((h) => h.id));
  $("recomendaciones").replaceChildren(...[["Recomendado para ti", p.final], ["Según lo que has leído", p.implicito], ["Según tus últimas preguntas", p.reciente], ["Parecido a lo que te sirvió", p.positivo]].flatMap(([titulo, v]) => {
    const r = motor.similares(v, { vistos });
    return r.length ? [crear("h3", {}, titulo), ...r.map((x) => tarjeta(x.fragmento, false))] : [];
  }));
}
$("borrar").onclick = () => { datos = vacio(); guardar(); pintarPerfil(); $("t3").tabIndex = -1; $("t3").focus(); };

// ------------------------------------------------------------ Inicio
function mostrar(vista) {
  for (const b of document.querySelectorAll("[data-vista]")) {
    const si = b.dataset.vista === vista;
    b.setAttribute("aria-current", si);
    $(b.dataset.vista).hidden = !si;
  }
  if (vista === "para-ti" && motor) pintarPerfil();
}
document.querySelectorAll("[data-vista]").forEach((b) => { b.onclick = () => mostrar(b.dataset.vista); });
mostrar("preguntar");

const pedir = async (r, como) => { const x = await fetch("datos/" + r); if (!x.ok) throw new Error(r); return x[como](); };
try {
  const [fragmentos, bytes, temas, texto] = await Promise.all([pedir("fragmentos.json", "json"), pedir("vectores.bin", "arrayBuffer"), pedir("temas.json", "json"), pedir("prompt.txt", "text")]);
  motor = crearMotor(fragmentos, new Int8Array(bytes));
  prompt = texto;
  pintarTemas(temas);
  $("buscar").disabled = false;
  $("estado").textContent = "";
  if (!$("para-ti").hidden) pintarPerfil();
} catch {
  $("estado").textContent = "No se pudo cargar el material. Revisa la conexión y recarga la página.";
}
