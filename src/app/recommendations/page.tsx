'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, ListTodo } from 'lucide-react';

interface Rec {
  id: string;
  title: string;
  category: string;
  priority: string;
  whyItMatters: string;
  supportingData: string;
  requiredAction: string;
  expectedPurpose: string;
  requiresApproval: boolean;
  sourceModule: string;
  status: string;
}

interface Task {
  id: string;
  title: string;
  priority: string;
  status: string;
}

export default function RecommendationsPage() {
  const [recs, setRecs] = useState<Rec[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch('/api/recommendations');
    const json = await res.json();
    setRecs(json.recommendations || []);
    setTasks(json.tasks || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function refresh() {
    setBusy(true);
    await fetch('/api/recommendations', { method: 'POST' });
    await load();
    setBusy(false);
  }

  async function convertToTask(id: string) {
    await fetch('/api/recommendations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'ACCEPTED', createTask: true }),
    });
    await load();
  }

  async function completeTask(id: string) {
    await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'COMPLETED' }),
    });
    await load();
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>AI SEO Recommendations &amp; Action List</h1>
          <p>
            Every recommendation cites real supporting data from your audits, reviews, media library,
            citations, and integration state — never guaranteeing rankings.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={refresh} disabled={busy}>
          <Sparkles size={14} /> {busy ? 'Analyzing...' : 'Refresh Recommendations'}
        </button>
      </div>

      <div className="grid-2">
        <div className="stack">
          {recs.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <strong>No recommendations generated yet</strong>
                Click &ldquo;Refresh Recommendations&rdquo; to analyze your current workspace data.
              </div>
            </div>
          ) : (
            recs.map((r) => (
              <div key={r.id} className="card">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  <span className={`badge ${r.priority === 'CRITICAL' ? 'badge-red' : r.priority === 'HIGH' ? 'badge-amber' : 'badge-blue'}`}>
                    {r.priority}
                  </span>
                  <span className="badge badge-slate">{r.category}</span>
                  {r.requiresApproval && <span className="badge badge-amber">Approval Required</span>}
                </div>
                <h3 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 6 }}>{r.title}</h3>
                <div style={{ fontSize: 12.5, display: 'grid', gap: 5, color: 'var(--ink-2)', marginBottom: 10 }}>
                  <div><strong>Why it matters:</strong> {r.whyItMatters}</div>
                  <div><strong>Supporting data:</strong> {r.supportingData}</div>
                  <div><strong>Action needed:</strong> {r.requiredAction}</div>
                  <div><strong>Expected purpose:</strong> {r.expectedPurpose}</div>
                </div>
                {r.status === 'OPEN' && (
                  <button type="button" className="btn btn-dark btn-sm" onClick={() => convertToTask(r.id)}>
                    <ListTodo size={13} /> Add to Task List
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card" style={{ alignSelf: 'start' }}>
          <div className="card-title">Active Tasks ({tasks.length})</div>
          {tasks.length === 0 ? (
            <div className="empty-state">Convert recommendations to tasks to track execution.</div>
          ) : (
            <div className="stack" style={{ marginTop: 10 }}>
              {tasks.map((t) => (
                <div key={t.id} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{t.title}</div>
                    <span className={`badge ${t.status === 'COMPLETED' ? 'badge-green' : 'badge-amber'}`}>{t.status}</span>
                  </div>
                  {t.status !== 'COMPLETED' && (
                    <button type="button" className="btn btn-success btn-sm" onClick={() => completeTask(t.id)}>
                      <CheckCircle2 size={13} /> Done
                    </button>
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
