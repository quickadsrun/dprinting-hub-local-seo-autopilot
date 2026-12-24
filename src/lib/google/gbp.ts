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
