# Quickstart: Feature 020 (prueba local por bloque)

Siempre con puertos aislados; **nunca** `pkill` sobre servidores activos.

```bash
E2E_API_PORT=3200 E2E_WEB_PORT=5273 npm run dev   # o el script de arranque local vigente
```

Antes de tocar un bloque: `[LOCAL]` de línea base (capturas 320/640/1024 y flujo real). Después de cada `[IMPL]`: mismos pasos + `npx tsc --noEmit` + `npx vitest run <spec dirigida de la tarea>`. Compuertas de bloque: `bash scripts/verify-oracles.sh` y `bash scripts/verify-traceability.sh --feature 020`. `npm run test:gate` solo en T2854.

| Bloque | Recorrido manual mínimo |
|---|---|
| A `#133` | `+` abre y cierra el alta; Hogar → «Gestionar en Mis mascotas», cambiar de pestaña limpia el aviso; «Ver foto del hogar» sin error; `Beta` en web, legales y `/admin`; hogar sin mascotas: «Generar» deshabilitado + `409 ERR-SCENE-NO-PETS` por API; Tipi ajeno sin alertas ajenas |
| E `#142` | 320 px: logo, campana y perfil a la derecha, menú de perfil dentro; riel compacto; barra se desplaza en móvil y es `sticky` en `md:` |
| B `#134` | Pestaña QR tras Álbum; `/e/:token` con foto (y sin foto); aviso en Compartir; badge `En memoria`/`Emergencia activa`/`Perfil activo`; «Vista previa del resumen» destacada |
| C `#135` | Lightbox con `+`/`-`/rueda/pinch, descargar, navegar, `Esc`; foto de perfil grande; «Eliminar foto» en Mi cuenta; eliminar foto en `/admin` → Acerca de y pie visible en `/acerca-de`; álbum: selección máx. 10 y por cupo, mensaje corto, sin nombre de archivo |
| D `#136` | `InfoTip` por teclado/táctil en Solicitudes; síntoma con hora en zona del navegador (cambiar zona del SO/DevTools); indicativo con país detectado primero (`curl -H 'CF-IPCountry: MX'` a `/api/account/country-hint` con sesión); selector de zona IANA buscable |
| F `#143` | Editar una desparasitación antigua; pestaña «Salud»; scroll estable al cambiar pestañas; invitar por correo (respuesta neutra); Cambiar contraseña alineado; Modo cuidador sin «Hora de Bogotá», espaciado, títulos y tooltip |
