import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit, pushNotification } from '@/lib/business';

export async function GET() {
  const business = await getActiveBusiness();
  const reports = await prisma.report.findMany({
    where: { businessId: business.id },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ reports });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const body = (await req.json().catch(() => ({}))) as { reportType?: 'WEEKLY' | 'MONTHLY' };
    const reportType = body.reportType === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY';
    const days = reportType === 'MONTHLY' ? 30 : 7;
    const periodEnd = new Date();
    const periodStart = new Date(Date.now() - days * 86400000);

    const [
      keywords,
      reviews,
      mediaCount,
      postsPublished,
      postsDraft,
      latestAudit,
      leads,
      openRecs,
      googleConn,
    ] = await Promise.all([
      prisma.keyword.count({ where: { businessId: business.id, isTracked: true } }),
      prisma.review.findMany({ where: { businessId: business.id, reviewedAt: { gte: periodStart } } }),
      prisma.mediaAsset.count({ where: { businessId: business.id, createdAt: { gte: periodStart } } }),
      prisma.post.count({ where: { businessId: business.id, status: 'PUBLISHED', publishedAt: { gte: periodStart } } }),
      prisma.post.count({ where: { businessId: business.id, status: { in: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'READY_MANUAL'] } } }),
      prisma.seoAudit.findFirst({ where: { businessId: business.id }, orderBy: { startedAt: 'desc' } }),
      prisma.lead.findMany({ where: { businessId: business.id, createdAt: { gte: periodStart } } }),
      prisma.recommendation.count({ where: { businessId: business.id, status: 'OPEN' } }),
      prisma.googleConnection.findFirst({ where: { businessId: business.id } }),
    ]);

    const confirmedOrders = leads.filter((l) => l.status === 'ORDER_CONFIRMED');
    const summary = {
      generatedAt: new Date().toISOString(),
      periodDays: days,
      sources: {
        googleBusinessProfile: googleConn?.gbpApiStatus || 'NOT_CONNECTED',
        searchConsole: googleConn?.gscStatus || 'NOT_CONNECTED',
        websiteAudit: latestAudit ? `${latestAudit.source} (${latestAudit.completedAt?.toISOString() || 'pending'})` : 'Not run yet',
      },
      metrics: {
        trackedKeywords: keywords,
        newReviews: reviews.length,
        avgReviewRating:
          reviews.length > 0
            ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2))
            : null,
        mediaUploaded: mediaCount,
        postsPublished,
        postsInQueue: postsDraft,
        websiteIssuesFound: latestAudit?.issuesFound ?? null,
        openRecommendations: openRecs,
        newLeads: leads.length,
        confirmedOrders: confirmedOrders.length,
      },
    };

    const report = await prisma.report.create({
      data: {
        businessId: business.id,
        reportType,
        title: `${reportType === 'MONTHLY' ? 'Monthly' : 'Weekly'} Local SEO Report — ${periodEnd.toLocaleDateString('en-PK')}`,
        periodStart,
        periodEnd,
        summaryJson: JSON.stringify(summary),
      },
    });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'REPORT_GENERATED',
      entityType: 'Report',
      entityId: report.id,
      details: { reportType },
    });

    await pushNotification({
      businessId: business.id,
      type: 'REPORT_READY',
      severity: 'SUCCESS',
      title: `${reportType === 'MONTHLY' ? 'Monthly' : 'Weekly'} SEO report ready`,
      message: `Generated snapshot covering ${days} days with exact source statuses.`,
    });

    return NextResponse.json({ ok: true, report });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate report' },
      { status: 500 }
    );
  }
}
