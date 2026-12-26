'use client';

import React, { useEffect, useState } from 'react';
import {
  MessageCircle,
  Upload,
  UserPlus,
  Copy,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Search,
  Save,
} from 'lucide-react';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  buildWaMeUrl,
  renderWhatsAppMessage,
} from '@/lib/whatsapp';

interface WhatsAppContact {
  id: string;
  name: string;
  phone: string;
  service: string | null;
  status: 'PENDING' | 'SENT' | 'FOLLOW_UP' | 'REVIEWED' | 'OPT_OUT';
  notes: string | null;
  sentCount: number;
  lastSentAt: string | null;
  createdAt: string;
}

interface Stats {
  total: number;
  pending: number;
  sent: number;
  followUp: number;
  reviewed: number;
  optOut: number;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'amber',
  SENT: 'blue',
  FOLLOW_UP: 'purple',
  REVIEWED: 'green',
  OPT_OUT: 'red',
};

export default function WhatsAppQueuePage() {
  const [contacts, setContacts] = useState<WhatsAppContact[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    pending: 0,
    sent: 0,
    followUp: 0,
    reviewed: 0,
    optOut: 0,
  });
  const [reviewLink, setReviewLink] = useState('');
  const [messageTemplate, setMessageTemplate] = useState(DEFAULT_WHATSAPP_TEMPLATES.romanUrdu);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Single add form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState('');

  // Bulk import
  const [bulkText, setBulkText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'green' | 'amber' | 'red'; text: string } | null>(null);

  async function load(nextStatus = statusFilter, nextSearch = search) {
    const qs = new URLSearchParams();
    if (nextStatus && nextStatus !== 'ALL') qs.set('status', nextStatus);
    if (nextSearch.trim()) qs.set('q', nextSearch.trim());
    const res = await fetch(`/api/whatsapp?${qs.toString()}`);
    const json = await res.json();
    if (res.ok) {
      setContacts(json.contacts || []);
      setStats(json.stats || stats);
      if (json.settings) {
        setReviewLink((prev) => prev || json.settings.reviewLink || '');
        setMessageTemplate((prev) =>
          prev === DEFAULT_WHATSAPP_TEMPLATES.romanUrdu && json.settings.messageTemplate
            ? json.settings.messageTemplate
            : prev || json.settings.messageTemplate
        );
      }
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveTemplate() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/whatsapp/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewLink, messageTemplate }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save template');
      setMsg({ type: 'green', text: 'Review link & WhatsApp message template saved!' });
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(false);
    }
  }

  async function addSingle(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'SINGLE', name, phone, service }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add contact');
      setName('');
      setPhone('');
      setService('');
      setMsg({ type: 'green', text: `Added ${json.contact.name} (${json.contact.phone}).` });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Add failed' });
    } finally {
      setBusy(false);
    }
  }

  async function importBulk(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkText.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'BULK', bulkText }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Import failed');
      setBulkText('');
      setMsg({
        type: 'green',
        text: `Imported ${json.added} contact(s). Skipped duplicates: ${json.skipped}. Invalid: ${json.invalid}.`,
      });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Import failed' });
    } finally {
      setBusy(false);
    }
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBulkText(reader.result);
        setMsg({ type: 'amber', text: `Loaded "${file.name}" — click "Import Contacts" to save.` });
      }
    };
    reader.readAsText(file);
  }

  async function sendViaWhatsApp(contact: WhatsAppContact) {
    const text = renderWhatsAppMessage(messageTemplate, {
      name: contact.name,
      service: contact.service,
      reviewLink,
    });
    const url = buildWaMeUrl(contact.phone, text);
    window.open(url, '_blank', 'noopener,noreferrer');

    const res = await fetch(`/api/whatsapp/${contact.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'MARK_SENT' }),
    });
    if (res.ok) {
      setMsg({
        type: 'green',
        text: `Opened WhatsApp for ${contact.name} and marked as SENT. Press Send inside WhatsApp!`,
      });
      await load();
    }
  }

  async function copyMessage(contact: WhatsAppContact) {
    const text = renderWhatsAppMessage(messageTemplate, {
      name: contact.name,
      service: contact.service,
      reviewLink,
    });
    await navigator.clipboard.writeText(text);
    setMsg({ type: 'green', text: `Copied personalized message for ${contact.name}.` });
  }

  async function updateStatus(id: string, status: string) {
    await fetch(`/api/whatsapp/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  async function deleteContact(id: string) {
    await fetch(`/api/whatsapp/${id}`, { method: 'DELETE' });
    await load();
  }

  async function clearList() {
    const scopeLabel = statusFilter === 'ALL' ? 'ALL contacts' : `all "${statusFilter}" contacts`;
    if (contacts.length === 0) return;
    const ok = window.confirm(`Are you sure you want to delete ${scopeLabel} (${contacts.length}) from the queue?`);
    if (!ok) return;
    setBusy(true);
    setMsg(null);
    try {
      const qs = statusFilter !== 'ALL' ? `?status=${encodeURIComponent(statusFilter)}` : '?status=ALL';
      const res = await fetch(`/api/whatsapp${qs}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to clear list');
      setMsg({ type: 'green', text: `Cleared ${json.deleted} contact(s) from the queue.` });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Failed to clear list' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>WhatsApp Review Queue</h1>
          <p style={{ color: 'var(--muted)', marginTop: 6, fontSize: 14 }}>
            100% Free &amp; Safe 1-click Google Review outreach using official <code>wa.me</code> links — zero bot risk, zero ban risk.
          </p>
        </div>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 999,
            background: '#dcfce7',
            color: '#166534',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <ShieldCheck size={15} /> Official wa.me • Manual Send • Zero Ban Risk
        </span>
      </div>

      {msg && (
        <div
          className="card"
          style={{
            padding: '12px 16px',
            borderLeft: `4px solid ${
              msg.type === 'green' ? '#16a34a' : msg.type === 'amber' ? '#d97706' : '#dc2626'
            }`,
            background:
              msg.type === 'green' ? '#f0fdf4' : msg.type === 'amber' ? '#fffbeb' : '#fef2f2',
            fontSize: 13,
          }}
        >
          {msg.text}
        </div>
      )}

      {/* KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
        {[
          { label: 'Total Contacts', value: stats.total, color: '#111827' },
          { label: 'Pending', value: stats.pending, color: '#d97706' },
          { label: 'Sent', value: stats.sent, color: '#2563eb' },
          { label: 'Follow-up', value: stats.followUp, color: '#7c3aed' },
          { label: 'Reviewed', value: stats.reviewed, color: '#16a34a' },
        ].map((kpi) => (
          <div key={kpi.label} className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{kpi.label}</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: kpi.color, marginTop: 4 }}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Template & Review Link */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Review Link &amp; Message Template</h2>
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: '4px 0 0' }}>
              Placeholders: <code>{'{name}'}</code>, <code>{'{service}'}</code>, <code>{'{review_link}'}</code>
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: 12, padding: '6px 10px' }}
              onClick={() => setMessageTemplate(DEFAULT_WHATSAPP_TEMPLATES.romanUrdu)}
            >
              Roman Urdu
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: 12, padding: '6px 10px' }}
              onClick={() => setMessageTemplate(DEFAULT_WHATSAPP_TEMPLATES.english)}
            >
              English
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: 12, padding: '6px 10px' }}
              onClick={() => setMessageTemplate(DEFAULT_WHATSAPP_TEMPLATES.followUp)}
            >
              Follow-up
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Google Review Link (from GBP &ldquo;Ask for reviews&rdquo;)
            </label>
            <input
              type="url"
              value={reviewLink}
              onChange={(e) => setReviewLink(e.target.value)}
              placeholder="https://g.page/r/..."
              style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              WhatsApp Message
            </label>
            <textarea
              rows={6}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13, fontFamily: 'inherit' }}
            />
          </div>
          <div>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={saveTemplate} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Save size={15} /> Save Template &amp; Link
            </button>
          </div>
        </div>
      </div>

      {/* Add / Bulk Import */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <form onSubmit={addSingle} className="card" style={{ padding: 20, display: 'grid', gap: 10 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <UserPlus size={16} /> Add Single Customer
          </h2>
          <input
            type="text"
            required
            placeholder="Customer Name (e.g. Ali Raza)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
          />
          <input
            type="text"
            required
            placeholder="WhatsApp Number (e.g. 0300-1234567)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
          />
          <input
            type="text"
            placeholder="Service (optional, e.g. LED board, banners)"
            value={service}
            onChange={(e) => setService(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Add to Queue
          </button>
        </form>

        <form onSubmit={importBulk} className="card" style={{ padding: 20, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Upload size={16} /> Bulk Import (CSV / List)
            </h2>
            <label style={{ fontSize: 12, color: '#dc2626', fontWeight: 600, cursor: 'pointer' }}>
              Upload CSV
              <input type="file" accept=".csv,.txt" onChange={handleCsvFile} style={{ display: 'none' }} />
            </label>
          </div>
          <textarea
            rows={4}
            placeholder={'Ali Khan, 0300-1234567, Banner Printing\nUsman Tariq, 0321-7654321, LED Lightbox\nSara Ahmed, 0332-1112223, T-Shirts'}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 12, fontFamily: 'inherit' }}
          />
          <button type="submit" className="btn btn-primary" disabled={busy || !bulkText.trim()}>
            Import Contacts
          </button>
        </form>
      </div>

      {/* Contacts Queue */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
            Customer Queue ({contacts.length})
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 9, top: 10, color: '#9ca3af' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearch(val);
                  load(statusFilter, val);
                }}
                placeholder="Search name / phone..."
                style={{ padding: '7px 10px 7px 28px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 12 }}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                const val = e.target.value;
                setStatusFilter(val);
                load(val, search);
              }}
              style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 12 }}
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="SENT">Sent</option>
              <option value="FOLLOW_UP">Follow-up</option>
              <option value="REVIEWED">Reviewed</option>
              <option value="OPT_OUT">Opt Out</option>
            </select>
            {contacts.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={clearList}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '7px 12px',
                  borderRadius: 8,
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={13} /> Clear List
              </button>
            )}
          </div>
        </div>

        {contacts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--muted)', fontSize: 13 }}>
            No contacts yet. Add a customer above or paste your CSV list to start collecting Google reviews safely!
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: 'var(--muted)', fontSize: 12 }}>
                  <th style={{ padding: '8px 6px' }}>Customer</th>
                  <th style={{ padding: '8px 6px' }}>WhatsApp</th>
                  <th style={{ padding: '8px 6px' }}>Service</th>
                  <th style={{ padding: '8px 6px' }}>Status</th>
                  <th style={{ padding: '8px 6px' }}>Sent</th>
                  <th style={{ padding: '8px 6px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => {
                  const badgeColor = STATUS_BADGE[c.status] || 'gray';
                  return (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '10px 6px', fontWeight: 600 }}>{c.name}</td>
                      <td style={{ padding: '10px 6px', fontFamily: 'monospace', fontSize: 12 }}>+{c.phone}</td>
                      <td style={{ padding: '10px 6px', color: 'var(--muted)' }}>{c.service || '—'}</td>
                      <td style={{ padding: '10px 6px' }}>
                        <select
                          value={c.status}
                          onChange={(e) => updateStatus(c.id, e.target.value)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: 6,
                            border: '1px solid #d1d5db',
                            fontSize: 11,
                            fontWeight: 600,
                            background:
                              badgeColor === 'green'
                                ? '#dcfce7'
                                : badgeColor === 'blue'
                                  ? '#dbeafe'
                                  : badgeColor === 'purple'
                                    ? '#f3e8ff'
                                    : badgeColor === 'red'
                                      ? '#fee2e2'
                                      : '#fef3c7',
                          }}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="SENT">SENT</option>
                          <option value="FOLLOW_UP">FOLLOW_UP</option>
                          <option value="REVIEWED">REVIEWED</option>
                          <option value="OPT_OUT">OPT_OUT</option>
                        </select>
                      </td>
                      <td style={{ padding: '10px 6px', fontSize: 12, color: 'var(--muted)' }}>
                        {c.sentCount > 0 ? `${c.sentCount}×` : '—'}
                      </td>
                      <td style={{ padding: '10px 6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                          {c.status !== 'OPT_OUT' && (
                            <button
                              type="button"
                              onClick={() => sendViaWhatsApp(c)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 10px',
                                borderRadius: 6,
                                border: 'none',
                                background: '#16a34a',
                                color: '#fff',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <MessageCircle size={13} /> Send
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => copyMessage(c)}
                            title="Copy personalized message"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '6px 8px',
                              borderRadius: 6,
                              border: '1px solid #d1d5db',
                              background: '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <Copy size={13} />
                          </button>
                          {c.status !== 'REVIEWED' && (
                            <button
                              type="button"
                              onClick={() => updateStatus(c.id, 'REVIEWED')}
                              title="Mark Reviewed"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                padding: '6px 8px',
                                borderRadius: 6,
                                border: '1px solid #bbf7d0',
                                background: '#f0fdf4',
                                color: '#166534',
                                cursor: 'pointer',
                              }}
                            >
                              <CheckCircle2 size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteContact(c.id)}
                            title="Delete"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '6px 8px',
                              borderRadius: 6,
                              border: '1px solid #fecaca',
                              background: '#fef2f2',
                              color: '#dc2626',
                              cursor: 'pointer',
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
