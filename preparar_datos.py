#!/usr/bin/env python3
"""Arma los archivos de sitio/datos con el corpus, los vectores y el prompt del trabajo original.

Uso: python3 preparar_datos.py ../C24-FLP_RAG_GEMINI
"""
import json
import re
import sys
from array import array
from pathlib import Path
from urllib.parse import quote

ORIGEN = Path(sys.argv[1])
SALIDA = Path(__file__).parent / "sitio" / "datos"
PDF = "https://github.com/cardel-trabajos-de-grado/C24-FRONT-CHAT-FLP/blob/main/public/PDFS_DIAPOSITIVAS_CAMPUS/"
FUENTES = {"PDF": "pdf", "VIDEO": "video", "GIT": "notas", "CODIGO": "codigo"}


def limpiar(nombre: str) -> str:
    nombre = re.sub(r"^video - |\.txt$", "", nombre.replace("：", ":").replace("？", "?").replace("⧸", "/"))
    return re.sub(r"\s+", " ", nombre.replace("_", ": ", 1)).strip()


def escribir(nombre: str, datos) -> None:
    (SALIDA / nombre).write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


temas, por_tema = [], json.loads((ORIGEN / "data/metadata/json_documentos.json").read_text())
fichas = json.loads((ORIGEN / "data/metadata/tematicas.json").read_text())
for clave, ficha in fichas.items():
    doc = por_tema[clave]
    temas.append({
        "nombre": ficha["TEMATICA"], "corte": ficha["CORTE"], "dificultad": ficha["NIVEL_DIFICULTAD"], "resultado": ficha["RESULTADO_APRENDIZAJE"],
        "materiales": [{"fuente": f, "titulo": limpiar(m["nombre"]), "url": m["url"] or PDF + quote(m["nombre"]) + ".pdf"}
                       for f, lista in (("video", "videos"), ("pdf", "pdfs"), ("notas", "git")) for m in doc[lista]],
    })
escribir("temas.json", temas)

fragmentos, vectores = [], array("b")
for linea in (ORIGEN / "src/embeddings/GEMINI_3_FLASH/corpus_embeddings.jsonl").read_text(encoding="utf-8").splitlines():
    f = json.loads(linea)
    meta = f["metadata"]
    fuente = FUENTES[meta["FUENTE"]]
    url = meta.get("LINK_VIDEO") or meta.get("URL") or (PDF + quote(meta["NOMBRE_DOCUMENTO"]) + ".pdf" if fuente == "pdf" else "")
    fragmentos.append({"id": int(f["id"]), "fuente": fuente, "original": f["titulo"], "titulo": limpiar(f["titulo"]), "tema": meta.get("TEMATICA", ""),
                       "dificultad": meta.get("NIVEL_DIFICULTAD", ""), "url": url, "claves": f["palabras_clave"], "texto": f["contenido"]})
    # Un byte por número: cada vector se escala a su máximo y la página lo vuelve a normalizar.
    tope = max(map(abs, f["embeddings"]))
    vectores.extend(round(x / tope * 127) for x in f["embeddings"])
escribir("fragmentos.json", fragmentos)
(SALIDA / "vectores.bin").write_bytes(vectores.tobytes())

codigo = (ORIGEN / "app.py").read_text(encoding="utf-8")
prompt = re.search(r'async def generar_respuesta.*?prompt = f"""\n(.*?)\n"""', codigo, re.S)[1]
(SALIDA / "prompt.txt").write_text(prompt.strip() + "\n", encoding="utf-8")
print(len(fragmentos), "fragmentos,", len(temas), "temas")
