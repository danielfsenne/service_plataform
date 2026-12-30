import type { User } from '@prisma/client';
import type { Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors.js';
import type { AuthService } from '../services/authService.js';

export const SESSION_COOKIE = 'session';

export function readSessionToken(req: Request): string | undefined {
  return req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
}

/** Identifica a pessoa logada, se houver. As rotas decidem se o login é obrigatório. */
export const currentUser =
  (auth: AuthService): RequestHandler =>
  (req, res, next) => {
    const token = readSessionToken(req);
    if (!token) return next();
    auth.findUser(token).then((user) => {
      res.locals.user = user;
      next();
    }, next);
  };

export const userOf = (res: Response): User | null => (res.locals.user as User | undefined) ?? null;

export const viewerOf = (res: Response): string | null => userOf(res)?.id ?? null;

/** Para rotas que exigem login. */
export function currentUserId(res: Response): string {
  const id = viewerOf(res);
  if (!id) throw new AppError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');
  return id;
}
