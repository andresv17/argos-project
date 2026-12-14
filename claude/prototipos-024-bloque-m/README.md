# Prototipo T4130 [DESIGN] — Estadísticas de uso en /admin (Bloque M, GH #181)

Estado: PROTOTIPO pendiente de aprobación de Neo (Nivel 2). Sati no aprueba ni marca [x].
Trazabilidad: REQ-EST24-001/003/004, INV-024-003, NFR-024-004; contrato `admin-usage-stats-0.1.0` (APPROVED, solo lectura); T4136 parte web.

## Qué muestra (`index.html`, abrir a 320 / 1024 / 1280 px)
- Selector de rango: Desde/Hasta (date) + atajos 7/30/90/366 días, texto de zona America/Bogota y límite 366 días.
- Totales por métrica en 6 grupos: Actividad (LOGINS, activos día y mes), Altas (PETS_CREATED, HOUSEHOLDS_CREATED), Vínculos (VET, CARE, QR), Uso (CARE_ACTIONS, SCENES_GENERATED), Asistente (dueño y veterinario), Correos por familia (transaccional, notificación, lista).
- Detalle por día o por mes de una métrica a elección (tabla con valor en texto y barra decorativa `aria-hidden`).
- Estados: con datos, sin datos (días en 0), cargando, 403 (rol SUPPORT), 429 (límite), y error de rango (422 simulado en cliente: Desde > Hasta, vacío o > 366 días). Los botones «Estado (solo prototipo)» no existen en producción. Atajos: `#vacio`, `#error`.
- Sin datos personales ni por persona; sin dinero (no hay micro-USD). Datos ilustrativos deterministas.

## Accesibilidad
WCAG AA: contraste >= 4.5:1, objetivos >= 44 px, foco visible doble anillo, etiquetas `label` enlazadas, errores en `role=alert` con `aria-invalid`, tabla con `caption` y `th scope`, región de tabla desplazable con foco, `prefers-reduced-motion`, información nunca solo por color ni por barra, salto al contenido, reflujo a 320 px sin scroll horizontal de página.

## Puntos de decisión para Neo
a. Ubicación: nueva entrada «Estadísticas» en la barra de /admin (propuesta) frente a una pestaña dentro de «Costos». Recomendado: entrada propia.
b. Rango por defecto: últimos 30 días (propuesto) frente a mes en curso.
c. Mensual: el contrato devuelve solo conteos diarios; «por mes» se agrupa en el cliente (suma) y los activos del mes usan el máximo del rango, como dice el contrato. Aceptar o pedir granularidad MONTH en el contrato (requeriría enmienda).
d. Usuarios activos en el total: «diario» se muestra como suma de días (no son personas únicas) y «mensual» como máximo del rango; el texto lo aclara. Alternativa: ocultar la suma diaria y mostrar solo promedio diario.
e. Vínculos por QR (LINKS_QR) se muestra aunque los escaneos de QR quedaron fuera del MVP (backlog): son vínculos creados, no escaneos. Confirmar.
f. Detalle: tabla con barra (propuesto, accesible) frente a gráfico de líneas (requiere alternativa tabular y más trabajo de WCAG). Recomendado tabla.
g. Detalle diario limitado a los últimos 31 días mostrados con aviso; el resto vía agrupar por mes. Alternativa: paginar o exportar CSV (fuera de alcance de #181).
h. Texto del 403 para SUPPORT: ¿ocultar por completo la entrada de menú a SUPPORT (propuesto) y mostrar este mensaje solo si llega por URL?
i. Sin exportación ni comparación con periodo anterior en el MVP. Confirmar que quedan en backlog.
