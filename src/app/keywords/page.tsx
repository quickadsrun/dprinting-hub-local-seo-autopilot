'use client';

import React, { useEffect, useState } from 'react';
import { Trash2, Plus, AlertCircle } from 'lucide-react';

interface KeywordItem {
  id: string;
  term: string;
  intent: string | null;
  locationRelevance: string | null;
  commercialIntent: string | null;
  targetServicePage: string | null;
  searchVolume: number | null;
  difficulty: number | null;
  dataSource: string;
  group: { name: string } | null;
}

export default function KeywordsPage() {
  const [keywords, setKeywords] = useState<KeywordItem[]>([]);
  const [term, setTerm] = useState('');
  const [groupName, setGroupName] = useState('General Printing');
  const [intent, setIntent] = useState('COMMERCIAL');
  const [targetServicePage, setTargetServicePage] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch('/api/keywords');
    const json = await res.json();
    setKeywords(json.keywords || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function addKeyword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/keywords', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ term, groupName, intent, targetServicePage: targetServicePage || null }),
    });
    const json = await res.json();
    if (!res.ok) return setMsg(json.error || 'Could not add keyword');
    setTerm('');
    setTargetServicePage('');
    await load();
  }

  async function remove(id: string) {
    await fetch(`/api/keywords?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Local Keyword Research Engine</h1>
          <p>
            Initial Rawalpindi printing keyword clusters mapped to service pages. Search volume and
            difficulty show &ldquo;Not available&rdquo; until a reliable keyword data provider is connected.
          </p>
        </div>
      </div>

      <div className="notice notice-blue">
        <AlertCircle size={16} />
        <span>Zero invented search volumes. Connect an authorized keyword provider or Google Search Console to enrich real metrics.</span>
      </div>

      {msg && <div className="notice notice-red">{msg}</div>}

      <form className="card" onSubmit={addKeyword}>
        <div className="card-title">Add Tracked Keyword</div>
        <div className="grid-4" style={{ marginTop: 12 }}>
          <input className="input" required placeholder="e.g., Vinyl sticker printing Rawalpindi" value={term} onChange={(e) => setTerm(e.target.value)} />
          <select className="select" value={groupName} onChange={(e) => setGroupName(e.target.value)}>
            <option>General Printing</option>
            <option>Banner Printing</option>
            <option>Display Printing</option>
            <option>Business Printing</option>
            <option>Advertising Products</option>
            <option>Packaging &amp; Labels</option>
          </select>
          <select className="select" value={intent} onChange={(e) => setIntent(e.target.value)}>
            <option value="COMMERCIAL">Commercial</option>
            <option value="TRANSACTIONAL">Transactional</option>
            <option value="LOCAL">Local</option>
            <option value="INFORMATIONAL">Informational</option>
          </select>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" placeholder="/service-page" value={targetServicePage} onChange={(e) => setTargetServicePage(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Add</button>
          </div>
        </div>
      </form>

      <div className="card">
        <div className="card-title">Tracked Keywords ({keywords.length})</div>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Keyword</th>
                <th>Group</th>
                <th>Intent</th>
                <th>Volume</th>
                <th>Difficulty</th>
                <th>Target Service Page</th>
                <th>Source</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {keywords.map((k) => (
                <tr key={k.id}>
                  <td><strong>{k.term}</strong></td>
                  <td><span className="badge badge-slate">{k.group?.name || 'General'}</span></td>
                  <td><span className="badge badge-blue">{k.intent || '-'}</span></td>
                  <td>{k.searchVolume ?? <span style={{ color: 'var(--slate)' }}>Not available</span>}</td>
                  <td>{k.difficulty ?? <span style={{ color: 'var(--slate)' }}>Not available</span>}</td>
                  <td style={{ fontSize: 12 }}>{k.targetServicePage || '-'}</td>
                  <td><span className="badge badge-amber">{k.dataSource}</span></td>
                  <td>
                    <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => remove(k.id)}>
                      <Trash2 size={12} />
                    </button>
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
