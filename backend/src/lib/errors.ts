export type FieldErrors = Record<string, string>;

/** Erro esperado, com código HTTP e mensagem que podem ser mostrados ao cliente. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: FieldErrors,
  ) {
    super(message);
  }
}

export const notFound = (message: string) => new AppError(404, 'NOT_FOUND', message);
