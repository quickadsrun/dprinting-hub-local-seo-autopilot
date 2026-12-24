import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';

export async function GET() {
  const business = await getActiveBusiness();
  const [tasks, leads] = await Promise.all([
    prisma.task.findMany({ where: { businessId: business.id }, orderBy: { createdAt: 'desc' } }),
    prisma.lead.findMany({ where: { businessId: business.id }, orderBy: { createdAt: 'desc' } }),
  ]);
  return NextResponse.json({ tasks, leads });
}

export async function PATCH(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as { id: string; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' };
  const task = await prisma.task.updateMany({
    where: { id: body.id, businessId: business.id },
    data: { status: body.status, completedAt: body.status === 'COMPLETED' ? new Date() : null },
  });
  return NextResponse.json({ ok: true, task });
}
