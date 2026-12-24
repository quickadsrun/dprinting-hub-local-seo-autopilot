import fs from 'fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { analyzeMediaAndGenerateSeo, getAiStatus } from '@/lib/ai';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const business = await getActiveBusiness();
    const asset = await prisma.mediaAsset.findFirst({ where: { id, businessId: business.id } });
    if (!asset) return NextResponse.json({ error: 'Media asset not found' }, { status: 404 });

    const aiStatus = getAiStatus();
    if (!aiStatus.configured) {
      return NextResponse.json(
        {
          error:
            'AI API key is not configured yet. Add GEMINI_API_KEY (or OPENAI_API_KEY) to .env and restart the server.',
        },
        { status: 400 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { hint?: string };
    const buffer = await fs.readFile(asset.storagePath);
    const canInline =
      (asset.mediaType === 'IMAGE' && buffer.length <= 12 * 1024 * 1024) ||
      (asset.mediaType === 'VIDEO' && aiStatus.provider === 'gemini' && buffer.length <= 15 * 1024 * 1024);

    const aiResult = await analyzeMediaAndGenerateSeo({
      businessName: business.name,
      city: business.city,
      website: business.website,
      phone: business.phone || '0332-0004002',
      originalName: asset.originalName,
      mimeType: asset.mimeType,
      base64: canInline ? buffer.toString('base64') : undefined,
      userHint: body.hint,
      mediaType: asset.mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE',
    });

    const updated = await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        category: aiResult.category,
        aiAnalyzed: true,
        aiProvider: `${aiResult.provider}:${aiResult.model}`,
        aiHeading: aiResult.heading,
        aiDescription: aiResult.description,
        aiAltText: aiResult.altText,
        aiCaption: aiResult.caption,
        aiSuggestedCta: aiResult.suggestedCta,
        aiKeywords: JSON.stringify(aiResult.keywords),
        aiDetectedService: aiResult.detectedService,
      },
    });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'MEDIA_AI_ANALYZED',
      entityType: 'MediaAsset',
      entityId: asset.id,
      details: { provider: aiResult.provider, category: aiResult.category },
    });

    return NextResponse.json({ ok: true, asset: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI analysis failed' },
      { status: 500 }
    );
  }
}
