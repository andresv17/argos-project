/**
 * Modelo cerrado de contenido legal estructurado (Feature 013, D13-01): texto, énfasis (`strong`, `code`) y tokens de metadatos. Nunca HTML ni Markdown.
 * Tokens permitidos dentro de un texto: `{owner}`, `{jurisdiction}`, `{contact}` (resueltos por el render desde `LEGAL_DOCUMENTS`).
 *
 * @implements REQ-LEG13-001, REQ-LEG13-003
 */

export type Segment = string | { readonly strong: string } | { readonly code: string };

export type Block =
  | { readonly kind: 'p'; readonly segments: readonly Segment[] }
  | { readonly kind: 'list'; readonly ordered?: boolean; readonly items: readonly (readonly Segment[])[] };

export interface LegalSectionContent {
  readonly heading: string;
  readonly blocks: readonly Block[];
}

export interface LegalDocumentContent {
  readonly title: string;
  readonly sections: readonly LegalSectionContent[];
}

export const LEGAL_TOKENS = ['owner', 'jurisdiction', 'contact'] as const;
export type LegalToken = (typeof LEGAL_TOKENS)[number];

/** Sustituye los tokens `{owner}`, `{jurisdiction}` y `{contact}` de un texto. Función pura. */
export function resolveTokens(text: string, values: Readonly<Record<LegalToken, string>>): string {
  return text.replace(/\{(owner|jurisdiction|contact)\}/g, (_m, key: LegalToken) => values[key]);
}
