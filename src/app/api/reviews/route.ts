import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit, pushNotification } from '@/lib/business';

const CreateReviewSchema = z.object({
  authorName: z.string().min(1).max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(1).max(2000),
  language: z.enum(['en', 'ur', 'mixed']).default('en'),
  reviewedAt: z.string().optional(),
});

export async function GET() {
  const business = await getActiveBusiness();
  const reviews = await prisma.review.findMany({
    where: { businessId: business.id },
    include: { responses: { orderBy: { createdAt: 'desc' } } },
    orderBy: { reviewedAt: 'desc' },
  });
  return NextResponse.json({ reviews });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const data = CreateReviewSchema.parse(await req.json());

    const review = await prisma.review.create({
      data: {
        businessId: business.id,
        locationId: business.locations[0]?.id || null,
        authorName: data.authorName,
        rating: data.rating,
        comment: data.comment,
        language: data.language,
        sentiment: data.rating >= 4 ? 'POSITIVE' : data.rating === 3 ? 'NEUTRAL' : 'NEGATIVE',
        source: 'MANUAL_ENTRY',
        reviewedAt: data.reviewedAt ? new Date(data.reviewedAt) : new Date(),
      },
      include: { responses: true },
    });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'REVIEW_LOGGED_MANUAL',
      entityType: 'Review',
      entityId: review.id,
      details: { rating: review.rating, authorName: review.authorName },
    });

    if (review.rating <= 2) {
      await pushNotification({
        businessId: business.id,
        type: 'NEGATIVE_REVIEW',
        severity: 'CRITICAL',
        title: `Low rating review (${review.rating}★) needs attention`,
        message: `${review.authorName} left a ${review.rating}-star review. Draft a calm, helpful response in Review Management.`,
      });
    }

    return NextResponse.json({ ok: true, review });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save review' },
      { status: 400 }
    );
  }
}
