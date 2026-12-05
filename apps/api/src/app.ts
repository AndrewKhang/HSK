// Dựng ứng dụng Fastify. Tách khỏi server.ts để test gọi trực tiếp bằng app.inject() (không mở cổng mạng).

import fs from 'node:fs';
import Fastify, { type FastifyServerOptions } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import helmet from '@fastify/helmet';
import staticFiles from '@fastify/static';
import { sql } from 'drizzle-orm';
import type { Db } from './db/client.ts';
import { userFromToken, SESSION_COOKIE } from './lib/auth.ts';
import { HttpError } from './lib/http.ts';
import { authRoutes } from './routes/auth.ts';
import { contentRoutes } from './routes/content.ts';
import { progressRoutes } from './routes/progress.ts';
import { adminRoutes } from './routes/admin.ts';
import { customRoutes } from './routes/custom.ts';

export type AppOptions = {
  db: Db;
  logger?: FastifyServerOptions['logger'];
  /** Thư mục build của web (apps/web/dist). Có thì phục vụ luôn giao diện → chỉ cần một container. */
  webDist?: string;
  cookieSecure?: boolean;
  /** Tắt giới hạn thử (dùng trong test). */
  rateLimit?: boolean;
  trustProxy?: boolean;
};

export async function buildApp(o: AppOptions) {
  const app = Fastify({ logger: o.logger ?? false, trustProxy: o.trustProxy ?? false, bodyLimit: 256 * 1024 });

  await app.register(cookie);
  await app.register(rateLimit, { global: false, ...(o.rateLimit === false ? { max: 1e9 } : {}) });
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
      },
    },
  });

  // Gắn user hiện tại (nếu có cookie hợp lệ) vào mọi request /api
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/')) req.user = await userFromToken(o.db, req.cookies[SESSION_COOKIE]);
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.status).send({ error: err.code ?? 'error', message: err.message, issues: (err as { issues?: unknown }).issues });
    }
    const e = err as { statusCode?: number; message?: string };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: 'error', message: e.message });
    req.log.error(err);
    return reply.code(500).send({ error: 'internal', message: 'Lỗi máy chủ' });
  });

  app.get('/api/health', async () => {
    await o.db.execute(sql`select 1`);
    return { ok: true };
  });

  authRoutes(app, o.db, o.cookieSecure ?? false);
  contentRoutes(app, o.db);
  progressRoutes(app, o.db);
  adminRoutes(app, o.db);
  customRoutes(app, o.db);
  
  // Giao diện web (SPA): file tĩnh + mọi đường dẫn khác /api trả index.html
  if (o.webDist && fs.existsSync(o.webDist)) {
    await app.register(staticFiles, { root: o.webDist, wildcard: false, maxAge: '1h' });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.header('cache-control', 'no-cache').sendFile('index.html');
      return reply.code(404).send({ error: 'not_found', message: 'Không tìm thấy' });
    });
  } else {
    app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found', message: 'Không tìm thấy' }));
  }

  return app;
}
