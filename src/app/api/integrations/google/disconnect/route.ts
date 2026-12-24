import { NextResponse } from 'next/server';
import { getActiveBusiness, logAudit, pushNotification } from '@/lib/business';
import { revokeGoogleConnection } from '@/lib/google/oauth';

export async function POST() {
  try {
    const business = await getActiveBusiness();
    await revokeGoogleConnection(business.id);
    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'GOOGLE_ACCOUNT_DISCONNECTED',
      entityType: 'GoogleConnection',
      details: { revokedAndCleared: true },
    });
    await pushNotification({
      businessId: business.id,
      type: 'INTEGRATION_DISCONNECTED',
      severity: 'WARNING',
      title: 'Google integration disconnected',
      message: 'Encrypted OAuth tokens have been revoked and removed from this workspace.',
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Disconnect failed' },
      { status: 500 }
    );
  }
}
