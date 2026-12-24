import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

const CreateCompetitorSchema = z.object({
  name: z.string().min(2).max(120),
  website: z.string().optional().nullable(),
  mapsUrl: z.string().optional().nullable(),
  primaryCategory: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  publicReviewCount: z.number().int().min(0).optional().nullable(),
  publicRating: z.number().min(0).max(5).optional().nullable(),
  servicesOffered: z.array(z.string()).optional(),
});

export async function GET() {
  const business = await getActiveBusiness();
  const competitors = await prisma.competitor.findMany({
    where: { businessId: business.id },
    include: { observations: { orderBy: { observedAt: 'desc' }, take: 3 } },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ competitors });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const data = CreateCompetitorSchema.parse(await req.json());

    const comp = await prisma.competitor.create({
      data: {
        businessId: business.id,
        name: data.name,
        website: data.website || null,
        mapsUrl: data.mapsUrl || null,
        primaryCategory: data.primaryCategory || null,
        notes: data.notes || null,
        addedByUser: true,
      },
    });

    if (
      data.publicReviewCount !== undefined ||
      data.publicRating !== undefined ||
      (data.servicesOffered && data.servicesOffered.length > 0)
    ) {
      await prisma.competitorObservation.create({
        data: {
          competitorId: comp.id,
          publicReviewCount: data.publicReviewCount ?? null,
          publicRating: data.publicRating ?? null,
          servicesOffered: data.servicesOffered ? JSON.stringify(data.servicesOffered) : null,
          source: 'MANUAL_OBSERVATION',
        },
      });
    }

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'COMPETITOR_ADDED',
      entityType: 'Competitor',
      entityId: comp.id,
      details: { name: comp.name },
    });

    const full = await prisma.competitor.findUnique({
      where: { id: comp.id },
      include: { observations: true },
    });
    return NextResponse.json({ ok: true, competitor: full });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add competitor' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  const business = await getActiveBusiness();
  await prisma.competitor.deleteMany({ where: { id, businessId: business.id } });
  return NextResponse.json({ ok: true });
}
