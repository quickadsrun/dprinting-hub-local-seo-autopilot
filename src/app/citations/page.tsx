'use client';

import React, { useEffect, useState } from 'react';
import { Plus, ExternalLink } from 'lucide-react';

interface Citation {
  id: string;
  directoryName: string;
  listingUrl: string | null;
  businessName: string | null;
  phone: string | null;
  website: string | null;
  status: string;
  napConsistent: boolean | null;
}

const STATUSES = ['NOT_STARTED', 'SUBMITTED', 'PENDING_VERIFICATION', 'PUBLISHED', 'NEEDS_CORRECTION'];

export default function CitationsPage() {
  const [citations, setCitations] = useState<Citation[]>([]);
  const [directoryName, setDirectoryName] = useState('');
  const [listingUrl, setListingUrl] = useState('');

  async function load() {
    const res = await fetch('/api/citations');
    const json = await res.json();
    setCitations(json.citations || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function addCitation(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/citations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ directoryName, listingUrl: listingUrl || undefined }),
    });
    setDirectoryName('');
    setListingUrl('');
    await load();
  }

  async function updateStatus(id: string, status: string) {
    await fetch('/api/citations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    await load();
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Local Citation Manager</h1>
          <p>Track legitimate business directories and verify Name, Address &amp; Phone (NAP) consistency.</p>
        </div>
      </div>

      <form className="card" onSubmit={addCitation}>
        <div className="card-title">Add Legitimate Directory</div>
        <div className="grid-3" style={{ marginTop: 10 }}>
          <input className="input" required placeholder="Directory name" value={directoryName} onChange={(e) => setDirectoryName(e.target.value)} />
          <input className="input" placeholder="Listing URL (optional)" value={listingUrl} onChange={(e) => setListingUrl(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Add Directory</button>
        </div>
      </form>

      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Directory</th>
                <th>NAP</th>
                <th>Listing URL</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {citations.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.directoryName}</strong></td>
                  <td>
                    {c.napConsistent === true ? (
                      <span className="badge badge-green">Consistent</span>
                    ) : c.napConsistent === false ? (
                      <span className="badge badge-red">Mismatch</span>
                    ) : (
                      <span className="badge badge-slate">Unchecked</span>
                    )}
                  </td>
                  <td>
                    {c.listingUrl ? (
                      <a href={c.listingUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--red)', fontSize: 12 }}>
                        Open <ExternalLink size={11} style={{ display: 'inline' }} />
                      </a>
                    ) : (
                      <span style={{ color: 'var(--muted)', fontSize: 12 }}>Not added</span>
                    )}
                  </td>
                  <td>
                    <select className="select" style={{ width: 190 }} value={c.status} onChange={(e) => updateStatus(c.id, e.target.value)}>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
