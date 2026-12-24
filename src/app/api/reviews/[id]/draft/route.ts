import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { generateReviewReplyDraft, getAiStatus } from '@/lib/ai';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const business = await getActiveBusiness();
    const review = await prisma.review.findFirst({ where: { id, businessId: business.id } });
    if (!review) return NextResponse.json({ error: 'Review not found' }, { status: 404 });

    const body = (await req.json().catch(() => ({}))) as { language?: 'en' | 'ur' };
    const language = body.language === 'ur' ? 'ur' : 'en';

    const aiStatus = getAiStatus();
    if (!aiStatus.configured) {
      return NextResponse.json(
        { error: 'AI API key is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY in .env.' },
        { status: 400 }
      );
    }

    const ai = await generateReviewReplyDraft({
      businessName: business.name,
      authorName: review.authorName,
      rating: review.rating,
      comment: review.comment,
      language,
    });

    await prisma.review.update({
      where: { id: review.id },
      data: {
        sentiment: ai.sentiment,
        complaints: JSON.stringify(ai.complaints),
      },
    });

    const response = await prisma.reviewResponse.create({
      data: {
        reviewId: review.id,
        language,
        draftText: ai.draftText,
        aiGenerated: true,
        aiProvider: `${ai.provider}:${ai.model}`,
        approvalStatus: 'DRAFT',
      },
    });

    await logAudit({
      businessId: business.id,
      actor: 'ai',
      action: 'REVIEW_REPLY_DRAFT_GENERATED',
      entityType: 'ReviewResponse',
      entityId: response.id,
      details: { language, provider: ai.provider },
    });

    return NextResponse.json({ ok: true, response, sentiment: ai.sentiment, complaints: ai.complaints });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate reply draft' },
      { status: 500 }
    );
  }
}
