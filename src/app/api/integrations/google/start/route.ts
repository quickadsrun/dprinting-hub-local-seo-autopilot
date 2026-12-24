import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { buildGoogleAuthUrl, isGoogleOAuthConfigured } from '@/lib/google/oauth';

export async function GET() {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          'Google OAuth credentials are missing. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env and restart the server.',
      },
      { status: 400 }
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  const url = buildGoogleAuthUrl(state);
  const res = NextResponse.redirect(url);
  res.cookies.set('google_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 600,
    path: '/',
  });
  return res;
}
