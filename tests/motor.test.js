import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearMotor, armarMensaje, palabras } from "../sitio/motor.js";

const leer = (r) => readFileSync(new URL(r, import.meta.url));
const fragmentos = JSON.parse(leer("../sitio/datos/fragmentos.json")), temas = JSON.parse(leer("../sitio/datos/temas.json"));
const b = leer("../sitio/datos/vectores.bin");
const motor = crearMotor(fragmentos, new Int8Array(b.buffer, b.byteOffset, b.length));

test("el corpus está completo", () => {
  assert.equal(fragmentos.length, 1118);
  assert.equal(b.length, 1118 * 768);
  assert.equal(new Set(fragmentos.map((f) => f.id)).size, 1118);
  assert.equal(temas.flatMap((t) => t.materiales).length, 141);
  for (const u of [...fragmentos.map((f) => f.url).filter(Boolean), ...temas.flatMap((t) => t.materiales.map((m) => m.url))]) assert.match(u, /^https:\/\//);
});

test("recomienda como el Python original", () => {
  for (const c of JSON.parse(leer("recomendador-original.json"))) {
    const ahora = Date.now();
    const p = motor.perfil({ historial: c.historial.map((h) => ({ id: h.id, fecha: ahora - h.hace * 1000 })), calificaciones: c.calificaciones, preguntas: c.preguntas.map((semillas) => ({ semillas })) }, ahora);
    const r = motor.similares(p.final, { cuantos: 5, vistos: new Set(c.historial.map((h) => h.id)) });
    assert.equal(r.length, c.esperado.length);
    // Los vectores van a 8 bits: en cada puesto, la similitud cambia menos de una milésima.
    r.forEach((x, i) => assert.ok(Math.abs(x.similitud - c.similitud[i]) < 0.001));
    assert.equal(r[0]?.fragmento.id, c.esperado[0]);
  }
});

test("encuentra el tema de preguntas del curso", () => {
  const casos = [["¿Qué es una gramática libre de contexto?", /Repaso|Especificación/], ["¿Cómo funciona la inferencia de tipos?", /Inferencia/], ["diferencia entre paso por valor y paso por referencia", /paso por referencia/],
    ["¿Qué es una clausura?", /rocedimientos/], ["¿Cómo se hace el chequeo de tipos?", /chequeo/], ["herencia y super en objetos", /Objetos/], ["letrec y procedimientos recursivos", /recursivos/], ["árbol de sintaxis abstracta con define-datatype", /sintaxis abstracta/]];
  for (const [p, tema] of casos) {
    const r = motor.buscar(p, { cuantos: 5 }).resultados.map((x) => x.fragmento.tema);
    assert.ok(r.filter((t) => tema.test(t)).length >= 2, `${p}: ${r.join(" | ")}`);
  }
});

test("respeta los filtros y no inventa resultados", () => {
  assert.ok(motor.buscar("ambientes", { fuente: "video" }).resultados.every((r) => r.fragmento.fuente === "video"));
  const filtrados = motor.buscar("herencia super objetos", { fuente: "codigo" }).resultados;
  assert.ok(filtrados.some((r) => r.coincide) && filtrados.some((r) => !r.coincide));
  assert.deepEqual(palabras("currificar"), palabras("currificación"));
  assert.equal(motor.buscar("¿qué es?").resultados.length, 0);
  assert.equal(motor.buscar("xyzzy").resultados.length, 0);
  assert.equal(motor.perfil({ historial: [], preguntas: [], calificaciones: [{ id: 1, calificacion: 1 }] }).final, null);
  assert.deepEqual(palabras("¿Qué son las Gramáticas?"), palabras("gramatica"));
});

test("arma el mensaje con el prompt y el contexto", () => {
  const m = armarMensaje(leer("../sitio/datos/prompt.txt").toString(), "¿Qué es $& {contexto}?", fragmentos.slice(0, 2), "");
  assert.match(m, /--- FUENTE: PDF \(0\. Introduccion/);
  assert.ok(m.includes("¿Qué es $& {contexto}?") && !m.includes("{consulta}") && /\nALL\n?$/.test(m));
});
