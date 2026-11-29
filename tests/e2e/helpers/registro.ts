import { expect, type Page } from '@playwright/test';

/**
 * 014 (Bloque B, T1925): abre la sección «Registro» de la ficha y, si se indica, una de sus subpestañas («Peso», «Vacunas», «Historial / Archivos», ...).
 * Con Registro ya activo el primer clic es inocuo (restaura la última subpestaña).
 * 014 (Bloque D, T1941): en el contexto Tipi no hay barra de secciones (H-D1, CC-D3): sin la pestaña principal «Registro» se va directo a la subpestaña.
 */
export async function abrirRegistro(page: Page, nombre?: string): Promise<void> {
  const registro = page.getByRole('tab', { name: 'Registro', exact: true });
  if ((await registro.count()) > 0) {
    await registro.click();
    await expect(registro).toHaveAttribute('aria-selected', 'true');
  }
  if (nombre === undefined) return;
  const sub = page.getByRole('tab', { name: nombre, exact: true });
  await sub.click();
  await expect(sub).toHaveAttribute('aria-selected', 'true');
}
