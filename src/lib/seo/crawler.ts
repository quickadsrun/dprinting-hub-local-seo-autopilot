import * as cheerio from 'cheerio';
import { prisma } from '../prisma';
import { logAudit, pushNotification } from '../business';

interface CrawledIssue {
  checkKey: string;
  title: string;
  explanation: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  fixHint: string;
  url?: string;
}

function normalizePhone(raw: string | null | undefined): string {
  return (raw || '').replace(/[^0-9]/g, '');
}

async function fetchWithTimeout(url: string, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'DPrintingHub-LocalSEO-Auditor/1.0 (+https://dprintinghub.com)' },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, finalUrl: res.url, text, loadTimeMs: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPageSpeedScores(targetUrl: string): Promise<{
  mobileScore: number | null;
  performanceScore: number | null;
  seoScore: number | null;
}> {
  try {
    const key = process.env.GOOGLE_PAGESPEED_API_KEY?.trim();
    const qs = new URLSearchParams({
      url: targetUrl,
      strategy: 'mobile',
    });
    qs.append('category', 'performance');
    qs.append('category', 'seo');
    if (key) qs.set('key', key);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { mobileScore: null, performanceScore: null, seoScore: null };
    const data = (await res.json()) as {
      lighthouseResult?: {
        categories?: {
          performance?: { score?: number };
          seo?: { score?: number };
        };
      };
    };
    const perf = data.lighthouseResult?.categories?.performance?.score;
    const seo = data.lighthouseResult?.categories?.seo?.score;
    return {
      mobileScore: typeof perf === 'number' ? Math.round(perf * 100) : null,
      performanceScore: typeof perf === 'number' ? Math.round(perf * 100) : null,
      seoScore: typeof seo === 'number' ? Math.round(seo * 100) : null,
    };
  } catch {
    return { mobileScore: null, performanceScore: null, seoScore: null };
  }
}

export async function runLiveWebsiteAudit(businessId: string, baseUrl?: string) {
  const business = await prisma.business.findUnique({ where: { id: businessId } });
  if (!business) throw new Error('Business not found');

  const targetUrl = (baseUrl || business.website || 'https://dprintinghub.com').replace(/\/$/, '');
  const origin = new URL(targetUrl).origin;
  const expectedPhone = normalizePhone(business.phone);

  const audit = await prisma.seoAudit.create({
    data: {
      businessId,
      targetUrl,
      status: 'RUNNING',
      source: 'LIVE_CRAWLER',
    },
  });

  const issues: CrawledIssue[] = [];
  const candidateUrls = new Set<string>([`${origin}/`]);
  let hasRobotsTxt = false;
  let hasSitemap = false;

  // Check robots.txt & sitemap.xml
  try {
    const robots = await fetchWithTimeout(`${origin}/robots.txt`, 8000);
    hasRobotsTxt = robots.ok && robots.text.trim().length > 0;
    if (!hasRobotsTxt) {
      issues.push({
        checkKey: 'missing_robots_txt',
        title: 'robots.txt not found or empty',
        explanation: `${origin}/robots.txt returned HTTP ${robots.status}.`,
        priority: 'MEDIUM',
        fixHint: 'Publish a valid robots.txt referencing your sitemap.xml URL.',
        url: `${origin}/robots.txt`,
      });
    }
  } catch {
    hasRobotsTxt = false;
  }

  try {
    const sitemap = await fetchWithTimeout(`${origin}/sitemap.xml`, 8000);
    hasSitemap = sitemap.ok && sitemap.text.includes('<urlset');
    if (hasSitemap) {
      const locs = [...sitemap.text.matchAll(/<loc>(.*?)<\/loc>/gi)].map((m) => m[1].trim());
      for (const u of locs.slice(0, 8)) {
        if (u.startsWith(origin)) candidateUrls.add(u);
      }
    } else {
      issues.push({
        checkKey: 'missing_sitemap',
        title: 'sitemap.xml missing or invalid',
        explanation: `Could not verify a valid XML sitemap at ${origin}/sitemap.xml.`,
        priority: 'HIGH',
        fixHint: 'Generate and submit a clean XML sitemap including your main service pages.',
        url: `${origin}/sitemap.xml`,
      });
    }
  } catch {
    hasSitemap = false;
  }

  // Always check key service paths from SRS Section 11 (discovering whether they exist)
  const commonPaths = ['/services', '/about', '/contact', '/shop'];
  for (const p of commonPaths) candidateUrls.add(`${origin}${p}`);

  const visited: string[] = [];
  let homepageHtmlFoundPhone = false;
  let homepageFoundLocalSchema = false;

  for (const pageUrl of Array.from(candidateUrls).slice(0, 10)) {
    try {
      const res = await fetchWithTimeout(pageUrl, 12000);
      visited.push(pageUrl);
      const isHttps = res.finalUrl.startsWith('https://');
      const pathName = new URL(res.finalUrl).pathname || '/';

      if (!res.ok) {
        issues.push({
          checkKey: 'page_http_error',
          title: `Page returned HTTP ${res.status}`,
          explanation: `${pageUrl} is not returning a successful 200 status.`,
          priority: res.status >= 500 || pathName === '/' ? 'CRITICAL' : 'HIGH',
          fixHint: 'Restore the page or add a proper 301 redirect if it moved.',
          url: pageUrl,
        });
        await prisma.websitePage.upsert({
          where: { businessId_url: { businessId, url: pageUrl } },
          update: { statusCode: res.status, isHttps, loadTimeMs: res.loadTimeMs, lastCrawledAt: new Date() },
          create: { businessId, url: pageUrl, path: pathName, statusCode: res.status, isHttps, loadTimeMs: res.loadTimeMs },
        });
        continue;
      }

      const $ = cheerio.load(res.text);
      const title = $('title').first().text().trim() || null;
      const metaDescription = $('meta[name="description"]').attr('content')?.trim() || null;
      const h1 = $('h1').first().text().trim() || null;
      const h1Count = $('h1').length;
      const h2Count = $('h2').length;
      const canonicalUrl = $('link[rel="canonical"]').attr('href')?.trim() || null;
      const robotsMeta = ($('meta[name="robots"]').attr('content') || '').toLowerCase();
      const isIndexable = !robotsMeta.includes('noindex');
      const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
      const wordCount = bodyText ? bodyText.split(' ').length : 0;

      const imgs = $('img');
      const imageCount = imgs.length;
      let missingAltCount = 0;
      imgs.each((_, el) => {
        const alt = $(el).attr('alt');
        if (!alt || alt.trim().length === 0) missingAltCount++;
      });

      let internalLinks = 0;
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href') || '';
        if (href.startsWith('/') || href.startsWith(origin)) internalLinks++;
      });

      // Detect JSON-LD LocalBusiness / Organization schema
      let hasLocalSchema = false;
      $('script[type="application/ld+json"]').each((_, el) => {
        const raw = $(el).html() || '';
        if (/LocalBusiness|PrintShop|CommercialPrinter|Organization/i.test(raw)) {
          hasLocalSchema = true;
        }
      });

      if (pathName === '/') {
        if (hasLocalSchema) homepageFoundLocalSchema = true;
        if (expectedPhone && normalizePhone(bodyText).includes(expectedPhone.slice(-8))) {
          homepageHtmlFoundPhone = true;
        }
      }

      const pageRecord = await prisma.websitePage.upsert({
        where: { businessId_url: { businessId, url: pageUrl } },
        update: {
          path: pathName,
          statusCode: res.status,
          title,
          metaDescription,
          h1,
          h2Count,
          wordCount,
          canonicalUrl,
          hasLocalSchema,
          imageCount,
          missingAltCount,
          internalLinks,
          isIndexable,
          isHttps,
          loadTimeMs: res.loadTimeMs,
          lastCrawledAt: new Date(),
        },
        create: {
          businessId,
          url: pageUrl,
          path: pathName,
          statusCode: res.status,
          title,
          metaDescription,
          h1,
          h2Count,
          wordCount,
          canonicalUrl,
          hasLocalSchema,
          imageCount,
          missingAltCount,
          internalLinks,
          isIndexable,
          isHttps,
          loadTimeMs: res.loadTimeMs,
        },
      });

      if (!isHttps) {
        issues.push({
          checkKey: 'not_https',
          title: 'Page is not served over HTTPS',
          explanation: `${pageUrl} resolved to an insecure HTTP URL.`,
          priority: 'CRITICAL',
          fixHint: 'Force HTTPS redirect on the server and install a valid SSL certificate.',
          url: pageRecord.url,
        });
      }
      if (!title) {
        issues.push({
          checkKey: 'missing_title',
          title: `Missing <title> tag on ${pathName}`,
          explanation: 'Search engines rely on page titles to understand topic relevance.',
          priority: 'HIGH',
          fixHint: 'Add a unique, descriptive title (50-60 characters) reflecting the page service.',
          url: pageRecord.url,
        });
      } else if (title.length > 68) {
        issues.push({
          checkKey: 'long_title',
          title: `Title tag too long on ${pathName} (${title.length} chars)`,
          explanation: 'Titles longer than ~60-65 chars may get truncated in Google search results.',
          priority: 'LOW',
          fixHint: 'Tighten the title so the main service and brand appear clearly.',
          url: pageRecord.url,
        });
      }
      if (!metaDescription) {
        issues.push({
          checkKey: 'missing_meta_desc',
          title: `Missing meta description on ${pathName}`,
          explanation: 'Meta descriptions help improve click-through rates from local search snippets.',
          priority: 'MEDIUM',
          fixHint: 'Write a concise, genuine description (130-155 chars) explaining what D.Printing Hub offers on this page.',
          url: pageRecord.url,
        });
      }
      if (h1Count === 0) {
        issues.push({
          checkKey: 'missing_h1',
          title: `Missing H1 heading on ${pathName}`,
          explanation: 'Every important page should have one clear main heading.',
          priority: 'HIGH',
          fixHint: 'Add a clear, visible H1 describing the page topic.',
          url: pageRecord.url,
        });
      } else if (h1Count > 1) {
        issues.push({
          checkKey: 'multiple_h1',
          title: `Multiple H1 headings (${h1Count}) on ${pathName}`,
          explanation: 'Using multiple H1 tags weakens heading hierarchy clarity.',
          priority: 'LOW',
          fixHint: 'Keep one primary H1 and convert secondary headings to H2.',
          url: pageRecord.url,
        });
      }
      if (!canonicalUrl) {
        issues.push({
          checkKey: 'missing_canonical',
          title: `Missing canonical tag on ${pathName}`,
          explanation: 'Canonical URLs prevent duplicate indexing issues.',
          priority: 'LOW',
          fixHint: `Add <link rel="canonical" href="${pageUrl}"> inside <head>.`,
          url: pageRecord.url,
        });
      }
      if (!isIndexable) {
        issues.push({
          checkKey: 'noindex_detected',
          title: `noindex directive found on ${pathName}`,
          explanation: 'This page is blocked from appearing in search results.',
          priority: 'CRITICAL',
          fixHint: 'Remove noindex if this is a public service page.',
          url: pageRecord.url,
        });
      }
      if (missingAltCount > 0) {
        issues.push({
          checkKey: 'missing_image_alt',
          title: `${missingAltCount} image(s) missing alt text on ${pathName}`,
          explanation: 'Missing alt text hurts accessibility and image search clarity.',
          priority: 'MEDIUM',
          fixHint: 'Add honest, descriptive alt attributes describing what each photo shows.',
          url: pageRecord.url,
        });
      }
      if (wordCount < 180 && pathName !== '/contact') {
        issues.push({
          checkKey: 'thin_content',
          title: `Thin content (${wordCount} words) on ${pathName}`,
          explanation: 'Pages with very little text rarely answer buyer questions effectively.',
          priority: 'MEDIUM',
          fixHint: 'Expand with genuine service details, specs, use cases, FAQs, and real project photos.',
          url: pageRecord.url,
        });
      }
    } catch (err) {
      issues.push({
        checkKey: 'unreachable_url',
        title: `Could not reach ${pageUrl}`,
        explanation: err instanceof Error ? err.message : 'Network error during crawl',
        priority: pageUrl === `${origin}/` ? 'CRITICAL' : 'HIGH',
        fixHint: 'Verify server availability, DNS, and SSL certificate.',
        url: pageUrl,
      });
    }
  }

  if (visited.length > 0 && !homepageFoundLocalSchema) {
    issues.push({
      checkKey: 'missing_local_schema',
      title: 'LocalBusiness structured data not detected on homepage',
      explanation: 'Adding verified LocalBusiness JSON-LD schema helps Google understand your name, address, phone, and services.',
      priority: 'HIGH',
      fixHint: 'Add accurate LocalBusiness schema matching your verified Google Business Profile details.',
      url: `${origin}/`,
    });
  }
  if (visited.length > 0 && expectedPhone && !homepageHtmlFoundPhone) {
    issues.push({
      checkKey: 'nap_phone_missing_home',
      title: 'Business phone number not detected in homepage text',
      explanation: `Expected phone ${business.phone} was not clearly detected in homepage HTML.`,
      priority: 'MEDIUM',
      fixHint: 'Display your exact verified phone number consistently in header/footer.',
      url: `${origin}/`,
    });
  }

  // SRS Section 11 recommended service pages check
  const recommendedPaths = [
    '/printing-services-rawalpindi',
    '/panaflex-printing-rawalpindi',
    '/standee-printing-rawalpindi',
    '/visiting-card-printing',
    '/brochure-printing',
    '/led-light-frames',
  ];
  for (const rp of recommendedPaths) {
    try {
      const check = await fetchWithTimeout(`${origin}${rp}`, 6000);
      if (!check.ok) {
        issues.push({
          checkKey: 'missing_service_page',
          title: `Dedicated service page not live yet: ${rp}`,
          explanation: `Suggested local service landing page ${origin}${rp} returned HTTP ${check.status}. Only create it if D.Printing Hub actively offers this service.`,
          priority: 'MEDIUM',
          fixHint: `Create an original page at ${rp} with real photos, specifications, FAQs, internal links, and a WhatsApp quotation CTA.`,
          url: `${origin}${rp}`,
        });
      }
    } catch {
      // Skip transient timeouts on optional route checks
    }
  }

  // PageSpeed Insights check (real Google API; null when rate-limited/unavailable)
  const psi = await fetchPageSpeedScores(`${origin}/`);

  if (issues.length > 0) {
    await prisma.seoIssue.createMany({
      data: issues.map((iss) => ({
        auditId: audit.id,
        checkKey: iss.checkKey,
        title: iss.title,
        explanation: iss.explanation,
        priority: iss.priority,
        fixHint: iss.fixHint,
        url: iss.url || null,
      })),
    });
  }

  const criticalCount = issues.filter((i) => i.priority === 'CRITICAL').length;
  const highCount = issues.filter((i) => i.priority === 'HIGH').length;
  const mediumCount = issues.filter((i) => i.priority === 'MEDIUM').length;
  const lowCount = issues.filter((i) => i.priority === 'LOW').length;

  const updated = await prisma.seoAudit.update({
    where: { id: audit.id },
    data: {
      status: 'COMPLETED',
      pagesScanned: visited.length,
      issuesFound: issues.length,
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
      hasRobotsTxt,
      hasSitemap,
      mobileScore: psi.mobileScore,
      performanceScore: psi.performanceScore,
      seoScore: psi.seoScore,
      summary: `Scanned ${visited.length} live page(s) on ${origin}. Found ${issues.length} issue(s): ${criticalCount} Critical, ${highCount} High, ${mediumCount} Medium, ${lowCount} Low.`,
      completedAt: new Date(),
    },
    include: { issues: true },
  });

  await logAudit({
    businessId,
    actor: 'system',
    action: 'WEBSITE_SEO_AUDIT_COMPLETED',
    entityType: 'SeoAudit',
    entityId: updated.id,
    details: { targetUrl, pagesScanned: visited.length, issuesFound: issues.length },
  });

  if (criticalCount > 0 || highCount > 0) {
    await pushNotification({
      businessId,
      type: 'SEO_ISSUE',
      severity: criticalCount > 0 ? 'CRITICAL' : 'WARNING',
      title: `Website SEO Audit found ${criticalCount + highCount} priority issue(s)`,
      message: updated.summary || 'Review the Website SEO Audit section for exact fixes.',
    });
  }

  return updated;
}
