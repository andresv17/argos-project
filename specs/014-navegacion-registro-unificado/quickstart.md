# Quickstart — Feature 014 (APPROVED — Neo Nivel 2, 2026-11-29): prueba local manual

Precondición: `npm run dev` levantado por Neo (web `5173`, API `3100`; o puertos aislados con `E2E_API_PORT`/`E2E_WEB_PORT`), usuarios de prueba: un titular con 2+ mascotas, un cuidador `BASIC_LOG`, uno `VIEW_ONLY` y un miembro `READER`/`ADMIN` no titular en el mismo Tipi. En cada paso, repetir a **320, 1024 y 1280 px** (sin scroll horizontal, foco visible) y con teclado.

## A — `[GH:#115]` Encabezado
1. `/login` y `/register`: ya no aparece «Pet Health Tracker»; sí el símbolo y «tipi».
2. Con 0, 1 y 2 Tipis: «0 Tipis», «1 Tipi», «2 Tipis» (y «1 invitación» / «N invitaciones», `Q14-02`); lector de pantalla anuncia lo mismo.
3. Barra principal sin «Perfil». Tab hasta el chip de usuario → Enter abre `/cuenta`; el chip queda marcado como activo y anunciado.

## B — `[GH:#92]` Registro
1. Ficha: pestañas Registro, Compartir, Propietarios, Modo cuidador, Álbum (según rol; un lector solo ve Registro y Álbum).
2. Registro: Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros, Historial / Archivos; flechas/Inicio/Fin; alta, edición y borrado de un registro como antes; subir un archivo clínico.
3. «Ir a Propietarios» desde el aviso multi-propietario lleva el foco al encabezado del panel. Editar perfil: solo Registro. Mascota fallecida: formularios congelados.

## C — `[GH:#93]` Modo cuidador en Tipis
1. Tipis > Modo cuidador (cada Tipi). Con el cuidador `BASIC_LOG`: pendientes agrupados por mascota, filtro por mascota, registrar y revertir; doble toma desde otra sesión muestra quién y cuándo.
2. Con `VIEW_ONLY`: solo consulta, sin botones. Con `READER`/`ADMIN` no titular: estado vacío neutro.
3. Mascota sin pendientes hoy: «Próxima rutina: … (hora de Bogotá)»; sin rutinas: «Sin rutinas programadas en los próximos 7 días».

## D — `[GH:#94]` Vista del Tipi en Mascotas
1. Mascotas > [NOMBRE-HOGAR]: sin Compartir, Propietarios, Modo cuidador ni Álbum; solo Registro en modo consulta con las 7 subsecciones; modo consulta: el titular en lectura, los demás según permisos (`Q14-04` = B).
2. Mascota propia en ese contexto: solo lectura y enlace a «Mis mascotas»; en «Mis mascotas» siguen las cinco pestañas.
3. `ADMIN` del Tipi: edita alergias críticas (`Q14-05`); el resto las lee. Cada capacidad retirada se alcanza desde su destino (tabla `D14-08`).
