import { prisma } from '../prisma';
import { encryptSecret, decryptSecret } from '../crypto';

export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/business.manage',
  'https://www.googleapis.com/auth/webmasters.readonly',
];

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function getGoogleRedirectUri(): string {
  return (
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/api/integrations/google/callback`
  );
}

export function buildGoogleAuthUrl(state: string): string {
  if (!isGoogleOAuthConfigured()) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured in .env');
  }
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: getGoogleRedirectUri(),
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    scope: GOOGLE_OAUTH_SCOPES.join(' '),
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: getGoogleRedirectUri(),
      grant_type: 'authorization_code',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google token exchange failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  return (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope: string;
    token_type: string;
    id_token?: string;
  };
}

export async function fetchGoogleAccountEmail(accessToken: string): Promise<string | null> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const info = (await res.json()) as { email?: string };
  return info.email || null;
}

export async function getValidGoogleAccessToken(businessId: string): Promise<{
  accessToken: string;
  connectionId: string;
}> {
  const conn = await prisma.googleConnection.findFirst({ where: { businessId } });
  if (!conn || !conn.accessTokenEncrypted) {
    throw new Error('Google account is not connected yet. Connect via Settings → Integrations.');
  }

  const now = Date.now();
  const expiresAt = conn.tokenExpiresAt ? conn.tokenExpiresAt.getTime() : 0;

  if (expiresAt > now + 60_000) {
    return { accessToken: decryptSecret(conn.accessTokenEncrypted), connectionId: conn.id };
  }

  if (!conn.refreshTokenEncrypted || !isGoogleOAuthConfigured()) {
    throw new Error('Google access token expired. Please reconnect your Google account.');
  }

  const refreshToken = decryptSecret(conn.refreshTokenEncrypted);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      grant_type: 'refresh_token',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    await prisma.googleConnection.update({
      where: { id: conn.id },
      data: { lastError: `Token refresh failed: ${errText.slice(0, 200)}`, gbpApiStatus: 'ERROR' },
    });
    throw new Error('Failed to refresh Google OAuth token. Please reconnect your account.');
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  await prisma.googleConnection.update({
    where: { id: conn.id },
    data: {
      accessTokenEncrypted: encryptSecret(data.access_token),
      tokenExpiresAt: new Date(Date.now() + data.expires_in * 1000),
      lastError: null,
    },
  });

  return { accessToken: data.access_token, connectionId: conn.id };
}

export async function revokeGoogleConnection(businessId: string) {
  const conn = await prisma.googleConnection.findFirst({ where: { businessId } });
  if (!conn) return;

  if (conn.accessTokenEncrypted) {
    try {
      const token = decryptSecret(conn.accessTokenEncrypted);
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
        method: 'POST',
      });
    } catch {
      // Ignore network revocation error; still wipe local encrypted tokens.
    }
  }

  await prisma.googleConnection.update({
    where: { id: conn.id },
    data: {
      accountEmail: null,
      scopes: null,
      accessTokenEncrypted: null,
      refreshTokenEncrypted: null,
      tokenExpiresAt: null,
      gbpApiStatus: 'NOT_CONNECTED',
      gscStatus: 'NOT_CONNECTED',
      lastError: null,
      connectedAt: null,
    },
  });
}
