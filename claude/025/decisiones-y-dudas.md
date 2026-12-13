# Feature 025 — Portal Fundaciones: modelo v3 y dudas abiertas
Estado: SOLO CONSULTA. Carpeta aislada. Nada implementado en specs, contratos ni src. Se integra a claude/ tras la 024.

## Modelo v3 (decidido por Neo, ronda 6)
### Estructura
- Tablas de fundación separadas de Tipi web. Web no las lee.
- Perfil de fundación: una fila por fundación, creada solo por `/admin`. Sin login.
- Usuarios de fundación: usuario y contraseña, sin correo, sin identidad atada a una persona. Una persona en dos fundaciones tiene dos usuarios.
- Superusuario: al menos uno siempre activo. No puede darse de baja a sí mismo. Puede ceder su cuenta a otra persona (fuera del control de Tipi: ver riesgos).
- Sesión propia para `/fundaciones`, cookie separada de la de web.
- Sin tag en web. Sin escenas ni IA en fundaciones.
- Registro central de microchips: un chip aparece una sola vez y apunta a la fila que lo tiene.

### Ciclo de vida de la mascota
- Alta en fundación: mascota con microchip en tabla de fundación, registrada en el registro central.
- Adopción: el microchip se limpia en la fundación y se libera en el registro central.
- Reclamo: si el adoptante está en Tipi, se copia TODO el historial a su cuenta web. La fundación conserva un resumen de solo lectura.
- Sin Tipi: no se envía nada. El historial queda en la fundación. Puede compartirse por enlace temporal, como el enlace de veterinario (011/T1535).

### Baja de fundación
- Oculta de inmediato (catálogo, enlaces, usuarios sin acceso).
- Retención de 15 días solo para restaurar (solo SUPER_ADMIN).
- A los 15 días, borrado completo de todo lo de la fundación.
- Las copias que ya están en cuentas de adoptantes NO se borran: son de la persona adoptante.

## Dudas nuevas (ordenadas por riesgo)
1. **Chip "de nadie" durante el reclamo (crítico).** Si el microchip se libera al adoptar y el adoptante todavía no reclama, cualquiera puede registrarlo primero y apropiarse del animal. Propuesta: estado "reservado para reclamo" en el registro central, que solo puede canjear el código del reclamo, con vigencia.
2. **"Borrar todo" frente a copias de seguridad.** Los respaldos (y la recuperación a un punto en el tiempo) guardan datos borrados durante días. Para que "se borra todo" sea verdad, la retención de respaldos debe ser ≤ 15 días, o hay que purgar los respaldos. Lo verifica `/link` y `/rama`.
3. **Archivos de fotos.** El borrado debe llegar también al almacenamiento (buckets). Las copias a adoptantes deben ser copias de bytes, no referencias a archivos de la fundación. Si no, al borrar la fundación se rompen fotos ya entregadas.
4. **Copia con varios pasos.** La copia en web cruza tablas y almacenamiento, y no es una sola transacción de base de datos. Si falla a medias, el adoptante tendría historial incompleto. Propuesta: estado de copia con reintentos e idempotencia, y la fundación pasa a "adoptada" solo cuando la copia termina.
5. **Qué ve la fundación del resumen.** ¿Sabe si el adoptante reclamó? Propuesta: sabe solo "reclamada sí/no", sin identidad del adoptante.
6. **Vigencia del código de reclamo.** Como el adoptante sin Tipi "pierde" el historial, ¿el código caduca? Si no caduca, el chip queda reservado indefinidamente. Propuesta: caduca, y la fundación puede emitir uno nuevo.
7. **Evidencia de verificación.** La fundación tiene documentos de verificación. Si la baja borra todo, ¿debe conservarse algo por obligación legal o para defensa ante disputas? Lo decide un abogado, no el equipo técnico.
8. **Auditoría con nombres.** Los registros de auditoría mencionan a los usuarios de fundación. Propuesta: se borran con la fundación a los 15 días; los registros que deban conservarse se anonimizan.
9. **Quién puede dar de baja.** Propuesta: solo el superusuario. Ante mala fe de un superusuario, la restauración la hace SUPER_ADMIN dentro de los 15 días.
10. **Cesión de cuenta.** Tipi no puede impedir que alguien comparta una contraseña. Mitigación: que el superusuario cree una cuenta nueva para la otra persona y desactive la suya (eso sí lo controla Tipi). Y que los términos lo prohíban. El enlace de adoptante, al ser de solo lectura, no da acceso a nada más.
11. **Términos y condiciones (recomendado).** Deben cubrir: responsabilidad de la fundación por sus usuarios, prohibición de compartir cuentas, plazo de 15 días, copia al adoptante, resumen de solo lectura, y que Tipi no es intermediario. Lo revisa un abogado. Probablemente aplica Ley 1581 de 2012 (datos personales, Colombia).

## Pendientes de siempre
Matriz de roles; recuperación de contraseña sin correo (la restablece el superusuario); plazos de vigencia y pausas por estado; prototipos `/sati`; límite de intentos en `/fundaciones`.

## Ronda 7 (respuestas de Neo)
- Chip: Neo entiende que quien registre durante la liberación entra en disputa. Respuesta técnica: sí entra en disputa (CHIP_DISPUTE, 012), pero la disputa corrige después un daño que ya ocurrió: el animal ya está con el adoptante, el registro apunta a un tercero y la adopción puede fallar. Por eso se propone reserva, no solo disputa.
- Fotos: solo se trasladan si el adoptante tiene cuenta en Tipi; si no, se borran al pasar a ADOPTADO.
- **Inconsistencia nueva (crítica):** la copia al adoptante ocurre al reclamar, pero las fotos se borran al pasar a ADOPTADO. Como el adoptante no se conoce hasta que reclama, la copia de fotos no puede hacerse en ese momento. Quedan dos opciones:
  (a) Las fotos se conservan hasta el reclamo o la caducidad del código; si no hay reclamo, se borran al caducar.
  (b) Las fotos se borran al ADOPTADO y la copia posterior al reclamo llega sin fotos, aunque con historial completo.
  Además, el historial de texto tampoco debería copiarse si el adoptante no tiene cuenta al momento de la adopción, porque sin Tipi "no se envía nada". Hay que definir cuándo ocurre la copia.
- Puntos 4, 5, 6, 7, 8 y 9: pendientes, por definir. El 6 (vigencia del código) condiciona el 1: cuánto dura la reserva del chip.
- Puntos 10 y 11: por revisar y cerrar en términos.

## Ronda 8 — Estado de dudas
- Todas las dudas abiertas quedan **POR DEFINIR** (incluidas: reserva de chip durante el reclamo, fotos a/b, vigencia del código, auditoría del superusuario, términos).
- Lo ya decidido (modelo v3, retención de 15 días, copia al adoptante solo con cuenta Tipi, registro central de chips) no cambia.
