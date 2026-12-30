import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, type FieldErrors } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Rota não encontrada.'));
};

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    const fields: FieldErrors = {};
    for (const issue of err.issues) fields[issue.path.join('.')] ??= issue.message;
    return new AppError(422, 'VALIDATION_ERROR', 'Confira os dados informados.', fields);
  }

  // Erros do body-parser, como JSON malformado ou corpo grande demais.
  const status = (err as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError(status, 'BAD_REQUEST', 'Requisição inválida.');
  }

  logger.error({ err }, 'erro não tratado');
  return new AppError(500, 'INTERNAL_ERROR', 'Erro interno. Tente novamente em instantes.');
}

// O Express identifica o tratador de erros pelos quatro parâmetros.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const { status, code, message, fields } = toAppError(err);
  res.status(status).json({ error: { code, message, fields } });
};
