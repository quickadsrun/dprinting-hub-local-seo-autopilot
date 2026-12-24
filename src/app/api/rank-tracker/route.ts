import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

const CreateProjectSchema = z.object({
  keywordText: z.string().min(2).max(120),
  centerLat: z.number().min(-90).max(90).default(33.5651),
  centerLng: z.number().min(-180).max(180).default(73.0169),
  radiusKm: z.number().min(0.5).max(50).default(5),
  gridSize: z.union([z.literal(3), z.literal(5), z.literal(7)]).default(3),
  schedule: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'MANUAL']).default('WEEKLY'),
});

export async function GET() {
  const business = await getActiveBusiness();
  const projects = await prisma.rankTrackingProject.findMany({
    where: { businessId: business.id },
    include: {
      gridPoints: {
        orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }],
        include: {
          results: { orderBy: { measuredAt: 'desc' }, take: 2 },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({
    projects,
    providerConfigured: Boolean(process.env.RANK_TRACKER_API_KEY?.trim()),
    providerName: process.env.RANK_TRACKER_PROVIDER || null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const data = CreateProjectSchema.parse(await req.json());

    const project = await prisma.rankTrackingProject.create({
      data: {
        businessId: business.id,
        locationId: business.locations[0]?.id || null,
        keywordText: data.keywordText.trim(),
        centerLat: data.centerLat,
        centerLng: data.centerLng,
        radiusKm: data.radiusKm,
        gridSize: data.gridSize,
        schedule: data.schedule,
        provider: process.env.RANK_TRACKER_PROVIDER || 'NOT_CONFIGURED',
      },
    });

    const half = Math.floor(data.gridSize / 2);
    const stepKm = half > 0 ? data.radiusKm / half : data.radiusKm;
    const latStep = stepKm / 111;
    const lngStep = stepKm / (111 * Math.cos((data.centerLat * Math.PI) / 180));

    for (let r = -half; r <= half; r++) {
      for (let c = -half; c <= half; c++) {
        await prisma.rankGridPoint.create({
          data: {
            projectId: project.id,
            rowIndex: r + half,
            colIndex: c + half,
            latitude: Number((data.centerLat - r * latStep).toFixed(6)),
            longitude: Number((data.centerLng + c * lngStep).toFixed(6)),
            label: r === 0 && c === 0 ? 'CENTER' : `R${r + half + 1}C${c + half + 1}`,
          },
        });
      }
    }

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'RANK_GRID_PROJECT_CREATED',
      entityType: 'RankTrackingProject',
      entityId: project.id,
      details: { keyword: data.keywordText, gridSize: `${data.gridSize}x${data.gridSize}`, radiusKm: data.radiusKm },
    });

    const full = await prisma.rankTrackingProject.findUnique({
      where: { id: project.id },
      include: { gridPoints: { include: { results: true } } },
    });
    return NextResponse.json({ ok: true, project: full });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create grid project' },
      { status: 400 }
    );
  }
}
