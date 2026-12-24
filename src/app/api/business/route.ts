import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit, safeJsonParse } from '@/lib/business';

const UpdateBusinessSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().max(40).optional().nullable(),
  whatsappNumber: z.string().max(40).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  mapsUrl: z.string().max(400).optional().nullable(),
  website: z.string().url().optional(),
  primaryCategory: z.string().max(120).optional().nullable(),
  additionalCategories: z.array(z.string()).optional(),
  description: z.string().max(750).optional().nullable(),
  services: z.array(z.string()).optional(),
  operatingHours: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  const business = await getActiveBusiness();
  const location = business.locations[0] || null;
  const conn = business.googleConnections[0] || null;
  const [snapshots, mediaCount, reviewCount] = await Promise.all([
    prisma.businessProfileSnapshot.findMany({
      where: { businessId: business.id },
      orderBy: { capturedAt: 'desc' },
      take: 5,
    }),
    prisma.mediaAsset.count({ where: { businessId: business.id } }),
    prisma.review.count({ where: { businessId: business.id } }),
  ]);

  return NextResponse.json({
    business: {
      ...business,
      additionalCategories: safeJsonParse<string[]>(business.additionalCategories, []),
      services: safeJsonParse<string[]>(business.services, []),
      operatingHours: safeJsonParse<Record<string, unknown>>(business.operatingHours, {}),
    },
    location,
    connection: conn
      ? {
          accountEmail: conn.accountEmail,
          gbpApiStatus: conn.gbpApiStatus,
          gscStatus: conn.gscStatus,
          gscSiteUrl: conn.gscSiteUrl,
          lastSyncAt: conn.lastSyncAt,
          lastError: conn.lastError,
        }
      : null,
    stats: { mediaCount, reviewCount },
    snapshots,
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const body = UpdateBusinessSchema.parse(await req.json());

    const updated = await prisma.business.update({
      where: { id: business.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.whatsappNumber !== undefined ? { whatsappNumber: body.whatsappNumber } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.mapsUrl !== undefined ? { mapsUrl: body.mapsUrl } : {}),
        ...(body.website !== undefined ? { website: body.website } : {}),
        ...(body.primaryCategory !== undefined ? { primaryCategory: body.primaryCategory } : {}),
        ...(body.additionalCategories !== undefined
          ? { additionalCategories: JSON.stringify(body.additionalCategories) }
          : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.services !== undefined ? { services: JSON.stringify(body.services) } : {}),
        ...(body.operatingHours !== undefined
          ? { operatingHours: JSON.stringify(body.operatingHours) }
          : {}),
      },
    });

    const location = business.locations[0];
    if (location) {
      await prisma.businessLocation.update({
        where: { id: location.id },
        data: {
          name: updated.name,
          phone: updated.phone,
          address: updated.address,
          website: updated.website,
          mapsUrl: updated.mapsUrl,
          primaryCategory: updated.primaryCategory,
          additionalCategories: updated.additionalCategories,
          description: updated.description,
          services: updated.services,
          operatingHours: updated.operatingHours,
        },
      });
    }

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'BUSINESS_PROFILE_UPDATED_LOCALLY',
      entityType: 'Business',
      entityId: business.id,
      details: body as Record<string, unknown>,
    });

    return NextResponse.json({ ok: true, business: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update business profile' },
      { status: 400 }
    );
  }
}
