import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';

export async function PATCH(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const body = (await req.json()) as {
      reviewLink?: string;
      messageTemplate?: string;
    };

    const reviewLink = (body.reviewLink || '').trim();
    const messageTemplate = (body.messageTemplate || '').trim();

    if (!messageTemplate) {
      return NextResponse.json({ error: 'Message template cannot be empty.' }, { status: 400 });
    }

    const settings = await prisma.whatsAppSettings.upsert({
      where: { businessId: business.id },
      update: { reviewLink, messageTemplate },
      create: {
        businessId: business.id,
        reviewLink,
        messageTemplate,
      },
    });

    return NextResponse.json({ ok: true, settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save WhatsApp settings' },
      { status: 500 }
    );
  }
}
