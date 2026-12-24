import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';

const CreatePostSchema = z.object({
  title: z.string().min(2).max(160),
  body: z.string().min(5).max(1500),
  category: z.string().min(2).max(100),
  ctaType: z.enum(['CALL', 'LEARN_MORE', 'ORDER', 'BOOK', 'SIGN_UP', 'SHOP']).default('LEARN_MORE'),
  ctaUrl: z.string().optional().nullable(),
  altText: z.string().optional().nullable(),
  mediaAssetId: z.string().optional().nullable(),
  scheduledFor: z.string().optional().nullable(),
  topicType: z.enum(['STANDARD', 'OFFER', 'EVENT']).default('STANDARD'),
  aiGenerated: z.boolean().optional(),
  aiProvider: z.string().optional().nullable(),
});

export async function GET() {
  const business = await getActiveBusiness();
  const posts = await prisma.post.findMany({
    where: { businessId: business.id },
    include: { mediaAsset: true },
    orderBy: [{ scheduledFor: 'asc' }, { createdAt: 'desc' }],
  });
  return NextResponse.json({ posts });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const data = CreatePostSchema.parse(await req.json());

    const post = await prisma.post.create({
      data: {
        businessId: business.id,
        locationId: business.locations[0]?.id || null,
        mediaAssetId: data.mediaAssetId || null,
        title: data.title,
        body: data.body,
        category: data.category,
        ctaType: data.ctaType,
        ctaUrl: data.ctaUrl || business.website,
        altText: data.altText || null,
        topicType: data.topicType,
        status: data.scheduledFor ? 'PENDING_APPROVAL' : 'DRAFT',
        scheduledFor: data.scheduledFor ? new Date(data.scheduledFor) : null,
        aiGenerated: Boolean(data.aiGenerated),
        aiProvider: data.aiProvider || null,
      },
      include: { mediaAsset: true },
    });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'POST_DRAFT_CREATED',
      entityType: 'Post',
      entityId: post.id,
      details: { title: post.title, category: post.category },
    });

    return NextResponse.json({ ok: true, post });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create post' },
      { status: 400 }
    );
  }
}
