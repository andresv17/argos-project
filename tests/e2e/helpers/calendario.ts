import { expect, type Locator, type Page } from '@playwright/test';

/**
 * 017 (Bloque J2, T2472): ayuda e2e del calendario propio de `DateField` (diálogo modal `role="dialog"` «Elegir fecha: {label}»; celdas `button[data-iso]`; selectores «Mes» y «Año»).
 * Sustituye a las pruebas que fingían el `change` del `<input type="date">` nativo (retirado en J2).
 */
export const calendarioDe = (page: Page): Locator => page.getByRole('dialog', { name: /^Elegir fecha:/ });

/** Abre el calendario del campo con el botón «Abrir calendario de …» y espera el diálogo. */
export async function abrirCalendario(page: Page, field: Locator): Promise<Locator> {
  await field.getByRole('button', { name: /^Abrir calendario/ }).click();
  const dialog = calendarioDe(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Elige `iso` (YYYY-MM-DD) en el calendario ya abierto: año y mes por los selectores y clic en el día; el diálogo se cierra solo. */
export async function elegirDia(page: Page, iso: string): Promise<void> {
  const dialog = calendarioDe(page);
  const [year, month] = iso.split('-');
  await dialog.getByLabel('Año', { exact: true }).selectOption(String(Number(year)));
  await dialog.getByLabel('Mes', { exact: true }).selectOption(String(Number(month)));
  await dialog.locator(`button[data-iso="${iso}"]`).click();
  await expect(dialog).toHaveCount(0);
}

/** Abre, elige y verifica el cierre del calendario de `field`. */
export async function elegirFecha(page: Page, field: Locator, iso: string): Promise<void> {
  await abrirCalendario(page, field);
  await elegirDia(page, iso);
}
