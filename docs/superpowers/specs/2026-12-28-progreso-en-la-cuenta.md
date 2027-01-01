# Progreso guardado en la cuenta (API de evaluaciones)

## Objetivo

Que el progreso de cada persona se guarde en su cuenta (`/api/v1/evaluations`) mientras responde, y que pueda ver su historial y
retomar una evaluación, en lugar de depender de exportar e importar un archivo.

## Requisitos

1. **Retomar:** al iniciar sesión (y con el catálogo de la API cargado) se restaura la evaluación en curso más reciente.
2. **Guardado automático:** no se crea ninguna evaluación hasta que hay un cambio real; después se guardan solo las diferencias
   (percepciones por área y respuestas por pregunta, `null` para borrar), agrupadas con un breve retraso y en serie.
3. **Estado visible:** "Guardando…", "Progreso guardado" o un error con "Reintentar". Un fallo de guardado no pierde datos locales.
4. **Versión del catálogo:** una evaluación de otra versión del catálogo se restaura en local (solo las respuestas que siguen
   siendo válidas) y se guarda como evaluación nueva; la antigua no se modifica.
5. **Nueva evaluación** sustituye a "Reiniciar": guarda lo pendiente, vacía la pantalla y deja la anterior en el historial.
6. **Historial** ("Mis evaluaciones"): fecha, estado (en curso / finalizada), respuestas y botón para continuar o ver resultados.
7. **Finalizar:** con las ocho áreas con resultado se puede finalizar (con confirmación). Una evaluación finalizada se abre en
   solo lectura y no se guardan cambios.
8. **Sin guardado** con la copia local del catálogo (la API falló) o con el acceso de desarrollo `?dev-auth=1`: se avisa y se
   mantiene el comportamiento anterior (progreso en memoria y exportar/importar).
9. **Copia de seguridad:** exportar e importar progreso se mantienen en la cabecera.

## Criterios de aceptación

- `diffProgress`, `restoreProgress` y el cliente de la API cubiertos por tests.
- El hook `useProgressSync` cubierto con una API en memoria: sin crear vacías, diferencias, agrupado, retomar, otra versión,
  errores y reintento, nueva evaluación, solo lectura, finalizar y sin sesión.
- La aplicación completa (happy-dom): retoma, historial, copia local y solo lectura.
- `npm test` y `npm run build` pasan.
