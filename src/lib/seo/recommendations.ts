import { prisma } from '../prisma';
import { logAudit, pushNotification } from '../business';

export async function generateRecommendationsFromData(businessId: string) {
  const [
    profileIssues,
    latestAudit,
    reviews,
    mediaAssets,
    posts,
    citations,
    googleConn,
  ] = await Promise.all([
    prisma.profileAuditIssue.findMany({ where: { businessId, status: 'OPEN' } }),
    prisma.seoAudit.findFirst({
      where: { businessId },
      orderBy: { startedAt: 'desc' },
      include: { issues: { where: { status: 'OPEN' } } },
    }),
    prisma.review.findMany({ where: { businessId }, include: { responses: true } }),
    prisma.mediaAsset.findMany({ where: { businessId } }),
    prisma.post.findMany({ where: { businessId } }),
    prisma.citation.findMany({ where: { businessId } }),
    prisma.googleConnection.findFirst({ where: { businessId } }),
  ]);

  const recs: Array<{
    title: string;
    category: string;
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    whyItMatters: string;
    supportingData: string;
    requiredAction: string;
    expectedPurpose: string;
    requiresApproval: boolean;
    sourceModule: string;
  }> = [];

  if (!googleConn || googleConn.gbpApiStatus !== 'CONNECTED') {
    recs.push({
      title: 'Connect authorized Google Business Profile & Search Console OAuth',
      category: 'PROFILE',
      priority: 'CRITICAL',
      whyItMatters: 'Direct profile sync, review replies, post publishing, and live search performance data require authorized Google APIs.',
      supportingData: `Current GBP API status: ${googleConn?.gbpApiStatus || 'NOT_CONNECTED'}; GSC status: ${googleConn?.gscStatus || 'NOT_CONNECTED'}.`,
      requiredAction: 'Configure GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET and authorize D.Printing Hub inside Settings → Integrations.',
      expectedPurpose: 'Replace manual workflows with verified live Google data and approved API publishing.',
      requiresApproval: true,
      sourceModule: 'Settings & Integrations',
    });
  }

  const missingStandeePhotos = !mediaAssets.some((m) => m.category === 'Standee printing');
  if (missingStandeePhotos) {
    recs.push({
      title: 'Add original standee & display printing project photographs',
      category: 'MEDIA',
      priority: 'HIGH',
      whyItMatters: 'Authentic project photos help local buyers evaluate print finish quality before calling or requesting a quote.',
      supportingData: `Current media library has ${mediaAssets.length} asset(s), with 0 categorized under "Standee printing".`,
      requiredAction: 'Upload real standee/display photos in Photo & Media Manager to auto-generate SEO captions and alt text.',
      expectedPurpose: 'Strengthen visual trust and keep your Google Business Profile active.',
      requiresApproval: true,
      sourceModule: 'Photo & Media Manager',
    });
  }

  const pendingPosts = posts.filter((p) => p.status === 'PUBLISHED').length;
  if (pendingPosts === 0) {
    recs.push({
      title: 'Publish your first verified Google Business Profile update',
      category: 'CONTENT',
      priority: 'HIGH',
      whyItMatters: 'Consistent updates showcase recent printing projects (Panaflex, LED frames, visiting cards) to local searchers.',
      supportingData: `Currently ${pendingPosts} published post(s) and ${posts.length} total draft(s) logged.`,
      requiredAction: 'Upload a finished project photo, review the AI-generated heading & caption, and approve for publishing.',
      expectedPurpose: 'Build active profile consistency without misleading offers or keyword stuffing.',
      requiresApproval: true,
      sourceModule: 'Google Posts Manager',
    });
  }

  const unreplied = reviews.filter((r) => !r.responses.some((rr) => rr.approvalStatus === 'PUBLISHED'));
  if (unreplied.length > 0) {
    recs.push({
      title: 'Respond to outstanding genuine customer reviews',
      category: 'REVIEWS',
      priority: unreplied.some((r) => r.rating <= 3) ? 'HIGH' : 'MEDIUM',
      whyItMatters: 'Timely, courteous responses show active customer service to prospective Rawalpindi customers.',
      supportingData: `${unreplied.length} review(s) do not yet have a published response.`,
      requiredAction: 'Open Review Management, generate English or Urdu reply drafts, review them, and publish with approval.',
      expectedPurpose: 'Improve customer confidence and review response consistency.',
      requiresApproval: true,
      sourceModule: 'Review Management',
    });
  }

  if (latestAudit) {
    const missingPages = latestAudit.issues.filter((i) => i.checkKey === 'missing_service_page');
    if (missingPages.length > 0) {
      recs.push({
        title: 'Build dedicated local service pages for core offerings',
        category: 'WEBSITE',
        priority: 'HIGH',
        whyItMatters: 'Focused service pages answer buyer questions with real specs, photos, FAQs, and WhatsApp quotation CTAs.',
        supportingData: `Website audit detected ${missingPages.length} suggested service page(s) not live yet on dprintinghub.com.`,
        requiredAction: 'Prioritize /panaflex-printing-rawalpindi, /standee-printing-rawalpindi, and /led-light-frames for services you actively sell.',
        expectedPurpose: 'Improve organic relevance and lead conversion paths without doorway spam.',
        requiresApproval: false,
        sourceModule: 'Website SEO Audit',
      });
    }

    const schemaIssue = latestAudit.issues.find((i) => i.checkKey === 'missing_local_schema');
    if (schemaIssue) {
      recs.push({
        title: 'Add verified LocalBusiness structured data to homepage',
        category: 'WEBSITE',
        priority: 'HIGH',
        whyItMatters: 'Structured data helps search engines reliably parse D.Printing Hub’s name, phone, website, and service area.',
        supportingData: 'Latest live crawl did not detect LocalBusiness JSON-LD schema on the homepage.',
        requiredAction: 'Add accurate LocalBusiness JSON-LD using verified business details only.',
        expectedPurpose: 'Improve machine-readable business consistency.',
        requiresApproval: false,
        sourceModule: 'Website SEO Audit',
      });
    }
  } else {
    recs.push({
      title: 'Run your first live Website SEO Audit on dprintinghub.com',
      category: 'WEBSITE',
      priority: 'HIGH',
      whyItMatters: 'Identifies real technical issues (missing meta descriptions, H1s, schema, alt text, broken links).',
      supportingData: 'No website crawl has been completed yet in this workspace.',
      requiredAction: 'Go to Website SEO Audit and click "Run Live Audit".',
      expectedPurpose: 'Collect factual technical SEO findings from https://dprintinghub.com.',
      requiresApproval: false,
      sourceModule: 'Website SEO Audit',
    });
  }

  const unstartedCitations = citations.filter((c) => c.status === 'NOT_STARTED').length;
  if (unstartedCitations > 0) {
    recs.push({
      title: 'Complete legitimate business directory listings (NAP consistency)',
      category: 'CITATIONS',
      priority: 'MEDIUM',
      whyItMatters: 'Consistent business name, address, and phone across reputable platforms reinforce local credibility.',
      supportingData: `${unstartedCitations} directory listing(s) in Local Citation Manager are marked "Not Started".`,
      requiredAction: 'Claim and verify Bing Places, Apple Business Connect, Facebook, Instagram, and LinkedIn with identical NAP details.',
      expectedPurpose: 'Strengthen verified brand presence across trusted web directories.',
      requiresApproval: false,
      sourceModule: 'Local Citation Manager',
    });
  }

  const criticalProfile = profileIssues.filter((i) => i.priority === 'CRITICAL' || i.priority === 'HIGH');
  if (criticalProfile.length > 0) {
    recs.push({
      title: `Resolve ${criticalProfile.length} priority Google Business Profile audit item(s)`,
      category: 'PROFILE',
      priority: criticalProfile.some((i) => i.priority === 'CRITICAL') ? 'CRITICAL' : 'HIGH',
      whyItMatters: 'Incomplete categories, description, hours, or address details weaken local discovery clarity.',
      supportingData: `${criticalProfile.length} High/Critical profile audit issue(s) are currently open.`,
      requiredAction: 'Review items in Google Business Profile → Profile Audit and apply approved updates.',
      expectedPurpose: 'Maintain complete, accurate, policy-compliant business information.',
      requiresApproval: true,
      sourceModule: 'AI Profile Audit Engine',
    });
  }

  await prisma.recommendation.deleteMany({ where: { businessId, status: 'OPEN' } });
  if (recs.length > 0) {
    await prisma.recommendation.createMany({
      data: recs.map((r) => ({ ...r, businessId, status: 'OPEN' })),
    });
  }

  await logAudit({
    businessId,
    actor: 'system',
    action: 'RECOMMENDATIONS_REFRESHED',
    entityType: 'Recommendation',
    details: { count: recs.length },
  });

  if (recs.length > 0) {
    await pushNotification({
      businessId,
      type: 'AI_RECOMMENDATION',
      severity: 'INFO',
      title: `${recs.length} prioritized SEO recommendation(s) ready`,
      message: 'Generated strictly from your currently stored audit, media, review, and integration data.',
    });
  }

  return prisma.recommendation.findMany({
    where: { businessId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}
