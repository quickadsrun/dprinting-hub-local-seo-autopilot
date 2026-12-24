import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const business = await getActiveBusiness();
  const project = await prisma.rankTrackingProject.findFirst({
    where: { id, businessId: business.id },
    include: { gridPoints: true },
  });
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 });

  if (!process.env.RANK_TRACKER_API_KEY?.trim() || !process.env.RANK_TRACKER_PROVIDER?.trim()) {
    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'RANK_GRID_RUN_BLOCKED_NO_PROVIDER',
      entityType: 'RankTrackingProject',
      entityId: project.id,
      details: { reason: 'No licensed rank tracking provider configured. Zero scraping performed.' },
    });
    return NextResponse.json(
      {
        error:
          'Licensed rank tracking provider is not configured yet. Per Google policy and SRS Section 6, this platform never scrapes Google Maps or invents rankings. Add RANK_TRACKER_PROVIDER and RANK_TRACKER_API_KEY in .env.',
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      error: `Provider "${process.env.RANK_TRACKER_PROVIDER}" integration credentials detected — configure your provider-specific endpoint mapping to fetch live coordinates for ${project.gridPoints.length} grid points.`,
    },
    { status: 501 }
  );
}
