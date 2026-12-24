import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit, pushNotification } from '@/lib/business';
import { encryptSecret } from '@/lib/crypto';
import { exchangeCodeForTokens, fetchGoogleAccountEmail } from '@/lib/google/oauth';

export async function GET(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const oauthError = req.nextUrl.searchParams.get('error');
  const savedState = req.cookies.get('google_oauth_state')?.value;

  if (oauthError) {
    return NextResponse.redirect(`${appUrl}/settings?googleError=${encodeURIComponent(oauthError)}`);
  }
  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${appUrl}/settings?googleError=invalid_oauth_state`);
  }

  try {
    const business = await getActiveBusiness();
    const tokens = await exchangeCodeForTokens(code);
    const email = await fetchGoogleAccountEmail(tokens.access_token);

    const existing = await prisma.googleConnection.findFirst({ where: { businessId: business.id } });
    const data = {
      accountEmail: email,
      scopes: tokens.scope,
      accessTokenEncrypted: encryptSecret(tokens.access_token),
      ...(tokens.refresh_token ? { refreshTokenEncrypted: encryptSecret(tokens.refresh_token) } : {}),
      tokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
      gbpApiStatus: tokens.scope.includes('business.manage') ? 'PENDING_APPROVAL' : 'NOT_CONNECTED',
      gscStatus: tokens.scope.includes('webmasters') ? 'CONNECTED' : 'NOT_CONNECTED',
      lastError: null,
      connectedAt: new Date(),
    };

    if (existing) {
      await prisma.googleConnection.update({ where: { id: existing.id }, data });
    } else {
      await prisma.googleConnection.create({ data: { businessId: business.id, provider: 'GOOGLE', ...data } });
    }

    await logAudit({
      businessId: business.id,
      actor: email || 'google-oauth',
      action: 'GOOGLE_ACCOUNT_CONNECTED',
      entityType: 'GoogleConnection',
      details: { email, scopes: tokens.scope },
    });

    await pushNotification({
      businessId: business.id,
      type: 'PROFILE_CHANGED',
      severity: 'SUCCESS',
      title: 'Google account connected successfully',
      message: `Authorized as ${email || 'Google user'}. Click "Sync Now" to verify Business Profile API access and pull Search Console metrics.`,
    });

    const res = NextResponse.redirect(`${appUrl}/settings?googleConnected=1`);
    res.cookies.delete('google_oauth_state');
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OAuth callback failed';
    return NextResponse.redirect(`${appUrl}/settings?googleError=${encodeURIComponent(msg.slice(0, 180))}`);
  }
}
