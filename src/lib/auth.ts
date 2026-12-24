import { cookies } from 'next/headers';
import { verifySessionToken } from './crypto';

export const SESSION_COOKIE_NAME = 'dph_seo_session';

export async function getSessionUser() {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(raw);
  } catch {
    return null;
  }
}
