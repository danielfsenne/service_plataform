import { execSync } from 'node:child_process';

/** Cria e migra um banco só para os testes, sem tocar no de desenvolvimento. */
export default function setup() {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: 'postgresql://atelie:atelie@localhost:5433/atelie_test' },
    stdio: 'pipe',
  });
}
