import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';

/** Cria um banco vazio só para os testes, sem tocar no de desenvolvimento. */
export default function setup() {
  rmSync('prisma/test.db', { force: true });
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: 'file:./test.db' }, stdio: 'pipe' });
}
