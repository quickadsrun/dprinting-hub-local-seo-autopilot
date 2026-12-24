import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';
import { generateRecommendationsFromData } from '@/lib/seo/recommendations';

export async function GET() {
  const business = await getActiveBusiness();
  const [recommendations, tasks] = await Promise.all([
    prisma.recommendation.findMany({
      where: { businessId: business.id },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.task.findMany({
      where: { businessId: business.id },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    }),
  ]);
  return NextResponse.json({ recommendations, tasks });
}

export async function POST() {
  try {
    const business = await getActiveBusiness();
    const recommendations = await generateRecommendationsFromData(business.id);
    return NextResponse.json({ ok: true, recommendations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to refresh recommendations' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as {
    id: string;
    status?: 'OPEN' | 'ACCEPTED' | 'COMPLETED' | 'DISMISSED';
    createTask?: boolean;
  };
  const rec = await prisma.recommendation.findFirst({ where: { id: body.id, businessId: business.id } });
  if (!rec) return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });

  const updated = await prisma.recommendation.update({
    where: { id: rec.id },
    data: { status: body.status || 'ACCEPTED' },
  });

  let task = null;
  if (body.createTask) {
    task = await prisma.task.create({
      data: {
        businessId: business.id,
        recommendationId: rec.id,
        title: rec.title,
        description: rec.requiredAction,
        priority: rec.priority,
        status: 'PENDING',
      },
    });
  }

  return NextResponse.json({ ok: true, recommendation: updated, task });
}
