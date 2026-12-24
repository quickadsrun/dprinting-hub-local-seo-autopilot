import { getValidGoogleAccessToken } from './oauth';

export interface GscRow {
  keys?: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export async function fetchGscAnalytics(params: {
  businessId: string;
  siteUrl: string;
  startDate: string;
  endDate: string;
  dimensions?: Array<'query' | 'page' | 'device' | 'country'>;
  rowLimit?: number;
}): Promise<GscRow[]> {
  const { accessToken } = await getValidGoogleAccessToken(params.businessId);
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(params.siteUrl)}/searchAnalytics/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        startDate: params.startDate,
        endDate: params.endDate,
        dimensions: params.dimensions || ['query'],
        rowLimit: params.rowLimit || 50,
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Search Console API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as { rows?: GscRow[] };
  return data.rows || [];
}
