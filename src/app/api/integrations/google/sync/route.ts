import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit, pushNotification } from '@/lib/business';
import {
  listGbpAccounts,
  listGbpLocations,
  listGbpReviews,
  fetchGbpPerformanceMetrics,
  fetchGbpMonthlyKeywords,
  mapGbpStarRating,
} from '@/lib/google/gbp';
import { fetchGscAnalytics } from '@/lib/google/gsc';

export async function POST() {
  const business = await getActiveBusiness();
  const conn = await prisma.googleConnection.findFirst({ where: { businessId: business.id } });
  if (!conn || !conn.accountEmail) {
    return NextResponse.json(
      { error: 'Google account is not connected yet. Connect via Settings → Integrations.' },
      { status: 400 }
    );
  }

  const results: Record<string, unknown> = {};
  const errors: string[] = [];

  // 1. Sync Google Business Profile (account -> location -> snapshot -> reviews)
  try {
    const accounts = await listGbpAccounts(business.id);
    if (accounts.length > 0) {
      const accountName = accounts[0].name; // "accounts/12345"
      const accountId = accountName.replace(/^accounts\//, '');
      const locations = await listGbpLocations(business.id, accountName);
      if (locations.length > 0) {
        const loc = locations[0];
        const locationId = loc.name.replace(/^locations\//, '');
        const addressText = loc.storefrontAddress
          ? [
              ...(loc.storefrontAddress.addressLines || []),
              loc.storefrontAddress.locality,
              loc.storefrontAddress.administrativeArea,
              loc.storefrontAddress.postalCode,
            ]
              .filter(Boolean)
              .join(', ')
          : business.address;

        const additionalCats = (loc.categories?.additionalCategories || [])
          .map((c) => c.displayName)
          .filter(Boolean) as string[];

        await prisma.business.update({
          where: { id: business.id },
          data: {
            name: loc.title || business.name,
            phone: loc.phoneNumbers?.primaryPhone || business.phone,
            website: loc.websiteUri || business.website,
            address: addressText,
            primaryCategory: loc.categories?.primaryCategory?.displayName || business.primaryCategory,
            ...(additionalCats.length > 0 ? { additionalCategories: JSON.stringify(additionalCats) } : {}),
            ...(loc.profile?.description ? { description: loc.profile.description } : {}),
            ...(loc.regularHours ? { operatingHours: JSON.stringify(loc.regularHours) } : {}),
          },
        });

        let dbLoc = business.locations[0];
        if (dbLoc) {
          dbLoc = await prisma.businessLocation.update({
            where: { id: dbLoc.id },
            data: {
              gbpAccountId: accountId,
              gbpLocationId: locationId,
              name: loc.title || dbLoc.name,
              address: addressText,
              phone: loc.phoneNumbers?.primaryPhone || dbLoc.phone,
              website: loc.websiteUri || dbLoc.website,
              primaryCategory: loc.categories?.primaryCategory?.displayName || dbLoc.primaryCategory,
              lastSyncedAt: new Date(),
            },
          });
        } else {
          dbLoc = await prisma.businessLocation.create({
            data: {
              businessId: business.id,
              label: 'Main Location',
              gbpAccountId: accountId,
              gbpLocationId: locationId,
              name: loc.title || business.name,
              address: addressText,
              phone: loc.phoneNumbers?.primaryPhone || business.phone,
              website: loc.websiteUri || business.website,
              mapsUrl: business.mapsUrl,
              primaryCategory: loc.categories?.primaryCategory?.displayName || business.primaryCategory,
              lastSyncedAt: new Date(),
            },
          });
        }

        await prisma.businessProfileSnapshot.create({
          data: {
            businessId: business.id,
            locationId: dbLoc.id,
            source: 'GBP_API',
            rawPayload: JSON.stringify(loc),
            businessName: loc.title || business.name,
            address: addressText,
            phone: loc.phoneNumbers?.primaryPhone || null,
            website: loc.websiteUri || null,
            primaryCategory: loc.categories?.primaryCategory?.displayName || null,
            additionalCategories: JSON.stringify(additionalCats),
            description: loc.profile?.description || null,
            operatingHours: loc.regularHours ? JSON.stringify(loc.regularHours) : null,
          },
        });

        // Sync reviews
        let syncedReviews = 0;
        try {
          const revData = await listGbpReviews(business.id, accountId, locationId);
          for (const rv of revData.reviews || []) {
            const rating = mapGbpStarRating(rv.starRating);
            await prisma.review.upsert({
              where: { externalId: rv.reviewId },
              update: {
                comment: rv.comment || '',
                rating,
                syncedAt: new Date(),
              },
              create: {
                businessId: business.id,
                locationId: dbLoc?.id || null,
                externalId: rv.reviewId,
                authorName: rv.reviewer?.displayName || 'Google Reviewer',
                rating,
                comment: rv.comment || '',
                source: 'GBP_API',
                reviewedAt: new Date(rv.createTime),
              },
            });
            syncedReviews++;
          }
        } catch (revErr) {
          errors.push(`Reviews sync: ${revErr instanceof Error ? revErr.message : String(revErr)}`);
        }

        // Sync GBP Performance API (last 28 days real Search/Maps views, calls, website clicks, directions)
        let performanceSynced: Record<string, unknown> | null = null;
        try {
          const perfEnd = new Date(Date.now() - 2 * 86400000);
          const perfStart = new Date(Date.now() - 30 * 86400000);
          const perf = await fetchGbpPerformanceMetrics(business.id, locationId, perfStart, perfEnd);
          await prisma.performanceMetric.deleteMany({
            where: { businessId: business.id, source: 'GBP_PERFORMANCE_API' },
          });
          await prisma.performanceMetric.createMany({
            data: [
              { businessId: business.id, metricType: 'CALLS', value: perf.calls, periodStart: perfStart, periodEnd: perfEnd, source: 'GBP_PERFORMANCE_API' },
              { businessId: business.id, metricType: 'WEBSITE_CLICKS', value: perf.websiteClicks, periodStart: perfStart, periodEnd: perfEnd, source: 'GBP_PERFORMANCE_API' },
              { businessId: business.id, metricType: 'DIRECTIONS', value: perf.directions, periodStart: perfStart, periodEnd: perfEnd, source: 'GBP_PERFORMANCE_API' },
              { businessId: business.id, metricType: 'MESSAGING_CLICKS', value: perf.messagingClicks, periodStart: perfStart, periodEnd: perfEnd, source: 'GBP_PERFORMANCE_API' },
              { businessId: business.id, metricType: 'SEARCH_VIEWS', value: perf.searchViews, periodStart: perfStart, periodEnd: perfEnd, source: 'GBP_PERFORMANCE_API' },
              { businessId: business.id, metricType: 'MAPS_VIEWS', value: perf.mapsViews, periodStart: perfStart, periodEnd: perfEnd, source: 'GBP_PERFORMANCE_API' },
            ],
          });

          // Monthly GBP Search Keywords (real Google search terms)
          const now = new Date();
          const endMonth = now.getUTCMonth() + 1;
          const endYear = now.getUTCFullYear();
          const startDt = new Date(Date.UTC(endYear, now.getUTCMonth() - 2, 1));
          let keywordsSynced = 0;
          try {
            const kws = await fetchGbpMonthlyKeywords(
              business.id,
              locationId,
              startDt.getUTCFullYear(),
              startDt.getUTCMonth() + 1,
              endYear,
              endMonth
            );
            if (kws.length > 0) {
              await prisma.performanceMetric.deleteMany({
                where: { businessId: business.id, metricType: 'GBP_KEYWORD_IMPRESSIONS' },
              });
              await prisma.performanceMetric.createMany({
                data: kws.map((k) => ({
                  businessId: business.id,
                  metricType: 'GBP_KEYWORD_IMPRESSIONS',
                  value: k.impressions,
                  dimension: k.keyword,
                  periodStart: startDt,
                  periodEnd: now,
                  source: 'GBP_PERFORMANCE_API',
                })),
              });
              keywordsSynced = kws.length;
            }
          } catch {
            // Monthly keywords may be unavailable depending on Google rollout/volume
          }

          performanceSynced = { ...perf, keywordsSynced };
        } catch (perfErr) {
          errors.push(`GBP Performance API: ${perfErr instanceof Error ? perfErr.message : String(perfErr)}`);
        }

        await prisma.googleConnection.update({
          where: { id: conn.id },
          data: { gbpApiStatus: 'CONNECTED', lastSyncAt: new Date(), lastError: null },
        });
        results.gbp = { accountId, locationId, locationTitle: loc.title, syncedReviews, performance: performanceSynced };
      } else {
        results.gbp = { message: 'No Business Profile locations found on this Google account.' };
      }
    } else {
      results.gbp = { message: 'No Business Profile accounts returned.' };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(msg);
    await prisma.googleConnection.update({
      where: { id: conn.id },
      data: {
        gbpApiStatus: msg.includes('GBP_APPROVAL_REQUIRED') ? 'PENDING_APPROVAL' : 'ERROR',
        lastError: msg.slice(0, 300),
      },
    });
  }

  // 2. Sync Google Search Console (last 28 days)
  try {
    const siteUrl = conn.gscSiteUrl || process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL || 'https://dprintinghub.com/';
    const endDate = new Date(Date.now() - 2 * 86400000);
    const startDate = new Date(Date.now() - 30 * 86400000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    const rows = await fetchGscAnalytics({
      businessId: business.id,
      siteUrl,
      startDate: fmt(startDate),
      endDate: fmt(endDate),
      dimensions: ['query'],
      rowLimit: 50,
    });

    await prisma.performanceMetric.deleteMany({
      where: { businessId: business.id, source: 'GOOGLE_SEARCH_CONSOLE' },
    });

    let totalClicks = 0;
    let totalImpressions = 0;
    for (const row of rows) {
      totalClicks += row.clicks;
      totalImpressions += row.impressions;
      await prisma.performanceMetric.createMany({
        data: [
          {
            businessId: business.id,
            metricType: 'GSC_CLICKS',
            value: row.clicks,
            dimension: row.keys?.[0] || 'unknown',
            periodStart: startDate,
            periodEnd: endDate,
            source: 'GOOGLE_SEARCH_CONSOLE',
          },
          {
            businessId: business.id,
            metricType: 'GSC_IMPRESSIONS',
            value: row.impressions,
            dimension: row.keys?.[0] || 'unknown',
            periodStart: startDate,
            periodEnd: endDate,
            source: 'GOOGLE_SEARCH_CONSOLE',
          },
        ],
      });
    }

    await prisma.googleConnection.update({
      where: { id: conn.id },
      data: { gscStatus: 'CONNECTED', lastSyncAt: new Date() },
    });
    results.gsc = { queriesSynced: rows.length, totalClicks, totalImpressions };
  } catch (err) {
    errors.push(`Search Console sync: ${err instanceof Error ? err.message : String(err)}`);
  }

  await logAudit({
    businessId: business.id,
    actor: 'owner',
    action: 'GOOGLE_SYNC_EXECUTED',
    entityType: 'GoogleConnection',
    details: { results, errors },
  });

  if (errors.length > 0) {
    await pushNotification({
      businessId: business.id,
      type: 'SYNC_FAILED',
      severity: 'WARNING',
      title: 'Google sync completed with notices',
      message: errors[0].slice(0, 220),
    });
  }

  return NextResponse.json({ ok: errors.length === 0, results, errors });
}
