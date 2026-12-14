import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mapGeminiError,
  researchDrugWithGemini,
  researchPatentWithGemini,
} from './server/gemini.ts';
import type { PatentSummary, QueryType } from './src/types/patent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_QUERY_TYPES = new Set<QueryType>([
  'drug',
  'patent-us',
  'patent-ep',
  'patent-wo',
  'patent-in',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    next();
  });

  app.options('/api/*', (_req, res) => {
    res.sendStatus(204);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/research/drug', async (req, res) => {
    try {
      const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const rawType = typeof req.body?.detectedType === 'string' ? req.body.detectedType : 'drug';

      if (!rawQuery || rawQuery.length > 160) {
        return res.status(400).json({
          error: 'Please enter a valid drug name or patent number (1–160 characters).',
        });
      }

      const detectedType: QueryType = ALLOWED_QUERY_TYPES.has(rawType as QueryType)
        ? (rawType as QueryType)
        : 'drug';

      const result = await researchDrugWithGemini(rawQuery, detectedType);
      return res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[api/research/drug] Error:', err);
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/research/patent', async (req, res) => {
    try {
      const patentNumber =
        typeof req.body?.patentNumber === 'string' ? req.body.patentNumber.trim() : '';

      if (!patentNumber || patentNumber.length > 80) {
        return res.status(400).json({
          error: 'A valid patent number is required.',
        });
      }

      const context = req.body?.context as
        | {
            genericName?: string;
            brandNames?: string[];
            company?: string | null;
            ndaNumbers?: string[];
            summary?: Partial<PatentSummary>;
          }
        | undefined;

      const detail = await researchPatentWithGemini(patentNumber, context);
      return res.json(detail);
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('[api/research/patent] Error:', err);
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Drug Patent Research server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
