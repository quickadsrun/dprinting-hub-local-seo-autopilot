'use client';

import React, { useEffect, useState } from 'react';
import { Globe, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';

interface SeoIssue {
  id: string;
  checkKey: string;
  title: string;
  explanation: string;
  priority: string;
  fixHint: string;
  url: string | null;
}

interface SeoAudit {
  id: string;
  targetUrl: string;
  pagesScanned: number;
  issuesFound: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  hasRobotsTxt: boolean | null;
  hasSitemap: boolean | null;
  mobileScore: number | null;
  performanceScore: number | null;
  seoScore: number | null;
  summary: string | null;
  completedAt: string | null;
  issues: SeoIssue[];
}

interface WebsitePage {
  id: string;
  path: string;
  statusCode: number | null;
  title: string | null;
  wordCount: number;
  missingAltCount: number;
  hasLocalSchema: boolean;
  isHttps: boolean;
  loadTimeMs: number | null;
}

export default function SeoAuditPage() {
  const [audit, setAudit] = useState<SeoAudit | null>(null);
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<{ type: 'green' | 'red'; text: string } | null>(null);

  async function load() {
    const res = await fetch('/api/seo-audit');
    const json = await res.json();
    setAudit(json.latestAudit || null);
    setPages(json.pages || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function runAudit() {
    setRunning(true);
    setMsg(null);
    try {
      const res = await fetch('/api/seo-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'https://dprintinghub.com' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Audit failed');
      setMsg({ type: 'green', text: json.audit.summary || 'Live crawl completed!' });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Audit failed' });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Website SEO Audit Engine (dprintinghub.com)</h1>
          <p>
            Real live crawler checking HTTPS, titles, meta descriptions, H1s, canonical tags, image
            alt text, sitemap.xml, robots.txt, LocalBusiness schema, NAP consistency, and Google
            PageSpeed Insights scores.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={runAudit} disabled={running}>
          {running ? <RefreshCw size={14} className="spin" /> : <Globe size={14} />}
          {running ? 'Crawling dprintinghub.com...' : 'Run Live Audit'}
        </button>
      </div>

      {msg && (
        <div className={`notice notice-${msg.type}`}>
          {msg.type === 'green' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <div>{msg.text}</div>
        </div>
      )}

      {!audit ? (
        <div className="card">
          <div className="empty-state">
            <strong>No live website audit yet</strong>
            Click &ldquo;Run Live Audit&rdquo; to crawl https://dprintinghub.com right now.
          </div>
        </div>
      ) : (
        <>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Pages Scanned</div>
              <div className="kpi-value">{audit.pagesScanned}</div>
              <div className="kpi-meta">robots.txt: {audit.hasRobotsTxt ? 'Found' : 'Missing'} · sitemap: {audit.hasSitemap ? 'Found' : 'Missing'}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Issues Found</div>
              <div className="kpi-value">{audit.issuesFound}</div>
              <div className="kpi-meta">{audit.criticalCount} Critical · {audit.highCount} High · {audit.mediumCount} Medium</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">PageSpeed Performance</div>
              <div className={`kpi-value ${audit.performanceScore === null ? 'empty' : ''}`}>
                {audit.performanceScore === null ? 'Not available' : `${audit.performanceScore}/100`}
              </div>
              <div className="kpi-meta">Source: Google PageSpeed Insights API</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Lighthouse SEO Score</div>
              <div className={`kpi-value ${audit.seoScore === null ? 'empty' : ''}`}>
                {audit.seoScore === null ? 'Not available' : `${audit.seoScore}/100`}
              </div>
              <div className="kpi-meta">Last run: {audit.completedAt ? new Date(audit.completedAt).toLocaleString('en-PK') : '-'}</div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Detected Technical Issues ({audit.issues.length})</div>
            <div className="table-wrap" style={{ marginTop: 10 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Priority</th>
                    <th>Issue</th>
                    <th>URL</th>
                    <th>Recommended Fix</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.issues.map((iss) => (
                    <tr key={iss.id}>
                      <td>
                        <span className={`badge ${iss.priority === 'CRITICAL' ? 'badge-red' : iss.priority === 'HIGH' ? 'badge-amber' : iss.priority === 'MEDIUM' ? 'badge-blue' : 'badge-slate'}`}>
                          {iss.priority}
                        </span>
                      </td>
                      <td>
                        <strong>{iss.title}</strong>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{iss.explanation}</div>
                      </td>
                      <td style={{ fontSize: 12 }}>{iss.url || '-'}</td>
                      <td style={{ fontSize: 12.5 }}>{iss.fixHint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Crawled Pages ({pages.length})</div>
            <div className="table-wrap" style={{ marginTop: 10 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Path</th>
                    <th>Status</th>
                    <th>Words</th>
                    <th>Missing Alt</th>
                    <th>Local Schema</th>
                    <th>Load Time</th>
                  </tr>
                </thead>
                <tbody>
                  {pages.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.path}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.title || 'No title'}</div>
                      </td>
                      <td><span className={`badge ${p.statusCode === 200 ? 'badge-green' : 'badge-red'}`}>{p.statusCode}</span></td>
                      <td>{p.wordCount}</td>
                      <td>{p.missingAltCount}</td>
                      <td>{p.hasLocalSchema ? <span className="badge badge-green">Yes</span> : <span className="badge badge-amber">No</span>}</td>
                      <td>{p.loadTimeMs ? `${p.loadTimeMs} ms` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
