import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

export async function GET() {
  const business = await getActiveBusiness();
  const citations = await prisma.citation.findMany({
    where: { businessId: business.id },
    orderBy: { directoryName: 'asc' },
  });
  return NextResponse.json({ citations, expectedNap: { name: business.name, phone: business.phone, address: business.address, website: business.website } });
}

export async function POST(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as {
    directoryName: string;
    listingUrl?: string;
    businessName?: string;
    phone?: string;
    address?: string;
    website?: string;
    category?: string;
    status?: string;
    notes?: string;
  };
  if (!body.directoryName?.trim()) {
    return NextResponse.json({ error: 'Directory name is required.' }, { status: 400 });
  }

  const citation = await prisma.citation.create({
    data: {
      businessId: business.id,
      directoryName: body.directoryName.trim(),
      listingUrl: body.listingUrl || null,
      businessName: body.businessName || business.name,
      phone: body.phone || business.phone,
      address: body.address || business.address,
      website: body.website || business.website,
      category: body.category || business.primaryCategory,
      status: body.status || 'NOT_STARTED',
      notes: body.notes || null,
    },
  });
  return NextResponse.json({ ok: true, citation });
}

export async function PATCH(req: NextRequest) {
  const business = await getActiveBusiness();
  const body = (await req.json()) as {
    id: string;
    status?: string;
    listingUrl?: string | null;
    businessName?: string | null;
    phone?: string | null;
    address?: string | null;
    notes?: string | null;
  };

  const existing = await prisma.citation.findFirst({ where: { id: body.id, businessId: business.id } });
  if (!existing) return NextResponse.json({ error: 'Citation not found' }, { status: 404 });

  const norm = (s: string | null | undefined) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const nextName = body.businessName !== undefined ? body.businessName : existing.businessName;
  const nextPhone = body.phone !== undefined ? body.phone : existing.phone;
  const napConsistent =
    nextName && nextPhone
      ? norm(nextName) === norm(business.name) && norm(nextPhone).slice(-8) === norm(business.phone).slice(-8)
      : null;

  const updated = await prisma.citation.update({
    where: { id: existing.id },
    data: {
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.listingUrl !== undefined ? { listingUrl: body.listingUrl } : {}),
      ...(body.businessName !== undefined ? { businessName: body.businessName } : {}),
      ...(body.phone !== undefined ? { phone: body.phone } : {}),
      ...(body.address !== undefined ? { address: body.address } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
      napConsistent,
      lastCheckedAt: new Date(),
    },
  });

  await logAudit({
    businessId: business.id,
    actor: 'owner',
    action: 'CITATION_UPDATED',
    entityType: 'Citation',
    entityId: updated.id,
    details: { directory: updated.directoryName, status: updated.status, napConsistent },
  });

  return NextResponse.json({ ok: true, citation: updated });
}
