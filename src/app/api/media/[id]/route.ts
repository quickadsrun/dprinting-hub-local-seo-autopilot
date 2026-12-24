import fs from 'fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const business = await getActiveBusiness();
  const asset = await prisma.mediaAsset.findFirst({ where: { id, businessId: business.id } });
  if (!asset) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  try {
    await fs.unlink(asset.storagePath);
  } catch {
    // File may already be missing
  }

  await prisma.mediaAsset.delete({ where: { id: asset.id } });
  await logAudit({
    businessId: business.id,
    actor: 'owner',
    action: 'MEDIA_DELETED',
    entityType: 'MediaAsset',
    entityId: id,
    details: { originalName: asset.originalName },
  });

  return NextResponse.json({ ok: true });
}
