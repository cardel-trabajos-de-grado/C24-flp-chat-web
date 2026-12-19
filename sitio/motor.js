// Búsqueda y recomendación. Todo corre en el navegador.
const DIM = 768;
// Pesos y descuento por tiempo del recomendador original (src/services/recomendador.py).
const ALFA = 0.4, BETA = 0.3, GAMA = 0.3, DELTA = 0.2, DESCUENTO = 0.000001;
export const LIMITE_HISTORIAL = 50, LIMITE_PREGUNTAS = 10, SEMILLAS = 3;

const VACIAS = new Set(("a al algo ante asi aun bien cada como con cual cuales cuando de del desde donde dos el ella en entre era es esa ese eso esta este esto estos explica explicame fue ha hace hacer hacia hay la las le les lo los mas me mi muy necesito no nos o para pero por porque puede puedo que quien quiero saber se ser si sin sirve sobre son su sus tambien te tengo tiene todo tu un una uno unos usa usar y ya yo the of to").split(" "));
const singular = (p) => (p.length > 5 && p.endsWith("es") && !p.endsWith("ses") ? p.slice(0, -2) : p.length > 3 && p.endsWith("s") ? p.slice(0, -1) : p);
// Une las formas de un mismo verbo: currificar, currificada y currificación.
const raiz = (p) => singular(p).replace(/(?<=.{4})(acion|ando|ad[ao]?|ar)$/, "").replace(/(?<=.{3})[aeo]$/, "");
export const palabras = (t) => (t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((p) => p.length > 1 && !VACIAS.has(p)).map(raiz);

const norma = (v) => Math.hypot(...v);
const normalizar = (v) => { const n = norma(v); return n > 0 ? v.map((x) => x / n) : v; };
const punto = (a, b) => { let s = 0; for (let i = 0; i < DIM; i++) s += a[i] * b[i]; return s; };
function promedio(vectores, pesos = vectores.map(() => 1)) {
  if (!vectores.length) return null;
  const r = new Float64Array(DIM), total = pesos.reduce((s, p) => s + p, 0);
  vectores.forEach((v, k) => { for (let i = 0; i < DIM; i++) r[i] += v[i] * pesos[k] / total; });
  return r;
}

export function crearMotor(fragmentos, bytes) {
  const vector = new Map();
  fragmentos.forEach((f, k) => vector.set(f.id, normalizar(Float64Array.from(bytes.subarray(k * DIM, (k + 1) * DIM)))));
  const porId = new Map(fragmentos.map((f) => [f.id, f]));
  // Índice de palabras. El título y las palabras clave cuentan más que el texto.
  const indice = new Map(), largos = new Map();
  for (const f of fragmentos) {
    const lista = [...palabras(f.texto), ...Array(3).fill(palabras(`${f.titulo} ${f.claves.join(" ")}`)).flat()];
    largos.set(f.id, lista.length);
    for (const p of lista) {
      if (!indice.has(p)) indice.set(p, new Map());
      const m = indice.get(p);
      m.set(f.id, (m.get(f.id) ?? 0) + 1);
    }
  }
  const medio = [...largos.values()].reduce((a, b) => a + b, 0) / fragmentos.length;
  const pasa = (f, { fuente, dificultad } = {}) => (!fuente || f.fuente === fuente) && (!dificultad || f.dificultad === dificultad);

  /** BM25: cuánto coinciden las palabras de la pregunta con cada fragmento. */
  function coincidencias(pregunta) {
    const r = new Map();
    for (const p of new Set(palabras(pregunta))) {
      const m = indice.get(p);
      if (!m) continue;
      const peso = Math.log(1 + (fragmentos.length - m.size + 0.5) / (m.size + 0.5));
      for (const [id, n] of m) r.set(id, (r.get(id) ?? 0) + peso * n * 2.2 / (n + 1.2 * (0.25 + 0.75 * largos.get(id) / medio)));
    }
    return r;
  }

  /**
   * Busca por palabras y luego por significado. El original calcula el vector de la pregunta con Gemini.
   * Aquí se aproxima con el promedio de los fragmentos que más coinciden, las semillas.
   */
  function buscar(pregunta, { cuantos = 5, ...filtro } = {}) {
    const puntos = coincidencias(pregunta);
    if (!puntos.size) return { semillas: [], resultados: [] };
    const semillas = [...puntos].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, SEMILLAS).map(([id]) => id);
    const v = normalizar(promedio(semillas.map((id) => vector.get(id)))), mayor = Math.max(...puntos.values());
    const resultados = fragmentos.filter((f) => pasa(f, filtro)).map((f) => ({ fragmento: f, coincide: puntos.has(f.id), puntaje: 0.6 * (puntos.get(f.id) ?? 0) / mayor + 0.4 * punto(v, vector.get(f.id)) }))
      .sort((a, b) => b.puntaje - a.puntaje).slice(0, cuantos);
    return { semillas, resultados };
  }

  /** La fórmula del trabajo: historial, preguntas recientes y calificaciones. */
  function perfil({ historial, preguntas, calificaciones }, ahora = Date.now()) {
    const h = historial.slice(0, LIMITE_HISTORIAL).filter((x) => vector.has(x.id));
    const implicito = promedio(h.map((x) => vector.get(x.id)), h.map((x) => Math.exp(-DESCUENTO * (ahora - x.fecha) / 1000)));
    const reciente = promedio(preguntas.slice(0, LIMITE_PREGUNTAS).map((p) => promedio(p.semillas.filter((id) => vector.has(id)).map((id) => vector.get(id)))).filter(Boolean).map(normalizar));
    const con = (f) => promedio(calificaciones.filter((c) => f(c.calificacion) && vector.has(c.id)).map((c) => vector.get(c.id)));
    const positivo = con((c) => c >= 4), negativo = con((c) => c <= 2);
    const final = new Float64Array(DIM);
    for (const [v, peso] of [[implicito, ALFA], [reciente, BETA], [positivo, GAMA], [negativo, -DELTA]]) if (v) for (let i = 0; i < DIM; i++) final[i] += peso * v[i];
    return { final: implicito || reciente || positivo ? normalizar(final) : null, implicito, reciente, positivo };
  }

  function similares(v, { cuantos = 3, vistos = new Set(), ...filtro } = {}) {
    if (!v) return [];
    const u = normalizar(v);
    return fragmentos.filter((f) => !vistos.has(f.id) && pasa(f, filtro)).map((f) => ({ fragmento: f, similitud: punto(u, vector.get(f.id)) }))
      .sort((a, b) => b.similitud - a.similitud).slice(0, cuantos);
  }

  return { porId, buscar, perfil, similares };
}

const ORIGINAL = { pdf: "PDF", video: "VIDEO", notas: "GIT", codigo: "CODIGO" };
/** El mismo contexto que arma el servidor original, con el prompt del autor. */
export function armarMensaje(prompt, pregunta, fragmentos, fuente) {
  const contexto = fragmentos.map((f) => `--- FUENTE: ${ORIGINAL[f.fuente]} (${f.original}) ---\nCONTENIDO: ${f.texto}`).join("\n\n");
  const valores = { contexto, consulta: pregunta, fuente: ORIGINAL[fuente] ?? "ALL" };
  return prompt.replace(/\{(contexto|consulta|fuente)\}/g, (_, c) => valores[c]);
}
