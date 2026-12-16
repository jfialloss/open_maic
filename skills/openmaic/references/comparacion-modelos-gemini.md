# Prueba comparativa: gemini-3-flash-preview vs gemini-3.8-flash

Objetivo: decidir con evidencia si cambiar el modelo que genera los cursos.

| | Actual | Candidato |
|---|---|---|
| Modelo | `gemini-3-flash-preview` | `gemini-3.8-flash` |
| Estado (2026-12-15) | Preview, sin fecha de retiro | Estable |
| Precio por 1M tokens (entrada/salida) | $0,50 / $3,00 | $0,75 / $3,75 hasta el 31-12-2026; desde el 01-01-2027, $1,50 / $7,50 |
| Costo estimado por curso | ~$0,24 | ~$0,31 hoy; ~$0,62 desde enero de 2027 |

El costo por curso sale del consumo real de mayo a diciembre de 2026: 43,8 M tokens de entrada y 28,3 M de salida en unos 445 cursos.

## Cómo correrla (en local, con la app real)

La prueba usa el mismo flujo, prompts y temario que producción. Lo único que cambia es la variable `GENERATION_MODEL`.

1. En `.env.local`, pon una `GOOGLE_API_KEY` válida. La que hay hoy ya no es válida.
2. Ronda A (modelo actual):
   ```
   GENERATION_MODEL=google:gemini-3-flash-preview
   pnpm dev
   ```
   Entra en http://localhost:3000 con tu cuenta de administrador y genera los 4 cursos de la tabla de abajo.
3. Ronda B (candidato): detén el servidor, cambia a `GENERATION_MODEL=google:gemini-3.8-flash`, vuelve a ejecutar `pnpm dev` y genera los mismos 4 cursos con exactamente el mismo texto.
4. Costo y tiempo por curso (lee `usage_logs`; reemplaza la fecha por la del día de la prueba):
   ```
   node scripts/compare-model-usage.mjs 2026-12-16T00:00:00Z
   ```

## Cursos de prueba

Usa el texto exacto en las dos rondas.

| # | Materia / nivel | Pedido | Modo |
|---|---|---|---|
| 1 | Matemática, 8.º EGB | "Ecuaciones lineales con una incógnita" | Normal |
| 2 | Ciencias Naturales, 7.º EGB | "La célula animal y vegetal" | Interactivo |
| 3 | Estudios Sociales, 10.º EGB | "La Revolución Liberal en el Ecuador" | Normal |
| 4 | Inglés, A2 | "Present simple vs present continuous" | Interacción profunda |

## Rúbrica (1 a 5 por curso, mejor si la llena un docente)

| Criterio | Qué mirar |
|---|---|
| Alineación curricular | ¿Cubre las destrezas (DCD) y objetivos del tema? |
| Exactitud | ¿Hay errores conceptuales o datos inventados? |
| Claridad del guion | ¿El profesor explica de forma clara, cercana y al nivel del grado? |
| Estructura | ¿Las escenas siguen un orden lógico? ¿La duración es adecuada? |
| Evaluación | ¿Las preguntas son justas, variadas y miden lo enseñado? |
| Interactividad | En los modos interactivo y profundo: ¿las actividades funcionan y aportan? |
| Idioma | ¿Usa español latinoamericano sin mezclas, o inglés al nivel CEFR correcto? |
| Robustez | ¿Hubo escenas fallidas, reintentos o errores de formato? |

**Decisión sugerida:** cambiar a 3.8 Flash si gana o empata en calidad y no aparecen fallas nuevas. El costo extra está estimado en menos de $40 al mes al ritmo actual.

## Resultado en producción (2026-12-16)

Se probó `gemini-3.8-flash` en producción con dos cursos de Interacción profunda y **se volvió a `gemini-3-flash-preview`**:

| Paso | 3-flash-preview | 3.8 Flash (`high`) | 3.8 Flash (`medium`) |
|---|---|---|---|
| Estructura del curso | ~18 s | 47,5 s | 53,3 s |
| Escena de diapositivas | ~15 s | 82,8 s | 137,2 s |
| Escena interactiva | ~32 s | — | 67-93 s |
| Tokens de salida por escena | ~3.900 | 13.000-27.000 | 13.000-24.000 |

Con nuestros prompts, 3.8 Flash genera de 3 a 6 veces más tokens por escena, y bajar el razonamiento a `medium` no lo corrigió. Eso lo hace más lento y unas 2-3 veces más caro.

## Volver a probar otro modelo

El modelo se cambia sin recompilar con `GENERATION_MODEL` en Cloud Run. `GOOGLE_MODELS` debe coincidir con él para que la UI lo muestre:

```
gcloud run services update open-maic --region us-central1 --project sh-newman --update-env-vars GENERATION_MODEL=google:gemini-3-flash-preview,GOOGLE_MODELS=gemini-3-flash-preview
```
