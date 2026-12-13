# Nota de /rama · localStorage del indicador de Novedades (feature 023, Bloque J)

Fecha: 2026-12-11 · Base: `8579974` · Solo documentación. No es dictamen jurídico: la revisa un abogado.
Decisión de Neo: el indicador de versión nueva guarda solo la versión vista en `localStorage`, clave `tipi.novedades.visto`.

Estado: el diseño está en `specs/023-invitaciones-carne-novedades-pulido/research.md` (T3710, §4, decisión 6). La implementación (T3714) aún no existe en `src/`, así que los puntos marcados «verificar en T3714» son de diseño y deben comprobarse en el código al implementar.

## 1. Qué dato se guarda y si es personal

- **Dato:** una sola clave, `tipi.novedades.visto`, con el valor MAYOR.MENOR.PARCHE de la última versión que la persona abrió en `/novedades` (por ejemplo `"1.3.0"`).
- **Dónde:** `localStorage` del navegador, en el dispositivo. Según el diseño no se envía al servidor ni se añade a ninguna petición (verificar en T3714).
- **Personal:** no es un dato personal por sí mismo. No contiene nombre, correo, identificador de cuenta, dirección IP ni nada que identifique a la persona. El número de versión es el mismo para todos los visitantes que hayan visto esa versión. Lo que sí es cierto es que queda en el dispositivo de la persona y, junto con el resto del navegador, podría asociarse a ella de forma indirecta, por eso conviene tratarlo con la misma prudencia que cualquier dato de almacenamiento local.
- **Lo que no debe contener nunca:** ni `usuario`, ni `sub`, ni correo, ni hogar, ni mascota, ni la versión de la cuenta. Si T3714 añadiera cualquiera de esos campos, esta nota deja de valer.

## 2. ¿Requiere mención en la Política de Privacidad?

**Sí, recomiendo mencionarlo.** Razones:

1. La sección 8 de `privacy-content.ts` (líneas 201-222) dice «Usamos solo cookies técnicas estrictamente necesarias» y enumera cuatro cookies. No menciona el almacenamiento del navegador. Tras la primera escritura en `localStorage` esa frase queda incompleta: el usuario lee «solo cookies» y el sitio escribe en su navegador otra cosa.
2. Desde el punto de vista de la normativa de almacenamiento en equipos terminales (artículo 5.3 de la Directiva ePrivacy, en España el artículo 22.2 de la LSSI-CE), la obligación de informar y la excepción de «estrictamente necesario» se aplican a la información guardada en el terminal, tenga o no carácter personal. Un aviso de «versión nueva» es una comodidad de interfaz, no un servicio que la persona haya pedido de forma expresa. Por eso es posible que la excepción no cubra este caso. **Esto lo decide el abogado.** Si concluye que no es estrictamente necesario, podría hacer falta consentimiento previo y no solo información, y eso cambiaría el diseño (por ejemplo, no escribir hasta que la persona acepte).
3. Coste mínimo: una frase en la sección 8.

**Consecuencia para el bump:** cambiar `privacy-content.ts` exige subir la versión legal (hoy `0.2.0` en `legal-documents.ts`, como ya marca la condición C-3 de R5). Se hace en el bump legal único de cierre, junto con los demás textos pendientes. No se edita en esta nota.

## 3. Texto exacto propuesto para la sección 8 (si el abogado lo confirma)

Añadir en `src/presentation/web/content/legal/privacy-content.ts`, sección `8. Cookies`, **después** del bloque `kind: 'p'` que dice «No usamos cookies de publicidad…» (o justo antes, según prefiera el abogado):

```text
Además de las cookies, Tipi guarda en el almacenamiento local de tu navegador una sola clave técnica, «tipi.novedades.visto», con el número de la última versión de Novedades que abriste (por ejemplo, 1.3.0). No contiene tu nombre, tu correo ni ningún identificador de tu cuenta, no se envía a nuestros servidores y solo sirve para mostrar el aviso «Nuevo» junto al enlace de Novedades. Puedes borrarla en cualquier momento borrando los datos del sitio en la configuración de tu navegador.
```

Notas de redacción para el abogado:
- El texto exacto de la clave `tipi.novedades.visto` debe coincidir con la implementación de T3714. Si la clave cambia, cambia el texto.
- «no se envía a nuestros servidores» es una afirmación de hecho. Solo puede publicarse si T3714 lo cumple (comprobar en código que no hay ninguna petición que lea o envíe ese valor).
- «borrando los datos del sitio» cubre el caso del borrado manual; si el navegador borra el almacenamiento en modo privado, la frase sigue siendo cierta.
- Si el abogado concluye que el dato exige consentimiento, el texto anterior no basta: habría que añadir el mecanismo de consentimiento antes de escribir.

## 4. Pasos para el cierre (sin ejecutarlos aquí)

1. T3714 implementa la clave con `try/catch` y sin escribir identificadores (verificar lo que dice la sección 1).
2. Abogado revisa esta nota y confirma si la excepción aplica (sección 2).
3. Si procede, el texto de la sección 3 entra en el bump legal único de cierre, con subida de versión legal.
4. Sin cambios en `privacy-content.ts` ni en la versión legal hasta esa orden de Neo.

Sin edición de `src/`, `tests/`, `contracts/`, `src/generated/**`, sin firmas, sin `[x]`, sin push.
