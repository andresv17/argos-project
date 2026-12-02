/**
 * Sección «Sugerencias» (Feature 013, Bloque D, Q13-07): estado vacío estático, sin red ni datos.
 *
 * @implements REQ-ADM13-002, INV-ADM13-001
 */
export function SuggestionsPlaceholder(): JSX.Element {
  return (
    <section aria-labelledby="suggestions-heading" className="mt-6 max-w-3xl lg:max-w-none rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8">
      <h2 id="suggestions-heading" tabIndex={-1} className="break-words font-display text-2xl text-midnight focus:outline-none">
        Sugerencias
      </h2>
      <p className="mt-2 text-base text-text-primary">Aún no hay bandeja de sugerencias.</p>
      <p className="mt-1 text-sm text-text-muted">Cuando esté disponible, aquí podrás revisar lo que envíen las personas usuarias.</p>
    </section>
  );
}
