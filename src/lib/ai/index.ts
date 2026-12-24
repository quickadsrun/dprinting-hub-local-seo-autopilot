export interface AiStatus {
  configured: boolean;
  provider: 'gemini' | 'openai' | 'none';
  model: string;
}

export function getAiStatus(): AiStatus {
  const preferred = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());

  if (preferred === 'openai' && hasOpenAi) {
    return { configured: true, provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  }
  if (hasGemini) {
    return { configured: true, provider: 'gemini', model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' };
  }
  if (hasOpenAi) {
    return { configured: true, provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  }
  return { configured: false, provider: 'none', model: 'not-configured' };
}

async function callGemini(params: {
  prompt: string;
  inlineMedia?: { mimeType: string; base64: string };
  jsonMode?: boolean;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const parts: Array<Record<string, unknown>> = [];
  if (params.inlineMedia) {
    parts.push({
      inline_data: {
        mime_type: params.inlineMedia.mimeType,
        data: params.inlineMedia.base64,
      },
    });
  }
  parts.push({ text: params.prompt });

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.4,
      ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned an empty response');
  return text;
}

async function callOpenAi(params: {
  prompt: string;
  inlineMedia?: { mimeType: string; base64: string };
  jsonMode?: boolean;
}): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const content: Array<Record<string, unknown>> = [{ type: 'text', text: params.prompt }];
  if (params.inlineMedia && params.inlineMedia.mimeType.startsWith('image/')) {
    content.push({
      type: 'image_url',
      image_url: {
        url: `data:${params.inlineMedia.mimeType};base64,${params.inlineMedia.base64}`,
      },
    });
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'user', content }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI returned an empty response');
  return text;
}

export async function runAi(params: {
  prompt: string;
  inlineMedia?: { mimeType: string; base64: string };
  jsonMode?: boolean;
}): Promise<{ text: string; provider: string; model: string }> {
  const status = getAiStatus();
  if (!status.configured) {
    throw new Error('AI API key is not configured. Add GEMINI_API_KEY or OPENAI_API_KEY in .env.');
  }
  if (status.provider === 'gemini') {
    const text = await callGemini(params);
    return { text, provider: 'gemini', model: status.model };
  }
  const text = await callOpenAi(params);
  return { text, provider: 'openai', model: status.model };
}

export interface MediaSeoResult {
  detectedService: string;
  category: string;
  heading: string;
  caption: string;
  altText: string;
  description: string;
  suggestedCta: 'CALL' | 'LEARN_MORE' | 'ORDER' | 'BOOK';
  keywords: string[];
  provider: string;
  model: string;
}

export async function analyzeMediaAndGenerateSeo(params: {
  businessName: string;
  city: string;
  website: string;
  phone: string;
  originalName: string;
  mimeType: string;
  base64?: string;
  userHint?: string;
  mediaType: 'IMAGE' | 'VIDEO';
}): Promise<MediaSeoResult> {
  const categories = [
    'Banners',
    'Standee printing',
    'LED frames',
    'Business cards',
    'Brochures',
    'Packaging',
    'Sign boards',
    'Completed projects',
    'Shop and production photos',
  ];

  const prompt = `You are a Local SEO content specialist for "${params.businessName}" in ${params.city}, Pakistan (${params.website}, Phone: ${params.phone}).
Analyze this uploaded ${params.mediaType.toLowerCase()} (filename: "${params.originalName}"${params.userHint ? `, user context: "${params.userHint}"` : ''}).

STRICT POLICY RULES:
- Describe ONLY what is genuinely visible or stated in the user context.
- Do NOT invent discounts, prices, fake offers, fake customer reviews, or guarantees.
- Do NOT keyword-stuff the business name or write spammy hashtags.
- Keep it natural, professional, trustworthy, and helpful for local Rawalpindi customers.

Choose "category" strictly from: ${categories.join(', ')}.
Choose "suggestedCta" strictly from: CALL, LEARN_MORE, ORDER, BOOK.

Respond strictly as valid JSON with these exact keys:
{
  "detectedService": "short name of the printing product/service shown",
  "category": "one of the allowed categories",
  "heading": "concise, natural SEO-friendly heading (max 70 chars)",
  "caption": "ready-to-publish Google Business Profile post caption (80-140 words, natural tone, ends with subtle contact/quote CTA mentioning Rawalpindi if relevant)",
  "altText": "accessible image description for SEO alt attribute (max 125 chars, objective description)",
  "description": "1-2 sentence internal media library description",
  "suggestedCta": "LEARN_MORE",
  "keywords": ["3 to 5 natural relevant local search phrases"]
}`;

  const inlineMedia =
    params.base64 &&
    (params.mimeType.startsWith('image/') ||
      (params.mimeType.startsWith('video/') && getAiStatus().provider === 'gemini'))
      ? { mimeType: params.mimeType, base64: params.base64 }
      : undefined;

  const { text, provider, model } = await runAi({ prompt, inlineMedia, jsonMode: true });
  const parsed = JSON.parse(text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()) as Partial<MediaSeoResult>;

  const validCtas = ['CALL', 'LEARN_MORE', 'ORDER', 'BOOK'] as const;
  const suggestedCta = validCtas.includes(parsed.suggestedCta as (typeof validCtas)[number])
    ? (parsed.suggestedCta as MediaSeoResult['suggestedCta'])
    : 'LEARN_MORE';

  return {
    detectedService: parsed.detectedService || 'Custom Printing Project',
    category: categories.includes(parsed.category || '') ? (parsed.category as string) : 'Completed projects',
    heading: parsed.heading || 'Custom Printing Project by D.Printing Hub',
    caption: parsed.caption || '',
    altText: parsed.altText || 'Original printing project photograph by D.Printing Hub Rawalpindi',
    description: parsed.description || '',
    suggestedCta,
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords.slice(0, 6) : [],
    provider,
    model,
  };
}

export async function generateReviewReplyDraft(params: {
  businessName: string;
  authorName: string;
  rating: number;
  comment: string;
  language: 'en' | 'ur';
}): Promise<{
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
  complaints: string[];
  draftText: string;
  provider: string;
  model: string;
}> {
  const langInstruction =
    params.language === 'ur'
      ? 'Write the reply draft in polite, natural Roman Urdu / Urdu suitable for a Pakistani printing business.'
      : 'Write the reply draft in warm, concise, professional English.';

  const prompt = `You are replying to a real Google review for "${params.businessName}".
Reviewer: ${params.authorName}
Rating: ${params.rating}/5
Comment: "${params.comment}"

${langInstruction}

RULES:
- Never offer bribes, refunds conditional on changing the review, or incentives.
- Be appreciative for positive reviews, calm and solution-focused for neutral/negative ones.
- Never mention SEO keywords artificially.
- Keep reply under 90 words.

Return strictly JSON:
{
  "sentiment": "POSITIVE" | "NEUTRAL" | "NEGATIVE",
  "complaints": ["list any specific issue mentioned, or empty array"],
  "draftText": "the proposed reply"
}`;

  const { text, provider, model } = await runAi({ prompt, jsonMode: true });
  const parsed = JSON.parse(text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()) as {
    sentiment?: string;
    complaints?: string[];
    draftText?: string;
  };

  const sentiment =
    parsed.sentiment === 'NEGATIVE' || parsed.sentiment === 'NEUTRAL' ? parsed.sentiment : 'POSITIVE';

  return {
    sentiment,
    complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
    draftText: parsed.draftText || '',
    provider,
    model,
  };
}

export async function generateGooglePostDraft(params: {
  businessName: string;
  city: string;
  phone: string;
  website: string;
  category: string;
  notes: string;
  language?: 'en' | 'ur';
}): Promise<{
  title: string;
  body: string;
  ctaType: 'CALL' | 'LEARN_MORE' | 'ORDER' | 'BOOK';
  altText: string;
  provider: string;
  model: string;
}> {
  const prompt = `Write a genuine, trustworthy Google Business Profile post for "${params.businessName}" in ${params.city}, Pakistan (${params.website}, ${params.phone}).
Post Category: ${params.category}
Actual Project / Announcement Notes: ${params.notes}
Language: ${params.language === 'ur' ? 'Natural Roman Urdu' : 'Clear, natural English'}

STRICT RULES:
- Use only the facts given above. Do NOT invent discounts, fake offers, fake testimonials, or unverified claims.
- Do NOT keyword-stuff.
- Length: 70-130 words.

Return strictly JSON:
{
  "title": "concise headline (max 65 chars)",
  "body": "Google post body text",
  "ctaType": "CALL" | "LEARN_MORE" | "ORDER" | "BOOK",
  "altText": "suggested photo alt text"
}`;

  const { text, provider, model } = await runAi({ prompt, jsonMode: true });
  const parsed = JSON.parse(text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()) as {
    title?: string;
    body?: string;
    ctaType?: 'CALL' | 'LEARN_MORE' | 'ORDER' | 'BOOK';
    altText?: string;
  };

  return {
    title: parsed.title || params.category,
    body: parsed.body || params.notes,
    ctaType: parsed.ctaType || 'LEARN_MORE',
    altText: parsed.altText || `${params.category} by ${params.businessName}`,
    provider,
    model,
  };
}
