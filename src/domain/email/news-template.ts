/**
 * Plantilla del aviso de Novedades (feature 023, Bloque F, R5, T3768; contrato `email-transactional` 0.1.3 APPROVED, familia `LIST`, plantilla `NEWS_PUBLISHED`; REQ-INV23-028, REQ-INV23-022). PURA: texto fijo con
 * campos sustituidos y escapados. Campos cerrados: `username` (saludo), `version`, `headline` (titulo de la version) y `newsLink` (`/novedades` del origen de la app). Sin el texto del aviso, sin otros datos del usuario.
 * Pie de baja visible de la lista (`buildListFooter`, enlace a `/baja-correo#token=...`).
 *
 * @implements REQ-INV23-028, REQ-INV23-022, INV-023-011
 */
import { buildListFooter } from './list-email-footer.ts';
import type { TransactionalEmailContent } from './transactional-templates.ts';

export const NEWS_PUBLISHED_FIELDS = ['username', 'version', 'headline', 'newsLink'] as const;

export class NewsTemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NewsTemplateError';
  }
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u00ad]/g;
const clean = (value: string, max: number): string => value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const NEWS_VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
export const NEWS_HEADLINE_MAX = 120;

/** Enlace de Novedades del origen de la app. */
export const newsLinkOf = (publicBaseUrl: string): string => `${publicBaseUrl.replace(/\/+$/, '')}/novedades`;

/** Construye el aviso; falla cerrado ante un campo faltante, extra, una version malformada o un enlace fuera del origen. */
export function buildNewsPublishedEmail(publicBaseUrl: string, fields: Readonly<Record<string, string>>, unsubscribePageUrl: string): TransactionalEmailContent {
  for (const key of Object.keys(fields)) if (!(NEWS_PUBLISHED_FIELDS as readonly string[]).includes(key)) throw new NewsTemplateError(`NEWS_PUBLISHED: campo fuera del catalogo (${key})`);
  for (const key of NEWS_PUBLISHED_FIELDS) if (typeof fields[key] !== 'string' || fields[key] === '') throw new NewsTemplateError(`NEWS_PUBLISHED: falta el campo ${key}`);
  const version = fields['version']!;
  if (!NEWS_VERSION.test(version)) throw new NewsTemplateError('NEWS_PUBLISHED: version malformada');
  const headline = clean(fields['headline']!, NEWS_HEADLINE_MAX);
  if (headline === '') throw new NewsTemplateError('NEWS_PUBLISHED: titulo vacio');
  const username = clean(fields['username']!, 60);
  const link = fields['newsLink']!;
  if (link !== newsLinkOf(publicBaseUrl)) throw new NewsTemplateError('NEWS_PUBLISHED: newsLink fuera del origen de la aplicacion');
  const footer = buildListFooter(unsubscribePageUrl);
  const subject = `Novedades de Tipi: versión ${version}`;
  const heading = `Novedades de Tipi, versión ${version}`;
  const lead = `Hola, ${username}.`;
  const body = `${headline.replace(/[.!?:;,\s]+$/, '')}. Conoce todo lo que cambió en la versión ${version}.`;
  const button = 'Ver las novedades';
  const text = [heading, '', lead, body, '', `${button}:`, link, '', footer.text].join('\n');
  const html = [
    '<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2a24;line-height:1.5">',
    '<p style="font-weight:700;color:#2f5d46">Tipi</p>',
    `<h1 style="font-size:20px">${escapeHtml(heading)}</h1>`,
    `<p>${escapeHtml(lead).replace(escapeHtml(username), `<strong>${escapeHtml(username)}</strong>`)} ${escapeHtml(body)}</p>`,
    `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#2f5d46;color:#ffffff;border-radius:8px;text-decoration:none">${button}</a></p>`,
    `<p>Si el botón no funciona, copia esta dirección en tu navegador:<br>${escapeHtml(link)}</p>`,
    `<p style="font-size:12px;color:#5a6a61">${footer.html}</p>`,
    '</body></html>',
  ].join('');
  return { subject, text, html };
}
