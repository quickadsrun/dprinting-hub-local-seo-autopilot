'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Link2, Unlink, RefreshCw } from 'lucide-react';

interface IntegrationStatus {
  ai: { configured: boolean; provider: string; model: string };
  google: {
    oauthConfigured: boolean;
    redirectUri: string;
    connected: boolean;
    accountEmail: string | null;
    gbpApiStatus: string;
    gscStatus: string;
    gscSiteUrl: string;
    lastSyncAt: string | null;
    lastError: string | null;
  };
  pagespeed: { configured: boolean };
  rankTracker: { configured: boolean; provider: string | null };
  email: { configured: boolean; alertTo: string | null };
  redis: { configured: boolean };
}

interface ScheduleItem {
  id: string;
  cadence: string;
  label: string;
  description: string;
  enabled: boolean;
}

interface AuditLogItem {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  details: string | null;
  createdAt: string;
}

export default function SettingsPage() {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [msg, setMsg] = useState<{ type: 'green' | 'amber' | 'red'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const [sRes, schRes, lRes] = await Promise.all([
      fetch('/api/integrations/status'),
      fetch('/api/schedules'),
      fetch('/api/audit-logs'),
    ]);
    setStatus(await sRes.json());
    const schJson = await schRes.json();
    setSchedules(schJson.schedules || []);
    const lJson = await lRes.json();
    setLogs(lJson.logs || []);
  }

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    if (params.get('googleConnected')) {
      setMsg({ type: 'green', text: 'Google account connected! Click "Sync Now" to test GBP API & Search Console.' });
    } else if (params.get('googleError')) {
      setMsg({ type: 'red', text: `Google OAuth error: ${params.get('googleError')}` });
    }
  }, []);

  async function syncNow() {
    setBusy(true);
    setMsg(null);
    const res = await fetch('/api/integrations/google/sync', { method: 'POST' });
    const json = await res.json();
    setMsg({
      type: json.ok ? 'green' : 'amber',
      text: json.errors?.length ? json.errors.join(' | ') : 'Google sync succeeded!',
    });
    setBusy(false);
    await load();
  }

  async function disconnectGoogle() {
    if (!confirm('Disconnect Google account and revoke encrypted OAuth tokens?')) return;
    setBusy(true);
    await fetch('/api/integrations/google/disconnect', { method: 'POST' });
    setMsg({ type: 'amber', text: 'Google account disconnected and tokens revoked.' });
    setBusy(false);
    await load();
  }

  async function toggleSchedule(item: ScheduleItem) {
    await fetch('/api/schedules', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, enabled: !item.enabled }),
    });
    await load();
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Settings, Integrations &amp; Security</h1>
          <p>
            Connect your Google OAuth credentials, Gemini/OpenAI key, licensed rank tracker, and
            configure automation schedules. OAuth tokens are encrypted with AES-256-GCM.
          </p>
        </div>
      </div>

      {msg && (
        <div className={`notice notice-${msg.type}`}>
          {msg.type === 'green' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <div>{msg.text}</div>
        </div>
      )}

      {/* Integration Cards */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">Google Business Profile &amp; Search Console OAuth</div>
          <p className="card-sub">
            Redirect URI: <code>{status?.google.redirectUri || 'http://localhost:3001/api/integrations/google/callback'}</code>
          </p>
          <div style={{ display: 'grid', gap: 8, fontSize: 13, marginBottom: 14 }}>
            <div>
              OAuth App Configured:{' '}
              <span className={`badge ${status?.google.oauthConfigured ? 'badge-green' : 'badge-amber'}`}>
                {status?.google.oauthConfigured ? 'Yes' : 'Add GOOGLE_CLIENT_ID & SECRET in .env'}
              </span>
            </div>
            <div>Connected Account: <strong>{status?.google.accountEmail || 'Not connected'}</strong></div>
            <div>
              GBP API Status:{' '}
              <span className={`badge ${status?.google.gbpApiStatus === 'CONNECTED' ? 'badge-green' : 'badge-slate'}`}>
                {status?.google.gbpApiStatus || 'NOT_CONNECTED'}
              </span>
            </div>
            <div>
              Search Console:{' '}
              <span className={`badge ${status?.google.gscStatus === 'CONNECTED' ? 'badge-green' : 'badge-slate'}`}>
                {status?.google.gscStatus || 'NOT_CONNECTED'}
              </span>
            </div>
            {status?.google.lastError && (
              <div className="notice notice-red" style={{ padding: 8 }}>{status.google.lastError}</div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {status?.google.oauthConfigured ? (
              <a href="/api/integrations/google/start" className="btn btn-primary btn-sm">
                <Link2 size={13} /> {status.google.connected ? 'Reconnect Google' : 'Connect Google Account'}
              </a>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" disabled>
                <Link2 size={13} /> Add OAuth Keys First
              </button>
            )}
            {status?.google.connected && (
              <>
                <button type="button" className="btn btn-dark btn-sm" onClick={syncNow} disabled={busy}>
                  <RefreshCw size={13} /> Sync Now
                </button>
                <button type="button" className="btn btn-danger-outline btn-sm" onClick={disconnectGoogle} disabled={busy}>
                  <Unlink size={13} /> Disconnect
                </button>
              </>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-title">AI Vision, Rank Tracker &amp; System Env</div>
          <p className="card-sub">
            All API keys live securely in <code>local-seo-autopilot/.env</code> — never committed to Git.
          </p>
          <div style={{ display: 'grid', gap: 9, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>AI Vision &amp; Content (Gemini / OpenAI)</span>
              <span className={`badge ${status?.ai.configured ? 'badge-green' : 'badge-amber'}`}>
                {status?.ai.configured ? `${status.ai.provider} (${status.ai.model})` : 'Missing Key'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Licensed Rank Tracker Provider</span>
              <span className={`badge ${status?.rankTracker.configured ? 'badge-green' : 'badge-slate'}`}>
                {status?.rankTracker.configured ? status.rankTracker.provider : 'Not Configured'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>PageSpeed Insights API Key</span>
              <span className={`badge ${status?.pagespeed.configured ? 'badge-green' : 'badge-blue'}`}>
                {status?.pagespeed.configured ? 'Key Set' : 'Public Quota'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Email Alerts (Resend)</span>
              <span className={`badge ${status?.email.configured ? 'badge-green' : 'badge-slate'}`}>
                {status?.email.configured ? 'Configured' : 'Not Configured'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Redis / BullMQ Queue</span>
              <span className={`badge ${status?.redis.configured ? 'badge-green' : 'badge-slate'}`}>
                {status?.redis.configured ? 'Configured' : 'Optional'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Automation Schedules */}
      <div className="card">
        <div className="card-title">Automation Schedules (SRS Section 16)</div>
        <p className="card-sub">Toggle Daily, Weekly, and Monthly monitoring tasks.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Cadence</th>
                <th>Task</th>
                <th>Description</th>
                <th>Enabled</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td><span className="badge badge-blue">{s.cadence}</span></td>
                  <td><strong>{s.label}</strong></td>
                  <td style={{ fontSize: 12.5, color: 'var(--muted)' }}>{s.description}</td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm ${s.enabled ? 'btn-success' : 'btn-outline'}`}
                      onClick={() => toggleSchedule(s)}
                    >
                      {s.enabled ? 'Enabled' : 'Paused'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="card">
        <div className="card-title">Security &amp; Change Audit Logs</div>
        <p className="card-sub">Every sensitive profile change, post publication, and OAuth action is recorded.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString('en-PK')}</td>
                  <td><span className="badge badge-slate">{l.actor}</span></td>
                  <td><strong>{l.action}</strong></td>
                  <td style={{ fontSize: 12, color: 'var(--muted)' }}>{l.entityType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
