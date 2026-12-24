import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveBusiness, logAudit } from '@/lib/business';
import { runProfileAudit } from '@/lib/seo/profile-audit';

export async function GET() {
  const business = await getActiveBusiness();
  const issues = await prisma.profileAuditIssue.findMany({
    where: { businessId: business.id },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
  return NextResponse.json({ issues });
}

export async function POST() {
  try {
    const business = await getActiveBusiness();
    const issues = await runProfileAudit(business.id);
    return NextResponse.json({ ok: true, issues });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Profile audit failed' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const business = await getActiveBusiness();
    const body = (await req.json()) as { id: string; action: 'APPROVE' | 'APPLY' | 'DISMISS' };
    const issue = await prisma.profileAuditIssue.findFirst({
      where: { id: body.id, businessId: business.id },
    });
    if (!issue) return NextResponse.json({ error: 'Issue not found' }, { status: 404 });

    if (body.action === 'APPLY' && issue.suggestedContent) {
      if (issue.checkKey === 'description_incomplete') {
        await prisma.business.update({
          where: { id: business.id },
          data: { description: issue.suggestedContent },
        });
      } else if (issue.checkKey === 'primary_category_missing') {
        await prisma.business.update({
          where: { id: business.id },
          data: { primaryCategory: issue.suggestedContent },
        });
      } else if (issue.checkKey === 'phone_missing') {
        await prisma.business.update({
          where: { id: business.id },
          data: { phone: issue.suggestedContent },
        });
      }
    }

    const status =
      body.action === 'APPLY' ? 'APPLIED' : body.action === 'APPROVE' ? 'APPROVED' : 'DISMISSED';

    const updated = await prisma.profileAuditIssue.update({
      where: { id: issue.id },
      data: { status, ...(body.action === 'APPLY' ? { appliedAt: new Date() } : {}) },
    });

    await logAudit({
      businessId: business.id,
      actor: 'owner',
      action: `PROFILE_AUDIT_${body.action}`,
      entityType: 'ProfileAuditIssue',
      entityId: issue.id,
      details: { checkKey: issue.checkKey, status },
    });

    return NextResponse.json({ ok: true, issue: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update issue' },
      { status: 400 }
    );
  }
}
