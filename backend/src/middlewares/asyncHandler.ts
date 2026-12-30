import type { Request, RequestHandler, Response } from 'express';

/** O Express 4 não captura rejeições de handlers async; isto as envia ao errorHandler. */
export const asyncHandler =
  (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    handler(req, res).catch(next);
  };
