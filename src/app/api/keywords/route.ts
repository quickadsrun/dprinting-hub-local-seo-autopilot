import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

const CreateKeywordSchema = z.object({
  term: z.string().min(2).max(120),
  groupName: z.string().min(2).max(80).default('General Printing'),
  intent: z.enum(['COMMERCIAL', 'LOCAL', 'TRANSACTIONAL', 'INFORMATIONAL']).default('COMMERCIAL'),
  targetServicePage: z.string().max(200).optional().nullable(),
});

export async function GET() {
  const business = await getActiveBusiness();
  const [groups, keywords] = await Promise.all([
    prisma.keywordGroup.findMany({ where: { businessId: business.id }, orderBy: { name: 'asc' } }),
    prisma.keyword.findMany({
      where: { businessId: business.id },
      include: { group: true },
      orderBy: [{ group: { name: 'asc' } }, { term: 'asc' }],
    }),
  ]);
  return NextResponse.json({ groups, keywords });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const data = CreateKeywordSchema.parse(await req.json());

    const group = await prisma.keywordGroup.upsert({
      where: { businessId_name: { businessId: business.id, name: data.groupName } },
      update: {},
      create: { businessId: business.id, name: data.groupName },
    });

    const keyword = await prisma.keyword.create({
      data: {
        businessId: business.id,
        groupId: group.id,
        term: data.term.trim(),
        intent: data.intent,
        locationRelevance: data.term.toLowerCase().includes('rawalpindi') ? 'HIGH' : 'MEDIUM',
        commercialIntent: data.intent === 'INFORMATIONAL' ? 'LOW' : 'HIGH',
        targetServicePage: data.targetServicePage || null,
        searchVolume: null,
        difficulty: null,
        dataSource: 'MANUAL_SEED',
        isTracked: true,
      },
      include: { group: true },
    });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'KEYWORD_ADDED',
      entityType: 'Keyword',
      entityId: keyword.id,
      details: { term: keyword.term, group: group.name },
    });

    return NextResponse.json({ ok: true, keyword });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add keyword' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  const business = await getActiveBusiness();
  await prisma.keyword.deleteMany({ where: { id, businessId: business.id } });
  return NextResponse.json({ ok: true });
}
