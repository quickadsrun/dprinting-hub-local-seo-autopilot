import fs from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { sha256Buffer } from '@/lib/crypto';
import { analyzeMediaAndGenerateSeo, getAiStatus } from '@/lib/ai';

export async function GET(req: NextRequest) {
  const business = await getActiveBusiness();
  const category = req.nextUrl.searchParams.get('category');
  const assets = await prisma.mediaAsset.findMany({
    where: {
      businessId: business.id,
      ...(category && category !== 'ALL' ? { category } : {}),
    },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ assets, aiStatus: getAiStatus() });
}

export async function POST(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const userHint = String(formData.get('hint') || '').trim();
    const requestedCategory = String(formData.get('category') || '').trim();
    const autoCreatePost = formData.get('autoCreatePost') === 'true';

    if (!file) {
      return NextResponse.json({ error: 'Please select a photo or video file to upload.' }, { status: 400 });
    }

    const mimeType = file.type || 'application/octet-stream';
    const isImage = mimeType.startsWith('image/');
    const isVideo = mimeType.startsWith('video/');
    if (!isImage && !isVideo) {
      return NextResponse.json({ error: 'Only image and video files are supported.' }, { status: 400 });
    }

    const maxBytes = 40 * 1024 * 1024; // 40MB
    if (file.size > maxBytes) {
      return NextResponse.json({ error: 'File exceeds 40MB upload limit.' }, { status: 400 });
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const checksum = sha256Buffer(buffer);

    const existingDuplicate = await prisma.mediaAsset.findFirst({
      where: { businessId: business.id, checksumSha256: checksum },
    });

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });

    const safeExt = (path.extname(file.name) || (isImage ? '.jpg' : '.mp4')).replace(/[^a-zA-Z0-9.]/g, '');
    const storedName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`;
    const fullPath = path.join(uploadsDir, storedName);
    await fs.writeFile(fullPath, buffer);
    const publicUrl = `/uploads/${storedName}`;

    // Run AI Vision SEO analysis when an AI key is configured
    const aiStatus = getAiStatus();
    let aiResult: Awaited<ReturnType<typeof analyzeMediaAndGenerateSeo>> | null = null;
    let aiError: string | null = null;

    if (aiStatus.configured) {
      try {
        // Inline base64 for images up to 12MB and videos up to 15MB (Gemini)
        const canInline =
          (isImage && buffer.length <= 12 * 1024 * 1024) ||
          (isVideo && aiStatus.provider === 'gemini' && buffer.length <= 15 * 1024 * 1024);

        aiResult = await analyzeMediaAndGenerateSeo({
          businessName: business.name,
          city: business.city,
          website: business.website,
          phone: business.phone || '0332-0004002',
          originalName: file.name,
          mimeType,
          base64: canInline ? buffer.toString('base64') : undefined,
          userHint: userHint || undefined,
          mediaType: isImage ? 'IMAGE' : 'VIDEO',
        });
      } catch (err) {
        aiError = err instanceof Error ? err.message : 'AI analysis failed';
      }
    }

    const googleConn = await prisma.googleConnection.findFirst({ where: { businessId: business.id } });
    const gbpUploadStatus =
      googleConn?.gbpApiStatus === 'CONNECTED'
        ? isVideo
          ? 'MANUAL_REQUIRED'
          : 'LOCAL_READY'
        : 'API_NOT_CONNECTED';

    const asset = await prisma.mediaAsset.create({
      data: {
        businessId: business.id,
        fileName: storedName,
        originalName: file.name,
        storagePath: fullPath,
        publicUrl,
        mimeType,
        mediaType: isImage ? 'IMAGE' : 'VIDEO',
        fileSizeBytes: buffer.length,
        checksumSha256: checksum,
        isDuplicate: Boolean(existingDuplicate),
        duplicateOfId: existingDuplicate?.id || null,
        category: requestedCategory || aiResult?.category || 'Completed projects',
        aiAnalyzed: Boolean(aiResult),
        aiProvider: aiResult ? `${aiResult.provider}:${aiResult.model}` : null,
        aiHeading: aiResult?.heading || null,
        aiDescription: aiResult?.description || null,
        aiAltText: aiResult?.altText || null,
        aiCaption: aiResult?.caption || null,
        aiSuggestedCta: aiResult?.suggestedCta || null,
        aiKeywords: aiResult ? JSON.stringify(aiResult.keywords) : null,
        aiDetectedService: aiResult?.detectedService || null,
        gbpUploadStatus,
      },
    });

    // Optionally create a ready-to-approve Google Post draft linked to this media
    let createdPost = null;
    if (autoCreatePost) {
      createdPost = await prisma.post.create({
        data: {
          businessId: business.id,
          locationId: business.locations[0]?.id || null,
          mediaAssetId: asset.id,
          category: asset.category,
          title: aiResult?.heading || userHint || file.name.replace(/\.[^.]+$/, ''),
          body:
            aiResult?.caption ||
            (userHint
              ? `${userHint} — Original project completed by ${business.name}, ${business.city}.`
              : `Original printing project photo uploaded. Add GEMINI_API_KEY in .env to auto-generate SEO heading & caption, or write your update here.`),
          altText: aiResult?.altText || null,
          ctaType: aiResult?.suggestedCta || 'LEARN_MORE',
          ctaUrl: business.website,
          status: aiResult ? 'PENDING_APPROVAL' : 'DRAFT',
          aiGenerated: Boolean(aiResult),
          aiProvider: aiResult ? `${aiResult.provider}:${aiResult.model}` : null,
        },
      });
    }

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: 'MEDIA_UPLOADED',
      entityType: 'MediaAsset',
      entityId: asset.id,
      details: {
        originalName: file.name,
        mediaType: asset.mediaType,
        aiAnalyzed: asset.aiAnalyzed,
        duplicate: asset.isDuplicate,
        autoCreatePost,
      },
    });

    return NextResponse.json({
      ok: true,
      asset,
      post: createdPost,
      aiStatus,
      aiError,
      duplicateWarning: existingDuplicate
        ? `Duplicate detected: identical file already uploaded as "${existingDuplicate.originalName}".`
        : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Media upload failed' },
      { status: 500 }
    );
  }
}
