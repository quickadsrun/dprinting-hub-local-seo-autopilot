'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertCircle, ExternalLink, Sparkles } from 'lucide-react';

interface BusinessData {
  business: {
    name: string;
    phone: string | null;
    whatsappNumber: string | null;
    address: string | null;
    website: string;
    mapsUrl: string | null;
    primaryCategory: string | null;
    additionalCategories: string[];
    description: string | null;
    services: string[];
  };
  connection: {
    accountEmail: string | null;
    gbpApiStatus: string;
    lastSyncAt: string | null;
  } | null;
  stats: { mediaCount: number; reviewCount: number };
}

interface AuditIssue {
  id: string;
  checkKey: string;
  title: string;
  explanation: string;
  priority: string;
  recommendedAction: string;
  suggestedContent: string | null;
  apiWritable: boolean;
  status: string;
}

function priorityBadge(p: string) {
  if (p === 'CRITICAL') return 'badge-red';
  if (p === 'HIGH') return 'badge-amber';
  if (p === 'MEDIUM') return 'badge-blue';
  return 'badge-slate';
}

export default function ProfilePage() {
  const [data, setData] = useState<BusinessData | null>(null);
  const [issues, setIssues] = useState<AuditIssue[]>([]);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    primaryCategory: '',
    description: '',
    servicesText: '',
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'green' | 'amber' | 'red'; text: string } | null>(null);

  async function load() {
    const [bRes, aRes] = await Promise.all([fetch('/api/business'), fetch('/api/profile-audit')]);
    const bJson = await bRes.json();
    const aJson = await aRes.json();
    setData(bJson);
    setIssues(aJson.issues || []);
    setForm({
      name: bJson.business.name || '',
      phone: bJson.business.phone || '',
      address: bJson.business.address || '',
      primaryCategory: bJson.business.primaryCategory || '',
      description: bJson.business.description || '',
      servicesText: (bJson.business.services || []).join('\n'),
    });
  }

  useEffect(() => {
    load();
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          address: form.address,
          primaryCategory: form.primaryCategory,
          description: form.description,
          services: form.servicesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Update failed');
      setMsg({ type: 'green', text: 'Local profile saved and logged in audit history (GBP is never altered without explicit sync).' });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusy(false);
    }
  }

  async function runAudit() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/profile-audit', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Audit failed');
      setIssues(json.issues || []);
      setMsg({ type: 'green', text: `Profile audit finished — ${json.issues.filter((i: AuditIssue) => i.status === 'OPEN').length} open item(s) found.` });
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusy(false);
    }
  }

  async function syncGoogle() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/integrations/google/sync', { method: 'POST' });
      const json = await res.json();
      setMsg({
        type: json.ok ? 'green' : 'amber',
        text: json.errors?.length ? json.errors.join(' | ') : 'Synced with Google successfully!',
      });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Sync failed' });
    } finally {
      setBusy(false);
    }
  }

  async function updateIssue(id: string, action: 'APPROVE' | 'APPLY' | 'DISMISS') {
    setBusy(true);
    await fetch('/api/profile-audit', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    await load();
    setBusy(false);
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Google Business Profile &amp; AI Profile Audit</h1>
          <p>
            Manage verified business details for D.Printing Hub and run the 12-point policy-compliant
            profile auditor. Never adds artificial keywords to your official business name.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-outline" onClick={syncGoogle} disabled={busy}>
            <RefreshCw size={14} /> Sync from GBP
          </button>
          <button type="button" className="btn btn-primary" onClick={runAudit} disabled={busy}>
            <Sparkles size={14} /> Run Profile Audit
          </button>
        </div>
      </div>

      {msg && (
        <div className={`notice notice-${msg.type}`}>
          {msg.type === 'green' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <div>{msg.text}</div>
        </div>
      )}

      <div className="grid-2">
        <form className="card" onSubmit={saveProfile}>
          <div className="card-title">Business Profile Information</div>
          <p className="card-sub">
            GBP Status:{' '}
            <span className={`badge ${data?.connection?.gbpApiStatus === 'CONNECTED' ? 'badge-green' : 'badge-slate'}`}>
              {data?.connection?.gbpApiStatus || 'NOT_CONNECTED'}
            </span>{' '}
            · Last Sync:{' '}
            {data?.connection?.lastSyncAt
              ? new Date(data.connection.lastSyncAt).toLocaleString('en-PK')
              : 'Never'}
          </p>

          <div className="field">
            <label>Official Business Name (do NOT add city/keywords)</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Phone Number</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="field">
              <label>Primary Category</label>
              <input className="input" value={form.primaryCategory} onChange={(e) => setForm({ ...form, primaryCategory: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>Street Address (Rawalpindi)</label>
            <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="field">
            <label>Business Description ({form.description.length}/750)</label>
            <textarea className="textarea" maxLength={750} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="field">
            <label>Services (one per line)</label>
            <textarea className="textarea" style={{ minHeight: 120 }} value={form.servicesText} onChange={(e) => setForm({ ...form, servicesText: e.target.value })} />
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-dark" disabled={busy}>Save Verified Details</button>
            {data?.business.mapsUrl && (
              <a href={data.business.mapsUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                <ExternalLink size={13} /> View Google Maps Listing
              </a>
            )}
          </div>
        </form>

        <div className="card">
          <div className="card-title">AI Profile Audit Findings ({issues.length})</div>
          <p className="card-sub">
            Checks name accuracy, categories, description, NAP consistency, website, hours, services,
            photos ({data?.stats.mediaCount || 0}), reviews ({data?.stats.reviewCount || 0}), and API link.
          </p>

          {issues.length === 0 ? (
            <div className="empty-state">
              <strong>No audit run yet</strong>
              Click &ldquo;Run Profile Audit&rdquo; to inspect your profile completeness.
            </div>
          ) : (
            <div className="stack">
              {issues.map((iss) => (
                <div
                  key={iss.id}
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 10,
                    padding: 13,
                    background: iss.status === 'APPLIED' ? 'var(--green-soft)' : 'var(--surface-soft)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                    <span className={`badge ${priorityBadge(iss.priority)}`}>{iss.priority}</span>
                    <span className="badge badge-slate">{iss.status}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>{iss.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-2)', marginBottom: 6 }}>{iss.explanation}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
                    <strong>Fix:</strong> {iss.recommendedAction}
                  </div>
                  {iss.suggestedContent && (
                    <div style={{ fontSize: 12, background: '#fff', border: '1px solid var(--line)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                      <strong>Suggested Content:</strong> {iss.suggestedContent}
                    </div>
                  )}
                  {iss.status === 'OPEN' && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {iss.suggestedContent && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => updateIssue(iss.id, 'APPLY')} disabled={busy}>
                          Approve &amp; Apply Locally
                        </button>
                      )}
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => updateIssue(iss.id, 'DISMISS')} disabled={busy}>
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
