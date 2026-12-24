import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';

export async function GET() {
  const business = await getActiveBusiness();
  const logs = await prisma.auditLog.findMany({
    where: { businessId: business.id },
    orderBy: { createdAt: 'desc' },
    take: 60,
  });
  return NextResponse.json({ logs });
}
