/**
 * Contenido de la Política de privacidad pública (`/privacidad`). Texto movido sin cambios desde `PrivacyPolicyPage.tsx` (INV-LEG13-002); los literales de responsable,
 * jurisdicción y contacto son los tokens `{owner}`, `{jurisdiction}` y `{contact}` (metadatos en `src/domain/legal/legal-documents.ts`).
 *
 * @implements REQ-LEG13-001, REQ-LEG13-003, INV-LEG13-002, REQ-LEG13-006, REQ-TIP13-003
 */
import type { LegalDocumentContent } from './legal-segments.ts';
import { HOUSEHOLD_PHRASE as HP } from '../../terms.ts';

export const PRIVACY_CONTENT: LegalDocumentContent = {
  title: 'Política de privacidad de Tipi',
  sections: [
    {
      heading: '1. Quién es el responsable',
      blocks: [
        {
          kind: 'p',
          segments: [
            'El responsable del tratamiento de tus datos es {owner}. Para cualquier consulta sobre privacidad, escribe a {contact}. Esta política se rige por la jurisdicción de {jurisdiction}.',
          ],
        },
      ],
    },
    {
      heading: '2. Qué es Tipi',
      blocks: [
        {
          kind: 'p',
          segments: [
            `Tipi es una herramienta de registro personal para llevar la salud y los datos biométricos de tus mascotas: fichas, registros clínicos, archivos, fotos y, de forma opcional, funciones con inteligencia artificial: una escena ${HP.del} en pixel art, un asistente de IA para consultar el historial de tus mascotas y un espacio de sugerencias. Es informativa y no sustituye la consulta, el diagnóstico ni el tratamiento de un veterinario.`,
          ],
        },
      ],
    },
    {
      heading: '3. Qué datos tratamos',
      blocks: [
        {
          kind: 'list',
          items: [
            [
              { strong: 'Cuenta' },
              ': nombre de usuario, contraseña (guardada solo de forma protegida, nunca en claro), nombre para mostrar, correo (obligatorio para crear la cuenta), idioma y zona horaria. El correo es único en todo el sistema: no puede haber dos cuentas con el mismo correo. Una cuenta puede tener hasta dos correos (el local y el de Google, si lo vinculas), y en «Mi cuenta» eliges cuál es tu correo principal; ninguno se borra al vincular Google. Si te registras con Google, usamos tu identificador de cuenta de Google (no tu contraseña de Google) y el correo verificado para crear tu cuenta. Si la administración restablece tu contraseña, la clave temporal caduca a las 24 horas y debes cambiarla obligatoriamente en el primer acceso.',
            ],
            [
              { strong: 'Fecha de nacimiento (opcional)' },
              ': la ingresas tú, si quieres, en «Mi cuenta»; no se pide al registrarte. La usamos para estadísticas. Nunca es pública ni aparece en el panel de administración.',
            ],
            [
              { strong: `Mascotas y ${HP.s}` },
              `: fichas, registros de salud, archivos y fotos que subes tú, y la composición de tu ${HP.s} y de sus miembros.`,
            ],
            [
              { strong: 'Registros técnicos y de auditoría' },
              ': un registro de acciones de la cuenta (por ejemplo, la eliminación), identificado con un seudónimo y no con tus datos directos; un registro de las acciones de la administración del servicio, sin correo ni identificador de Google; y los intentos de generación de escena, con el modelo, la región y la cuenta que los inició.',
            ],
            [
              { strong: 'Declaración de mayoría de edad' },
              ': la fecha en que declaraste ser mayor de edad y la versión del texto vigente en ese momento. La declaración 18+ es la que se pide al registrarte. Si ingresas tu fecha de nacimiento (opcional, en «Mi cuenta»), la usamos para estadísticas y la guardamos completa mientras exista tu cuenta. No pedimos documento de identidad. La declaración y la fecha de nacimiento se eliminan junto con tu cuenta; quedan solo las copias técnicas de respaldo, que se conservan 14 días, y los registros de auditoría, que se conservan 24 meses (plazos sujetos a revisión legal). No se incluyen en el respaldo que descargas.',
            ],
            [
              { strong: 'Técnicos' },
              ': cookies de sesión y de inicio de sesión (ver sección 8) y datos mínimos de funcionamiento y seguridad del servicio, como la dirección IP para limitar abusos. Datos técnicos de funcionamiento y seguridad de tu cuenta: los usamos para proteger el servicio y para medir su uso con cifras agregadas que no identifican a nadie. Base: ejecutar el servicio y la seguridad de tu cuenta.',
            ],
          ],
        },
      ],
    },
    {
      heading: '4. Para qué los usamos',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Para crear y mantener tu cuenta, mostrarte tus mascotas y registros, permitir compartir información cuando tú lo decides, mantener el servicio seguro y medir el uso agregado del servicio. No vendemos tus datos, no hacemos publicidad ni usamos analítica de terceros.',
          ],
        },
      ],
    },
    {
      heading: '5. Cuentas en revisión',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Toda cuenta nueva queda en estado «pendiente» hasta que una persona administradora la aprueba. Mientras está pendiente no se abre sesión. Si se rechaza, la cuenta no obtiene acceso. Esta revisión la hace una persona administradora sobre los datos de la solicitud (nombre de usuario, fecha y método de registro).',
          ],
        },
      ],
    },
    {
      heading: `6. Inteligencia artificial: la escena ${HP.del} (opcional)`,
      blocks: [
        {
          kind: 'p',
          segments: [
            'La generación de la escena es opcional y ',
            { strong: 'solo funciona con tu consentimiento explícito' },
            ', que das con la casilla única de funciones de IA al registrarte (o después, desde «Mi perfil › Inteligencia artificial») y que se vuelve a pedir cada vez que cambia el texto del aviso o el proveedor. Puedes retirarlo en cualquier momento desde «Mi perfil › Inteligencia artificial»; al retirarlo se borran de inmediato las imágenes de la escena de nuestro almacenamiento.',
          ],
        },
        {
          kind: 'p',
          segments: [
            'Tipi puede usar ',
            { strong: 'dos proveedores' },
            ' de Google, y solo se usa uno por generación, el que tenga activo la administración del servicio:',
          ],
        },
        {
          kind: 'list',
          items: [
            [
              { strong: 'Google Cloud Vertex AI' },
              ' (modelo de imágenes Gemini), operado por Tipi desde su proyecto de Google Cloud.',
            ],
            [
              { strong: 'Gemini Developer API' },
              ' (API de desarrollador de Google, modelo de imágenes Gemini), operada por Tipi con la clave operativa del servicio, que Tipi gestiona en un gestor de secretos en la nube. Es una clave de Tipi: ',
              { strong: 'no necesitas aportar ninguna clave propia' },
              ' y nunca se te pide una.',
            ],
          ],
        },
        {
          kind: 'p',
          segments: [
            'Cada proveedor tiene su propio aviso y su propio consentimiento. Si cambia el proveedor o el texto del aviso, se te pide consentir de nuevo antes de volver a generar.',
          ],
        },
        {
          kind: 'p',
          segments: [{ strong: 'Qué se envía al proveedor activo, y cuándo:' }, ' al generar o regenerar la escena, Tipi envía:'],
        },
        {
          kind: 'list',
          ordered: true,
          items: [
            [
              `la foto de tu ${HP.s}, si la subiste y consentiste, `,
              { strong: 'solo cuando la escena se genera desde cero' },
              ` (primera generación, cambio de la foto ${HP.del} o regeneración completa); en los cambios parciales (incrementales) no se vuelve a enviar;`,
            ],
            ['la foto de cada mascota de la que eres Propietario Legal, si consentiste y cuando la escena incluye o conserva a la mascota;'],
            ['la imagen de la escena anterior, cuando solo se cambian algunas mascotas;'],
            [
              'un texto técnico con las instrucciones y la especie, la raza y el sexo de cada mascota; cuando la especie es «otra», también el nombre de especie que escribiste;',
            ],
            [
              { strong: 'la biografía de cada mascota' },
              ' (el texto libre de su ficha, depurado de caracteres especiales y limitado a 280 caracteres), tanto de las mascotas con foto como de las que no la tienen. Solo se envía si la persona propietaria de la mascota ha dado su consentimiento para las fotos de sus mascotas; si no lo ha dado, la biografía no sale. Esta condición aplica también a las mascotas sin foto. Lo que escribas en la biografía viaja al proveedor: no escribas ahí datos que no quieras compartir.',
            ],
          ],
        },
        {
          kind: 'p',
          segments: [
            { strong: 'Qué no se envía' },
            ': nombres de mascotas ni de personas, número de microchip, correo, fechas de nacimiento ni datos clínicos de la ficha. Antes de enviar una foto, Tipi elimina sus metadatos (por ejemplo, la ubicación GPS), pero el contenido visual de la imagen llega tal cual al proveedor. La biografía se guarda en la ficha de la mascota, pero no se copia en los registros de escena ni en los intentos de escena: viaja de forma transitoria en la petición.',
          ],
        },
        {
          kind: 'p',
          segments: [
            { strong: 'No subas fotos con personas' },
            `: Tipi no detecta personas, y las fotos pueden mostrar a alguien sin que lo notes, en especial menores. La imagen ${HP.del} la ven todos los miembros activos ${HP.del}.`,
          ],
        },
        {
          kind: 'p',
          segments: [
            { strong: 'Dónde se procesa y cuánto se conserva' },
            ': depende del proveedor y de su configuración. Con Vertex AI, la región depende del modelo activo: con gemini-2.5-flash-image, la región us-central1 (Iowa, EE. UU.); con gemini-3.1-flash-image, la región «global», en la que el procesamiento no queda fijado a una región ni a un país. En ambos casos supone una transferencia internacional de tus imágenes. Con Gemini Developer API, la región de procesamiento y el régimen de datos de ese proveedor están pendientes de confirmación y de validación legal; Tipi no afirma aquí una región. La retención por parte de Google, el uso de tus imágenes para entrenar modelos y las condiciones según el tipo de cuenta del proveedor se rigen por las condiciones de Google y están ',
            { strong: 'pendientes de validación legal' },
            '; Tipi no controla la copia que recibe el proveedor.',
          ],
        },
        {
          kind: 'p',
          segments: [
            { strong: 'Sin respaldo' },
            `: la foto ${HP.del} y las escenas generadas no se incluyen en el respaldo de la cuenta ni se restauran al importarlo. Tampoco se incluyen las imágenes de las mascotas ni los archivos clínicos; el respaldo solo lleva, si la escribiste en la ficha, la dirección (URL) del avatar de cada mascota, no la imagen.`,
          ],
        },
      ],
    },
    {
      heading: '7. Enlaces compartidos',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Puedes generar un enlace público de solo lectura (',
            { code: '/shared/:token' },
            ') para enseñar un resumen clínico a un veterinario o a otra persona. Quien tenga el enlace puede verlo sin iniciar sesión. Compártelo solo con quien quieras. Un enlace caduca a los 1, 7 o 30 días que elijas, y quien lo creó puede revocarlo en cualquier momento. El número de microchip y los archivos clínicos solo se incluyen si marcas esas casillas al crear el enlace.',
          ],
        },
      ],
    },
    {
      heading: '8. Cookies',
      blocks: [
        { kind: 'p', segments: ['Usamos solo cookies técnicas estrictamente necesarias:'] },
        {
          kind: 'list',
          items: [
            [{ code: 'argos_session' }, ': mantiene tu sesión abierta.'],
            [{ code: 'argos_oauth' }, ': acompaña el flujo de inicio de sesión con Google.'],
            [{ strong: 'Estado de tu solicitud de registro' }, ': una cookie técnica de un solo propósito, con un identificador aleatorio que no contiene tus datos, que solo te deja consultar el estado de tu solicitud de registro; dura hasta 14 días, se borra al iniciar sesión y solo la envía tu navegador a esa consulta.'],
            [{ code: 'argos_admin_session' }, ': mantiene la sesión de la administración del servicio. Solo la usa la administración.'],
            [
              { code: 'argos_admin_oauth' },
              ': acompaña el inicio de sesión de la administración con Google (de un solo uso). Solo la usa la administración.',
            ],
          ],
        },
        {
          kind: 'p',
          segments: ['No usamos cookies de publicidad ni de analítica de terceros (ni Google Analytics, ni Meta Pixel, ni similares).'],
        },
      ],
    },
    {
      heading: '9. Con quién compartimos datos',
      blocks: [
        {
          kind: 'list',
          items: [
            ['Con el proveedor de inteligencia artificial activo, solo lo descrito en la sección 6 y solo con tu consentimiento.'],
            [
              'Con el proveedor de infraestructura en la nube en el que funciona Tipi (almacenamiento y base de datos) y con Google para el inicio de sesión con Google.',
            ],
            [
              'No vendemos ni cedemos tus datos con fines comerciales. No procesamos pagos ni suscripciones. Existe una lista opcional de Novedades: solo recibe sus correos quien la activa al registrarse o en Mi cuenta, y puedes darte de baja con un clic.',
            ],
          ],
        },
      ],
    },
    {
      heading: '10. Tus derechos y cómo eliminar tus datos',
      blocks: [
        {
          kind: 'list',
          items: [
            ['Puedes ver y corregir tus datos y los de tus mascotas desde la aplicación.'],
            [
              'Puedes ',
              { strong: 'eliminar tu cuenta y tus datos' },
              ' desde la sección «Cuenta» (',
              { code: '/cuenta' },
              `, zona de peligro). Si tu cuenta usa contraseña, debes confirmar con tu contraseña, escribir la frase de confirmación y haber descargado antes el respaldo de la cuenta. Si tu cuenta se creó con Google (sin contraseña), confirmas de nuevo con Google y escribes la frase de confirmación; descargar el respaldo es opcional. La eliminación borra tu cuenta, tus mascotas con sus registros, tus archivos, fotos y avatares y tus sesiones. Si eres propietario de ${HP.una} y su único miembro activo, ${HP.la} se elimina con la cuenta. La eliminación se bloquea mientras seas propietario de ${HP.una} con otros miembros activos o tengas mascotas asignadas a ${HP.una} con otros miembros activos: antes debes transferirlas o desasignarlas.`,
            ],
            [
              { strong: 'Registro mínimo de cuentas eliminadas' },
              '. Cuando una cuenta se elimina (por ti desde «Cuenta» o por la administración del servicio) conservamos, durante 36 meses desde la baja, un registro mínimo: el nombre de usuario, la fecha y hora de la solicitud de registro, la fecha y hora de aceptación (si la hubo), la fecha de la baja y el canal de la baja (por la administración o por el portal web). No guarda correo, fecha de nacimiento, edad, mascotas, hogares, dirección IP ni el identificador interno de la cuenta, y solo lo consulta la administración del servicio. Pasados los 36 meses se borra; las copias de respaldo que lo contengan (volcados, recuperación a un punto en el tiempo y scripts de migración) se purgan a los 14 días.',
            ],
            [
              { strong: 'Reserva del nombre de usuario' },
              '. Para evitar que otra persona se haga pasar por ti, el nombre de usuario de una cuenta eliminada queda reservado durante esos mismos 36 meses y no puede registrarse de nuevo; se libera cuando se borra el registro mínimo. Se conserva en claro durante ese plazo, como dato mínimo necesario para impedir su reutilización.',
            ],
            [
              'Restos técnicos pueden permanecer en respaldos internos temporales con retención acotada que se purgan automáticamente.',
            ],
            ['También puedes pedir la eliminación o consultar tus datos escribiendo a {contact}.'],
            ['Los derechos concretos que te asisten, y los plazos de respuesta, dependen de {jurisdiction}.'],
          ],
        },
      ],
    },
    {
      heading: '11. Mayoría de edad y supresión de cuentas de menores',
      blocks: [
        { kind: 'p', segments: ['Tipi está dirigido a personas ', { strong: 'mayores de 18 años' }, '.'] },
        {
          kind: 'p',
          segments: [
            'Para registrarte, con usuario y contraseña o con Google, debes marcar la casilla «Soy mayor de edad (18+)». El servidor rechaza el registro si no la marcas, y guarda con tu cuenta la fecha de la declaración y la versión del texto. Pedimos un correo obligatorio, único en todo el sistema (dos correos por cuenta como máximo, el local y el de Google, con correo principal elegible en «Mi cuenta»). El registro no pide fecha de nacimiento: la fecha es opcional y la ingresas tú en «Mi cuenta». No pedimos ni verificamos documento de identidad. Las cuentas creadas antes de que existiera esta casilla siguen funcionando y no se les exige una declaración retroactiva.',
          ],
        },
        {
          kind: 'p',
          segments: [
            'Si crees que una cuenta pertenece a una persona menor de 18 años, escribe a {contact} indicando la cuenta (nombre de usuario). El responsable del servicio revisará la solicitud y, si se confirma, procederá a la supresión de la cuenta y sus datos. Para revisar la solicitud no pediremos documentos de identidad de la persona menor ni de nadie más: usaremos solo los datos de la cuenta y de tu mensaje, que conservaremos únicamente el tiempo necesario para atenderla. Además, la propia persona titular puede eliminar su cuenta directamente desde ',
            { code: '/cuenta' },
            ' (sección 10).',
          ],
        },
      ],
    },
    {
      heading: '12. Inteligencia artificial y correo electrónico: tratamiento y conservación de datos',
      blocks: [
        {
          kind: 'list',
          ordered: true,
          items: [
            [{ strong: 'Proveedor y lugar' }, '. El procesamiento de inteligencia artificial lo realiza Google (Vertex AI) en la ubicación «global» de Google Cloud, en la que el procesamiento no queda fijado a una región ni a un país; puede realizarse en Estados Unidos u otros países donde Google opera, lo que supone una transferencia internacional. Tipi guarda sus propios datos en Estados Unidos (Ohio).'],
            [{ strong: 'Asistente' }, '. Se envía un resumen clínico de la mascota sin su nombre propio ni el tuyo, sin tu correo ni datos de otras mascotas. Tipi guarda en sus servidores tus preguntas y las respuestas, separadas por mascota, hasta 10 mensajes o 30 días, lo que se cumpla primero (valores configurables por el equipo de Tipi); luego se borran solas. Se borran de inmediato cuando retiras tu consentimiento de IA, cuando dejas de tener acceso a esa mascota (por ejemplo, si sales del hogar o te quitan el acceso, o si la mascota se elimina o se transfiere) y cuando eliminas tu cuenta, y puedes borrarlas tú cuando quieras. Se guardan en Tipi, no en tu navegador. Además, se cuenta cuántas preguntas haces por día y por mes; ese contador se borra a los 62 días o cuando eliminas tu cuenta.'],
            [{ strong: 'Sugerencias' }, '. Se guarda el texto de tu sugerencia y un vector numérico derivado de ella durante 12 meses o hasta que elimines tu cuenta; luego se borra. El equipo de Tipi la ve sin tu nombre ni tu correo. Si se agrupó con otras, lo derivado de la tuya (el vector y el título automático) se elimina contigo; el grupo solo se mantiene mientras otras personas conserven sugerencias en él. Puedes borrar tus sugerencias cuando quieras. Si retiras tu consentimiento de IA, tus sugerencias ya enviadas se conservan hasta 12 meses, salvo que las borres o elimines tu cuenta; lo que la IA derivó de ellas (el vector y el título automático) se elimina.'],
            [{ strong: 'Entrenamiento' }, '. Google no usa estos datos para entrenar ni ajustar sus modelos sin permiso previo; Tipi no ha dado ese permiso.'],
            [{ strong: 'Registros del proveedor' }, '. Google puede registrar preguntas y respuestas para detectar abusos y conservarlas hasta 90 días en la ubicación donde se procesan. Tipi no puede borrarlas antes.'],
            [{ strong: 'Consentimiento' }, '. Es un único consentimiento para las tres funciones de IA (Escenas, Asistente y Sugerencias): lo das con la casilla del registro o después, y puedes activarlo o retirarlo cuando quieras en «Mi perfil › Inteligencia artificial». Se guarda mientras tengas cuenta y se borra al eliminarla. Si el aviso cambia, te lo volveremos a pedir.'],
            [{ strong: 'Copias y registros de Tipi' }, '. Si borras tus preguntas o eliminas tu cuenta, el dato puede seguir en las copias de seguridad de la base de datos durante hasta 14 días después de ese borrado. El proveedor de la base de datos conserva además un historial de cambios de hasta 6 horas para poder recuperar la base ante un fallo. Transcurridos esos plazos, el dato ya no se conserva en Tipi ni en sus copias. Tipi conserva registros técnicos de funcionamiento durante 30 días, sin el texto de tus preguntas ni de tus sugerencias.'],
            [{ strong: 'Eliminar tu cuenta' }, ' borra tus preguntas y respuestas del asistente, tus sugerencias, tu consentimiento y tus contadores de uso en Tipi (la copia técnica del proveedor sigue el plazo del punto 5).'],
            [{ strong: 'Descarga de tus datos' }, '. La exportación que descargas desde tu cuenta incluye tus mascotas y sus registros; no incluye tu historial del asistente, tus sugerencias, tu consentimiento ni tus contadores de uso.'],
            [{ strong: 'Correo electrónico (invitaciones y verificación)' }, '. Cuando alguien te invita a Tipi o cuando confirmas tu correo, el mensaje se envía con el proveedor de correo Resend, que recibe tu dirección, el nombre y el usuario de quien te invita y el enlace; el correo no lleva datos de mascotas. Según el proveedor, sus datos se almacenan en Estados Unidos y las transferencias desde la Unión Europea y el Reino Unido se amparan en su acuerdo de tratamiento de datos y cláusulas contractuales tipo; el proveedor puede conservar registros de entrega según su propia política, que Tipi no controla.'],
            [{ strong: 'Qué guarda Tipi del correo' }, '. De una invitación Tipi no guarda la dirección del invitado: solo una huella irreversible (HMAC con clave propia) para comprobar que coincide y el resumen del enlace, que vale una sola vez. Quien invita ve la invitación con un código, no con el correo. Las invitaciones se borran 7 días después de vencer (plazo ajustable por el equipo de Tipi) y, mientras la solicitud de la persona invitada esté en revisión, se conserva solo el vínculo «Invitado por». Los enlaces de verificación se borran a los 30 días.'],
            [{ strong: 'Supresión' }, '. Si eliminas tu cuenta, las invitaciones que enviaste quedan revocadas, dejan de apuntar a ti y su huella del correo se anula, y se borran tus enlaces de verificación. Si te invitaron, el vínculo con quien te invitó deja de apuntar a tu cuenta.'],
            // BORRADOR 023 (C1 ALTA de /rama, directiva 258 de Neo): los seis puntos siguientes estan pendientes de revision de Neo en la revision de cierre de 023 (antes de T3624); no son texto definitivo. El aviso visible se retira en la tarea T3808, antes de activar el proveedor real (T3624).
            [{ strong: 'Borrador pendiente de revisión' }, '. Los seis puntos siguientes (restablecimiento de clave, avisos de cuenta, resumen a administradores, plazo de los enlaces, correo de notificaciones de mascotas y lista de Novedades) son un borrador que el responsable del servicio debe revisar antes de activar el envío real de correos; este aviso se retira en la tarea T3808, antes de activar el proveedor real (T3624).'],
            [{ strong: 'Correo para restablecer tu clave' }, '. Si pides restablecer tu clave, escribes tu correo y, si corresponde a una cuenta activa con correo verificado, Tipi envía con Resend un mensaje con un enlace de un solo uso que vale 30 minutos (valor ajustable por el equipo de Tipi) y solo sirve el último que pidas. Se envía a la dirección que escribiste, que debe ser tuya; si es la de Google, el mensaje te indica que entres con Google y no lleva enlace. La respuesta de la página es siempre la misma, exista o no la cuenta. De ese enlace Tipi guarda solo una huella irreversible (nunca el enlace ni tu clave), y al usarlo se cierran todas tus sesiones. Para limitar abusos se cuentan las peticiones por conexión y por huella del correo (HMAC), solo en memoria y sin guardarlas en disco. Base: ejecutar el servicio y proteger tu cuenta.'],
            [{ strong: 'Avisos de cuenta' }, '. Tipi envía a tu correo principal avisos de seguridad y de estado de la cuenta, no publicitarios: aprobación o rechazo de tu registro, cambio de tu clave (con la fecha, la hora y si se cerraron todas tus sesiones o solo las otras), vinculación de tu cuenta de Google y eliminación de tu cuenta. Llevan texto fijo y no incluyen datos de tus mascotas ni tu clave. Base: ejecutar el servicio y la seguridad de tu cuenta; no requieren consentimiento de mercadeo porque no lo son. Tipi no guarda el cuerpo de estos correos; Resend conserva sus registros de entrega según su política.'],
            [{ strong: 'Resumen a administradores' }, '. Cuando hay solicitudes de registro pendientes, Tipi puede enviar a las personas con rol de administración un resumen con la cantidad de solicitudes (apagado por defecto y con un tope de envíos por instancia). No incluye nombres ni correos de quienes se registran. Base: la función administrativa del servicio.'],
            [{ strong: 'Cuánto duran los enlaces de restablecimiento' }, '. Los registros de enlaces de restablecimiento (solo su huella) se borran 7 días después de vencer o, si se usaron o se reemplazaron, 7 días después de crearse como máximo; cambiar tu clave o tu correo, o eliminar tu cuenta, los invalida o los borra antes. Pueden persistir en las copias de seguridad hasta 14 días más, como el resto de los datos.'],
            [{ strong: 'Correo de notificaciones de mascotas' }, '. Es un canal de correo independiente de las notificaciones de la app: si un tema está activo en Mi cuenta → Preferencias de correo (puedes activarlo o desactivarlo cuando quieras), Tipi te escribe a tu correo principal verificado aunque ese mismo aviso esté apagado dentro de la app, y no depende de él. Los temas son avisos sobre tus mascotas y tu hogar (por ejemplo, que alguien dejó un contacto desde la ficha QR de una mascota). El mensaje lleva el nombre de la mascota, tu usuario y un enlace a Tipi; no lleva los datos de quien dejó el contacto, el número de microchip ni datos clínicos. Se envía con Resend, que recibe tu dirección, tu usuario, el nombre de la mascota y el enlace, bajo las mismas condiciones del proveedor descritas en el punto «Correo electrónico (invitaciones y verificación)». Tipi guarda tus preferencias mientras exista tu cuenta y las borra al eliminarla. Al preparar un envío guarda solo un registro mínimo (el identificador de tu cuenta, una clave para no repetir el aviso y la fecha de preparación) que se borra a los 45 días, o antes si eliminas tu cuenta; no guarda el cuerpo del mensaje. Puedes desactivar cualquier tema cuando quieras. Si tu dirección rebota de forma definitiva (rebote duro) o marcas un correo como spam (queja), Tipi deja de escribirte estos avisos de mascotas por correo (la misma supresión que aplica a la lista de Novedades); no afecta a restablecer clave ni verificación. Base: interés legítimo de seguridad de tu mascota; puedes desactivarlo cuando quieras.'],
            [{ strong: 'Lista de Novedades' }, '. Es una lista opcional de correos con novedades de Tipi. La casilla para recibirla viene sin marcar: solo te suscribes si la activas al registrarte o en Mi cuenta → Preferencias de correo. Cada correo de la lista lleva un enlace de baja y, además, la cabecera estándar de baja en un clic; también puedes darte de baja desde Mi cuenta. Si la dirección rebota de forma definitiva (rebote duro), Tipi la suprime y deja de escribirle por la lista. Si alguien marca como spam un correo de la lista, Tipi deja de escribirle a esa dirección por la lista y también deja de enviarle los avisos de mascotas por correo; no afecta a restablecer clave ni verificación. De la supresión Tipi guarda solo una huella irreversible de la dirección (HMAC con clave propia), nunca la dirección. Tipi conserva la prueba de tu suscripción mientras esté activa y hasta 730 días después de la baja. Las huellas de supresión y los eventos de entrega se guardan hasta 730 días desde el último evento, aunque borres tu cuenta, para no volver a escribir a una dirección que rebotó; nunca guardamos la dirección en claro. Se envía con Resend, que recibe tu dirección y el contenido del mensaje bajo las mismas condiciones del proveedor descritas en el punto «Correo electrónico (invitaciones y verificación)». Base: tu consentimiento, que puedes retirar cuando quieras.'],
          ],
        },
      ],
    },
    {
      heading: '13. Ficha QR de emergencia: datos de quien deja un contacto',
      blocks: [
        {
          kind: 'list',
          ordered: true,
          items: [
            [{ strong: 'Qué se guarda' }, '. Si encuentras una mascota y escaneas su código QR, la ficha pública te permite dejar, sin crear cuenta, tu nombre o apodo, un teléfono o correo y una nota opcional. Es voluntario: lo envías por tu propia iniciativa para que la familia de la mascota pueda contactarte.'],
            [{ strong: 'Para qué' }, '. Solo para que el propietario de la mascota y las personas con quienes comparte su propiedad puedan contactarte. No lo usamos para publicidad ni lo compartimos con otras empresas; solo lo guardan los proveedores que alojan el servicio (base de datos, servidores y copias de seguridad). Te avisamos por correo, aparte de las notificaciones de la app. Puedes ver y cambiar qué correos recibes en Mi cuenta → Preferencias de correo, donde también puedes desactivarlos cuando quieras.'],
            [{ strong: 'Quién lo ve' }, '. El propietario y los co-propietarios activos de esa mascota, que pueden marcarlo como leído o borrarlo. Nadie más, y tú no ves datos de la cuenta del propietario.'],
            [{ strong: 'Cuánto tiempo' }, '. 45 días desde que lo envías; después se borra automáticamente. También se borra si se elimina la mascota o la cuenta de su propietario sin co-propietarios. Si se borra antes, el dato puede seguir en las copias de seguridad de la base de datos hasta 14 días más.'],
            [{ strong: 'Límites' }, '. Hasta 3 envíos por hora desde una misma conexión y ficha, y 10 por día para cada mascota. Para aplicar el límite guardamos una huella irreversible de tu conexión (no tu dirección), que se elimina a las 2 horas.'],
            [{ strong: 'Tus derechos y cómo pedir el borrado' }, '. Puedes pedir que borremos tus datos antes de los 45 días: pídeselo a quien te contactó por el medio que te haya dado, o escribe a {contact} indicando lo que dejaste (nombre, contacto y fecha aproximada). El borrado automático a los 45 días es el límite máximo de conservación.'],
          ],
        },
      ],
    },
    {
      heading: '14. Cambios en esta política',
      blocks: [
        {
          kind: 'p',
          segments: [
            'Si cambiamos esta política, actualizaremos la fecha indicada al principio. Si el cambio afecta a la inteligencia artificial, se te pedirá un nuevo consentimiento antes de volver a generar.',
          ],
        },
      ],
    },
    {
      heading: '15. Contacto',
      blocks: [{ kind: 'p', segments: ['{owner} — {contact}.'] }],
    },
  ],
};
