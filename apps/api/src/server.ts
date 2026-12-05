import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { authRouter } from './routes/auth.js';
import { coreRouter } from './routes/core.js';
import { revenueRouter } from './routes/revenue.js';
import { communityRouter } from './routes/community.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const accessSecret = process.env.JWT_ACCESS_SECRET;
if (!accessSecret || accessSecret.length < 32) throw new Error('Set JWT_ACCESS_SECRET to a random secret of at least 32 characters.');

app.use(helmet());
app.use(cors({ origin: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'SMART AYAWASO API', mode: 'full' }));

app.use(authRouter);
app.use(coreRouter);
app.use(revenueRouter);
app.use(communityRouter);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err); res.status(500).json({ error: 'Unexpected server error' });
});
app.listen(port, () => console.log(`SMART AYAWASO API listening on ${port}`));
