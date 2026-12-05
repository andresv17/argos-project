# Diagnostico 021-K (T3059, solo lectura) — ubicacion y Tipi en mascotas de otros Tipis

Fecha 2026-12-04, /keymaker. Sin datos de usuario. Sin cambios de servidor, contrato ni permisos.

## Como llegan `locationLabel` y `petTipis`
- `PetsPage.tsx` pide `GET /pets/{petId}/assignments` para la mascota abierta y cruza los `householdId` con `GET /households` (los Tipis del usuario); el resultado es `petTipis.names` y alimenta `locationLabel` de `PetDashboard` (pin + nombres, o «Sin Tipi asignado»).
- El servidor (`ListPetAssignmentsUseCase`) exige `ASSIGN_PET_TO_HOUSEHOLDS`, que en `rbac.ts` es solo `OWNER`. Cualquier otro rol (ADMIN, CAREGIVER, READER, VET en un Tipi ajeno) recibe 403 y la vista no pinta nada: por eso el indicador «solo se muestra de forma consistente en Mis mascotas».
- El dashboard ya trae `permissions.assignPetToHouseholds` con ese mismo permiso.

## Que rol puede leerla (DD-21-02)
- Hoy solo `OWNER` (titular o co-propietario ACTIVE, rol efectivo OWNER). No existe un permiso de «leer ubicacion» distinto.

## Decision implementada (T3060, T3061)
- La etiqueta y la peticion dependen de `canReadPetLocation(dashboard.permissions)` (`pet-tips.ts`): sin permiso no se hace la peticion ni se renderiza (EDGE-021-021). Antes la peticion se hacia siempre y fallaba en silencio con 403.
- Con permiso, el mismo codigo sirve para «Mis mascotas» y para mascotas propias vistas desde un Tipi (hero con pin).

## ESCALACION a Neo / /architect (no se inventa)
- Para que un lector, cuidador o administrador de un Tipi ajeno vea la ubicacion habria que ampliar el permiso `ASSIGN_PET_TO_HOUSEHOLDS` o anadir un campo/endpoint de lectura al contrato: eso cambia roles y payloads (prohibido por DD-21-02 sin decision de Neo). Sin esa decision, para esos roles el indicador sigue sin mostrarse, por diseno.
- Los Tipis donde el usuario no es miembro no se pueden nombrar (el cruce se hace con sus propios Tipis).
