'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Plus } from 'lucide-react';

interface Report {
  id: string;
  reportType: string;
  title: string;
  summaryJson: string;
  createdAt: string;
}

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch('/api/reports');
    const json = await res.json();
    setReports(json.reports || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function generate(reportType: 'WEEKLY' | 'MONTHLY') {
    setBusy(true);
    await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportType }),
    });
    await load();
    setBusy(false);
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Weekly &amp; Monthly SEO Reports</h1>
          <p>Generate timestamped snapshot reports from real database metrics and connected API sources.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-outline" onClick={() => generate('WEEKLY')} disabled={busy}>
            <Plus size={14} /> Generate Weekly Report
          </button>
          <button type="button" className="btn btn-primary" onClick={() => generate('MONTHLY')} disabled={busy}>
            <FileText size={14} /> Generate Monthly Report
          </button>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <strong>No reports generated yet</strong>
            Click &ldquo;Generate Weekly Report&rdquo; to create your first verified snapshot.
          </div>
        </div>
      ) : (
        <div className="stack">
          {reports.map((r) => {
            const parsed = JSON.parse(r.summaryJson) as {
              metrics: Record<string, number | null>;
              sources: Record<string, string>;
            };
            return (
              <div key={r.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700 }}>{r.title}</h3>
                  <span className="badge badge-blue">{r.reportType}</span>
                </div>
                <div className="grid-4" style={{ marginBottom: 12 }}>
                  {Object.entries(parsed.metrics).map(([k, v]) => (
                    <div key={k} style={{ background: 'var(--surface-soft)', border: '1px solid var(--line)', borderRadius: 8, padding: 10 }}>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{k}</div>
                      <div style={{ fontWeight: 800, fontSize: 18 }}>{v ?? 'N/A'}</div>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  Sources — GBP: {parsed.sources.googleBusinessProfile} · GSC: {parsed.sources.searchConsole} · Audit: {parsed.sources.websiteAudit}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
