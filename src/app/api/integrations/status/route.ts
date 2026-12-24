import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness } from '@/lib/business';
import { getAiStatus } from '@/lib/ai';
import { getGoogleRedirectUri, isGoogleOAuthConfigured } from '@/lib/google/oauth';

export async function GET() {
  const business = await getActiveBusiness();
  const conn = await prisma.googleConnection.findFirst({ where: { businessId: business.id } });

  return NextResponse.json({
    ai: getAiStatus(),
    google: {
      oauthConfigured: isGoogleOAuthConfigured(),
      redirectUri: getGoogleRedirectUri(),
      connected: Boolean(conn?.accountEmail),
      accountEmail: conn?.accountEmail || null,
      scopes: conn?.scopes || null,
      gbpApiStatus: conn?.gbpApiStatus || 'NOT_CONNECTED',
      gscStatus: conn?.gscStatus || 'NOT_CONNECTED',
      gscSiteUrl: conn?.gscSiteUrl || process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL || 'https://dprintinghub.com/',
      gbpAccountId: process.env.GOOGLE_GBP_ACCOUNT_ID || business.locations[0]?.gbpAccountId || null,
      gbpLocationId: process.env.GOOGLE_GBP_LOCATION_ID || business.locations[0]?.gbpLocationId || null,
      lastSyncAt: conn?.lastSyncAt || null,
      lastError: conn?.lastError || null,
    },
    pagespeed: {
      configured: Boolean(process.env.GOOGLE_PAGESPEED_API_KEY?.trim()),
      note: 'Works anonymously with lower quota; add GOOGLE_PAGESPEED_API_KEY for higher quota.',
    },
    rankTracker: {
      configured: Boolean(process.env.RANK_TRACKER_API_KEY?.trim()),
      provider: process.env.RANK_TRACKER_PROVIDER || null,
    },
    email: {
      configured: Boolean(process.env.RESEND_API_KEY?.trim()),
      alertTo: process.env.EMAIL_ALERT_TO || null,
    },
    redis: {
      configured: Boolean(process.env.REDIS_URL?.trim()),
    },
  });
}
