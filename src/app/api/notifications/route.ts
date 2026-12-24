import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';

export async function GET() {
  const business = await getActiveBusiness();
  const notifications = await prisma.notification.findMany({
    where: { businessId: business.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json({ notifications });
}

export async function PATCH(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as { id?: string; markAllRead?: boolean };
  if (body.markAllRead) {
    await prisma.notification.updateMany({ where: { businessId: business.id }, data: { isRead: true } });
  } else if (body.id) {
    await prisma.notification.updateMany({
      where: { id: body.id, businessId: business.id },
      data: { isRead: true },
    });
  }
  return NextResponse.json({ ok: true });
}
