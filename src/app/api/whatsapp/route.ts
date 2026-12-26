import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { DEFAULT_WHATSAPP_TEMPLATES, normalizeWhatsAppPhone } from '@/lib/whatsapp';

export async function GET(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const statusFilter = req.nextUrl.searchParams.get('status') || '';
    const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

    const [allContacts, settingsRow] = await Promise.all([
      prisma.whatsAppContact.findMany({
        where: { businessId: business.id },
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      }),
      prisma.whatsAppSettings.findUnique({
        where: { businessId: business.id },
      }),
    ]);

    const settings = settingsRow || {
      businessId: business.id,
      reviewLink: business.mapsUrl || 'https://maps.app.goo.gl/7mt1vd97MPDdNYPV7',
      messageTemplate: DEFAULT_WHATSAPP_TEMPLATES.romanUrdu,
    };

    const stats = {
      total: allContacts.length,
      pending: allContacts.filter((c) => c.status === 'PENDING').length,
      sent: allContacts.filter((c) => c.status === 'SENT').length,
      followUp: allContacts.filter((c) => c.status === 'FOLLOW_UP').length,
      reviewed: allContacts.filter((c) => c.status === 'REVIEWED').length,
      optOut: allContacts.filter((c) => c.status === 'OPT_OUT').length,
    };

    const contacts = allContacts.filter((c) => {
      if (statusFilter && statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.phone.toLowerCase().includes(q) &&
        !(c.service || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return NextResponse.json({ ok: true, contacts, stats, settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load WhatsApp queue' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const body = (await req.json()) as {
      mode?: 'SINGLE' | 'BULK';
      name?: string;
      phone?: string;
      service?: string;
      notes?: string;
      bulkText?: string;
    };

    if (body.mode === 'BULK') {
      const lines = (body.bulkText || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        return NextResponse.json({ error: 'Please paste at least one contact line.' }, { status: 400 });
      }

      let added = 0;
      let skipped = 0;
      let invalid = 0;

      for (const line of lines) {
        // Support CSV / tab / pipe / semicolon: Name, Phone, Service (optional)
        const parts = line.split(/[,\t|;]+/).map((p) => p.trim().replace(/^"|"$/g, ''));
        if (parts.length < 2) {
          // Allow bare phone number on a line
          const onlyPhone = normalizeWhatsAppPhone(parts[0]);
          if (!onlyPhone) {
            invalid++;
            continue;
          }
          try {
            await prisma.whatsAppContact.create({
              data: {
                businessId: business.id,
                name: 'Valued Customer',
                phone: onlyPhone,
                service: null,
                status: 'PENDING',
              },
            });
            added++;
          } catch {
            skipped++;
          }
          continue;
        }

        // Skip header row like "Name,Phone,Service"
        if (
          parts[0].toLowerCase() === 'name' &&
          (parts[1].toLowerCase().includes('phone') || parts[1].toLowerCase().includes('number'))
        ) {
          continue;
        }

        const name = parts[0] || 'Valued Customer';
        const phone = normalizeWhatsAppPhone(parts[1]);
        const service = parts[2] || null;
        if (!phone) {
          invalid++;
          continue;
        }

        try {
          await prisma.whatsAppContact.create({
            data: {
              businessId: business.id,
              name,
              phone,
              service,
              status: 'PENDING',
            },
          });
          added++;
        } catch {
          skipped++;
        }
      }

      await logAudit({
        businessId: business.id,
        actor: 'owner',
        action: 'WHATSAPP_CONTACTS_IMPORTED',
        entityType: 'WhatsAppContact',
        details: { added, skipped, invalid },
      });

      return NextResponse.json({ ok: true, added, skipped, invalid });
    }

    const name = (body.name || '').trim();
    const normalizedPhone = normalizeWhatsAppPhone(body.phone || '');
    if (!name || !normalizedPhone) {
      return NextResponse.json(
        { error: 'Valid customer name and phone number are required (e.g. 0300-1234567).' },
        { status: 400 }
      );
    }

    const contact = await prisma.whatsAppContact.upsert({
      where: {
        businessId_phone: {
          businessId: business.id,
          phone: normalizedPhone,
        },
      },
      update: {
        name,
        service: body.service?.trim() || null,
        notes: body.notes?.trim() || null,
      },
      create: {
        businessId: business.id,
        name,
        phone: normalizedPhone,
        service: body.service?.trim() || null,
        notes: body.notes?.trim() || null,
        status: 'PENDING',
      },
    });

    return NextResponse.json({ ok: true, contact });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save contact' },
      { status: 500 }
    );
  }
}
