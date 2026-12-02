# Inbox de Requerimientos — Feature 012 (Multidueño, Microchip y Cuidador)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 5 | **Generado:** 2026-11-27T00:54:49.983Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#22] | P1 | - | Todo | [012] Co-propiedad (Multidueño) independiente del hogar |
| [GH:#23] | P1 | - | Todo | [012] Flujo de resolución para microchip ya registrado (duplicado) |
| [GH:#26] | P1 | - | Todo | [012] Escalón 1: Modo Cuidador, medicinas, comidas pendientes y rutinas diarias |
| [GH:#32] | P2 | - | Todo | [012] Placa / Ficha QR de emergencia |
| [GH:#81] | P2 | - | Todo | [012] Compartir un subconjunto seleccionable de mascotas de un hogar con el veterinario |

---

## Detalle de Requerimientos

### [GH:#22] [012] Co-propiedad (Multidueño) independiente del hogar
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/22

### Objetivo
Permitir que una mascota tenga más de un dueño (el creador invita a una segunda persona como dueño del animal) **sin obligar** a que compartan un mismo hogar. Al tener varios dueños hay que decidir la mejor forma de gestionar la propiedad a futuro. Si hay desacuerdos no se debe permitir que uno elimine al otro, tal vez algún tipo de aprobación conjunta. Y limitar la cantidad de dueños para que no se de un caso de requerir hasta 10 aprobaciones. Tal vez 2 dueños o máximo 3?

### Caso de uso
Parejas o familiares con mascotas en común que manejan cuentas/hogares separados.

---

### [GH:#23] [012] Flujo de resolución para microchip ya registrado (duplicado)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** area:dominio, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/23

### Objetivo
Diseñar qué ocurre cuando alguien intenta registrar una mascota con un microchip ya existente.

### Escenarios a cubrir
1. Error de tipeo del usuario.
2. Otro dueño legítimo intenta registrarla sin saber que ya existe -> permitir solicitar co-propiedad / vinculación.
3. Persona que encontró el ID o intenta apropiarse de una mascota ajena -> protección y disputa.

---

### [GH:#26] [012] Escalón 1: Modo Cuidador, medicinas, comidas pendientes y rutinas diarias
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** area:dominio, area:negocio, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/26

### Objetivo (Escalón 1 — Colaboración sin pagos)
Soportar el cuidado temporal de mascotas con familiares o cuidadores:
- Definición exacta de rutinas (medicinas, dosis, comidas pendientes).
- Permisos granulares del cuidador (solo lectura vs. registro básico de paseos/comidas/tomas).

---

### [GH:#32] [012] Placa / Ficha QR de emergencia
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/32

### Objetivo
Generar un código QR que el dueño pueda imprimir (placa/collar) o guardar en el celular.

### Comportamiento
Al escanearlo, muestra **solo datos públicos básicos de emergencia**: nombre de la mascota, alergias críticas y teléfono de contacto (Agregar campo de teléfono al dueño).

---

### [GH:#81] [012] Compartir un subconjunto seleccionable de mascotas de un hogar con el veterinario
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/81

## Contexto
Actualmente (Feature 005 y Feature 011, decisión `D11-06 = A`) los enlaces compartidos con el veterinario admiten únicamente dos alcances:
- `PET`: una sola mascota.
- `HOUSEHOLD`: todas las mascotas elegibles del hogar (alcance dinámico).

Si un hogar tiene varias mascotas y el cuidador desea compartir solo un subconjunto (por ejemplo, 2 de 4 mascotas en una sola consulta veterinaria), hoy no es posible crear un enlace único para esas mascotas.

## Objetivo
Permitir escoger exactamente qué mascotas del hogar se quieren compartir (una, un subconjunto específico o todas las elegibles) **en ambos puntos de entrada**, con comportamiento idéntico:
1. **Desde Mascotas → [NOMBRE-HOGAR] (ej. Apartamento) → Compartir:** al intentar compartir estando en el contexto de un hogar, ofrecer el selector para elegir qué mascotas de ese hogar se incluyen en el enlace.
2. **Desde Hogares → [NOMBRE-HOGAR] → Compartir:** ofrecer exactamente el mismo selector para elegir qué mascotas del hogar se incluyen en el enlace.

*(Desde **Mascotas → Mis mascotas → [ficha] → Compartir** se mantiene compartir directamente la mascota abierta).*

## Alcance técnico estimado
- **Contrato y datos (enmienda a Feature 005):** soporte de subconjunto de `petIds` en `share_links` (tabla `share_link_pets` o equivalente) con migraciones SQLite + PostgreSQL, manteniendo compatibilidad con enlaces existentes (`PET` y `HOUSEHOLD` completo).
- **Seguridad y permisos:** revalidar en cada acceso que cada mascota del subconjunto siga asignada al hogar y cumpla la autoridad del creador (`REQ-VET-011`), sin exponer IDs ni datos de mascotas excluidas.
- **Interfaz:** componente único y accesible de selección de mascotas («Todas» o checkboxes por mascota elegible) reutilizado tanto en **Mascotas → [NOMBRE-HOGAR] → Compartir** como en **Hogares → [NOMBRE-HOGAR] → Compartir**, con reflejo coherente en Vista previa y enlace público `/shared/{token}`.

---
