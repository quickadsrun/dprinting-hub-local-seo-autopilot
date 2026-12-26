import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseInitialized } from '@/lib/db-init';
import { getAiStatus } from '@/lib/ai';
import { isGoogleOAuthConfigured } from '@/lib/google/oauth';

export async function GET() {
  const startedAt = Date.now();
  try {
    await ensureDatabaseInitialized();
    const businessCount = await prisma.business.count();
    const conn = await prisma.googleConnection.findFirst({
      select: {
        gbpApiStatus: true,
        gscStatus: true,
        lastSyncAt: true,
      },
    });

    return NextResponse.json({
      ok: true,
      service: 'dprinting-hub-local-seo-autopilot',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      database: {
        connected: true,
        businesses: businessCount,
      },
      integrations: {
        googleOAuthConfigured: isGoogleOAuthConfigured(),
        gbpApiStatus: conn?.gbpApiStatus || 'NOT_CONNECTED',
        gscStatus: conn?.gscStatus || 'NOT_CONNECTED',
        lastSyncAt: conn?.lastSyncAt || null,
        aiConfigured: getAiStatus().configured,
        whatsappCloudConfigured: Boolean(
          process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
            process.env.WHATSAPP_ACCESS_TOKEN?.trim()
        ),
        ga4Configured: Boolean(process.env.GOOGLE_GA4_PROPERTY_ID?.trim()),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
        database: { connected: false },
        error: err instanceof Error ? err.message : 'Health check failed',
      },
      { status: 500 }
    );
  }
}
