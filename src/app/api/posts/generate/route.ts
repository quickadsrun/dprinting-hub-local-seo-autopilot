import { NextRequest, NextResponse } from 'next/server';
import { getActiveBusiness } from '@/lib/business';
import { generateGooglePostDraft, getAiStatus } from '@/lib/ai';

export async function POST(req: NextRequest) {
  try {
    const aiStatus = getAiStatus();
    if (!aiStatus.configured) {
      return NextResponse.json(
        { error: 'AI API key is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY in .env.' },
        { status: 400 }
      );
    }

    const business = await getActiveBusiness();
    const body = (await req.json()) as { category: string; notes: string; language?: 'en' | 'ur' };
    if (!body.notes?.trim()) {
      return NextResponse.json({ error: 'Please describe the real project or update.' }, { status: 400 });
    }

    const draft = await generateGooglePostDraft({
      businessName: business.name,
      city: business.city,
      phone: business.phone || '0332-0004002',
      website: business.website,
      category: body.category || 'Completed printing projects',
      notes: body.notes.trim(),
      language: body.language || 'en',
    });

    return NextResponse.json({ ok: true, draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate post draft' },
      { status: 500 }
    );
  }
}
