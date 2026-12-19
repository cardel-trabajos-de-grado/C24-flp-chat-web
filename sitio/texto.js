// Pasa a elementos el Markdown que usan los fragmentos: bloques de código, listas, negrita, cursiva y código.
const crear = (etiqueta, ...hijos) => { const e = document.createElement(etiqueta); e.append(...hijos); return e; };
const enLinea = (t) => t.split(/(`[^`\n]+`|\*\*[^\n]+?\*\*|(?<![\w)])\*[^*\s](?:[^*\n]*[^*\s])?\*(?!\w))/).map((x) =>
  /^`.+`$/.test(x) ? crear("code", x.slice(1, -1)) : /^\*\*.+\*\*$/.test(x) ? crear("strong", ...enLinea(x.slice(2, -2))) : /^\*[^*].*\*$/.test(x) ? crear("em", x.slice(1, -1)) : x);

export function pintarTexto(texto) {
  const raiz = crear("div");
  raiz.className = "texto";
  let lista = null, codigo = null;
  for (const linea of texto.split("\n")) {
    if (codigo) {
      if (/^\s*```\s*$/.test(linea)) codigo = null;
      else codigo.append(linea + "\n");
      continue;
    }
    if (/^\s*```/.test(linea)) { codigo = crear("pre"); codigo.tabIndex = 0; raiz.append(codigo); lista = null; continue; }
    if (!linea.trim()) { lista = null; continue; }
    if (/^\|.*\|\s*$/.test(linea)) {
      if (lista?.tagName !== "PRE") { lista = crear("pre"); lista.tabIndex = 0; raiz.append(lista); }
      lista.append(linea + "\n");
      continue;
    }
    const punto = linea.match(/^\s*(?:([-*])|(\d+)\.)\s+(.*)$/);
    if (punto) {
      const tipo = punto[1] ? "UL" : "OL";
      if (lista?.tagName !== tipo) { lista = crear(tipo); if (punto[2]) lista.start = Number(punto[2]); raiz.append(lista); }
      lista.append(crear("li", ...enLinea(punto[3])));
      continue;
    }
    lista = null;
    raiz.append(crear("p", ...enLinea(linea.replace(/^#+\s+/, ""))));
  }
  return raiz;
}
