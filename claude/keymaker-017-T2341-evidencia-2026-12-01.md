# Evidencia keymaker 017 T2341 — «3.4.0 rechazado por build previa» (BAJA-3 del acta oracle)

Fecha: 2026-12-01. Base: HEAD 801b616 (build previa a la implementacion de T2344: el export aun emite 3.3.0).

## Comando exacto
```
S=<scratchpad>/arch-head          # fuera del repo; el arbol de trabajo no se toco
git archive HEAD | tar -x -C $S && ln -s <repo>/node_modules $S/node_modules
# sonda (zz-probe-340.spec.ts, solo en $S): exporta con ExportBackupUseCase (memoria, validBackupState),
# fuerza schemaVersion='3.4.0' y customParameters[*].occurredTime=null, e importa con ImportBackupUseCase
cd $S && npx vitest run tests/integration/persistence/zz-probe-340.spec.ts
```

## Salida real
```
PROBE export schemaVersion = 3.3.0
PROBE code = ERR-BACKUP-VERSION-UNSUPPORTED
 ✓ tests/integration/persistence/zz-probe-340.spec.ts (1 test)
 Test Files  1 passed (1) | Tests  1 passed (1)
```

## Conclusion
La build de HEAD (previa a 017/T2344) rechaza un sobre 3.4.0 con ERR-BACKUP-VERSION-UNSUPPORTED (la exportacion vigente es 3.3.0). El requisito de tasks.md queda demostrado para esta entrega. No es prueba permanente del repo: T2344 cambia ese comportamiento (el 3.4.0 pasara a aceptarse); una prueba permanente equivalente solo tendria sentido contra una build congelada, fuera del alcance de T2341.
