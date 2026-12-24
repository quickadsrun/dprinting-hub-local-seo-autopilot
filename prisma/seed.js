const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');

const prisma = new PrismaClient();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

async function main() {
  console.log('Seeding D.Printing Hub Local SEO Autopilot (verified data only — zero fake metrics)...');

  const ownerEmail = process.env.OWNER_EMAIL || 'admin@dprintinghub.com';
  const ownerPassword = process.env.OWNER_PASSWORD || 'ChangeMe@2026';

  let business = await prisma.business.findFirst({
    where: { website: 'https://dprintinghub.com' },
  });

  const verifiedServices = [
    'LED Advertising Lightboxes (A4 / A3 / A2 / A1)',
    'Panaflex & Flex Banner Printing',
    'Aluminium Roll-Up Standees & Display Systems',
    'Business Stationery (Visiting Cards, Letterheads, Envelopes)',
    'Labels & Custom Die-Cut Vinyl Stickers',
    'Packaging & Custom Rigid Boxes',
    'Flyers, Brochures & Marketing Print',
    'Corporate Gifts & Promotional Items',
    'Frames & Wall Art',
    'Custom Apparel & Sublimation Mugs',
  ];

  if (!business) {
    business = await prisma.business.create({
      data: {
        name: 'D.Printing Hub',
        positioning: 'Premium Printing Partner',
        website: 'https://dprintinghub.com',
        phone: '0332-0004002',
        whatsappNumber: '+923320004002',
        email: ownerEmail,
        city: 'Rawalpindi',
        country: 'Pakistan',
        address: 'Rawalpindi, Pakistan (sync exact street address from GBP)',
        mapsUrl: 'https://maps.app.goo.gl/7mt1vd97MPDdNYPV7',
        primaryCategory: 'Commercial printer',
        additionalCategories: JSON.stringify([
          'Print shop',
          'Digital printing service',
          'Banner store',
          'Sign shop',
          'Packaging company',
        ]),
        description:
          'D.Printing Hub is a premium printing partner serving Rawalpindi and businesses across Pakistan with LED advertising lightboxes, panaflex banners, roll-up standees, visiting cards, labels, brochures, packaging boxes, and corporate branding.',
        operatingHours: JSON.stringify({ note: 'Pending sync from Google Business Profile' }),
        services: JSON.stringify(verifiedServices),
      },
    });
  }

  // Primary location
  let location = await prisma.businessLocation.findFirst({
    where: { businessId: business.id },
  });
  if (!location) {
    location = await prisma.businessLocation.create({
      data: {
        businessId: business.id,
        label: 'Rawalpindi Main Profile',
        gbpAccountId: process.env.GOOGLE_GBP_ACCOUNT_ID || null,
        gbpLocationId: process.env.GOOGLE_GBP_LOCATION_ID || null,
        name: business.name,
        address: business.address,
        phone: business.phone,
        website: business.website,
        mapsUrl: business.mapsUrl,
        latitude: 33.5651,
        longitude: 73.0169,
        primaryCategory: business.primaryCategory,
        additionalCategories: business.additionalCategories,
        description: business.description,
        operatingHours: business.operatingHours,
        services: business.services,
      },
    });
  }

  // Owner user
  const existingUser = await prisma.user.findUnique({ where: { email: ownerEmail } });
  if (!existingUser) {
    await prisma.user.create({
      data: {
        email: ownerEmail,
        name: 'D.Printing Hub Owner',
        passwordHash: hashPassword(ownerPassword),
        role: 'OWNER',
        businessId: business.id,
      },
    });
  }

  // Google connection placeholder (honest NOT_CONNECTED state)
  const existingConn = await prisma.googleConnection.findFirst({
    where: { businessId: business.id },
  });
  if (!existingConn) {
    await prisma.googleConnection.create({
      data: {
        businessId: business.id,
        provider: 'GOOGLE',
        gbpApiStatus: 'NOT_CONNECTED',
        gscStatus: 'NOT_CONNECTED',
        gscSiteUrl: process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL || 'https://dprintinghub.com/',
      },
    });
  }

  // Initial SRS keyword groups & keywords (searchVolume & difficulty remain NULL until real provider connects)
  const keywordBlueprint = [
    {
      group: 'General Printing',
      description: 'Core local printing discovery keywords in Rawalpindi',
      items: [
        { term: 'Printing services Rawalpindi', intent: 'COMMERCIAL', page: '/printing-services-rawalpindi' },
        { term: 'Digital printing Rawalpindi', intent: 'COMMERCIAL', page: '/printing-services-rawalpindi' },
        { term: 'Printing shop Rawalpindi', intent: 'LOCAL', page: '/printing-services-rawalpindi' },
      ],
    },
    {
      group: 'Banner Printing',
      description: 'Panaflex and large-format banner keywords',
      items: [
        { term: 'Panaflex printing Rawalpindi', intent: 'TRANSACTIONAL', page: '/panaflex-printing-rawalpindi' },
        { term: 'Flex banner printing', intent: 'COMMERCIAL', page: '/panaflex-printing-rawalpindi' },
        { term: 'Banner printing near me', intent: 'LOCAL', page: '/panaflex-printing-rawalpindi' },
      ],
    },
    {
      group: 'Display Printing',
      description: 'Standee and exhibition display printing keywords',
      items: [
        { term: 'Standee printing Rawalpindi', intent: 'TRANSACTIONAL', page: '/standee-printing-rawalpindi' },
        { term: 'Roll up stand printing', intent: 'COMMERCIAL', page: '/standee-printing-rawalpindi' },
        { term: 'Exhibition display printing', intent: 'COMMERCIAL', page: '/standee-printing-rawalpindi' },
      ],
    },
    {
      group: 'Business Printing',
      description: 'Stationery, cards, flyers, and brochure keywords',
      items: [
        { term: 'Visiting card printing Rawalpindi', intent: 'TRANSACTIONAL', page: '/visiting-card-printing' },
        { term: 'Brochure printing', intent: 'COMMERCIAL', page: '/brochure-printing' },
        { term: 'Flyer printing', intent: 'COMMERCIAL', page: '/brochure-printing' },
        { term: 'Business stationery printing', intent: 'COMMERCIAL', page: '/visiting-card-printing' },
      ],
    },
    {
      group: 'Advertising Products',
      description: 'LED frames, backlit boards, and advertising display products',
      items: [
        { term: 'LED light frame printing', intent: 'COMMERCIAL', page: '/led-light-frames' },
        { term: 'Backlit sign board', intent: 'COMMERCIAL', page: '/led-light-frames' },
        { term: 'Advertising display printing', intent: 'COMMERCIAL', page: '/led-light-frames' },
      ],
    },
  ];

  for (const g of keywordBlueprint) {
    const group = await prisma.keywordGroup.upsert({
      where: { businessId_name: { businessId: business.id, name: g.group } },
      update: { description: g.description },
      create: {
        businessId: business.id,
        name: g.group,
        description: g.description,
      },
    });

    for (const item of g.items) {
      await prisma.keyword.upsert({
        where: { businessId_term: { businessId: business.id, term: item.term } },
        update: { groupId: group.id, targetServicePage: item.page },
        create: {
          businessId: business.id,
          groupId: group.id,
          term: item.term,
          intent: item.intent,
          locationRelevance: item.term.toLowerCase().includes('rawalpindi') || item.term.toLowerCase().includes('near me') ? 'HIGH' : 'MEDIUM',
          commercialIntent: 'HIGH',
          targetServicePage: item.page,
          searchVolume: null,
          difficulty: null,
          dataSource: 'MANUAL_SEED',
          isTracked: true,
        },
      });
    }
  }

  // Initial Rank Tracking Project definition (zero fake positions)
  const existingProject = await prisma.rankTrackingProject.findFirst({
    where: { businessId: business.id, keywordText: 'Panaflex Printing Rawalpindi' },
  });
  if (!existingProject) {
    const kw = await prisma.keyword.findFirst({
      where: { businessId: business.id, term: 'Panaflex printing Rawalpindi' },
    });
    const project = await prisma.rankTrackingProject.create({
      data: {
        businessId: business.id,
        locationId: location.id,
        keywordId: kw ? kw.id : null,
        keywordText: 'Panaflex Printing Rawalpindi',
        centerLat: 33.5651,
        centerLng: 73.0169,
        radiusKm: 5,
        gridSize: 3,
        schedule: 'WEEKLY',
        provider: 'NOT_CONFIGURED',
      },
    });
    const delta = 5 / 111; // ~5km grid span in degrees latitude
    const labels = ['NW', 'N', 'NE', 'W', 'CENTER', 'E', 'SW', 'S', 'SE'];
    let idx = 0;
    for (let r = -1; r <= 1; r++) {
      for (let c = -1; c <= 1; c++) {
        await prisma.rankGridPoint.create({
          data: {
            projectId: project.id,
            rowIndex: r + 1,
            colIndex: c + 1,
            latitude: Number((33.5651 - r * delta).toFixed(6)),
            longitude: Number((73.0169 + c * delta).toFixed(6)),
            label: labels[idx++],
          },
        });
      }
    }
  }

  // Initial legitimate directories for Citation Manager
  const directories = [
    { directoryName: 'Google Business Profile', listingUrl: 'https://maps.app.goo.gl/7mt1vd97MPDdNYPV7', status: 'PUBLISHED' },
    { directoryName: 'Bing Places for Business', listingUrl: null, status: 'NOT_STARTED' },
    { directoryName: 'Apple Business Connect', listingUrl: null, status: 'NOT_STARTED' },
    { directoryName: 'Facebook Business Page', listingUrl: null, status: 'NOT_STARTED' },
    { directoryName: 'Instagram Business Profile', listingUrl: null, status: 'NOT_STARTED' },
    { directoryName: 'LinkedIn Company Page', listingUrl: null, status: 'NOT_STARTED' },
    { directoryName: 'Pakistan Business Directory (PK)', listingUrl: null, status: 'NOT_STARTED' },
  ];

  const existingCitations = await prisma.citation.count({ where: { businessId: business.id } });
  if (existingCitations === 0) {
    for (const d of directories) {
      await prisma.citation.create({
        data: {
          businessId: business.id,
          directoryName: d.directoryName,
          listingUrl: d.listingUrl,
          businessName: business.name,
          phone: business.phone,
          website: business.website,
          category: business.primaryCategory,
          status: d.status,
          napConsistent: d.listingUrl ? true : null,
        },
      });
    }
  }

  // Automation schedules (SRS Section 16)
  const schedules = [
    { cadence: 'DAILY', jobKey: 'daily_gbp_sync', label: 'Daily Profile & Review Sync', description: 'Check authorized GBP profile changes and detect new customer reviews.' },
    { cadence: 'DAILY', jobKey: 'daily_website_health', label: 'Daily Website Availability Check', description: 'Verify https://dprintinghub.com uptime, HTTPS status, and response time.' },
    { cadence: 'DAILY', jobKey: 'daily_recommendations', label: 'Daily AI Task Check', description: 'Refresh prioritized SEO tasks from the latest connected data.' },
    { cadence: 'WEEKLY', jobKey: 'weekly_competitor_summary', label: 'Weekly Competitor Summary', description: 'Compare observed competitor metrics and service gaps.' },
    { cadence: 'WEEKLY', jobKey: 'weekly_keyword_visibility', label: 'Weekly Keyword Visibility', description: 'Run tracked geo-grid keyword jobs within licensed provider limits.' },
    { cadence: 'WEEKLY', jobKey: 'weekly_report', label: 'Weekly Performance Report', description: 'Generate weekly Local SEO summary snapshot with exact data sources.' },
    { cadence: 'MONTHLY', jobKey: 'monthly_full_audit', label: 'Monthly Full Website Audit', description: 'Run comprehensive multi-page technical SEO audit on dprintinghub.com.' },
    { cadence: 'MONTHLY', jobKey: 'monthly_strategy', label: 'Monthly Strategy & Lead Review', description: 'Compile monthly traffic, ranking history, and lead conversion report.' },
  ];

  for (const s of schedules) {
    await prisma.automationSchedule.upsert({
      where: { businessId_jobKey: { businessId: business.id, jobKey: s.jobKey } },
      update: { label: s.label, description: s.description },
      create: {
        businessId: business.id,
        cadence: s.cadence,
        jobKey: s.jobKey,
        label: s.label,
        description: s.description,
        enabled: true,
      },
    });
  }

  // Audit log entry
  const auditCount = await prisma.auditLog.count({ where: { businessId: business.id } });
  if (auditCount === 0) {
    await prisma.auditLog.create({
      data: {
        businessId: business.id,
        actor: 'system',
        action: 'WORKSPACE_INITIALIZED',
        entityType: 'Business',
        entityId: business.id,
        details: JSON.stringify({
          name: business.name,
          website: business.website,
          mapsUrl: business.mapsUrl,
          note: 'Initialized with verified website details only. No invented metrics seeded.',
        }),
      },
    });
  }

  console.log('Seed complete for business:', business.name, `(ID: ${business.id})`);
  console.log('Default owner login:', ownerEmail);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
