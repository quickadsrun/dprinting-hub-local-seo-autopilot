import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

const CreateLeadSchema = z.object({
  customerName: z.string().min(1).max(120),
  phone: z.string().max(40).optional().nullable(),
  service: z.string().max(120).optional().nullable(),
  source: z.enum(['WHATSAPP', 'GOOGLE_MAPS', 'WEBSITE', 'CALL', 'REFERRAL']).default('WHATSAPP'),
  campaignTag: z.string().max(80).optional().nullable(),
  quoteAmount: z.number().min(0).optional().nullable(),
  orderAmount: z.number().min(0).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function GET() {
  const business = await getActiveBusiness();
  const [leads, metrics] = await Promise.all([
    prisma.lead.findMany({ where: { businessId: business.id }, orderBy: { createdAt: 'desc' } }),
    prisma.performanceMetric.findMany({
      where: { businessId: business.id },
      orderBy: { fetchedAt: 'desc' },
      take: 100,
    }),
  ]);
  return NextResponse.json({ leads, metrics });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const data = CreateLeadSchema.parse(await req.json());
    const lead = await prisma.lead.create({
      data: {
        businessId: business.id,
        ...data,
        status: 'NEW',
      },
    });
    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'LEAD_CREATED',
      entityType: 'Lead',
      entityId: lead.id,
      details: { source: lead.source, service: lead.service },
    });
    return NextResponse.json({ ok: true, lead });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create lead' },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as {
    id: string;
    status?: string;
    quoteAmount?: number | null;
    orderAmount?: number | null;
  };
  await prisma.lead.updateMany({
    where: { id: body.id, businessId: business.id },
    data: {
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.quoteAmount !== undefined ? { quoteAmount: body.quoteAmount } : {}),
      ...(body.orderAmount !== undefined ? { orderAmount: body.orderAmount } : {}),
    },
  });
  return NextResponse.json({ ok: true });
}
