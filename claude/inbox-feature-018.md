# Inbox de Requerimientos — Feature 018 (Seguridad 2.0)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 2 | **Generado:** 2026-12-02T12:10:21.945Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#98] | P0 | - | Todo | [018] Consolidación de Infraestructura, Terraform y Deploy para Producción (012–017) |
| [GH:#30] | P1 | - | Todo | [018] Auditoría y endurecimiento Seguridad 2.0 |

---

## Detalle de Requerimientos

### [GH:#98] [018] Consolidación de Infraestructura, Terraform y Deploy para Producción (012–017)
- **Prioridad:** P0 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:security
- **URL:** https://github.com/andresv17/argos-project/issues/98

## Contexto y problema
Durante la Feature 012 (y previsiblemente en las features 013–017), varios requisitos de infraestructura, secretos y variables de Cloud Run quedaron diferidos en archivos de deuda en `claude/` porque la rama funcional no podía tocar `terraform/` ni `.github/workflows/deploy-argos.yml` mientras existían cambios locales previos de `X-Origin-Verify` (Cloudflare).

Para evitar depender de memoria o pasos manuales en GCP antes del lanzamiento público/beta, este issue consolida **todo el trabajo de Terraform, Secret Manager, Cloud Logging y `deploy-argos.yml`** en un único entregable auditable y 100 % automatizado vía GitHub Actions.

## Alcance consolidado (Feature 012 + pre-lanzamiento)
1. **Ficha QR de emergencia (`DEUDA-012-TERRAFORM-LOGS-QR` + `release-qr-012-checklist.md`):**
   - Declarar secreto `PHONE_HMAC_KEY` en `terraform/secret_manager.tf` y permisos IAM en `terraform/iam.tf` + inyección por `--set-secrets` en `deploy-argos.yml` (siguiendo el patrón de `TF_VAR_*` de `terraform/README.md`).
   - Exclusión de rutas `/e/` y `/api/emergency/` en `terraform/logging.tf` para garantizar cero fuga de tokens QR en logs de plataforma.
2. **Enlace veterinario de subconjunto `PETS` (`ENM-005-E`):**
   - Activar `ARGOS_SHARE_PETS_CREATE_ENABLED=true` en `deploy-argos.yml` (tras confirmar migración `0038_share_link_pets.sql` en producción).
   - Configurar exclusión/filtro de query `petIds` en logs de Cloud Run según anexo §8.6.
3. **Borde Cloudflare (`X-Origin-Verify` / `ARGOS_ORIGIN_VERIFY_SECRET`):**
   - Consolidar e integrar limpiamente los cambios pendientes de `terraform/iam.tf`, `terraform/secret_manager.tf`, `deploy-argos.yml` y `origin-verify.ts`.
4. **Higiene y otros requisitos de producción acumulados (012–017):**
   - Verificar `ARGOS_PUBLIC_BASE_URL=https://tipi.pet` y `ARGOS_TRUST_PROXY_HOPS` en producción.
   - Incorporar cualquier secreto, variable de entorno o ajuste de Terraform que surja en las features `013`–`017` (p. ej. claves de LLM/pgvector, antimalware ClamAV si se habilitan disputas en prod, etc.).
   - Reubicar constantes de `feature-012-limits.ts` a `app-config.ts` si no se cerró antes.

## Criterios de aceptación
- [ ] `terraform plan` limpio y aprobado por Neo; cero secretos en texto plano en Git.
- [ ] `deploy-argos.yml` inyecta todas las variables y secretos necesarios sin pasos manuales en la consola de GCP.
- [ ] Exclusiones de logs verificadas en Cloud Logging (`/e/`, `/api/emergency/`, `petIds`).
- [ ] Smoke test real en producción/staging validando QR de emergencia, subconjunto `PETS`, Modo Cuidador y protección de borde antes de abrir la beta.

---

### [GH:#30] [018] Auditoría y endurecimiento Seguridad 2.0
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** area:security
- **URL:** https://github.com/andresv17/argos-project/issues/30

### Objetivo
Validación de seguridad profunda tras la llegada de SSO, portal `/admin`, co-propiedad y pulido post-pruebas `012`–`017` (revisión de RBAC, superficies públicas, tokens y privacidad, DDoS, OWASP Top 10, OWASP ASVS, OWASP WSTG, CWE/SANS Top 25, NIST SP 800-115).

> **Alcance respecto a Feature 020:** Esta auditoría cubre el sistema hasta Feature 017 sin depender de la Feature 020 (IA clínica, rol Veterinario y sugerencias con IA). Cuando se implemente la Feature 020, su superficie nueva se analizará y auditará aparte en su propio ciclo.

### Alcance

#### 1. Control de acceso (RBAC)
Verificar que cada rol solo pueda ejecutar las acciones y ver los datos que le corresponden.
- [ ] Matriz de roles y permisos documentada y validada contra la implementación (incluyendo reglas de co-propiedad)
- [ ] Blindaje de rutas administrativas (`/admin` y endpoints asociados con validación estricta de rol y MFA/SSO si aplica)
- [ ] Pruebas de escalamiento de privilegios (horizontal: usuario A → datos de usuario B / co-propietarios no autorizados; vertical: usuario → admin)
- [ ] Validación de autorización en backend (no solo ocultar elementos en el frontend)
- [ ] Pruebas de IDOR (manipulación de IDs en URLs, parámetros y payloads)

#### 2. Superficies públicas
Identificar todo lo que está expuesto sin autenticación y reducirlo al mínimo necesario.
- [ ] Inventario de endpoints, rutas y APIs públicas
- [ ] Búsqueda y eliminación de archivos expuestos (`.env`, `.git`, backups, source maps, documentación de API)
- [ ] Puertos y servicios abiertos en la infraestructura
- [ ] Mensajes de error que filtren información interna (stack traces, versiones)
- [ ] Revisión e implementación de cabeceras de seguridad donde sea necesario (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy)
- [ ] Revisión de restricciones de CORS (orígenes permitidos, métodos, cabeceras y uso de credenciales)
- [ ] Configuración TLS (protocolos, cifrados, certificados)

#### 3. Tokens, credenciales y gestión de sesiones
Asegurar que la autenticación y las credenciales no puedan ser robadas, reutilizadas ni falsificadas.
- [ ] Validación de JWT y flujos SSO (firma, algoritmo, expiración, `alg: none`, validación de `iss`/`aud`/claims en OIDC/SAML)
- [ ] Almacenamiento seguro de contraseñas mediante hashing robusto (ej. Argon2id/bcrypt) y validación segura
- [ ] Almacenamiento seguro de tokens en el cliente
- [ ] Rotación y revocación de tokens / refresh tokens
- [ ] Cookies con `Secure`, `HttpOnly` y `SameSite`
- [ ] Expiración e invalidación de sesión al cerrar sesión o cambiar contraseña
- [ ] Expiración y un solo uso en enlaces de recuperación de contraseña, invitaciones y enlaces para compartir
- [ ] Pruebas multidispositivo (manejo de sesiones concurrentes, sincronización de cierre de sesión y revocación global)
- [ ] Búsqueda de secretos filtrados en el repositorio e historial de Git (API keys, credenciales, tokens)
- [ ] Revocación y rotación inmediata de claves o credenciales comprometidas detectadas
- [ ] Row level security - Validación estricta de sesiones. Evitar que alguien pueda acceder a datos de Tipis ajenos cambiando IDs en la URL

#### 4. Privacidad y protección de datos
Verificar el tratamiento adecuado de datos personales y clínicos según la Ley 1581 de 2012 (Habeas Data) y buenas prácticas.
- [ ] Inventario de datos personales y sensibles (datos de cuenta, hogar, mascotas, historial clínico, archivos y cuotas)
- [ ] Cifrado en tránsito y en reposo
- [ ] Minimización de datos en respuestas de API (no exponer campos innecesarios)
- [ ] Logs sin datos sensibles (contraseñas, tokens, documentos, historial clínico)
- [ ] Consentimiento, política de privacidad y gestión de cookies

#### 5. Resiliencia ante DDoS y abuso
Evaluar la capacidad del portal de mantenerse disponible ante tráfico malicioso o abusivo.
- [ ] Confirmación de límites de peticiones (rate limiting) en login, registro, recuperación de contraseña, APIs y endpoints de generación de escenas
- [ ] Protección contra fuerza bruta y credential stuffing
- [ ] Configuración de WAF / CDN / protección DDoS
- [ ] Validación estricta de tipo (MIME/magic bytes), extensión y límites de tamaño en payloads y archivos cargados (uploads)
- [ ] Pruebas de carga y estrés controladas para identificar el punto de quiebre

#### 6. Seguridad de la aplicación, configuración y dependencias
Prevenir vulnerabilidades de código, inyecciones, malas configuraciones y riesgos en la cadena de suministro.
- [ ] Protección contra XSS (sanitización, escape de salidas y CSP)
- [ ] Revisión de protección CSRF (tokens anti-CSRF, validación de origen y `SameSite`)
- [ ] Revisión de queries parametrizados / ORM seguro para prevenir inyecciones (SQLi/NoSQLi)
- [ ] Revisión de variables de entorno (segregación por ambiente, sin valores por defecto inseguros ni secretos hardcodeados)
- [ ] Confirmación de que el modo `debug` esté deshabilitado en producción
- [ ] Revisión y actualización de dependencias vulnerables (SCA)
- [ ] Eliminación de paquetes y dependencias sin uso para reducir la superficie de ataque

### Marcos de referencia

| Estándar | Uso en esta auditoría |
|---|---|
| **OWASP Top 10** | Línea base de los riesgos web más críticos (control de acceso, inyección, fallas criptográficas, etc.) |
| **OWASP ASVS** | Checklist de requisitos verificables. Nivel objetivo: **L2** (aplicaciones con datos personales) |
| **OWASP WSTG** | Metodología y casos de prueba concretos para ejecutar la auditoría |
| **CWE/SANS Top 25** | Debilidades de software más peligrosas, aplicadas a la revisión de código |
| **NIST SP 800-115** | Marco metodológico: planificación → descubrimiento → ataque → reporte |

### Metodología
1. **Planificación:** definir alcance, ambientes (staging preferiblemente) y reglas de compromiso.
2. **Análisis automatizado:** SAST (Semgrep/SonarQube), SCA de dependencias (Snyk/Dependabot), DAST (OWASP ZAP/Burp Suite), escaneo de secretos (Gitleaks).
3. **Pruebas manuales:** lógica de negocio, RBAC, flujos de autenticación (SSO), pruebas multidispositivo y casos del WSTG.
4. **Reporte:** hallazgos clasificados por severidad (CVSS: Crítica / Alta / Media / Baja) con evidencia y recomendación.
5. **Remediación y re-test:** corrección de hallazgos y verificación.

### Entregables
- [ ] Reporte de hallazgos con severidad, evidencia y recomendación
- [ ] Checklist ASVS L2 diligenciado
- [ ] Issues individuales creados para cada hallazgo Crítico/Alto
- [ ] Re-test de hallazgos corregidos

### Criterios de aceptación
- Cero hallazgos **Críticos** o **Altos** abiertos.
- Hallazgos **Medios** con plan de remediación.
- Requisitos ASVS L2 cumplidos o con excepción documentada y justificada.

## Alcance adicional — Cobertura global de ramas ≥ 95 %
- Al cierre de la Feature 012 la cobertura global de ramas estaba alrededor del **92.51 %** (dispensa Nivel 2 de Neo para no retrasar el cierre por ramas defensivas secundarias).
- En esta **Feature 018 (Auditoría y Endurecimiento Seguridad 2.0)**, una vez estabilizada toda la lógica funcional de `012`–`017`, se ejecutará una pasada consolidada de pruebas para llevar nuevamente la cobertura global de ramas a **≥ 95 %**.


### Reglas de ejecución (Infraestructura, alcance en vivo y autonomía)
Para evitar frenos o escaladas innecesarias durante la auditoría, el equipo debe ejecutar todo el alcance en una sola pasada bajo estas reglas:
1. **Capa 1 — Repositorio y entorno local/controlado (obligatorio del crew):**
   - Auditar en código e IaC (`terraform/*.tf`, `Dockerfile`, `.github/workflows/`, configuración HTTP): IAM de mínimo privilegio, secretos, `ARGOS_ORIGIN_VERIFY_SECRET` (sin bypass de origen), cabeceras de seguridad (`CSP`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) y `CORS`.
   - Ejecutar SAST, SCA (`npm audit`), escaneo de secretos en historial Git, pruebas de uploads (MIME/magic bytes/límites), `rate limiting` y pruebas de carga/estrés **únicamente contra entorno local o staging controlado** (nunca lanzar DDoS/estrés ni escaneos agresivos contra producción).
2. **Capa 2 — Verificación en vivo sobre producción (solo pasiva / no destructiva):**
   - Sobre la URL pública en producción (si está accesible y con `017` ya desplegada), limitarse a **comprobaciones pasivas de solo lectura** (p. ej. `curl -I` / verificación de TLS 1.2/1.3, redirección HTTPS y presencia real de cabeceras de seguridad en la respuesta).
   - Cualquier ajuste en consola de Cloudflare/GCP que no sea código/Terraform queda documentado como recomendación accionable en el reporte final para Neo, sin bloquear la auditoría ni pedir confirmación intermedia.

---
