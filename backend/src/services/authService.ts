import { createHash, randomBytes } from 'node:crypto';
import type { PrismaClient, User } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { isUniqueViolation } from './orderService.js';

export const SESSION_DAYS = 7;

const email = z.string().trim().toLowerCase().max(150).email('Informe um e-mail válido.');

export const registerSchema = z.strictObject({
  name: z.string().trim().min(3, 'Informe seu nome completo.').max(100),
  email,
  password: z.string().min(8, 'Use pelo menos 8 caracteres.').max(128, 'Use até 128 caracteres.'),
});

export const loginSchema = z.strictObject({ email, password: z.string().min(1, 'Informe sua senha.').max(128) });

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// Usado quando o e-mail não existe, para a resposta demorar o mesmo e não revelar isso.
const dummyHash = hashPassword(randomBytes(16).toString('hex'));

export class AuthService {
  constructor(private readonly prisma: PrismaClient) {}

  async register(input: z.infer<typeof registerSchema>) {
    const passwordHash = await hashPassword(input.password);
    try {
      const user = await this.prisma.user.create({ data: { name: input.name, email: input.email, passwordHash } });
      return { user, token: await this.createSession(user.id) };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const message = 'Já existe uma conta com este e-mail.';
      throw new AppError(409, 'EMAIL_IN_USE', message, { email: message });
    }
  }

  async login(input: z.infer<typeof loginSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const valid = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash));
    if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.');
    await this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
    return { user, token: await this.createSession(user.id) };
  }

  async logout(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  async findUser(token: string): Promise<User | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    return session && session.expiresAt > new Date() ? session.user : null;
  }

  private async createSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
    return token;
  }
}
