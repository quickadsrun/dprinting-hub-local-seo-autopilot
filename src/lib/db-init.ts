import fs from 'fs';
import path from 'path';
import { prisma } from './prisma';

const globalForDbInit = globalThis as unknown as {
  dbInitPromise?: Promise<void>;
};

async function runSchemaInit() {
  const existing = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='businesses'"
  );
  if (existing && existing.length > 0) {
    return;
  }

  const sqlPath = path.join(process.cwd(), 'prisma', 'init.sql');
  const rawSql = fs.readFileSync(sqlPath, 'utf8').replace(/^\uFEFF/, '');

  const statements = rawSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((chunk) =>
      chunk
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean);

  for (const stmt of statements) {
    await prisma.$executeRawUnsafe(stmt);
  }
}

export async function ensureDatabaseInitialized(): Promise<void> {
  if (!globalForDbInit.dbInitPromise) {
    globalForDbInit.dbInitPromise = runSchemaInit().catch((err) => {
      globalForDbInit.dbInitPromise = undefined;
      throw err;
    });
  }
  return globalForDbInit.dbInitPromise;
}
