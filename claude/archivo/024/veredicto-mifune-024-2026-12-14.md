# Acta /mifune — Feature 024 (filtro KISS anti-sobreingeniería)

**Fecha:** 2026-12-14 · **Rol:** `/mifune` (subagente, modelo haiku) · **Worktree:** `/Users/andresvalejo/argos-wt-024`
**Rama real del worktree:** `docs/cierre-023` (e4e2296), no `024-pulido-ux-gestion-admin` (ver H-02).
**Alcance de lectura:** `spec.md`, `plan.md`, `tasks.md`, `data-model.md`, `research.md`, `quickstart.md`, `claude/inbox-feature-024.md` (worktree y carpeta principal), `claude/entorno-y-lecciones.md` (l.55), `terraform/secret_manager.tf`, migraciones de `src/infrastructure/persistence/` (solo nombres de tabla y columnas de tiempo).
**Restricciones respetadas:** no se editó spec.md, plan.md ni tasks.md; no hubo commit ni push; no se tocó `src/`, `tests/` ni contratos; no se escribió `log-mifune.md` ni línea en el bus (el encargo limitó la escritura a esta acta).
**Nota:** todo lo de abajo es propuesta. Ninguna decisión de Neo (D24-01..D24-16) ni alcance se cambia aquí.

---

## Respuesta corta a la pregunta de Neo

Sí hay una forma más simple que cumple el inbox. Las cuatro piezas que más sobran son:

1. **O (HKDF)**: el propio `research.md` (L59) reconoce que el ahorro son centavos al mes. La spec dice «esta spec no implementa nada» pero el tasks sí implementa (T4173–T4176). Propuesta: en 024 solo diseño (T4170, T4171, T4172); la implementación y Terraform, fuera.
2. **M (estadísticas)**: la mayoría de las métricas ya viven con marca de tiempo en tablas existentes. Propuesta: vista agregada de solo lectura sobre esas tablas, sin tabla nueva, sin instrumentación de nueve casos de uso, sin puerto ni purga propia.
3. **N (costo)**: propuesta de quitar el rubro de correos y la clave nueva de catálogo. El cálculo usa topes máximos existentes, no «tokens medios» inventados.
4. **C opción B (ticket)**: propuesta de una cookie firmada que identifica la solicitud, sin tabla `registration_tickets`. Alternativa aún más simple: opción A, con la salvedad de que no cumple el «redirige automáticamente» literal del inbox.

Además, **D24-04 B** (bloqueo de correo por ABUSE) arrastra una tabla nueva, datos personales y una dependencia de HKDF (O). Propuesta: D24-04 A, que el inbox admite porque solo pide «definido» el comportamiento.

Si Neo aceptara todo lo anterior, se eliminan como mínimo las tablas `usage_daily_counters`, `email_blocklist`, `registration_tickets` y `registration_summary_state` (si se acepta la alternativa de D24-12), y se evitan los tres BLOQ que dependen de O.

---

## Hallazgos (numerados por severidad)

### ALTA

**H-01 — La entrada de trabajo no coincide con el paquete.**
- `claude/inbox-feature-024.md` (worktree) tiene 14 ítems: 9 `[GH:#]` (#179, #175, #176, #177, #178, #180, #181, #182, #183) y 5 `[SIN-GH:024-01..05]` (l.329, 348, 367, 389, 408). No contiene #188, #189, #190 ni #191.
- La carpeta principal (`/Users/andresvalejo/Documents/Tecnica/Proyecto Argos/claude/inbox-feature-024.md`) tiene 13 `[GH:#]` incluidos #188–#191 (l.324, 350, 378, 403) y no contiene `SIN-GH`.
- `spec.md` l.6 y l.10–20 declara como base la versión de la carpeta principal y dice que la regeneración «descartó» 024-01..05. Pero la spec sí incluye 024-01..05 (Bloques A, C, H).
- Consecuencia: los Bloques F, E y D (#188, #190, #191) no son trazables a la entrada que se le dio a /mifune. Tampoco se sabe si 024-01..05 están vigentes.
- Recomendación: Morpheus fija cuál inbox es canónico antes de T3906 y lo copia al worktree en un commit propio de Neo. Nada de esto se resuelve en mi acta.

**H-02 — El paquete vive en una rama de cierre, no en la rama de 024.**
- `git branch --show-current` en el worktree devuelve `docs/cierre-023`. El último commit que toca la carpeta es e4e2296 («paquete SDD en DRAFT»).
- `spec.md` l.3 y `quickstart.md` l.6 dicen rama `024-pulido-ux-gestion-admin`. T3900 pide a Neo confirmar esa rama, pero ya existe un worktree sobre `docs/cierre-023`.
- Riesgo: cualquier commit de implementación caería sobre la rama de cierre de 023 (ya con PR #187 mergeado). Recomendación: crear la rama `024-pulido-ux-gestion-admin` desde `docs/cierre-023` antes de T3908, con orden de Neo.

**H-03 — Contradicción de alcance en el Bloque O.**
- `spec.md` l.67 (D24-14): «Esta spec no implementa nada de esto.» l.174 (REQ-SEC24-003): «Esta spec no implementa nada.» SC-024-013 pide solo diseño aprobado.
- `tasks.md` l.226–229 contiene cuatro tareas de implementación: T4173 `[IMPL]` (módulo `deriveSecret`), T4174 `[IMPL]` (migrar consumidores), T4175 `[LINK]` (Terraform, crea `argos-master-key`), T4176 `[TEST]`.
- Propuesta KISS, sin cambiar la decisión de Neo: dejar en 024 solo T4170 (inventario), T4171 (`/trinity`) y T4172 (`[HUM]` decisión). Mover T4173–T4176 a una deuda o feature propia, con su propio gate. Así 024 no crea un secreto nuevo ni toca Terraform.

**H-04 — El Bloque O por sí solo cuesta más que lo que ahorra, y su migración está subestimada.**
- `research.md` l.59: ahorro estimado «centavos de dólar al mes»; «el valor real es operativo».
- `research.md` l.60 (2): `invite-email-enc-key` cifra con AES-GCM por versión de clave. Derivar esa clave obliga a versionar cifrados vivos. T4174 lo resume en una línea («conservando la verificación con la clave vieja»). No hay plan de descifrado y recifrado ni prueba de ventana.
- Con H-03 aplicado, esto deja de bloquear 024. Si Neo mantiene la implementación en 024, T4174 necesita al menos un subtarea propia con descifrado y recifrado de lotes.

**H-05 — D24-04 B (bloqueo de correo por ABUSE) es la pieza de mayor riesgo y depende de O.**
- `spec.md` l.57: «es una persistencia nueva sobre datos de una persona» y «el único punto de 024 que necesitaría una clave HMAC adicional».
- `data-model.md` l.36–39: `email_blocklist` con `email_hmac`, y la clave «sale de la consolidación (O) o, mientras tanto, de `ARGOS_SUPPRESSION_HMAC_SECRET` solo si `/trinity` lo autoriza». O sea, depende de O o de reutilizar un secreto de otro propósito, lo que choca con INV-024-006.
- Propuesta: D24-04 A (no bloquear; la persona puede reregistrarse y pasa por aprobación; el nombre queda reservado 30 días, D23-05). Quita `email_blocklist` (`data-model.md` l.10 y l.36–39), EDGE-024-006 (`spec.md` l.198), parte de T3931 (`tasks.md` l.75) y la dependencia de O. El inbox pide «definido» el comportamiento, y A es una definición.

**H-06 — Estadísticas (M): nueve puntos de instrumentación y una tabla nueva para contar cosas que ya están guardadas con fecha.**
- Hoy el plan crea `usage_daily_counters` (`data-model.md` l.31–34), un puerto `UsageCounterPort` con tres adaptadores (`plan.md` l.24, T4133 `tasks.md` l.202), instrumentación en 9 casos de uso (T4134 l.203), job diario de activos (T4135 l.204), vista y ruta (T4136 l.205) y purga a 24 meses (T4137 l.206).
- Tablas existentes con marca de tiempo, verificadas en las migraciones:
  - `ai_assistant_turns.created_at` (0060): consultas al Asistente IA, dueño y veterinario.
  - `notification_email_dispatch.sent_at` (0075): correos enviados.
  - `share_links.created_at` (0012): enlaces de veterinario y cuidador.
  - `care_log_entries.performed_at` (0039): acciones de cuidado.
  - `pet_finder_contacts.created_at` (0071): contactos dejados por el QR.
  - `login_attempts` (0001) y `scene_attempts` (0024): existen; no verifiqué sus columnas de tiempo ni de resultado.
- Propuesta: vista de solo lectura agregada por día (`GROUP BY`) sobre esas tablas. Sin tabla nueva, sin instrumentación, sin puerto, sin purga propia. La retención pasa a ser la de cada tabla fuente (lo que `/rama` debe dictaminar, T4139).
- Lo que no cubre y debe decidir Neo (D24-06): (a) «escaneos QR» si no se persiste el evento (`pet_finder_contacts` registra contactos dejados, no escaneos); (b) «usuarios activos» diarios: `last_active_at` guarda solo el último valor, así que no se reconstruye un histórico por día. Opciones: una sola tabla de contador para activos (dos métricas) o sacarlos del MVP.
- Esto no es un cambio de alcance: `spec.md` D24-06 sigue siendo de Neo; el inbox pide «totales por métrica y rango», y la vista lo cumple.

### MEDIA

**H-07 — Costo (N): el cálculo introduce supuestos que el inbox no pide.**
- `research.md` l.40 usa «tokens de entrada medios» (constante nueva) y «tope mensual de escenas». El inbox pide «si consume el 100 % de cada tope configurado». El 100 % de tope es el peor caso con los topes existentes, no un promedio. Propuesta: usar el tope máximo por llamada ya en `/admin → Parámetros` y no inventar constante.
- `research.md` l.40 también dice «Asistente del veterinario = `ai.vet.daily_quota` × 30», pero el inbox habla de topes mensuales; confirmar si existe tope mensual del veterinario o basta el diario × 30 como fórmula única.
- El rubro de correos y la clave nueva `email.cost_micro_usd_per_email` (`spec.md` l.60, T4152 `tasks.md` l.215, `data-model.md` tabla l.17, oráculos de conteo) suman una clave de catálogo, actualización de oráculos y un bloqueo (BLOQ D24-07). Propuesta: quitar el rubro de correos y mostrarlo como «sin tarifa» (EDGE-024-013 ya lo cubre). Con eso, N no toca catálogo ni oráculos.
- Quitar las dos tareas de prototipo y ajuste en una sola (T4150 + T4151) reduce la carga del bloque de 7 a 5 tareas. Cosmético, menor.

**H-08 — Ticket «cuenta en revisión» (C, D24-09 B): la tabla no es necesaria para cumplir el criterio.**
- Hoy B exige `registration_tickets` (`data-model.md` l.41–43, migración 0082/0086, consumo al aprobar, purga), `T3952` (`tasks.md` l.89) y la ruta `T3953`.
- Alternativa más simple con las mismas propiedades: cookie `HttpOnly; Secure; SameSite=Strict` con el identificador de la solicitud firmado con HMAC (clave con propósito propio, sin secreto nuevo si se usa la misma clave de HKDF de O o la ruta de firma de la sesión). La validación compara la firma y lee el estado en `users`. Sin tabla, sin consumo, sin purga, sin migración. 404 indistinto sin cookie o con firma inválida (igual que el plan). Sigue siendo [RAMA] y [TRINITY] por la cookie; /trinity debe validarla.
- Alternativa A (`spec.md` l.62): cero código, un botón «Ya me aprobaron: iniciar sesión». Cumple la neutralidad, pero no el «redirige a login» automático que pide el inbox (024-02). Requiere que Neo acepte ese cambio literal.
- Propuesta para Neo: elegir entre A y «B-firmada», no entre A y B como está.
- Inconsistencia menor: `data-model.md` l.44 pone la cookie con `Path=/api/auth/registration-status`, mientras `spec.md` l.62 y `plan.md` l.30 usan `GET /auth/registration-status`. Hay que unificar antes de firmar el contrato.

Nota sobre gates: no propongo recortar los `/oracle` por bloque; CLAUDE.md §7.4 los exige para bloques intermedios.

### BAJA

**H-10 — `registration_summary_state` (F, D24-12 A) es una tabla de una fila.**
- `data-model.md` l.48–49. Podría evitarse con una consulta sobre solicitudes pendientes con `created_at` mayor que el último envío, y la reserva ya existente en `notification_email_dispatch`. Sin migración. No lo tengo verificado a fondo; /keymaker debe confirmarlo.

**H-11 — Conteo y peso de tareas.**
- Bloques M (11 tareas), N (7), O (8). Con H-03 y H-06 aplicados, M baja a unas 5 tareas y O a 3. Las propuestas no cambian el orden de gates.

**H-12 — Registro de trabajo de /mifune.**
- El skill pide escribir `claude/log-mifune.md` por micro-hito (CLAUDE.md §3). El encargo limitó la escritura a esta acta; no se escribió log ni línea en el bus. Si Morpheus quiere la traza de WAL, debe pedirla.

---

## Lo que NO recorto (por ser exigencia de Neo o de gobierno)

- Bloque A (bug P1) y las guardas de INV-024-001.
- Bloque B: paginación de 20 por cursor (ya existe, solo falta auditoría), «Revocar sesiones» y la baja con hogares compartidos (REQ-USR24-009).
- Bloque D: contraseña local para solo-Google y desvinculación con el guarda de último método (INV-024-005).
- Bloques E, F (cooldown y 6 claves), G, H, I, J, K, L, N como función pura.
- Gates: un `test:gate` en T4205, checklist de T4201–T4204 (CLAUDE.md §7.5).

## Veredicto resumido

- Corregir antes de avanzar: H-01 (inbox canónico) y H-02 (rama).
- Recortar ya, sin tocar decisiones de Neo: H-03 (O solo diseño en 024) y H-07 (sin rubro de correos ni clave nueva).
- Llevar a Neo como propuesta: H-05 (D24-04 A), H-06 (M sobre tablas existentes, con los dos huecos), H-08 (C: A o B firmada).
- Ninguna propuesta afecta el cumplimiento de INV-024-*, EDGE-024-* ni los gates de CLAUDE.md §7.

Sin firma de Neo. Nada `APPROVED` ni `LOCKED`.
