import { getValidGoogleAccessToken } from './oauth';

export interface GbpAccount {
  name: string;
  accountName: string;
  type: string;
}

export interface GbpLocation {
  name: string;
  title: string;
  phoneNumbers?: { primaryPhone?: string };
  websiteUri?: string;
  storefrontAddress?: {
    addressLines?: string[];
    locality?: string;
    administrativeArea?: string;
    postalCode?: string;
    regionCode?: string;
  };
  categories?: {
    primaryCategory?: { displayName?: string };
    additionalCategories?: Array<{ displayName?: string }>;
  };
  profile?: { description?: string };
  regularHours?: Record<string, unknown>;
}

async function gbpFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    if (res.status === 403 && text.toLowerCase().includes('quota')) {
      throw new Error(
        'GBP_APPROVAL_REQUIRED: Google Business Profile API quota is 0 until Google approves your Cloud project for Business Profile API access.'
      );
    }
    throw new Error(`GBP API error (${res.status}): ${text.slice(0, 350)}`);
  }

  return (await res.json()) as T;
}

export async function listGbpAccounts(businessId: string): Promise<GbpAccount[]> {
  const { accessToken } = await getValidGoogleAccessToken(businessId);
  const data = await gbpFetch<{ accounts?: GbpAccount[] }>(
    'https://mybusinessaccountmanagement.googleapis.com/v1/accounts',
    accessToken
  );
  return data.accounts || [];
}

export async function listGbpLocations(businessId: string, accountName: string): Promise<GbpLocation[]> {
  const { accessToken } = await getValidGoogleAccessToken(businessId);
  const readMask = [
    'name',
    'title',
    'storefrontAddress',
    'phoneNumbers',
    'websiteUri',
    'categories',
    'profile',
    'regularHours',
  ].join(',');
  const data = await gbpFetch<{ locations?: GbpLocation[] }>(
    `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?readMask=${encodeURIComponent(readMask)}`,
    accessToken
  );
  return data.locations || [];
}

export async function listGbpReviews(businessId: string, accountId: string, locationId: string) {
  const { accessToken } = await getValidGoogleAccessToken(businessId);
  const data = await gbpFetch<{
    reviews?: Array<{
      name: string;
      reviewId: string;
      reviewer?: { displayName?: string };
      starRating: string;
      comment?: string;
      createTime: string;
      updateTime?: string;
    }>;
    averageRating?: number;
    totalReviewCount?: number;
  }>(
    `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews`,
    accessToken
  );
  return data;
}

export async function replyToGbpReview(
  businessId: string,
  accountId: string,
  locationId: string,
  reviewId: string,
  comment: string
) {
  const { accessToken } = await getValidGoogleAccessToken(businessId);
  return gbpFetch(
    `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews/${reviewId}/reply`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ comment }),
    }
  );
}

export async function createGbpLocalPost(
  businessId: string,
  accountId: string,
  locationId: string,
  payload: {
    summary: string;
    topicType?: 'STANDARD' | 'EVENT' | 'OFFER';
    ctaType?: 'CALL' | 'LEARN_MORE' | 'ORDER' | 'BOOK' | 'SIGN_UP' | 'SHOP';
    ctaUrl?: string;
    mediaUrl?: string;
  }
) {
  const { accessToken } = await getValidGoogleAccessToken(businessId);

  const body: Record<string, unknown> = {
    languageCode: 'en',
    summary: payload.summary,
    topicType: payload.topicType || 'STANDARD',
  };

  if (payload.ctaType && payload.ctaType !== 'CALL' && payload.ctaUrl) {
    body.callToAction = {
      actionType: payload.ctaType,
      url: payload.ctaUrl,
    };
  } else if (payload.ctaType === 'CALL') {
    body.callToAction = { actionType: 'CALL' };
  }

  if (payload.mediaUrl && payload.mediaUrl.startsWith('https://')) {
    body.media = [{ mediaFormat: 'PHOTO', sourceUrl: payload.mediaUrl }];
  }

  return gbpFetch<{ name: string }>(
    `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/localPosts`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function uploadGbpPhotoMedia(
  businessId: string,
  accountId: string,
  locationId: string,
  payload: {
    sourceUrl: string;
    category?: string;
    description?: string;
  }
) {
  const { accessToken } = await getValidGoogleAccessToken(businessId);
  return gbpFetch<{ name: string }>(
    `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/media`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        mediaFormat: 'PHOTO',
        locationAssociation: { category: payload.category || 'ADDITIONAL' },
        sourceUrl: payload.sourceUrl,
        ...(payload.description ? { description: payload.description } : {}),
      }),
    }
  );
}

export function mapGbpStarRating(starRating: string): number {
  const map: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  return map[starRating] || 0;
}

export interface GbpPerformanceSummary {
  calls: number;
  websiteClicks: number;
  directions: number;
  messagingClicks: number;
  searchViews: number;
  mapsViews: number;
  startDate: string;
  endDate: string;
}

export async function fetchGbpPerformanceMetrics(
  businessId: string,
  locationId: string,
  startDate: Date,
  endDate: Date
): Promise<GbpPerformanceSummary> {
  const { accessToken } = await getValidGoogleAccessToken(businessId);

  const metrics = [
    'CALL_CLICKS',
    'WEBSITE_CLICKS',
    'BUSINESS_DIRECTION_REQUESTS',
    'MESSAGING_CLICKS',
    'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH',
    'BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
    'BUSINESS_IMPRESSIONS_DESKTOP_MAPS',
    'BUSINESS_IMPRESSIONS_MOBILE_MAPS',
  ];

  const qs = new URLSearchParams();
  for (const m of metrics) qs.append('dailyMetrics', m);
  qs.set('dailyRange.start_date.year', String(startDate.getUTCFullYear()));
  qs.set('dailyRange.start_date.month', String(startDate.getUTCMonth() + 1));
  qs.set('dailyRange.start_date.day', String(startDate.getUTCDate()));
  qs.set('dailyRange.end_date.year', String(endDate.getUTCFullYear()));
  qs.set('dailyRange.end_date.month', String(endDate.getUTCMonth() + 1));
  qs.set('dailyRange.end_date.day', String(endDate.getUTCDate()));

  const url = `https://businessprofileperformance.googleapis.com/v1/locations/${locationId}:fetchMultiDailyMetricsTimeSeries?${qs.toString()}`;
  const data = await gbpFetch<{
    multiDailyMetricTimeSeries?: Array<{
      dailyMetricTimeSeries?: Array<{
        dailyMetric?: string;
        timeSeries?: {
          datedValues?: Array<{ value?: string | number }>;
        };
      }>;
    }>;
  }>(url, accessToken);

  const totals: Record<string, number> = {};
  for (const outer of data.multiDailyMetricTimeSeries || []) {
    for (const series of outer.dailyMetricTimeSeries || []) {
      const key = series.dailyMetric || '';
      const sum = (series.timeSeries?.datedValues || []).reduce(
        (acc, pt) => acc + (Number(pt.value) || 0),
        0
      );
      totals[key] = (totals[key] || 0) + sum;
    }
  }

  return {
    calls: totals.CALL_CLICKS || 0,
    websiteClicks: totals.WEBSITE_CLICKS || 0,
    directions: totals.BUSINESS_DIRECTION_REQUESTS || 0,
    messagingClicks: totals.MESSAGING_CLICKS || 0,
    searchViews:
      (totals.BUSINESS_IMPRESSIONS_DESKTOP_SEARCH || 0) +
      (totals.BUSINESS_IMPRESSIONS_MOBILE_SEARCH || 0),
    mapsViews:
      (totals.BUSINESS_IMPRESSIONS_DESKTOP_MAPS || 0) +
      (totals.BUSINESS_IMPRESSIONS_MOBILE_MAPS || 0),
    startDate: startDate.toISOString().slice(0, 10),
    endDate: endDate.toISOString().slice(0, 10),
  };
}

export interface GbpMonthlyKeyword {
  keyword: string;
  impressions: number;
  threshold: number | null;
}

export async function fetchGbpMonthlyKeywords(
  businessId: string,
  locationId: string,
  startYear: number,
  startMonth: number,
  endYear: number,
  endMonth: number
): Promise<GbpMonthlyKeyword[]> {
  const { accessToken } = await getValidGoogleAccessToken(businessId);
  const qs = new URLSearchParams({
    'monthlyRange.start_month.year': String(startYear),
    'monthlyRange.start_month.month': String(startMonth),
    'monthlyRange.end_month.year': String(endYear),
    'monthlyRange.end_month.month': String(endMonth),
    pageSize: '100',
  });
  const url = `https://businessprofileperformance.googleapis.com/v1/locations/${locationId}/searchkeywords/impressions/monthly?${qs.toString()}`;
  const data = await gbpFetch<{
    searchKeywordsCounts?: Array<{
      searchKeyword?: string;
      insightsValue?: {
        value?: string | number;
        threshold?: string | number;
      };
    }>;
  }>(url, accessToken);

  return (data.searchKeywordsCounts || [])
    .map((item) => ({
      keyword: item.searchKeyword || '',
      impressions: Number(item.insightsValue?.value) || 0,
      threshold:
        item.insightsValue?.threshold !== undefined
          ? Number(item.insightsValue.threshold)
          : null,
    }))
    .filter((k) => k.keyword.length > 0);
}
