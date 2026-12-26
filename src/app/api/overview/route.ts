import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';
import { getAiStatus } from '@/lib/ai';
import { isGoogleOAuthConfigured } from '@/lib/google/oauth';

export async function GET() {
  try {
    const business = await getActiveBusiness();
    const bid = business.id;

    const [
      keywordCount,
      reviews,
      mediaCount,
      postsCount,
      publishedPostsCount,
      pendingTasksCount,
      openRecommendationsCount,
      openProfileIssuesCount,
      latestAudit,
      unreadNotifications,
      competitorCount,
      leads,
      metrics,
      googleConn,
    ] = await Promise.all([
      prisma.keyword.count({ where: { businessId: bid, isTracked: true } }),
      prisma.review.findMany({ where: { businessId: bid }, select: { rating: true, syncedAt: true, reviewedAt: true } }),
      prisma.mediaAsset.count({ where: { businessId: bid } }),
      prisma.post.count({ where: { businessId: bid } }),
      prisma.post.count({ where: { businessId: bid, status: 'PUBLISHED' } }),
      prisma.task.count({ where: { businessId: bid, status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
      prisma.recommendation.count({ where: { businessId: bid, status: 'OPEN' } }),
      prisma.profileAuditIssue.count({ where: { businessId: bid, status: 'OPEN' } }),
      prisma.seoAudit.findFirst({ where: { businessId: bid }, orderBy: { startedAt: 'desc' } }),
      prisma.notification.count({ where: { businessId: bid, isRead: false } }),
      prisma.competitor.count({ where: { businessId: bid } }),
      prisma.lead.findMany({ where: { businessId: bid }, select: { status: true, orderAmount: true } }),
      prisma.performanceMetric.findMany({ where: { businessId: bid }, orderBy: { fetchedAt: 'desc' }, take: 100 }),
      prisma.googleConnection.findFirst({ where: { businessId: bid } }),
    ]);

    const avgRating =
      reviews.length > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(2))
        : null;

    const sumMetric = (type: string) => {
      const rows = metrics.filter((m) => m.metricType === type);
      if (rows.length === 0) return null;
      return {
        value: rows.reduce((s, r) => s + r.value, 0),
        source: rows[0].source,
        updatedAt: rows[0].fetchedAt,
      };
    };

    const calls = sumMetric('CALLS');
    const websiteClicks = sumMetric('WEBSITE_CLICKS');
    const directions = sumMetric('DIRECTIONS');
    const searchViews = sumMetric('SEARCH_VIEWS');
    const mapsViews = sumMetric('MAPS_VIEWS');
    const gscClicks = sumMetric('GSC_CLICKS');

    const latestRankResult = await prisma.rankResult.findFirst({
      where: { project: { businessId: bid } },
      orderBy: { measuredAt: 'desc' },
    });

    const confirmedOrders = leads.filter((l) => l.status === 'ORDER_CONFIRMED').length;

    return NextResponse.json({
      business: {
        id: business.id,
        name: business.name,
        positioning: business.positioning,
        website: business.website,
        phone: business.phone,
        city: business.city,
        mapsUrl: business.mapsUrl,
      },
      integrations: {
        ai: getAiStatus(),
        googleOAuthConfigured: isGoogleOAuthConfigured(),
        gbpApiStatus: googleConn?.gbpApiStatus || 'NOT_CONNECTED',
        gscStatus: googleConn?.gscStatus || 'NOT_CONNECTED',
        lastSyncAt: googleConn?.lastSyncAt || null,
        rankTrackerConfigured: Boolean(process.env.RANK_TRACKER_API_KEY?.trim()),
      },
      kpis: {
        trackedKeywords: { value: keywordCount, source: 'Database (Keyword Tracker)', updatedAt: new Date().toISOString() },
        localVisibility: latestRankResult
          ? { value: latestRankResult.position, source: latestRankResult.source, updatedAt: latestRankResult.measuredAt }
          : { value: null, source: 'Rank Tracker Provider (Not Configured)', updatedAt: null },
        totalReviews: { value: reviews.length, source: googleConn?.gbpApiStatus === 'CONNECTED' ? 'GBP_API' : 'Local Database', updatedAt: reviews[0]?.syncedAt || null },
        averageRating: { value: avgRating, source: googleConn?.gbpApiStatus === 'CONNECTED' ? 'GBP_API' : reviews.length > 0 ? 'Local Database' : 'GBP API (Not Connected)', updatedAt: reviews[0]?.syncedAt || null },
        calls: calls || { value: null, source: 'GBP Performance API (Enable & Sync)', updatedAt: null },
        websiteClicks: websiteClicks || { value: null, source: 'GBP Performance API (Enable & Sync)', updatedAt: null },
        directions: directions || { value: null, source: 'GBP Performance API (Enable & Sync)', updatedAt: null },
        searchViews: searchViews || { value: null, source: 'GBP Performance API (Enable & Sync)', updatedAt: null },
        mapsViews: mapsViews || { value: null, source: 'GBP Performance API (Enable & Sync)', updatedAt: null },
        organicClicks: gscClicks || { value: null, source: 'Google Search Console (Not Connected)', updatedAt: null },
        pendingTasks: { value: pendingTasksCount + openRecommendationsCount, source: 'AI Recommendation Engine', updatedAt: new Date().toISOString() },
        competitorsTracked: { value: competitorCount, source: 'Manual Competitor List', updatedAt: null },
        mediaAssets: { value: mediaCount, source: 'Media Library', updatedAt: null },
        postsTotal: { value: postsCount, source: 'Posts Manager', updatedAt: null },
        postsPublished: { value: publishedPostsCount, source: 'Posts Manager', updatedAt: null },
        openProfileIssues: { value: openProfileIssuesCount, source: 'Profile Audit Engine', updatedAt: null },
        leadsTotal: { value: leads.length, source: 'Lead Tracker', updatedAt: null },
        confirmedOrders: { value: confirmedOrders, source: 'Lead Tracker', updatedAt: null },
        unreadNotifications,
      },
      latestAudit: latestAudit
        ? {
            id: latestAudit.id,
            status: latestAudit.status,
            pagesScanned: latestAudit.pagesScanned,
            issuesFound: latestAudit.issuesFound,
            criticalCount: latestAudit.criticalCount,
            highCount: latestAudit.highCount,
            mobileScore: latestAudit.mobileScore,
            seoScore: latestAudit.seoScore,
            source: latestAudit.source,
            completedAt: latestAudit.completedAt,
          }
        : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load overview' },
      { status: 500 }
    );
  }
}
