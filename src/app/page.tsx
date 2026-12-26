'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Upload,
  Globe,
  Sparkles,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Store,
} from 'lucide-react';

interface KpiItem {
  value: number | null;
  source: string;
  updatedAt: string | null;
}

interface OverviewData {
  business: {
    name: string;
    positioning: string;
    website: string;
    phone: string;
    city: string;
    mapsUrl: string;
  };
  integrations: {
    ai: { configured: boolean; provider: string; model: string };
    googleOAuthConfigured: boolean;
    gbpApiStatus: string;
    gscStatus: string;
    lastSyncAt: string | null;
    rankTrackerConfigured: boolean;
  };
  kpis: {
    trackedKeywords: KpiItem;
    localVisibility: KpiItem;
    totalReviews: KpiItem;
    averageRating: KpiItem;
    calls: KpiItem;
    websiteClicks: KpiItem;
    directions: KpiItem;
    searchViews: KpiItem;
    mapsViews: KpiItem;
    organicClicks: KpiItem;
    pendingTasks: KpiItem;
    competitorsTracked: KpiItem;
    mediaAssets: KpiItem;
    postsTotal: KpiItem;
    postsPublished: KpiItem;
    openProfileIssues: KpiItem;
    leadsTotal: KpiItem;
    confirmedOrders: KpiItem;
    unreadNotifications: number;
  };
  latestAudit: {
    pagesScanned: number;
    issuesFound: number;
    criticalCount: number;
    highCount: number;
    mobileScore: number | null;
    seoScore: number | null;
    source: string;
    completedAt: string | null;
  } | null;
}

function fmtDate(val: string | null) {
  if (!val) return 'Never';
  return new Date(val).toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function KpiTile({ label, item, suffix = '' }: { label: string; item: KpiItem; suffix?: string }) {
  const isNull = item.value === null || item.value === undefined;
  return (
    <div className="kpi-card">
      <div className="kpi-label">
        <span>{label}</span>
      </div>
      <div className={`kpi-value ${isNull ? 'empty' : ''}`}>
        {isNull ? 'Not available' : `${item.value}${suffix}`}
      </div>
      <div className="kpi-meta">
        <div>Source: {item.source}</div>
        <div>Updated: {item.updatedAt ? fmtDate(item.updatedAt) : 'Awaiting connection'}</div>
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load overview');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="card">
        <div className="empty-state">Loading D.Printing Hub dashboard...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="notice notice-red">
        <AlertCircle size={18} />
        <div>{error || 'Unable to load dashboard.'}</div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>{data.business.name} — Local SEO Command Center</h1>
          <p>
            {data.business.positioning} · {data.business.city} · Phone: {data.business.phone}. Every
            metric below displays its verified source and update timestamp — no invented Google data.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" onClick={load} className="btn btn-outline">
            <RefreshCw size={14} /> Refresh
          </button>
          <Link href="/media" className="btn btn-primary">
            <Upload size={14} /> Upload Photo / Video
          </Link>
        </div>
      </div>

      {/* Integration Status Bar */}
      <div className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <span className={`badge ${data.integrations.ai.configured ? 'badge-green' : 'badge-amber'}`}>
              {data.integrations.ai.configured ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
              AI Vision: {data.integrations.ai.configured ? `${data.integrations.ai.provider} (${data.integrations.ai.model})` : 'API Key Not Added'}
            </span>
            <span className={`badge ${data.integrations.gbpApiStatus === 'CONNECTED' ? 'badge-green' : 'badge-slate'}`}>
              GBP API: {data.integrations.gbpApiStatus}
            </span>
            <span className={`badge ${data.integrations.gscStatus === 'CONNECTED' ? 'badge-green' : 'badge-slate'}`}>
              Search Console: {data.integrations.gscStatus}
            </span>
            <span className={`badge ${data.integrations.rankTrackerConfigured ? 'badge-green' : 'badge-slate'}`}>
              Rank Provider: {data.integrations.rankTrackerConfigured ? 'Configured' : 'Not Configured'}
            </span>
          </div>
          <Link href="/settings" className="btn btn-outline btn-sm">
            Configure APIs & Google OAuth
          </Link>
        </div>
      </div>

      {/* Daily Autopilot Spotlight */}
      <div className="grid-2">
        <div
          className="card"
          style={{
            background: 'linear-gradient(135deg, #18181b 0%, #2a1417 100%)',
            color: '#fff',
            borderColor: '#3a1d22',
          }}
        >
          <span className="badge badge-red" style={{ marginBottom: 12 }}>Daily Workflow</span>
          <h2 style={{ fontSize: 21, fontWeight: 800, marginBottom: 8 }}>
            Smart Photo / Video → AI SEO → GBP Post
          </h2>
          <p style={{ fontSize: 13.5, color: '#d4d4d8', margin: '0 0 18px' }}>
            Upload your real printing project photo or video. AI automatically inspects it, writes a
            natural SEO heading, Google Post caption, alt text &amp; CTA — and prepares it for your
            1-click approval before uploading to Google Business Profile.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/media" className="btn btn-primary">
              <Upload size={14} /> Open Media Studio
            </Link>
            <Link
              href="/posts"
              className="btn btn-outline"
              style={{ background: 'rgba(255,255,255,0.08)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            >
              View Post Queue ({data.kpis.postsTotal.value ?? 0})
            </Link>
          </div>
        </div>

        <div className="card">
          <div className="card-title">Connected Business Profile</div>
          <p className="card-sub">Verified reference profile for D.Printing Hub, Rawalpindi.</p>
          <div style={{ fontSize: 13, display: 'grid', gap: 7, marginBottom: 16 }}>
            <div><strong>Website:</strong> {data.business.website}</div>
            <div><strong>Phone:</strong> {data.business.phone}</div>
            <div><strong>Location:</strong> {data.business.city}, Pakistan</div>
            <div>
              <strong>Google Maps:</strong>{' '}
              <a
                href={data.business.mapsUrl}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--red)', fontWeight: 600 }}
              >
                Open Maps Link <ExternalLink size={11} style={{ display: 'inline' }} />
              </a>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href="/profile" className="btn btn-dark btn-sm">
              <Store size={13} /> Run Profile Audit
            </Link>
            <Link href="/seo-audit" className="btn btn-outline btn-sm">
              <Globe size={13} /> Crawl dprintinghub.com
            </Link>
            <Link href="/recommendations" className="btn btn-outline btn-sm">
              <Sparkles size={13} /> AI Tasks ({data.kpis.pendingTasks.value ?? 0})
            </Link>
          </div>
        </div>
      </div>

      {/* All 10 SRS Core KPIs */}
      <div>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>
          Core Local SEO Metrics (Real Sources Only)
        </h2>
        <div className="grid-4">
          <KpiTile label="Tracked Keywords" item={data.kpis.trackedKeywords} />
          <KpiTile label="Local Map Visibility (Avg Pos)" item={data.kpis.localVisibility} />
          <KpiTile label="Total Customer Reviews" item={data.kpis.totalReviews} />
          <KpiTile label="Average Review Rating" item={data.kpis.averageRating} suffix=" ★" />
          <KpiTile label="Calls (GBP)" item={data.kpis.calls} />
          <KpiTile label="Website Clicks (GBP)" item={data.kpis.websiteClicks} />
          <KpiTile label="Direction Requests (GBP)" item={data.kpis.directions} />
          <KpiTile label="Google Search Views (GBP)" item={data.kpis.searchViews} />
          <KpiTile label="Google Maps Views (GBP)" item={data.kpis.mapsViews} />
          <KpiTile label="Organic Clicks (Search Console)" item={data.kpis.organicClicks} />
        </div>
      </div>

      <div className="grid-3">
        <KpiTile label="Pending SEO Tasks & Recs" item={data.kpis.pendingTasks} />
        <KpiTile label="Competitors Tracked" item={data.kpis.competitorsTracked} />
        <KpiTile label="Original Media Assets" item={data.kpis.mediaAssets} />
      </div>

      {/* Latest Website Audit Summary */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div className="card-title">Latest Website SEO Audit (dprintinghub.com)</div>
            <p className="card-sub" style={{ marginBottom: 0 }}>
              {data.latestAudit
                ? `Scanned ${data.latestAudit.pagesScanned} live pages · ${data.latestAudit.issuesFound} issue(s) found (${data.latestAudit.criticalCount} Critical, ${data.latestAudit.highCount} High) · ${fmtDate(data.latestAudit.completedAt)}`
                : 'No live website crawl executed yet. Run your first audit to detect real technical issues.'}
            </p>
          </div>
          <Link href="/seo-audit" className="btn btn-outline btn-sm">
            Open Website Audit
          </Link>
        </div>
      </div>

      <div className="notice notice-blue">
        <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Policy &amp; Accuracy Guarantee:</strong> This platform never promises guaranteed
          Google rankings, never scrapes Google Maps, never fabricates search volumes or traffic
          metrics, and never modifies your Google Business Profile or publishes posts/replies without
          your explicit approval.
        </div>
      </div>
    </div>
  );
}
