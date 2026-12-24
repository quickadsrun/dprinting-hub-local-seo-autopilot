'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';

interface Lead {
  id: string;
  customerName: string;
  phone: string | null;
  service: string | null;
  source: string;
  status: string;
  quoteAmount: number | null;
  orderAmount: number | null;
  createdAt: string;
}

interface Metric {
  id: string;
  metricType: string;
  value: number;
  dimension: string | null;
  source: string;
  fetchedAt: string;
}

export default function AnalyticsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [form, setForm] = useState({ customerName: '', phone: '', service: '', source: 'WHATSAPP', quoteAmount: '' });

  async function load() {
    const res = await fetch('/api/leads');
    const json = await res.json();
    setLeads(json.leads || []);
    setMetrics(json.metrics || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function addLead(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: form.customerName,
        phone: form.phone || null,
        service: form.service || null,
        source: form.source,
        quoteAmount: form.quoteAmount ? Number(form.quoteAmount) : null,
      }),
    });
    setForm({ customerName: '', phone: '', service: '', source: 'WHATSAPP', quoteAmount: '' });
    await load();
  }

  async function updateLeadStatus(id: string, status: string) {
    await fetch('/api/leads', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    await load();
  }

  const confirmed = leads.filter((l) => l.status === 'ORDER_CONFIRMED').length;
  const gscRows = metrics.filter((m) => m.source === 'GOOGLE_SEARCH_CONSOLE');

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Performance Analytics &amp; Lead Conversion</h1>
          <p>Connect SEO visibility with actual WhatsApp inquiries, printing quotations, and confirmed orders.</p>
        </div>
      </div>

      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">Total Inquiries Logged</div>
          <div className="kpi-value">{leads.length}</div>
          <div className="kpi-meta">Source: Lead Tracker</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Confirmed Orders</div>
          <div className="kpi-value">{confirmed}</div>
          <div className="kpi-meta">Conversion: {leads.length ? `${Math.round((confirmed / leads.length) * 100)}%` : '0%'}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">GSC Click Rows Synced</div>
          <div className="kpi-value">{gscRows.length}</div>
          <div className="kpi-meta">Source: Google Search Console</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">GBP Performance Metrics</div>
          <div className="kpi-value empty">Not connected</div>
          <div className="kpi-meta">Awaiting approved GBP API</div>
        </div>
      </div>

      <form className="card" onSubmit={addLead}>
        <div className="card-title">Log Inquiry / Printing Lead</div>
        <div className="grid-4" style={{ marginTop: 12 }}>
          <input className="input" required placeholder="Customer name" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} />
          <input className="input" placeholder="Phone / WhatsApp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input className="input" placeholder="Service (e.g., Panaflex / Standee)" value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })} />
          <div style={{ display: 'flex', gap: 8 }}>
            <select className="select" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="GOOGLE_MAPS">Google Maps</option>
              <option value="WEBSITE">Website</option>
              <option value="CALL">Call</option>
              <option value="REFERRAL">Referral</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Log</button>
          </div>
        </div>
      </form>

      <div className="card">
        <div className="card-title">Leads &amp; Orders ({leads.length})</div>
        {leads.length === 0 ? (
          <div className="empty-state">No inquiries logged yet. Add WhatsApp or Google Maps leads above.</div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 10 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Source</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.customerName}</strong><div style={{ fontSize: 12, color: 'var(--muted)' }}>{l.phone || ''}</div></td>
                    <td>{l.service || '-'}</td>
                    <td><span className="badge badge-blue">{l.source}</span></td>
                    <td>
                      <select className="select" style={{ width: 170 }} value={l.status} onChange={(e) => updateLeadStatus(l.id, e.target.value)}>
                        <option value="NEW">New</option>
                        <option value="QUALIFIED">Qualified</option>
                        <option value="QUOTED">Quoted</option>
                        <option value="ORDER_CONFIRMED">Order Confirmed</option>
                        <option value="LOST">Lost</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
