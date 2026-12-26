import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { replyToGbpReview } from '@/lib/google/gbp';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const business = await getActiveBusiness();
    const review = await prisma.review.findFirst({ where: { id, businessId: business.id } });
    if (!review) return NextResponse.json({ error: 'Review not found' }, { status: 404 });

    const body = (await req.json()) as {
      responseId?: string;
      replyText: string;
      language?: 'en' | 'ur';
      publishToGbp?: boolean;
    };

    if (!body.replyText?.trim()) {
      return NextResponse.json({ error: 'Reply text cannot be empty.' }, { status: 400 });
    }

    const conn = await prisma.googleConnection.findFirst({ where: { businessId: business.id } });
    const loc = business.locations[0];
    const accountId = loc?.gbpAccountId || process.env.GOOGLE_GBP_ACCOUNT_ID;
    const locationId = loc?.gbpLocationId || process.env.GOOGLE_GBP_LOCATION_ID;
    const canPublishGbp =
      body.publishToGbp !== false &&
      conn?.gbpApiStatus === 'CONNECTED' &&
      review.externalId &&
      accountId &&
      locationId;

    let publishMode: 'GBP_API' | 'MANUAL_COPY' = 'MANUAL_COPY';
    let errorMessage: string | null = null;

    if (canPublishGbp) {
      await replyToGbpReview(
        business.id,
        accountId!,
        locationId!,
        review.externalId!,
        body.replyText.trim()
      );
      publishMode = 'GBP_API';
    } else if (body.publishToGbp) {
      errorMessage =
        conn?.gbpApiStatus === 'CONNECTED'
          ? 'GBP account/location ID is missing — click Sync Now in Settings, then try again.'
          : 'GBP API not connected yet — approved reply saved for manual copy & paste on Google.';
    }

    const saved = body.responseId
      ? await prisma.reviewResponse.update({
          where: { id: body.responseId },
          data: {
            draftText: body.replyText.trim(),
            approvalStatus: publishMode === 'GBP_API' ? 'PUBLISHED' : 'APPROVED',
            approvedBy: 'owner',
            approvedAt: new Date(),
            publishedAt: publishMode === 'GBP_API' ? new Date() : null,
            publishMode,
            errorMessage,
          },
        })
      : await prisma.reviewResponse.create({
          data: {
            reviewId: review.id,
            language: body.language || 'en',
            draftText: body.replyText.trim(),
            aiGenerated: false,
            approvalStatus: publishMode === 'GBP_API' ? 'PUBLISHED' : 'APPROVED',
            approvedBy: 'owner',
            approvedAt: new Date(),
            publishedAt: publishMode === 'GBP_API' ? new Date() : null,
            publishMode,
            errorMessage,
          },
        });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: publishMode === 'GBP_API' ? 'REVIEW_REPLY_PUBLISHED_GBP' : 'REVIEW_REPLY_APPROVED_MANUAL',
      entityType: 'ReviewResponse',
      entityId: saved.id,
      details: { reviewId: review.id, publishMode },
    });

    return NextResponse.json({ ok: true, mode: publishMode, response: saved, message: errorMessage });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to publish reply' },
      { status: 500 }
    );
  }
}
