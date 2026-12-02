# Oracle 013 Bloque D, revalidacion 428cae6 (2026-11-28)
Veredicto: CUMPLE. H-1, H-2, H-3 cerrados. Sin hallazgos nuevos.
- H-1: onHashChange solo arma userNavRef si location.hash !== NEUTRAL_HASH; resto del flujo de foco intacto (consumeUserNav/markUserNav, replaceState sin armar).
- H-2: currentRef se escribe en useEffect([resolvedId]), declarado antes del efecto de rewrite; resolveHash lee el valor del commit previo.
- H-3: t1842 (4 casos) ejecuta el hook real con mini-runtime (vi.mock react) y doble de window; prueban comportamiento. package.json/package-lock sin cambios.
- Alcance: solo admin-sections.ts y t1842.
- Compuertas: tsc rc0; vitest t1841+t1842+t1404+t1528 4 archivos 66/66; verify-traceability 013 rc0. E2E no ejecutados.
Reserva menor (no bloqueante): el mini-runtime es casero; su fidelidad a React no se prueba, aceptable por no sumar dependencias.
