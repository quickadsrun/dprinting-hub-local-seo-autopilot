import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';
import { normalizeWhatsAppPhone } from '@/lib/whatsapp';

const ALLOWED_STATUSES = ['PENDING', 'SENT', 'FOLLOW_UP', 'REVIEWED', 'OPT_OUT'];

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const business = await getActiveBusiness();
    const existing = await prisma.whatsAppContact.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
    }

    const body = (await req.json()) as {
      action?: 'MARK_SENT';
      status?: string;
      name?: string;
      phone?: string;
      service?: string | null;
      notes?: string | null;
    };

    if (body.action === 'MARK_SENT') {
      const updated = await prisma.whatsAppContact.update({
        where: { id },
        data: {
          status: existing.status === 'REVIEWED' ? 'REVIEWED' : 'SENT',
          sentCount: { increment: 1 },
          lastSentAt: new Date(),
        },
      });
      return NextResponse.json({ ok: true, contact: updated });
    }

    const nextPhone = body.phone ? normalizeWhatsAppPhone(body.phone) : existing.phone;
    if (body.phone && !nextPhone) {
      return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 });
    }

    const nextStatus =
      body.status && ALLOWED_STATUSES.includes(body.status) ? body.status : existing.status;

    const updated = await prisma.whatsAppContact.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(body.name !== undefined ? { name: body.name.trim() || existing.name } : {}),
        ...(nextPhone ? { phone: nextPhone } : {}),
        ...(body.service !== undefined ? { service: body.service?.trim() || null } : {}),
        ...(body.notes !== undefined ? { notes: body.notes?.trim() || null } : {}),
      },
    });

    return NextResponse.json({ ok: true, contact: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update contact' },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const business = await getActiveBusiness();
    await prisma.whatsAppContact.deleteMany({
      where: { id, businessId: business.id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete contact' },
      { status: 500 }
    );
  }
}
