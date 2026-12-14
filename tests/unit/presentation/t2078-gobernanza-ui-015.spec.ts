/**
 * T2078 (Feature 015, Bloque F, [GH:#91]): render estático de las pantallas de gobernanza de /admin (patrón de t1528/t1636): panel «Arbitraje por administrador único», indicador, identificador
 * de persona, parámetro de ausencia y ausencia total de elementos nuevos para quien no es raíz. Los literales son los del acta `claude/sati-015-blocF-2026-11-29.md`.
 * @implements REQ-ADM15-001, REQ-ADM15-002, REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-002, INV-ADM15-005, INV-ADM15-006
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AbsenceParameterView, type AbsenceViewProps } from '../../../src/presentation/admin/AbsenceParameterEditor.tsx';
import { AdminNav } from '../../../src/presentation/admin/AdminNav.tsx';
import { ActiveSection } from '../../../src/presentation/admin/AdminPortal.tsx';
import { AdministratorsView, type AdministratorsViewProps } from '../../../src/presentation/admin/AdministratorsPanel.tsx';
import { DisputesPanel } from '../../../src/presentation/admin/DisputesPanel.tsx';
import { SoloArbitrationView, SoloIndicator, type SoloViewProps } from '../../../src/presentation/admin/SoloArbitrationPanel.tsx';
import { ADMIN_SECTIONS, visibleSections } from '../../../src/presentation/admin/admin-sections.ts';
import type { DelegateView, SelfView } from '../../../src/presentation/admin/administrators-view.ts';
import type { PersonView, SoloArbitrationView as SoloView } from '../../../src/presentation/admin/governance-api.ts';
import { soloKind } from '../../../src/presentation/admin/governance-view.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const noop = (): void => undefined;
const solo = (over: Partial<SoloView> = {}): SoloView => ({ disputeId: ID, state: 'BLOCKED', activeAdminsWithPersonId: 1, dualControlRequired: false, outcome: null, enabledAt: null, executesAfter: null, enableCount: 0, version: 0, ...over });
const soloProps = (view: SoloView, over: Partial<SoloViewProps> = {}): SoloViewProps => ({
  load: 'ready',
  view,
  kind: soloKind(view),
  nowMs: Date.parse('2026-11-30T19:35:00.000Z'),
  outcomeDraft: null,
  reason: '',
  formOpen: false,
  confirming: false,
  busy: null,
  message: null,
  announce: '',
  onOutcome: noop,
  onReason: noop,
  onFormToggle: noop,
  onEnable: noop,
  onCancel: noop,
  onAskExecute: noop,
  onExecute: noop,
  onBack: noop,
  onRetry: noop,
  ...over,
});
const render = (view: SoloView, over: Partial<SoloViewProps> = {}): string => renderToStaticMarkup(h(SoloArbitrationView, soloProps(view, over)));
const text = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const ENABLED = solo({ state: 'SOLO_ENABLED', outcome: 'ADD_CO_OWNER', enabledAt: '2026-11-29T19:35:00.000Z', executesAfter: '2026-12-04T19:35:00.000Z', enableCount: 1, version: 4 });

describe('T2078 panel «Arbitraje por administrador único»', () => {
  it('[REQ-ADM15-003] sin habilitar: resumen, texto de apoyo y formulario plegado con desenlace sin valor por defecto (D8 = A) y motivo de 500', () => {
    const html = render(solo());
    const plain = text(html);
    expect(plain).toContain('Arbitraje por administrador único');
    expect(plain).toContain('Sin habilitar');
    expect(plain).toContain('Administradores activos con identificador de persona');
    expect(plain).toContain('Puedes resolver esta disputa tú solo. La decisión queda sellada y avisada durante 5 días antes de ejecutarse.');
    expect(plain).toContain('Esta vía existe porque solo hay un administrador activo. Con dos administradores con identificador de persona distinto, la decisión pasa a control dual.');
    expect(plain).toContain('Decisión que quedará sellada');
    expect(plain).toContain('Motivo (obligatorio, hasta 500 caracteres)');
    expect(plain).toContain('No incluyas datos personales de terceros en el motivo.');
    expect(plain).toContain('Habilitar y sellar decisión');
    expect(plain).toContain('0 / 500');
    expect(plain).not.toContain('Habilitaciones usadas');
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).not.toContain('checked');
    expect(html).toContain('maxLength="500"');
    expect(html).toMatch(/<details/);
    expect(plain).not.toContain('Terminar la copropiedad');
  });

  it('[INV-ADM15-005] con desenlace y motivo el botón se habilita; sin ellos queda inhabilitado con su ayuda visible', () => {
    expect(render(solo())).toMatch(/<button type="button" disabled="" aria-describedby="solo-enable-help"/);
    expect(text(render(solo()))).toContain('Elige la decisión y escribe el motivo para habilitar el arbitraje.');
    const ready = render(solo(), { outcomeDraft: 'REJECT', reason: 'Evidencia revisada', formOpen: true });
    expect(ready).not.toContain('disabled=""');
    expect(ready).toMatch(/checked="" value="REJECT"/);
    expect(text(ready)).toContain('18 / 500');
    expect(text(ready)).toContain('Al habilitar: la decisión se sella, se avisa 5 días y se guarda en la auditoría. Se te pedirá reverificar tu identidad y vale una sola vez.');
  });

  it('[REQ-ADM15-003] los casos «límite alcanzado», «requiere control dual» y «falta tu identificador» no ofrecen formulario ni acciones', () => {
    const limit = text(render(solo({ enableCount: 2 })));
    expect(limit).toContain('Límite alcanzado');
    expect(limit).toContain('Esta disputa ya agotó las habilitaciones de arbitraje por administrador único.');
    expect(limit).toContain('2 de 2');
    const dual = text(render(solo({ dualControlRequired: true, activeAdminsWithPersonId: 2 })));
    expect(dual).toContain('Requiere control dual');
    expect(dual).toContain('Esta disputa no puede resolverse con un solo administrador. Se requiere control dual.');
    const missing = render(solo({ activeAdminsWithPersonId: 0 }));
    expect(text(missing)).toContain('Falta tu identificador');
    expect(text(missing)).toContain('Para usar esta vía necesitas un identificador de persona asignado a tu cuenta.');
    expect(missing).toContain('href="#perfiles"');
    expect(text(missing)).toContain('Asignar mi identificador');
    for (const html of [limit, dual, text(missing)]) expect(html).not.toContain('Habilitar y sellar decisión');
  });

  it('[REQ-ADM15-003][D6] aviso en curso: desenlace sellado, fecha absoluta, cuenta atrás estática en <time>, cancelar y NO ejecutar', () => {
    const html = render(ENABLED);
    const plain = text(html);
    expect(plain).toContain('Aviso en curso');
    expect(plain).toContain('Decisión sellada: Agregar al reclamante como copropietario.');
    expect(plain).toContain('Se podrá ejecutar desde el viernes 4 dic a las 14:35 (hora local).');
    expect(plain).toContain('Faltan 4 d 0 h');
    expect(plain).toContain('Mientras tanto la persona afectada ve «Revisión en curso». Puedes cancelar cuando quieras.');
    expect(plain).toContain('Cancelar no pide reverificación y no tiene efecto sobre la disputa.');
    expect(plain).toContain('1 de 2');
    expect(html).toContain('<time dateTime="2026-12-04T19:35:00.000Z"');
    expect(plain).toContain('Cancelar habilitación');
    expect(plain).not.toContain('Ejecutar decisión');
    expect(html).not.toContain('aria-live');
    expect(html).not.toContain('Habilitar y sellar decisión');
  });

  it('[D7][H-12] cancelar es un solo botón sin confirmación; ejecutar abre una confirmación en línea con Volver y la decisión sellada', () => {
    const executable = solo({ state: 'SOLO_EXECUTABLE', outcome: 'REJECT', enableCount: 1 });
    const plain = text(render(executable));
    expect(plain).toContain('Lista para ejecutar');
    expect(plain).toContain('La ventana de aviso terminó. Decisión sellada: Rechazar (sin cambios).');
    expect(plain).toContain('Ejecutar decisión');
    expect(plain).toContain('Cancelar habilitación');
    expect(plain).not.toContain('Volver');
    const confirm = render(executable, { confirming: true });
    expect(text(confirm)).toContain('Vas a ejecutar: Rechazar (sin cambios). Esta acción es definitiva y queda en la auditoría.');
    expect(text(confirm)).toContain('Volver');
    expect(confirm).toContain('role="group"');
    expect(confirm).toContain('aria-labelledby="solo-confirm-text"');
    expect(confirm).not.toContain('role="dialog"');
    expect(confirm).not.toContain('aria-modal');
    expect(text(render(ENABLED))).not.toContain('¿Cancelar');
  });

  it('[REQ-ADM15-003] estados finales: ejecutada, cancelada con formulario «Habilitar de nuevo», pasó a control dual y cerrada sin efecto', () => {
    expect(text(render(solo({ state: 'EXECUTED', outcome: 'REQUEST_CHANGE_PRINCIPAL', enableCount: 1 })))).toContain('Decisión ejecutada: Cambiar el propietario principal.');
    const cancelled = render(solo({ state: 'CANCELLED', enableCount: 1 }));
    expect(text(cancelled)).toContain('Habilitación cancelada. La disputa volvió a estar sin resolver.');
    expect(text(cancelled)).toContain('Habilitar de nuevo');
    expect(cancelled).toContain('<h5');
    expect(text(render(solo({ state: 'CANCELLED', enableCount: 2 })))).not.toContain('Habilitar de nuevo');
    expect(text(render(solo({ state: 'SUPERSEDED_BY_DUAL', enableCount: 1 })))).toContain('Ya hay dos administradores con identificador de persona distinto. La habilitación quedó anulada y esta disputa sigue el flujo de control dual con aviso estándar.');
    expect(text(render(solo({ state: 'MOOT' })))).toContain('La disputa se cerró sin efecto. No hay nada que ejecutar.');
  });

  it('[REQ-ADM15-003] cargando, error de red, 429 y 404 tienen su literal; solo el error recuperable ofrece «Reintentar»', () => {
    expect(text(render(solo(), { load: 'loading', view: null, kind: null }))).toContain('Cargando el estado del arbitraje…');
    const failed = render(solo(), { load: 'error', view: null, kind: null });
    expect(text(failed)).toContain('No pudimos cargar el estado del arbitraje. Vuelve a intentarlo.');
    expect(text(failed)).toContain('Reintentar');
    expect(failed).toContain('role="alert"');
    expect(text(render(solo(), { load: 'ratelimited', view: null, kind: null }))).toContain('Hay muchas consultas. Espera un momento y vuelve a intentarlo.');
    const missing = render(solo(), { load: 'notfound', view: null, kind: null });
    expect(text(missing)).toContain('Esta disputa ya no existe.');
    expect(text(missing)).not.toContain('Reintentar');
  });

  it('[REQ-ADM15-003] el estado ocupado y los mensajes usan role=status / role=alert; el anuncio único de fin de ventana va en la región de estado', () => {
    expect(render(ENABLED, { busy: 'enable' })).toMatch(/role="status"[^>]*>Habilitando…/);
    expect(render(ENABLED, { busy: 'cancel' })).toMatch(/role="status"[^>]*>Cancelando…/);
    expect(render(ENABLED, { message: { kind: 'ok', text: 'Decisión ejecutada: Rechazar (sin cambios).' } })).toMatch(/role="status"[^>]*>Decisión ejecutada: Rechazar \(sin cambios\)\./);
    expect(render(solo({ state: 'SOLO_EXECUTABLE', outcome: 'REJECT' }), { announce: 'La ventana de aviso terminó. Ya puedes ejecutar la decisión.' })).toMatch(/role="status"[^>]*>La ventana de aviso terminó\. Ya puedes ejecutar la decisión\./);
    const error = render(solo(), { message: { kind: 'error', text: 'No se pudo verificar tu identidad. Vuelve a intentarlo.' } });
    expect(error).toMatch(/<p role="alert"[^>]*>No se pudo verificar tu identidad\. Vuelve a intentarlo\./);
  });

  it('[INV-ADM15-006] el panel no muestra nombres, correos, identificadores de persona ni alias de las partes', () => {
    const plain = text(render(ENABLED));
    expect(plain).not.toMatch(/@|person_id|Parte A|Parte B|cuenta de/i);
  });

  it('[D6][WCAG] ninguna fuente nueva usa aria-live y los objetivos táctiles son de 48 px', () => {
    for (const file of ['SoloArbitrationPanel.tsx', 'AbsenceParameterEditor.tsx']) {
      const source = readFileSync(`src/presentation/admin/${file}`, 'utf8');
      expect(source, file).not.toContain('aria-live');
      // 023 (T3618): los campos y botones de 48 px viven en `param-ui.tsx` (fila plana del prototipo); el archivo propio los importa o los declara.
      expect(source.includes('min-h-12') || source.includes("from './param-ui.tsx'"), file).toBe(true);
    }
  });
});

describe('T2078 indicador «Administrador único / Control dual» (D2 = A)', () => {
  const person = (hasPersonId: boolean, n: number): PersonView => ({ delegateId: `00000000-0000-4000-8000-00000000000${n}`, hasPersonId, personIdMasked: null });
  it('[REQ-ADM15-004] una línea con insignia y texto, sin región viva y sin nombres', () => {
    const single = renderToStaticMarkup(h(SoloIndicator, { persons: [person(true, 1)] }));
    expect(text(single)).toContain('Administrador único');
    expect(text(single)).toContain('Hay un solo administrador activo con identificador de persona. Las disputas de apropiación de microchip pueden usar el arbitraje por administrador único.');
    expect(single).not.toContain('role=');
    const dual = renderToStaticMarkup(h(SoloIndicator, { persons: [person(true, 1), person(true, 2)] }));
    expect(text(dual)).toContain('Control dual');
    expect(text(dual)).toContain('Hay dos o más administradores con identificador de persona. Las disputas siguen el control dual.');
  });
});

describe('T2078 lista de disputas: nada nuevo para quien no es raíz (INV-ADM15-002)', () => {
  it('[INV-ADM15-002] sin isRoot no hay indicador, insignia ni panel; con isRoot el render inicial sigue sin mostrar nada hasta que el servidor responda', () => {
    for (const props of [{ onSessionLost: noop }, { onSessionLost: noop, isRoot: false }, { onSessionLost: noop, isRoot: true }]) {
      const html = renderToStaticMarkup(h(DisputesPanel, props));
      expect(html).toContain('Disputas de microchip');
      expect(html).toContain('Cargando disputas…');
      expect(html).not.toContain('Arbitraje');
      expect(html).not.toContain('Administrador único');
    }
  });

  it('[INV-ADM15-002] la navegación no gana ninguna sección (D9 = A) para ningún rol', () => {
    expect(ADMIN_SECTIONS.map((s) => s.id)).toEqual(['solicitudes', 'usuarios', 'parametros', 'promocion', 'estadisticas', 'perfiles', 'sugerencias', 'legal', 'acerca-de', 'mi-perfil']); // 021 I-bis: «Mi perfil» es propio de la persona, no de gobernanza; 015 T2095: «Visitas y QR» es de Bloque G, no de gobernanza
    const root: SelfView = { delegateId: ID, role: 'SUPER_ADMIN', isRoot: true };
    const nav = renderToStaticMarkup(h(AdminNav, { sections: visibleSections(root), active: 'solicitudes', onNavigate: noop }));
    expect(nav).not.toMatch(/Gobernanza|Arbitraje|Identificador/);
  });

  it('[INV-ADM15-002] ActiveSection de solicitudes con SUPPORT no monta disputas ni arbitraje', () => {
    const support: SelfView = { delegateId: ID, role: 'SUPPORT', isRoot: false };
    const html = renderToStaticMarkup(h(ActiveSection, { active: 'solicitudes', self: support, viewerId: ID, onSessionLost: noop }));
    expect(html).not.toContain('Disputas de microchip');
    expect(html).not.toContain('Arbitraje');
  });
});

// Ajuste de Neo 2026-12-05: el bloque «Identificador de persona» salió de la UI de /admin (ver ux-admin-ajustes-neo-021.spec.ts); queda la prueba de que la vista de 011 no cambia.
describe('T2078 vista de administradores sin bloques de persona', () => {
  const SELF_ROOT: SelfView = { delegateId: ID, role: 'SUPER_ADMIN', isRoot: true };
  const row: DelegateView = {
    delegateId: '22222222-2222-4222-8222-222222222222',
    email: 'persona@example.com',
    role: 'SUPPORT',
    status: 'ACTIVE',
    isAnchored: true,
    invitedAt: null,
    invitedExpiresAt: null,
    anchoredAt: '2026-11-20T10:00:00.000Z',
    disabledAt: null,
    createdAt: '2026-11-19T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    etag: '"etag-00000001"',
  };
  const adminProps = (self: SelfView, over: Partial<AdministratorsViewProps> = {}): AdministratorsViewProps => ({
    self,
    items: [row],
    activeCount: 1,
    activeLimit: 20,
    nowMs: Date.parse('2026-11-25T12:00:00.000Z'),
    listState: 'ready',
    message: null,
    busy: false,
    confirming: null,
    form: { email: '', emailConfirmation: '', role: 'SUPPORT' },
    roleDraft: {},
    onForm: noop,
    onInvite: noop,
    onDraft: noop,
    onAction: noop,
    onConfirm: noop,
    onCancel: noop,
    onRetry: noop,
    ...over,
  });

  it('[INV-ADM15-002] la vista de administradores de 011 no cambia sin los bloques de la raíz (delegado y raíz sin props nuevas)', () => {
    const delegated = renderToStaticMarkup(h(AdministratorsView, adminProps({ delegateId: ID, role: 'SUPER_ADMIN', isRoot: false })));
    expect(delegated).not.toContain('Identificador de persona');
    expect(renderToStaticMarkup(h(AdministratorsView, adminProps(SELF_ROOT)))).not.toContain('Identificador de persona');
  });
});

describe('T2078 parámetro de ausencia en #parametros (D5 = A)', () => {
  const absence = (over: Partial<AbsenceViewProps> = {}): string =>
    renderToStaticMarkup(h(AbsenceParameterView, { current: '30', min: 14, max: 180, draft: '30', reason: '', busy: false, fieldError: null, reasonError: null, message: null, onDraft: noop, onReason: noop, onSubmit: noop, ...over }));

  it('[REQ-ADM15-001][T3618] muestra el título, «Nuevo valor» con la unidad, los mosaicos vigente y por defecto y los botones del prototipo (sin ayuda ni nota bajo la fila)', () => {
    const html = absence({ fallback: '30', onReset: noop });
    const plain = text(html);
    expect(plain).toContain('Días de inactividad para abrir una disputa por ausencia');
    expect(plain).toContain('Nuevo valor');
    expect(plain).toContain('Valor vigente 30');
    expect(plain).toContain('Por defecto 30');
    expect(plain).toContain('días');
    expect(plain).toContain('Guardar');
    expect(plain).toContain('Restablecer al valor por defecto');
    expect(plain).not.toContain('Días de inactividad mínimos');
    expect(plain).not.toContain('Debe estar entre 14 y 180.');
    expect(plain).not.toContain('El cambio aplica a las disputas que se abran desde ahora.');
    expect(html).toContain('type="number"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('min="14"');
    expect(html).toContain('max="180"');
    expect(plain).not.toContain('Motivo (obligatorio si reduces el valor)');
  });

  it('[REQ-ADM15-001] el motivo aparece solo cuando el valor del borrador baja', () => {
    expect(text(absence({ draft: '20' }))).toContain('Motivo (obligatorio si reduces el valor)');
    expect(text(absence({ draft: '45' }))).not.toContain('Motivo (obligatorio si reduces el valor)');
  });

  it('[REQ-ADM15-001] errores y confirmación: aria-invalid con alerta, y estado con el literal de éxito', () => {
    const invalid = absence({ draft: '500', fieldError: 'El valor indicado no está dentro del rango permitido para este parámetro.' });
    expect(invalid).toContain('aria-invalid="true"');
    expect(invalid).toMatch(/<p id="absence-error" role="alert"[^>]*>El valor indicado no está dentro del rango permitido para este parámetro\./);
    expect(absence({ message: { kind: 'ok', text: 'Parámetro guardado: 45 días.' } })).toMatch(/role="status"[^>]*>Parámetro guardado: 45 días\./);
    expect(absence({ message: { kind: 'error', text: 'No tienes permiso para cambiar este parámetro.' } })).toMatch(/role="alert"[^>]*>No tienes permiso para cambiar este parámetro\./);
  });
});
