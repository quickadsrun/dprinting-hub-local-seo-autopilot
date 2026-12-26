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
      const parseCsvLine = (rawLine: string, sep: string): string[] => {
        if (sep !== ',') {
          return rawLine.split(sep).map((p) => p.trim().replace(/^"|"$/g, ''));
        }
        const out: string[] = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < rawLine.length; i++) {
          const ch = rawLine[i];
          if (ch === '"') {
            if (inQuotes && rawLine[i + 1] === '"') {
              cur += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === ',' && !inQuotes) {
            out.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        out.push(cur.trim());
        return out;
      };

      const lines = (body.bulkText || '')
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        return NextResponse.json({ error: 'Please paste at least one contact line.' }, { status: 400 });
      }

      const firstLine = lines[0];
      const detectedSep = firstLine.includes(',')
        ? ','
        : firstLine.includes('\t')
          ? '\t'
          : firstLine.includes(';')
            ? ';'
            : firstLine.includes('|')
              ? '|'
              : ',';
      const headerCols = parseCsvLine(firstLine, detectedSep).map((h) => h.toLowerCase());
      const hasHeader =
        headerCols.some((h) => h.includes('phone') || h.includes('mobile') || h === 'number') &&
        headerCols.some((h) => h.includes('name'));

      // Detect Google Contacts CSV columns (e.g. "First Name", "Last Name", "Phone 1 - Value")
      const idxFirst = headerCols.findIndex((h) => h === 'first name' || h === 'given name');
      const idxMiddle = headerCols.findIndex((h) => h === 'middle name' || h === 'additional name');
      const idxLast = headerCols.findIndex((h) => h === 'last name' || h === 'family name');
      const idxFull = headerCols.findIndex((h) => h === 'name' || h === 'full name' || h === 'customer name');
      const idxOrg = headerCols.findIndex((h) => h === 'organization name' || h === 'company');
      const idxPhone = headerCols.findIndex(
        (h) =>
          h === 'phone 1 - value' ||
          h === 'phone' ||
          h === 'phone number' ||
          h === 'mobile' ||
          h === 'number' ||
          h.includes('phone 1')
      );
      const idxService = headerCols.findIndex((h) => h === 'service' || h === 'notes' || h === 'note');

      const dataLines = hasHeader ? lines.slice(1) : lines;

      let added = 0;
      let skipped = 0;
      let invalid = 0;

      for (const line of dataLines) {
        const lineSep = line.includes(',')
          ? ','
          : line.includes('\t')
            ? '\t'
            : line.includes(';')
              ? ';'
              : line.includes('|')
                ? '|'
                : detectedSep;
        const parts = parseCsvLine(line, lineSep);

        let name = 'Valued Customer';
        let rawPhone = '';
        let service: string | null = null;

        if (hasHeader && idxPhone >= 0) {
          const composedName = [
            idxFirst >= 0 ? parts[idxFirst] : '',
            idxMiddle >= 0 ? parts[idxMiddle] : '',
            idxLast >= 0 ? parts[idxLast] : '',
          ]
            .map((s) => (s || '').trim())
            .filter(Boolean)
            .join(' ');
          name =
            composedName ||
            (idxFull >= 0 ? (parts[idxFull] || '').trim() : '') ||
            (idxOrg >= 0 ? (parts[idxOrg] || '').trim() : '') ||
            'Valued Customer';
          // Google Contacts may join multiple numbers with " ::: "
          rawPhone = (parts[idxPhone] || '').split(':::')[0].trim();
          service = idxService >= 0 ? (parts[idxService] || '').trim() || null : null;
        } else if (parts.length < 2) {
          rawPhone = parts[0] || '';
        } else {
          name = parts[0] || 'Valued Customer';
          rawPhone = parts[1] || '';
          service = parts[2] || null;
        }

        const phone = normalizeWhatsAppPhone(rawPhone);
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

export async function DELETE(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const statusFilter = req.nextUrl.searchParams.get('status') || '';

    const whereClause =
      statusFilter && statusFilter !== 'ALL'
        ? { businessId: business.id, status: statusFilter }
        : { businessId: business.id };

    const result = await prisma.whatsAppContact.deleteMany({ where: whereClause });
    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'WHATSAPP_QUEUE_CLEARED',
      entityType: 'WhatsAppContact',
      details: { deleted: result.count, statusFilter: statusFilter || 'ALL' },
    });

    return NextResponse.json({ ok: true, deleted: result.count });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to clear contacts' },
      { status: 500 }
    );
  }
}
