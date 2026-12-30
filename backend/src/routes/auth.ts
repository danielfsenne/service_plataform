import type { User } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { readSessionToken, SESSION_COOKIE, userOf } from '../middlewares/currentUser.js';
import { loginSchema, registerSchema, SESSION_DAYS, type AuthService } from '../services/authService.js';

const presentUser = ({ id, name, email }: User) => ({ id, name, email });

// httpOnly: scripts não leem o cookie. sameSite: outros sites não o enviam em POST, o que evita CSRF.
const cookieOptions = (req: Request) =>
  ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/api' }) as const;

export function authRouter(auth: AuthService, env: Env) {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 60_000,
    limit: env.NODE_ENV === 'test' ? 1000 : 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Aguarde um minuto.')),
  });

  const sendSession = (req: Request, res: Response, user: User, token: string) =>
    res
      .cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 })
      .json({ user: presentUser(user) });

  router.post('/register', limiter, asyncHandler(async (req, res) => {
    const { user, token } = await auth.register(registerSchema.parse(req.body));
    sendSession(req, res.status(201), user, token);
  }));

  router.post('/login', limiter, asyncHandler(async (req, res) => {
    const { user, token } = await auth.login(loginSchema.parse(req.body));
    sendSession(req, res, user, token);
  }));

  router.post('/logout', asyncHandler(async (req, res) => {
    const token = readSessionToken(req);
    if (token) await auth.logout(token);
    res.clearCookie(SESSION_COOKIE, cookieOptions(req)).status(204).end();
  }));

  // Sem login responde 200 com null: visitar o site sem conta não é um erro.
  router.get('/me', (_req, res) => {
    const user = userOf(res);
    res.json({ user: user && presentUser(user) });
  });

  return router;
}
