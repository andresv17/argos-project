/**
 * Contenido de los Términos de uso públicos (`/terminos`). Texto movido sin cambios desde `TermsPage.tsx` (INV-LEG13-002); los literales de responsable, jurisdicción y
 * contacto son los tokens `{owner}`, `{jurisdiction}` y `{contact}` (metadatos en `src/domain/legal/legal-documents.ts`).
 *
 * @implements REQ-LEG13-001, REQ-LEG13-003, INV-LEG13-002, REQ-LEG13-006, REQ-TIP13-003, REQ-AUT23-004
 */
import type { LegalDocumentContent } from './legal-segments.ts';
import { HOUSEHOLD_PHRASE as HP } from '../../terms.ts';

export const TERMS_CONTENT: LegalDocumentContent = {
  title: 'Términos de uso de Tipi',
  sections: [
    {
      heading: '1. Quién ofrece el servicio',
      blocks: [
        { kind: 'p', segments: ['Tipi lo ofrece {owner}. Contacto: {contact}. Estos términos se rigen por la jurisdicción de {jurisdiction}.'] },
      ],
    },
    {
      heading: '2. Qué es y qué no es Tipi',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Tipi es una herramienta informativa y de registro personal para mascotas. ',
            { strong: 'No sustituye' },
            ' la consulta, el diagnóstico ni el tratamiento de un veterinario profesional. Las alertas, curvas y cálculos son orientativos. Ante cualquier duda sobre la salud de tu mascota, consulta a un veterinario.',
          ],
        },
      ],
    },
    {
      heading: '3. Mayoría de edad (18+)',
      blocks: [
        { kind: 'p', segments: ['Para usar Tipi debes ser ', { strong: 'mayor de 18 años' }, '.'] },
        {
          kind: 'p',
          segments: [
            'Debes declararlo al registrarte, con usuario y contraseña o con Google: al marcar «Soy mayor de edad (18+)» declaras que eres mayor de edad. Si esta declaración no es cierta, podemos suprimir la cuenta y sus datos, como se explica en la política de privacidad. Si crees que una cuenta pertenece a una persona menor de 18 años, escribe a {contact}; la persona titular también puede eliminar su cuenta desde ',
            { code: '/cuenta' },
            ', con las condiciones descritas en la sección 10 de la política de privacidad.',
          ],
        },
        {
          // 023 (REQ-AUT23-004, D23-06 A; D23-23): el registro NO pide fecha de nacimiento (solo la declaración 18+); la fecha es opcional en «Mi cuenta» (Neo autorizó 2026-12-10).
          kind: 'p',
          segments: ['Para crear la cuenta debes marcar «Soy mayor de edad (18+)»: esa declaración es obligatoria y la usamos ', { strong: 'solo para confirmar que eres mayor de edad' }, '. La fecha de nacimiento es opcional: puedes ingresarla en «Mi cuenta», se usa para estadísticas y no se muestra a nadie.'],
        },
      ],
    },
    {
      heading: '4. Tu cuenta',
      blocks: [
        {
          kind: 'list',
          items: [
            ['Eres responsable de la actividad de tu cuenta y de custodiar tu contraseña.'],
            [
              'Toda cuenta nueva queda ',
              { strong: 'pendiente' },
              ' hasta que la persona administradora la aprueba; podemos aprobar o rechazar solicitudes y no garantizamos que se apruebe una cuenta.',
            ],
            ['Puedes eliminar tu cuenta cuando quieras desde ', { code: '/cuenta' }, ', con las condiciones de la política de privacidad.'],
            ['Podemos suspender o eliminar cuentas que incumplan estos términos o pongan en riesgo el servicio.'],
          ],
        },
      ],
    },
    {
      heading: '5. Contenido que subes',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Eres responsable de los datos, fotos y archivos que subes. Sube solo contenido que tengas derecho a usar. No subas fotos en las que aparezcan otras personas, en especial menores. Nos otorgas únicamente el permiso necesario para almacenar y mostrar tu contenido dentro del servicio.',
          ],
        },
      ],
    },
    {
      heading: `6. ${HP.p} compartidos`,
      blocks: [
        {
          kind: 'p',
          segments: [`Si compartes ${HP.una}, los demás miembros pueden ver lo que su rol permite, incluida la imagen ${HP.del}. Eres responsable de a quién invitas.`],
        },
      ],
    },
    {
      heading: '7. Escena con inteligencia artificial',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Es opcional y requiere tu consentimiento explícito, el consentimiento único de funciones de IA (Escena, Asistente y Sugerencias), que das con la casilla del registro o después y que puedes activar o retirar cuando quieras en «Mi perfil › Inteligencia artificial»; está descrito en la política de privacidad (proveedores, datos enviados y cuándo). Los dos proveedores (Vertex AI y Gemini Developer API) los opera Tipi con sus propias credenciales; no necesitas aportar una clave. La imagen generada es una representación artística y puede contener errores o no parecerse a tu mascota. La disponibilidad de la función depende de la configuración del servicio y puede cambiar o suspenderse.',
          ],
        },
      ],
    },
    {
      heading: '7.1 Asistente de IA y sugerencias',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Las funciones de IA (Escena, Asistente y Sugerencias) son opcionales: se activan o se retiran con el consentimiento único de «Mi perfil › Inteligencia artificial». Las respuestas del asistente son orientativas y las imágenes de la escena son una representación artística; ninguna sustituye al veterinario. El tratamiento y la conservación de los datos se describen en la sección 12 de la política de privacidad.',
          ],
        },
      ],
    },
    {
      heading: '8. Enlaces compartidos',
      blocks: [
        {
          kind: 'p',
          segments: ['Si generas un enlace público, cualquier persona que lo tenga puede ver su contenido. Eres responsable de decidir con quién lo compartes.'],
        },
      ],
    },
    {
      heading: '9. Uso aceptable',
      blocks: [
        {
          kind: 'p',
          segments: ['No uses Tipi para actividad ilícita, para intentar acceder a cuentas ajenas, para sobrecargar el servicio ni para eludir sus límites o controles de seguridad.'],
        },
      ],
    },
    {
      heading: '10. Pagos',
      blocks: [{ kind: 'p', segments: ['Tipi no procesa pagos ni suscripciones.'] }],
    },
    {
      heading: '11. Disponibilidad y responsabilidad',
      blocks: [
        {
          kind: 'p',
          segments: [
            'El servicio se ofrece «tal cual», sin garantía de disponibilidad continua. Haz respaldos de tus datos con la función de exportación de la cuenta (las fotos y archivos no van en el respaldo; de cada mascota solo viaja la dirección del avatar si la escribiste, no la imagen).',
          ],
        },
      ],
    },
    {
      heading: '12. Cambios y terminación',
      blocks: [
        {
          kind: 'p',
          segments: ['Podemos actualizar estos términos; la fecha de arriba indica la última versión. Puedes dejar de usar Tipi y eliminar tu cuenta en cualquier momento.'],
        },
      ],
    },
    {
      heading: '13. Ley aplicable y contacto',
      blocks: [{ kind: 'p', segments: ['Ley y foro aplicables: {jurisdiction}. Contacto: {contact}.'] }],
    },
  ],
};
