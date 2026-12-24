import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { runLiveWebsiteAudit } from '@/lib/seo/crawler';

export async function GET() {
  const business = await getActiveBusiness();
  const [audits, pages] = await Promise.all([
    prisma.seoAudit.findMany({
      where: { businessId: business.id },
      include: { issues: { orderBy: { priority: 'asc' } } },
      orderBy: { startedAt: 'desc' },
      take: 5,
    }),
    prisma.websitePage.findMany({
      where: { businessId: business.id },
      orderBy: { path: 'asc' },
    }),
  ]);
  return NextResponse.json({ latestAudit: audits[0] || null, audits, pages });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const body = (await req.json().catch(() => ({}))) as { targetUrl?: string };
    const audit = await runLiveWebsiteAudit(business.id, body.targetUrl);
    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'WEBSITE_AUDIT_TRIGGERED',
      entityType: 'SeoAudit',
      entityId: audit.id,
    });
    return NextResponse.json({ ok: true, audit });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Website SEO audit failed' },
      { status: 500 }
    );
  }
}
