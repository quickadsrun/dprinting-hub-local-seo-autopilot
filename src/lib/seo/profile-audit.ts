import { prisma } from '../prisma';
import { safeJsonParse, logAudit } from '../business';

export async function runProfileAudit(businessId: string) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    include: { locations: true },
  });
  if (!business) throw new Error('Business not found');

  const location = business.locations[0] || null;
  const mediaCount = await prisma.mediaAsset.count({ where: { businessId } });
  const reviews = await prisma.review.findMany({
    where: { businessId },
    include: { responses: true },
  });
  const unrepliedReviews = reviews.filter(
    (r) => !r.responses.some((res) => res.approvalStatus === 'PUBLISHED')
  );

  const additionalCats = safeJsonParse<string[]>(business.additionalCategories, []);
  const services = safeJsonParse<string[]>(business.services, []);
  const hours = safeJsonParse<Record<string, unknown>>(business.operatingHours, {});
  const hasRealHours = Object.keys(hours).some((k) => k !== 'note');

  const findings: Array<{
    checkKey: string;
    title: string;
    explanation: string;
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    recommendedAction: string;
    suggestedContent: string | null;
    apiWritable: boolean;
  }> = [];

  // 1. Business name check (NEVER stuff keywords into business name)
  if (!business.name || business.name.trim().length < 2) {
    findings.push({
      checkKey: 'business_name_missing',
      title: 'Official business name missing',
      explanation: 'Your Google Business Profile must match your real-world business name.',
      priority: 'CRITICAL',
      recommendedAction: 'Set the official name "D.Printing Hub" without adding artificial city or service keywords.',
      suggestedContent: 'D.Printing Hub',
      apiWritable: false,
    });
  } else if (/rawalpindi|best|cheap|top|#|panaflex|banner/i.test(business.name)) {
    findings.push({
      checkKey: 'business_name_keyword_warning',
      title: 'Possible artificial keywords in business name',
      explanation: 'Google policy prohibits adding location or service keywords to your official business name.',
      priority: 'CRITICAL',
      recommendedAction: 'Keep only your authentic registered/storefront name.',
      suggestedContent: 'D.Printing Hub',
      apiWritable: false,
    });
  }

  // 2. Primary category
  if (!business.primaryCategory) {
    findings.push({
      checkKey: 'primary_category_missing',
      title: 'Primary category is not set',
      explanation: 'Google relies heavily on your primary category for local discovery.',
      priority: 'CRITICAL',
      recommendedAction: 'Select the most accurate primary category (e.g., "Commercial printer" or "Print shop").',
      suggestedContent: 'Commercial printer',
      apiWritable: true,
    });
  }

  // 3. Additional categories
  if (additionalCats.length < 2) {
    findings.push({
      checkKey: 'additional_categories_low',
      title: 'Add relevant additional categories',
      explanation: 'Additional categories help clarify secondary printing services you genuinely offer.',
      priority: 'MEDIUM',
      recommendedAction: 'Add only categories matching services D.Printing Hub actually provides.',
      suggestedContent: 'Print shop, Digital printing service, Banner store, Sign shop, Packaging company',
      apiWritable: true,
    });
  }

  // 4. Business description
  if (!business.description || business.description.length < 180) {
    findings.push({
      checkKey: 'description_incomplete',
      title: 'Business description needs stronger detail',
      explanation: 'A clear, genuine description helps customers understand what you print and where you serve.',
      priority: 'HIGH',
      recommendedAction: 'Expand your description to naturally cover key services, Rawalpindi location, and Pakistan-wide dispatch (max 750 chars).',
      suggestedContent:
        'D.Printing Hub is a premium printing partner in Rawalpindi offering LED advertising lightboxes, panaflex banners, roll-up standees, visiting cards, custom vinyl stickers and labels, brochures, packaging boxes, and corporate branding with nationwide courier delivery across Pakistan.',
      apiWritable: true,
    });
  }

  // 5. Exact street address
  if (!business.address || business.address.toLowerCase().includes('sync exact')) {
    findings.push({
      checkKey: 'address_needs_sync',
      title: 'Exact street address pending sync',
      explanation: 'Consistent NAP (Name, Address, Phone) across Google Business Profile, website, and directories is essential for local trust.',
      priority: 'HIGH',
      recommendedAction: 'Connect Google Business Profile API or enter your exact storefront street address in Rawalpindi.',
      suggestedContent: null,
      apiWritable: false,
    });
  }

  // 6. Phone consistency
  if (!business.phone) {
    findings.push({
      checkKey: 'phone_missing',
      title: 'Business phone number missing',
      explanation: 'Customers in Rawalpindi frequently call directly from Google Maps.',
      priority: 'CRITICAL',
      recommendedAction: 'Add your verified primary business helpline (0332-0004002).',
      suggestedContent: '0332-0004002',
      apiWritable: true,
    });
  }

  // 7. Website link
  if (!business.website || !business.website.startsWith('https://')) {
    findings.push({
      checkKey: 'website_https_missing',
      title: 'HTTPS website link missing',
      explanation: 'Link your secure https:// website URL directly from your Google profile.',
      priority: 'HIGH',
      recommendedAction: 'Set website to https://dprintinghub.com.',
      suggestedContent: 'https://dprintinghub.com',
      apiWritable: true,
    });
  }

  // 8. Operating hours
  if (!hasRealHours) {
    findings.push({
      checkKey: 'hours_pending_sync',
      title: 'Operating hours not synced yet',
      explanation: 'Accurate opening hours reduce missed visits and improve profile completeness.',
      priority: 'HIGH',
      recommendedAction: 'Sync operating hours from your verified Google Business Profile or confirm them manually.',
      suggestedContent: null,
      apiWritable: true,
    });
  }

  // 9. Services completeness
  if (services.length < 5) {
    findings.push({
      checkKey: 'services_incomplete',
      title: 'Add complete list of genuine printing services',
      explanation: 'Detailed service items help customers confirm you handle their exact job.',
      priority: 'HIGH',
      recommendedAction: 'Add each real service D.Printing Hub offers along with a short, honest description.',
      suggestedContent:
        'Panaflex & Flex Banner Printing, Roll-Up Standees, LED Lightboxes, Visiting Cards, Labels & Stickers, Custom Packaging Boxes, Brochures & Flyers, Corporate Gifts',
      apiWritable: false,
    });
  }

  // 10. Photo coverage
  if (mediaCount < 10) {
    findings.push({
      checkKey: 'photo_coverage_low',
      title: `Photo library coverage is low (${mediaCount} uploaded here)`,
      explanation: 'Regular uploads of real finished printing projects, shop interior, and production photos build buyer confidence.',
      priority: 'HIGH',
      recommendedAction: 'Upload at least 10-15 authentic photographs across Banners, Standees, LED Frames, Business Cards, and Packaging.',
      suggestedContent: null,
      apiWritable: false,
    });
  }

  // 11. Review response activity
  if (unrepliedReviews.length > 0) {
    findings.push({
      checkKey: 'unreplied_reviews',
      title: `${unrepliedReviews.length} customer review(s) awaiting reply`,
      explanation: 'Responding thoughtfully to genuine reviews demonstrates active customer care.',
      priority: 'MEDIUM',
      recommendedAction: 'Use the Review Management section to generate English or Urdu reply drafts, review them, and publish after approval.',
      suggestedContent: null,
      apiWritable: false,
    });
  }

  // 12. Google API connection check
  const conn = await prisma.googleConnection.findFirst({ where: { businessId } });
  if (!conn || conn.gbpApiStatus !== 'CONNECTED') {
    findings.push({
      checkKey: 'gbp_api_not_connected',
      title: 'Google Business Profile API not connected yet',
      explanation: 'Live profile synchronization, direct photo/post uploads, and review replies require authorized Google OAuth connection.',
      priority: 'HIGH',
      recommendedAction: 'Add your Google OAuth credentials in .env and connect your account inside Settings & Integrations.',
      suggestedContent: null,
      apiWritable: false,
    });
  }

  // Replace open issues for clean latest audit
  await prisma.profileAuditIssue.deleteMany({
    where: { businessId, status: 'OPEN' },
  });

  if (findings.length > 0) {
    await prisma.profileAuditIssue.createMany({
      data: findings.map((f) => ({
        businessId,
        locationId: location?.id || null,
        checkKey: f.checkKey,
        title: f.title,
        explanation: f.explanation,
        priority: f.priority,
        recommendedAction: f.recommendedAction,
        suggestedContent: f.suggestedContent,
        apiWritable: f.apiWritable,
        status: 'OPEN',
        source: 'PROFILE_AUDIT_ENGINE',
      })),
    });
  }

  await logAudit({
    businessId,
    actor: 'system',
    action: 'PROFILE_AUDIT_EXECUTED',
    entityType: 'Business',
    entityId: businessId,
    details: { openIssuesFound: findings.length },
  });

  return prisma.profileAuditIssue.findMany({
    where: { businessId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}
