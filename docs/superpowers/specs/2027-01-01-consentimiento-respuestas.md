# Consentimiento antes de guardar respuestas en la cuenta

Requiere la ruta `/api/v1/consent` de `wol-api`. **Orden de despliegue:** primero la migración 0007 y el Worker de `wol-api`, después
esta web. Si la web llega antes, no puede comprobar el permiso y no guarda nada.

## Objetivo

Las respuestas pueden revelar datos de salud. No se guarda ninguna en la cuenta hasta que la persona lo acepta de forma explícita
(RGPD, art. 9.2.a), puede demostrarse que lo aceptó (art. 7.1) y retirarlo es tan fácil como darlo (art. 7.3).

## Requisitos

1. Con sesión y catálogo de la API, si no hay permiso vigente para la versión actual del texto se muestra una pantalla que explica qué
   se guarda, para qué, dónde y cómo se retira, con dos opciones: "Acepto que se guarden mis respuestas" y "Continuar sin guardar".
2. Hasta aceptar no se lee ni se escribe ninguna evaluación. El servidor también lo exige: sin permiso rechaza crear y modificar.
3. Al aceptar, el servidor registra persona, versión del texto y fecha. Si cambia el texto se cambia `CONSENT_VERSION` y se pregunta de nuevo.
4. "Continuar sin guardar" permite usar el cuestionario completo en memoria, con exportar e importar. No se registra; se vuelve a
   preguntar en la siguiente visita, y un botón permite cambiar de idea. Si acepta entonces, lo ya respondido se guarda como evaluación
   nueva y no lo sustituye ninguna evaluación anterior.
5. Quien ya tenía respuestas guardadas ve la misma pantalla, que le avisa de ello y le ofrece además borrarlas.
6. "Retirar permiso y borrar respuestas", en el menú de la cuenta, pide confirmación, borra todas las evaluaciones de la persona y
   cierra el permiso. El registro del permiso cerrado se conserva para poder demostrarlo.
7. Si no se puede comprobar o registrar el permiso, se avisa, no se guarda nada y se puede reintentar o continuar sin guardar.
8. Si en la misma pestaña entra otra cuenta, lo respondido por la anterior se descarta.
9. La prueba de Finanzas del dispositivo solo se ofrece para la cuenta después de aceptar, y solo se sube si la persona pulsa
   "Añadir a mi cuenta".
10. La pantalla indica el plazo decidido el 2/1/2027: hasta 2 años sin actividad, o antes si se retira el permiso. El borrado
    automático por inactividad es un cambio aparte en `wol-api`, todavía sin hacer.
11. Para aceptar hay que marcar "Tengo 18 años o más", que no viene marcada. Al formar parte del texto, queda registrada con la
    versión aceptada. Continuar sin guardar no la exige.

## Criterios de aceptación

- Tests del cliente y de la aplicación completa para los requisitos 1, 2, 4 a 9 y 11.
- `npm test` y `npm run build` pasan.
