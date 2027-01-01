# Prueba de Finanzas sin registro

## Objetivo

Quien no tiene cuenta puede completar el área de Finanzas, ver su resumen con recursos y recibir después la invitación a registrarse para las otras siete.

## Requisitos

1. La bienvenida ofrece «Probar Finanzas sin registrarme», o «Continuar mi prueba de Finanzas» si ya hay respuestas. Sustituye, solo para Finanzas, los requisitos 1 y 2 de `2026-11-29-welcome-gate.md`.
2. El recorrido es el de la v1: percepción, 12 preguntas core y resultado. Usa el catálogo empaquetado, porque el de la API exige sesión.
3. Respuestas y percepción se guardan solo en `localStorage` (`wol-finance-trial`). No se envían al servidor. La pantalla lo indica, avisa si el navegador no permite guardar y permite borrarlas.
4. El resumen incluye las rutas de Finanzas con herramientas y libros enlazados. Sin una ruta sugerida se abre «Planificar mi futuro y crecer», para que siempre haya recursos.
5. La invitación aparece al completar el resultado, nombra las otras siete áreas y enlaza con el acceso de Google.
6. Tras iniciar sesión, si la cuenta no tiene respuestas de Finanzas, se ofrece añadir las del dispositivo o descartarlas. Nada se sube sin pedirlo, y la copia local se borra cuando la cuenta confirma el guardado.
7. Una cuenta rechazada (`?login=denied`) ve el aviso y puede seguir con la prueba.

## Dependencias

- **Registro:** `wol-api` solo admite emails de `allowed_emails`. Abrirlo es una decisión de la propietaria y un cambio en ese repositorio.
- **Textos legales:** privacidad y cookies deben describir este almacenamiento (`2026-12-27-textos-legales.md`). Falta el consentimiento explícito antes de guardar respuestas en la cuenta, que también afecta al requisito 6.
