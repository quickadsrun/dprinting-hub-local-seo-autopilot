import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { createGbpLocalPost, listGbpAccounts, listGbpLocations } from '@/lib/google/gbp';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const business = await getActiveBusiness();
    const post = await prisma.post.findFirst({
      where: { id, businessId: business.id },
      include: { mediaAsset: true },
    });
    if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });

    const body = (await req.json()) as {
      action?: 'APPROVE' | 'PUBLISH' | 'MARK_MANUAL_PUBLISHED' | 'SCHEDULE' | 'EDIT';
      title?: string;
      body?: string;
      ctaType?: string;
      ctaUrl?: string;
      scheduledFor?: string | null;
    };

    if (body.action === 'APPROVE') {
      const updated = await prisma.post.update({
        where: { id },
        data: { status: 'APPROVED', approvedBy: 'owner', approvedAt: new Date() },
        include: { mediaAsset: true },
      });
      await logAudit({
        businessId: business.id,
        actor: 'owner',
        action: 'POST_APPROVED',
        entityType: 'Post',
        entityId: id,
      });
      return NextResponse.json({ ok: true, post: updated });
    }

    if (body.action === 'PUBLISH') {
      const conn = await prisma.googleConnection.findFirst({ where: { businessId: business.id } });
      let loc = business.locations[0];
      let accountId = loc?.gbpAccountId || process.env.GOOGLE_GBP_ACCOUNT_ID || '';
      let locationId = loc?.gbpLocationId || process.env.GOOGLE_GBP_LOCATION_ID || '';

      // Auto-discover & persist GBP account/location IDs if connected but missing locally
      if (conn?.gbpApiStatus === 'CONNECTED' && (!accountId || !locationId)) {
        try {
          const accounts = await listGbpAccounts(business.id);
          if (accounts.length > 0) {
            const accountName = accounts[0].name;
            accountId = accountName.replace(/^accounts\//, '');
            const locations = await listGbpLocations(business.id, accountName);
            if (locations.length > 0) {
              const gbpLoc = locations[0];
              locationId = gbpLoc.name.replace(/^locations\//, '');
              if (loc) {
                loc = await prisma.businessLocation.update({
                  where: { id: loc.id },
                  data: { gbpAccountId: accountId, gbpLocationId: locationId, lastSyncedAt: new Date() },
                });
              } else {
                loc = await prisma.businessLocation.create({
                  data: {
                    businessId: business.id,
                    label: 'Main Location',
                    gbpAccountId: accountId,
                    gbpLocationId: locationId,
                    name: gbpLoc.title || business.name,
                    phone: gbpLoc.phoneNumbers?.primaryPhone || business.phone,
                    website: gbpLoc.websiteUri || business.website,
                    mapsUrl: business.mapsUrl,
                    primaryCategory: gbpLoc.categories?.primaryCategory?.displayName || business.primaryCategory,
                    lastSyncedAt: new Date(),
                  },
                });
              }
            }
          }
        } catch {
          // Fall through to honest error message below
        }
      }

      if (!conn || conn.gbpApiStatus !== 'CONNECTED' || !accountId || !locationId) {
        const missingIds = conn?.gbpApiStatus === 'CONNECTED' && (!accountId || !locationId);
        const updated = await prisma.post.update({
          where: { id },
          data: {
            status: 'READY_MANUAL',
            approvedBy: 'owner',
            approvedAt: new Date(),
            publishChannel: 'MANUAL_GBP',
            errorMessage: missingIds
              ? 'GBP is connected, but no Business Profile location/account ID was found. Click "Sync Now" in Settings (or verify this Google account owns the Business Profile).'
              : 'Google Business Profile API is not connected/approved yet. Post is approved and ready to copy & publish manually on GBP.',
          },
          include: { mediaAsset: true },
        });
        return NextResponse.json({
          ok: true,
          mode: 'MANUAL_READY',
          message: missingIds
            ? 'GBP account/location ID missing. Go to Settings and click "Sync Now" to refresh.'
            : 'Approved & moved to Ready Queue! Connect an approved Google Business Profile API in Settings to publish directly.',
          post: updated,
        });
      }

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';
      const publicMediaUrl =
        post.mediaAsset && appUrl.startsWith('https://')
          ? `${appUrl.replace(/\/$/, '')}${post.mediaAsset.publicUrl}`
          : undefined;

      const created = await createGbpLocalPost(business.id, accountId, locationId, {
        summary: `${post.title}\n\n${post.body}`,
        topicType: post.topicType as 'STANDARD' | 'OFFER' | 'EVENT',
        ctaType: post.ctaType as 'CALL' | 'LEARN_MORE' | 'ORDER' | 'BOOK' | 'SIGN_UP' | 'SHOP',
        ctaUrl: post.ctaUrl || business.website,
        mediaUrl: publicMediaUrl,
      });

      const updated = await prisma.post.update({
        where: { id },
        data: {
          status: 'PUBLISHED',
          approvedBy: 'owner',
          approvedAt: post.approvedAt || new Date(),
          publishedAt: new Date(),
          publishChannel: 'GBP_API',
          gbpPostName: created.name,
          errorMessage: null,
        },
        include: { mediaAsset: true },
      });

      await logAudit({
        businessId: business.id,
        actor: 'owner',
        action: 'POST_PUBLISHED_GBP',
        entityType: 'Post',
        entityId: id,
        details: { gbpPostName: created.name },
      });

      return NextResponse.json({ ok: true, mode: 'GBP_API', post: updated });
    }

    if (body.action === 'MARK_MANUAL_PUBLISHED') {
      const updated = await prisma.post.update({
        where: { id },
        data: {
          status: 'PUBLISHED',
          approvedBy: 'owner',
          approvedAt: post.approvedAt || new Date(),
          publishedAt: new Date(),
          publishChannel: 'MANUAL_GBP',
          errorMessage: null,
        },
        include: { mediaAsset: true },
      });
      await logAudit({
        businessId: business.id,
        actor: 'owner',
        action: 'POST_MARKED_MANUAL_PUBLISHED',
        entityType: 'Post',
        entityId: id,
      });
      return NextResponse.json({ ok: true, post: updated });
    }

    const updated = await prisma.post.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.body !== undefined ? { body: body.body } : {}),
        ...(body.ctaType !== undefined ? { ctaType: body.ctaType } : {}),
        ...(body.ctaUrl !== undefined ? { ctaUrl: body.ctaUrl } : {}),
        ...(body.scheduledFor !== undefined
          ? {
              scheduledFor: body.scheduledFor ? new Date(body.scheduledFor) : null,
              status: body.scheduledFor ? 'SCHEDULED' : post.status,
            }
          : {}),
      },
      include: { mediaAsset: true },
    });

    return NextResponse.json({ ok: true, post: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update post' },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const business = await getActiveBusiness();
  await prisma.post.deleteMany({ where: { id, businessId: business.id } });
  return NextResponse.json({ ok: true });
}
