import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express, { Router } from 'express';

export type WebBundle = {
  router: Router;
  /** Hashes `'sha256-…'` dos `<script>` inline do index.html, para a CSP. */
  scriptHashes: string[];
};

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;

/** Hashes CSP dos scripts inline de um HTML (o do tema, que roda antes da primeira pintura). */
export function inlineScriptHashes(html: string): string[] {
  return [...html.matchAll(INLINE_SCRIPT)].map(
    ([, body]) =>
      `'sha256-${createHash('sha256')
        .update(body ?? '')
        .digest('base64')}'`,
  );
}

/**
 * Serve o build do frontend pela própria API (deploy de contêiner único, ADR-017).
 * Mesma origem para a SPA e para /api: o cookie de refresh SameSite=Strict continua valendo.
 */
export function createWebBundle(dir: string): WebBundle {
  const indexHtml = readFileSync(join(dir, 'index.html'), 'utf8');
  const router = Router();

  // Arquivos com hash no nome: cache longo. Arquivo inexistente sai do router e cai no 404 da API.
  router.use('/assets', express.static(join(dir, 'assets'), { immutable: true, maxAge: '1y' }));
  router.use('/assets', (_req, _res, next) => next('router'));
  router.use(express.static(dir, { index: false, maxAge: '1h' }));

  // SPA: qualquer GET fora de /api devolve o index.html, sem cache.
  router.get(/^(?!\/api(?:\/|$)).*/, (req, res, next) => {
    if (!req.accepts('html')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(indexHtml);
  });

  return { router, scriptHashes: inlineScriptHashes(indexHtml) };
}
