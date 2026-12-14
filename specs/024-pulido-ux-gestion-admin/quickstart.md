# Quickstart — Feature 024

Puertos aislados: `E2E_API_PORT`, `E2E_WEB_PORT` (la API local usa `127.0.0.1:3100` y Vite `127.0.0.1:5173`; el puerto `3000` suele estar ocupado por Grafana); nunca `pkill` ni `killall`. IA y correo en modo `fake`/nulo (`EMAIL_DRIVER` nulo, `ARGOS_SCENE_DRIVER=fake`). Cada tarea: **prueba local primero**, luego `npx tsc --noEmit`, `npx vitest run <spec>` (solo los `.spec.ts` tocados; workers limitados a 2 fuera de CI), `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 024` (disponible desde T3901). `npm run test:gate` solo en T4205 y nunca antes de las pruebas manuales `[HUM]` de Neo.

## Preparar el entorno de pruebas locales
1. Worktree: `/Users/andresvalejo/argos-wt-024` (rama `024-pulido-ux-gestion-admin`). No tocar la carpeta principal.
2. Datos: base SQLite local vacía; crear con el flujo normal 25 usuarios de prueba (para paginación), un `SUPER_ADMIN`, una cuenta local, una cuenta solo-Google (Google simulado o `fake` de OAuth) y un hogar compartido con co-propietario.
3. Correo: modo nulo o `fake`; leer los correos renderizados del registro del adaptador, no del buzón.

## Lista de verificación breve (T4200)
| Paso | Issue | Qué probar |
|---|---|---|
| 1 | #192 | «Eliminar mi cuenta»: botón deshabilitado sin respaldo; habilitado con respaldo + contraseña + frase; aviso al vencer los 10 min; principal único con hogar compartido → 409; co-propietario no principal elimina su cuenta. |
| 2 | #179 | 25 usuarios: 20 en la página 1, 5 en la 2, una consulta por cambio; «Revocar sesiones»; reiniciar cuota y ver el historial; dar de baja con motivo; «Última vez activo» solo en `/admin`. |
| 3 | #193, #194 | Solicitud en revisión → aprobar en `/admin` → recargar: lleva a `/login` (ticket opaco); con `email.verification_required` activa, correo de verificación y aprobación bloqueada sin verificar. |
| 4 | #180 | Cuenta solo-Google: «Olvidé mi contraseña» entrega enlace; «Crear contraseña» con re-autenticación; «Desvincular Google» solo con contraseña; dos avisos. |
| 5 | #190 | Inicio con Google: sin «ARGOS» en título ni texto; sesión conservada. |
| 6 | #188 | Editar las 6 claves de correo; «Verificar correo» cuenta atrás hasta cero; resumen de solicitudes al vencer el intervalo. |
| 7 | #175, #176 | Textos exactos de las 5 secciones; sin «Cualquier dominio sirve.»; sin «micro-USD». |
| 8 | #191, #195 | Sin cuadros crema a 320/1024/1280; calendario completo. |
| 9 | #177 | «Acerca de» sin imagen: sin «?» en `/admin` y sin cuadro en web. |
| 10 | #178 | Logo enlazado en páginas públicas; notificación → título visible bajo el header (web y `/admin`). |
| 11 | #189 | «Volver a Novedades» y «Próximamente». |
| 12 | #183 | Prototipo del carné validado por Neo y PNG con el diseño nuevo (ADN Superdesign, paleta Tipi). |
| 13 | #181, #182 | Panel de estadísticas con rango; costo mensual que cambia al editar un tope sin guardar. |
| 14 | DEUDA-024 | Hash creado con la clave vieja sigue validando y encontrándose (`IN (h_nueva, h_prev)`) tras la derivación; producción sin maestra no arranca. |
