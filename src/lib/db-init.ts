import fs from 'fs';
import path from 'path';
import { prisma } from './prisma';

const globalForDbInit = globalThis as unknown as {
  dbInitPromise?: Promise<void>;
};

async function ensureExtraTables() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "whatsapp_settings" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "businessId" TEXT NOT NULL UNIQUE,
      "reviewLink" TEXT NOT NULL DEFAULT '',
      "messageTemplate" TEXT NOT NULL DEFAULT '',
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "whatsapp_contacts" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "businessId" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "phone" TEXT NOT NULL,
      "service" TEXT,
      "status" TEXT NOT NULL DEFAULT 'PENDING',
      "notes" TEXT,
      "sentCount" INTEGER NOT NULL DEFAULT 0,
      "lastSentAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_contacts_businessId_phone_key"
    ON "whatsapp_contacts"("businessId", "phone")
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "whatsapp_contacts_businessId_status_idx"
    ON "whatsapp_contacts"("businessId", "status")
  `);
}

async function runSchemaInit() {
  const existing = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='businesses'"
  );
  if (existing && existing.length > 0) {
    await ensureExtraTables();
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

  await ensureExtraTables();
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
