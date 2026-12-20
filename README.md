# FLP Chat, versión web

Página para buscar en el material del curso Fundamentos de Compilación e Interpretación de Lenguajes de Programación (FLP) y recibir recomendaciones de estudio.

**En línea:** https://cardel-trabajos-de-grado.github.io/C24-flp-chat-web/

| | |
|---|---|
| Trabajo de grado | Sistema de recomendación de materiales didácticos para el curso de Fundamentos de Compilación e Interpretación de Lenguajes de Programación |
| Autor | Juan Camilo Henao Gallego |
| Director | Carlos Andrés Delgado Saavedra |
| Universidad y programa | Universidad del Valle, sede Tuluá. Ingeniería de Sistemas |
| Año | 2026 |
| Código original | [Servidor](https://github.com/cardel-trabajos-de-grado/C24-FLP_RAG_GEMINI) e [interfaz](https://github.com/cardel-trabajos-de-grado/C24-FRONT-CHAT-FLP) |

El corpus, sus vectores, la fórmula del recomendador y las instrucciones para el asistente son del trabajo de grado. Esta versión corre en el navegador, sin servidor, cuentas ni claves.

## Qué trae

- **Preguntar.** Busca en 1118 fragmentos de videos, notas, presentaciones y código. También prepara un mensaje con la pregunta, los dos primeros resultados y las instrucciones del autor, para pegarlo en cualquier asistente.
- **Materiales.** Enlaza los videos, las presentaciones y las notas de once temas.
- **Para ti.** Sugiere fragmentos según lo leído, las últimas preguntas y las calificaciones.

El material y la búsqueda también están en el chat de [FLP Assistant](https://flp-assistant-818127856033.us-central1.run.app/), donde una IA redacta la respuesta con las fuentes.

## Diferencias con la aplicación original

- **Búsqueda.** El original calcula el vector de la pregunta con `gemini-embedding-001`. Aquí la búsqueda empieza por palabras (BM25) y usa el promedio de los tres fragmentos que más coinciden como vector de la pregunta, llevado a longitud 1. Con un filtro puede mostrar fragmentos parecidos que no contienen las palabras, y lo avisa.
- **Respuestas.** El original las pide a Gemini. Aquí el estudiante lleva el mensaje al asistente que prefiera.
- **Calificaciones.** El original califica cada respuesta de 1 a 5. Aquí se marca cada fragmento, y las dos opciones valen 5 y 1.
- **Historial.** Se guarda en el navegador y se puede borrar.

## Qué se comprobó

`tests/recomendador-original.json` guarda lo que recomienda el código de Python del autor en ocho casos. Las pruebas comparan esos resultados con los de la página. Los vectores se guardan con 8 bits por número, así que la similitud cambia menos de 0,001 y dos fragmentos casi empatados pueden intercambiar su puesto.

El 19 de diciembre de 2026 abrieron todos los enlaces del material.

## Limitaciones

- La búsqueda necesita que alguna palabra de la pregunta aparezca en el material.
- Los diagramas de algunas notas se ven como texto.
- Los fragmentos de código no enlazan al archivo completo.

## Cómo ejecutarla

```bash
python3 -m http.server -d sitio 8000
```

Las pruebas corren con Node 22: `node --test tests/motor.test.js`. Los archivos de `sitio/datos` se arman con `python3 preparar_datos.py <carpeta del servidor original>`.

## Licencia

El trabajo original no declara licencia.
