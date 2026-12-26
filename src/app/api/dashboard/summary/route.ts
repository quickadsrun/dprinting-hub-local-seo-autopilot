import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';

export async function GET() {
  try {
    const business = await getActiveBusiness();
    const bid = business.id;

    const [metrics, reviewsCount, openTasks, draftPosts, latestAudit, conn] = await Promise.all([
      prisma.performanceMetric.findMany({
        where: { businessId: bid },
        orderBy: { value: 'desc' },
        take: 250,
      }),
      prisma.review.count({ where: { businessId: bid } }),
      prisma.task.count({ where: { businessId: bid, status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
      prisma.post.count({ where: { businessId: bid, status: { in: ['DRAFT', 'APPROVED', 'READY_MANUAL'] } } }),
      prisma.seoAudit.findFirst({ where: { businessId: bid }, orderBy: { startedAt: 'desc' } }),
      prisma.googleConnection.findFirst({ where: { businessId: bid } }),
    ]);

    const sum = (type: string) =>
      metrics.filter((m) => m.metricType === type).reduce((acc, m) => acc + m.value, 0);

    const gbpMonthlyKeywords = metrics
      .filter((m) => m.metricType === 'GBP_KEYWORD_IMPRESSIONS' && m.dimension)
      .slice(0, 50)
      .map((m) => ({ keyword: m.dimension, impressions: m.value, source: m.source }));

    const searchConsoleQueries = metrics
      .filter((m) => m.metricType === 'GSC_IMPRESSIONS' && m.dimension)
      .slice(0, 50)
      .map((m) => ({ query: m.dimension, impressions: m.value, source: m.source }));

    return NextResponse.json({
      ok: true,
      business: { name: business.name, website: business.website, city: business.city },
      google: {
        gbpApiStatus: conn?.gbpApiStatus || 'NOT_CONNECTED',
        gscStatus: conn?.gscStatus || 'NOT_CONNECTED',
        lastSyncAt: conn?.lastSyncAt || null,
      },
      gbpMetrics: {
        calls: sum('CALLS'),
        websiteClicks: sum('WEBSITE_CLICKS'),
        directions: sum('DIRECTIONS'),
        messagingClicks: sum('MESSAGING_CLICKS'),
        searchViews: sum('SEARCH_VIEWS'),
        mapsViews: sum('MAPS_VIEWS'),
      },
      keywords: {
        googleBusinessProfileMonthly: gbpMonthlyKeywords,
        searchConsole: searchConsoleQueries,
      },
      queues: {
        reviewsTotal: reviewsCount,
        openTasks,
        draftPosts,
      },
      latestWebsiteAudit: latestAudit
        ? {
            pagesScanned: latestAudit.pagesScanned,
            issuesFound: latestAudit.issuesFound,
            criticalCount: latestAudit.criticalCount,
            highCount: latestAudit.highCount,
            completedAt: latestAudit.completedAt,
          }
        : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard summary' },
      { status: 500 }
    );
  }
}
