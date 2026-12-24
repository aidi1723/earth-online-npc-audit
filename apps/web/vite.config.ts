import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

/**
 * Stateless local dev proxy plugin so browser BYOK / Ollama / RSS requests
 * avoid CORS errors without logging or persisting any user data.
 */
function statelessProxyPlugin(): Plugin {
  return {
    name: 'npc-audit-stateless-proxy',
    configureServer(server) {
      server.middlewares.use('/api/proxy/chat', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method Not Allowed' });
          return;
        }
        try {
          const payload = await readJsonBody(req);
          const baseUrl = String(payload.baseUrl ?? '').trim();
          const apiKey = String(payload.apiKey ?? '').trim();
          const body = payload.body;

          if (!/^https?:\/\//i.test(baseUrl)) {
            sendJson(res, 400, { error: 'Invalid baseUrl protocol' });
            return;
          }

          const headers: Record<string, string> = {
            'Content-Type': 'application/json'
          };
          if (apiKey) {
            headers.Authorization = `Bearer ${apiKey}`;
          }

          const upstream = await fetch(baseUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
          });

          const text = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader(
            'Content-Type',
            upstream.headers.get('content-type') ?? 'application/json; charset=utf-8'
          );
          res.end(text);
        } catch (err) {
          sendJson(res, 502, {
            error: err instanceof Error ? err.message : 'Upstream proxy failed'
          });
        }
      });

      server.middlewares.use('/api/proxy/rss', async (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method Not Allowed' });
          return;
        }
        try {
          const reqUrl = new URL(req.url ?? '', 'http://localhost');
          const target = reqUrl.searchParams.get('url') ?? '';
          let parsed: URL;
          try {
            parsed = new URL(target);
          } catch {
            sendJson(res, 400, { error: 'Invalid RSS URL' });
            return;
          }
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            sendJson(res, 400, { error: 'Only http/https RSS URLs are allowed' });
            return;
          }

          const upstream = await fetch(parsed.toString(), {
            headers: {
              Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'
            }
          });
          const xml = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.end(xml);
        } catch (err) {
          sendJson(res, 502, {
            error: err instanceof Error ? err.message : 'RSS fetch failed'
          });
        }
      });
    }
  };
}

const isStandalone = process.env.VITE_STANDALONE === '1';

export default defineConfig({
  base: './',
  plugins: [react(), statelessProxyPlugin()],
  build: isStandalone
    ? {
        outDir: 'dist-standalone',
        emptyOutDir: true,
        assetsInlineLimit: 100_000_000,
        cssCodeSplit: false,
        rollupOptions: {
          output: {
            format: 'iife',
            inlineDynamicImports: true
          }
        }
      }
    : {
        outDir: 'dist',
        emptyOutDir: true
      },
  server: {
    port: 5173
  }
});
