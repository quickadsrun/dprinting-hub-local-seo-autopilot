'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, ExternalLink } from 'lucide-react';

interface Competitor {
  id: string;
  name: string;
  website: string | null;
  mapsUrl: string | null;
  primaryCategory: string | null;
  notes: string | null;
  observations: Array<{
    publicReviewCount: number | null;
    publicRating: number | null;
    source: string;
    observedAt: string;
  }>;
}

export default function CompetitorsPage() {
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [form, setForm] = useState({
    name: '',
    website: '',
    mapsUrl: '',
    primaryCategory: '',
    publicReviewCount: '',
    publicRating: '',
    notes: '',
  });

  async function load() {
    const res = await fetch('/api/competitors');
    const json = await res.json();
    setCompetitors(json.competitors || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function addComp(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/competitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        website: form.website || null,
        mapsUrl: form.mapsUrl || null,
        primaryCategory: form.primaryCategory || null,
        notes: form.notes || null,
        publicReviewCount: form.publicReviewCount ? Number(form.publicReviewCount) : null,
        publicRating: form.publicRating ? Number(form.publicRating) : null,
      }),
    });
    setForm({ name: '', website: '', mapsUrl: '', primaryCategory: '', publicReviewCount: '', publicRating: '', notes: '' });
    await load();
  }

  async function remove(id: string) {
    await fetch(`/api/competitors?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Competitor Intelligence (Rawalpindi)</h1>
          <p>
            Manually track genuine local printing competitors using publicly visible data only.
            Never scrapes restricted Google data or accesses private competitor profiles.
          </p>
        </div>
      </div>

      <form className="card" onSubmit={addComp}>
        <div className="card-title">Add Local Competitor</div>
        <div className="grid-3" style={{ marginTop: 12 }}>
          <input className="input" required placeholder="Competitor name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input" placeholder="Website URL" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          <input className="input" placeholder="Public Maps URL" value={form.mapsUrl} onChange={(e) => setForm({ ...form, mapsUrl: e.target.value })} />
          <input className="input" placeholder="Primary category" value={form.primaryCategory} onChange={(e) => setForm({ ...form, primaryCategory: e.target.value })} />
          <input className="input" type="number" min="0" placeholder="Public review count" value={form.publicReviewCount} onChange={(e) => setForm({ ...form, publicReviewCount: e.target.value })} />
          <input className="input" type="number" step="0.1" min="0" max="5" placeholder="Public rating (e.g. 4.6)" value={form.publicRating} onChange={(e) => setForm({ ...form, publicRating: e.target.value })} />
        </div>
        <div className="field" style={{ marginTop: 10 }}>
          <input className="input" placeholder="Observed services / strengths / content notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Add Competitor</button>
      </form>

      <div className="card">
        <div className="card-title">Tracked Competitors ({competitors.length})</div>
        {competitors.length === 0 ? (
          <div className="empty-state">
            <strong>No competitors added yet</strong>
            Add genuine Rawalpindi printing competitors above to compare public ratings, review counts, and service coverage.
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 10 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Rating</th>
                  <th>Reviews</th>
                  <th>Source &amp; Date</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {competitors.map((c) => {
                  const obs = c.observations[0];
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{c.notes || ''}</div>
                        {c.website && (
                          <a href={c.website} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: 'var(--red)' }}>
                            {c.website} <ExternalLink size={10} style={{ display: 'inline' }} />
                          </a>
                        )}
                      </td>
                      <td>{c.primaryCategory || '-'}</td>
                      <td>{obs?.publicRating ?? 'N/A'}</td>
                      <td>{obs?.publicReviewCount ?? 'N/A'}</td>
                      <td style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {obs ? `${obs.source} · ${new Date(obs.observedAt).toLocaleDateString('en-PK')}` : 'Manual entry'}
                      </td>
                      <td>
                        <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => remove(c.id)}>
                          <Trash2 size={12} />
                        </button>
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
