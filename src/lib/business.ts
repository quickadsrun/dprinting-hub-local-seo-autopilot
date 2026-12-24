import { prisma } from './prisma';
import { ensureDatabaseInitialized } from './db-init';

export async function getActiveBusiness() {
  await ensureDatabaseInitialized();
  let business = await prisma.business.findFirst({
    include: {
      locations: true,
      googleConnections: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  if (!business) {
    business = await prisma.business.create({
      data: {
        name: 'D.Printing Hub',
        positioning: 'Premium Printing Partner',
        website: 'https://dprintinghub.com',
        phone: '0332-0004002',
        whatsappNumber: '+923320004002',
        city: 'Rawalpindi',
        country: 'Pakistan',
        mapsUrl: 'https://maps.app.goo.gl/7mt1vd97MPDdNYPV7',
        primaryCategory: 'Commercial printer',
      },
      include: {
        locations: true,
        googleConnections: true,
      },
    });
  }

  return business;
}

export async function logAudit(params: {
  businessId: string;
  userId?: string | null;
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | string;
}) {
  return prisma.auditLog.create({
    data: {
      businessId: params.businessId,
      userId: params.userId ?? null,
      actor: params.actor,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      details:
        typeof params.details === 'string'
          ? params.details
          : params.details
            ? JSON.stringify(params.details)
            : null,
    },
  });
}

export async function pushNotification(params: {
  businessId: string;
  type: string;
  severity?: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
  title: string;
  message: string;
}) {
  return prisma.notification.create({
    data: {
      businessId: params.businessId,
      type: params.type,
      severity: params.severity ?? 'INFO',
      title: params.title,
      message: params.message,
    },
  });
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
