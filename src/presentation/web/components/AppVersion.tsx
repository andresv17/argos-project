/**
 * Versión discreta del portal (015, Bloque G, T2092; REQ-PUB15-001): texto pequeño `v0.15.0` en el pie de AuthLayout y de LegalFooter. No es enlace ni botón; no se muestra en las páginas públicas de capacidad (`/e/`, `/c/`, `/shared/`).
 * La constante `__APP_VERSION__` la inyecta el build desde `package.json` (única fuente).
 *
 * @implements REQ-PUB15-001, NFR-015-003
 */
export function AppVersion(): JSX.Element {
  return (
    <p data-testid="app-version" className="mt-1 text-center text-xs text-text-muted">
      v{__APP_VERSION__}
    </p>
  );
}
