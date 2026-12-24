import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';

export async function GET() {
  const business = await getActiveBusiness();
  const schedules = await prisma.automationSchedule.findMany({
    where: { businessId: business.id },
    orderBy: [{ cadence: 'asc' }, { label: 'asc' }],
  });
  return NextResponse.json({ schedules });
}

export async function PATCH(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as { id: string; enabled: boolean };
  await prisma.automationSchedule.updateMany({
    where: { id: body.id, businessId: business.id },
    data: { enabled: body.enabled },
  });
  return NextResponse.json({ ok: true });
}
