/**
 * Render del contenido legal estructurado (Feature 013, D13-01): bloques y segmentos de `content/legal/` con `LegalLayout`/`LegalSection`/`LegalList`.
 * Sin HTML crudo, sin Markdown ni parser; sin sesión ni API (REQ-LEG13-004). Los tokens `{owner}`, `{jurisdiction}` y `{contact}` se resuelven desde los metadatos.
 *
 * @implements REQ-LEG13-001, REQ-LEG13-003, REQ-LEG13-004, INV-LEG13-002
 */
import type { LegalDocumentMeta } from '../../../domain/legal/legal-documents.ts';
import { resolveTokens, type Block, type LegalDocumentContent, type Segment } from '../content/legal/legal-segments.ts';
import { LegalLayout, LegalList, LegalSection } from './LegalLayout.tsx';

function Segments({ segments, meta }: { readonly segments: readonly Segment[]; readonly meta: LegalDocumentMeta }): JSX.Element {
  return (
    <>
      {segments.map((segment, index) => {
        if (typeof segment === 'string') return resolveTokens(segment, meta);
        if ('strong' in segment) return <strong key={index}>{resolveTokens(segment.strong, meta)}</strong>;
        return <code key={index}>{resolveTokens(segment.code, meta)}</code>;
      })}
    </>
  );
}

function BlockView({ block, meta }: { readonly block: Block; readonly meta: LegalDocumentMeta }): JSX.Element {
  if (block.kind === 'p') {
    return (
      <p>
        <Segments segments={block.segments} meta={meta} />
      </p>
    );
  }
  return (
    <LegalList ordered={block.ordered === true}>
      {block.items.map((item, index) => (
        <li key={index}>
          <Segments segments={item} meta={meta} />
        </li>
      ))}
    </LegalList>
  );
}

export function LegalContent({ content, meta }: { readonly content: LegalDocumentContent; readonly meta: LegalDocumentMeta }): JSX.Element {
  return (
    <LegalLayout title={content.title} updated={meta.updatedAt}>
      {content.sections.map((section) => (
        <LegalSection key={section.heading} heading={section.heading}>
          {section.blocks.map((block, index) => (
            <BlockView key={index} block={block} meta={meta} />
          ))}
        </LegalSection>
      ))}
    </LegalLayout>
  );
}
