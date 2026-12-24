'use client';

import React, { useEffect, useState } from 'react';
import { MapPin, Play, AlertCircle, Plus } from 'lucide-react';

interface GridPoint {
  id: string;
  rowIndex: number;
  colIndex: number;
  latitude: number;
  longitude: number;
  label: string | null;
  results: Array<{
    position: number | null;
    previousPosition: number | null;
    positionChange: number | null;
    source: string;
    measuredAt: string;
  }>;
}

interface RankProject {
  id: string;
  keywordText: string;
  radiusKm: number;
  gridSize: number;
  schedule: string;
  provider: string;
  gridPoints: GridPoint[];
}

function cellColor(pos: number | null | undefined) {
  if (pos === null || pos === undefined) return 'grey';
  if (pos <= 3) return 'green';
  if (pos <= 10) return 'yellow';
  return 'red';
}

export default function RankTrackerPage() {
  const [projects, setProjects] = useState<RankProject[]>([]);
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [keywordText, setKeywordText] = useState('');
  const [gridSize, setGridSize] = useState<3 | 5 | 7>(3);
  const [radiusKm, setRadiusKm] = useState(5);
  const [schedule, setSchedule] = useState('WEEKLY');
  const [msg, setMsg] = useState<{ type: 'amber' | 'green' | 'red'; text: string } | null>(null);

  async function load() {
    const res = await fetch('/api/rank-tracker');
    const json = await res.json();
    setProjects(json.projects || []);
    setProviderConfigured(Boolean(json.providerConfigured));
  }

  useEffect(() => {
    load();
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/rank-tracker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywordText,
        centerLat: 33.5651,
        centerLng: 73.0169,
        radiusKm: Number(radiusKm),
        gridSize,
        schedule,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setMsg({ type: 'red', text: json.error || 'Failed to create project' });
    setKeywordText('');
    setMsg({ type: 'green', text: `${gridSize}×${gridSize} geo-grid project created around Rawalpindi.` });
    await load();
  }

  async function runGrid(id: string) {
    setMsg(null);
    const res = await fetch(`/api/rank-tracker/${id}/run`, { method: 'POST' });
    const json = await res.json();
    setMsg({ type: res.ok ? 'green' : 'amber', text: json.error || 'Grid run finished.' });
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Google Maps Local Rank Tracker (Geo-Grid)</h1>
          <p>
            Configure 3×3, 5×5, or 7×7 coordinate grids across Rawalpindi. Heatmap colors: Green
            (1–3), Yellow (4–10), Red (11+), Grey (Not found / awaiting licensed provider).
          </p>
        </div>
      </div>

      {!providerConfigured && (
        <div className="notice notice-amber">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Licensed Provider Not Configured:</strong> We do <strong>not</strong> scrape
            Google Maps or display fake rank numbers. Add <code>RANK_TRACKER_PROVIDER</code> and{' '}
            <code>RANK_TRACKER_API_KEY</code> in <code>.env</code> (e.g., DataForSEO or Local Falcon
            API) to populate live coordinate positions.
          </div>
        </div>
      )}

      {msg && <div className={`notice notice-${msg.type}`}>{msg.text}</div>}

      <form className="card" onSubmit={createProject}>
        <div className="card-title">Create Geo-Grid Tracking Project</div>
        <div className="grid-4" style={{ marginTop: 12 }}>
          <input className="input" required placeholder="Keyword (e.g., Standee Printing Rawalpindi)" value={keywordText} onChange={(e) => setKeywordText(e.target.value)} />
          <select className="select" value={gridSize} onChange={(e) => setGridSize(Number(e.target.value) as 3 | 5 | 7)}>
            <option value={3}>3 × 3 Grid (9 points)</option>
            <option value={5}>5 × 5 Grid (25 points)</option>
            <option value={7}>7 × 7 Grid (49 points)</option>
          </select>
          <input className="input" type="number" step="0.5" min="0.5" max="50" value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} placeholder="Radius (km)" />
          <div style={{ display: 'flex', gap: 8 }}>
            <select className="select" value={schedule} onChange={(e) => setSchedule(e.target.value)}>
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="MANUAL">Manual</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Add</button>
          </div>
        </div>
      </form>

      {projects.map((p) => (
        <div key={p.id} className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h3 style={{ fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={16} style={{ color: 'var(--red)' }} /> {p.keywordText}
              </h3>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {p.gridSize}×{p.gridSize} grid · Radius: {p.radiusKm} km · Schedule: {p.schedule} · Source: {p.provider}
              </div>
            </div>
            <button type="button" className="btn btn-dark btn-sm" onClick={() => runGrid(p.id)}>
              <Play size={13} /> Run Grid Check
            </button>
          </div>

          <div
            className="geo-grid"
            style={{ gridTemplateColumns: `repeat(${p.gridSize}, minmax(0, 1fr))` }}
          >
            {p.gridPoints.map((gp) => {
              const latest = gp.results[0];
              const cls = cellColor(latest?.position);
              return (
                <div key={gp.id} className={`geo-cell ${cls}`}>
                  <strong>{latest?.position ?? '—'}</strong>
                  <span>{gp.label || `${gp.rowIndex},${gp.colIndex}`}</span>
                  <span style={{ opacity: 0.75 }}>{gp.latitude.toFixed(3)}, {gp.longitude.toFixed(3)}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
