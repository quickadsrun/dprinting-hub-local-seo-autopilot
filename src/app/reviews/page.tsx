'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, AlertCircle, Copy, Send } from 'lucide-react';

interface ReviewItem {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  sentiment: string | null;
  source: string;
  reviewedAt: string;
  responses: Array<{
    id: string;
    language: string;
    draftText: string;
    approvalStatus: string;
    publishMode: string | null;
  }>;
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [authorName, setAuthorName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [draftLang, setDraftLang] = useState<Record<string, 'en' | 'ur'>>({});
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'green' | 'amber' | 'red'; text: string } | null>(null);
  const [customerName, setCustomerName] = useState('');

  async function load() {
    const res = await fetch('/api/reviews');
    const json = await res.json();
    setReviews(json.reviews || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function addReview(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authorName, rating: Number(rating), comment }),
    });
    const json = await res.json();
    if (!res.ok) return setMsg({ type: 'red', text: json.error || 'Failed to save review' });
    setAuthorName('');
    setComment('');
    setRating(5);
    setMsg({ type: 'green', text: 'Real customer review logged for reply drafting.' });
    await load();
  }

  async function generateDraft(id: string) {
    setBusyId(id);
    setMsg(null);
    try {
      const lang = draftLang[id] || 'en';
      const res = await fetch(`/api/reviews/${id}/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Draft failed');
      setDraftEdits((prev) => ({ ...prev, [id]: json.response.draftText }));
      setMsg({ type: 'green', text: `Personalized ${lang === 'ur' ? 'Roman Urdu' : 'English'} reply draft ready for your review!` });
      await load();
    } catch (err) {
      setMsg({ type: 'red', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  }

  async function approveReply(review: ReviewItem) {
    const latestDraft = review.responses[0];
    const replyText = draftEdits[review.id] ?? latestDraft?.draftText ?? '';
    if (!replyText.trim()) return;
    setBusyId(review.id);
    setMsg(null);
    const res = await fetch(`/api/reviews/${review.id}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        responseId: latestDraft?.id,
        replyText,
        language: draftLang[review.id] || 'en',
        publishToGbp: true,
      }),
    });
    const json = await res.json();
    setMsg({
      type: json.mode === 'GBP_API' ? 'green' : 'amber',
      text: json.message || 'Reply approved & published to Google Business Profile!',
    });
    setBusyId(null);
    await load();
  }

  const honestReviewRequest = `Assalam-o-Alaikum${customerName ? ` ${customerName}` : ''}! Thank you for choosing D.Printing Hub for your printing project. If you have a moment, we would truly appreciate your honest feedback on Google Maps — whether great or areas we can improve: https://maps.app.goo.gl/7mt1vd97MPDdNYPV7`;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>AI Review Management (English &amp; Urdu)</h1>
          <p>
            Workflow: New Review → AI Analysis → Draft (English / Urdu) → Your Approval → Publish.
            No fake reviews, no incentivized reviews, no review gating.
          </p>
        </div>
      </div>

      {msg && (
        <div className={`notice notice-${msg.type}`}>
          {msg.type === 'green' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <div>{msg.text}</div>
        </div>
      )}

      <div className="grid-2">
        {/* Honest Review Request Generator */}
        <div className="card">
          <div className="card-title">Honest Review Request Generator</div>
          <p className="card-sub">
            Send politely to completed customers on WhatsApp — zero incentives or gating.
          </p>
          <div className="field">
            <label>Customer Name (optional)</label>
            <input
              className="input"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g., Bilal"
            />
          </div>
          <div style={{ background: 'var(--surface-soft)', border: '1px solid var(--line)', borderRadius: 8, padding: 12, fontSize: 13, marginBottom: 12 }}>
            {honestReviewRequest}
          </div>
          <button
            type="button"
            className="btn btn-dark btn-sm"
            onClick={() => {
              navigator.clipboard.writeText(honestReviewRequest);
              setMsg({ type: 'green', text: 'Review request message copied!' });
            }}
          >
            <Copy size={13} /> Copy Message
          </button>
        </div>

        {/* Manual Review Entry (pre-GBP API sync) */}
        <form className="card" onSubmit={addReview}>
          <div className="card-title">Log a Real Review (pre-GBP Sync)</div>
          <p className="card-sub">
            Until GBP API sync is connected, paste a genuine customer review to draft an AI reply.
          </p>
          <div className="grid-2">
            <div className="field">
              <label>Reviewer Name</label>
              <input className="input" required value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
            </div>
            <div className="field">
              <label>Star Rating</label>
              <select className="select" value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label>Review Comment</label>
            <textarea className="textarea" required value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Paste the genuine review text..." />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Add Review for Reply Draft</button>
        </form>
      </div>

      {/* Reviews List */}
      <div className="stack">
        {reviews.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <strong>No reviews synced yet</strong>
              Connect Google Business Profile API in Settings to pull live reviews, or log a real
              review above to test AI English/Urdu reply drafts.
            </div>
          </div>
        ) : (
          reviews.map((rv) => {
            const latestResp = rv.responses[0];
            const editedText = draftEdits[rv.id] ?? latestResp?.draftText ?? '';
            return (
              <div key={rv.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <div>
                    <strong>{rv.authorName}</strong>{' '}
                    <span style={{ color: '#d97706', fontWeight: 700 }}>{'★'.repeat(rv.rating)}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {rv.sentiment && (
                      <span className={`badge ${rv.sentiment === 'POSITIVE' ? 'badge-green' : rv.sentiment === 'NEGATIVE' ? 'badge-red' : 'badge-amber'}`}>
                        {rv.sentiment}
                      </span>
                    )}
                    <span className="badge badge-slate">{rv.source}</span>
                  </div>
                </div>
                <p style={{ fontSize: 13.5, margin: '0 0 12px', color: 'var(--ink-2)' }}>{rv.comment}</p>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
                  <select
                    className="select"
                    style={{ width: 140 }}
                    value={draftLang[rv.id] || 'en'}
                    onChange={(e) => setDraftLang((p) => ({ ...p, [rv.id]: e.target.value as 'en' | 'ur' }))}
                  >
                    <option value="en">English Draft</option>
                    <option value="ur">Roman Urdu Draft</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-dark btn-sm"
                    onClick={() => generateDraft(rv.id)}
                    disabled={busyId === rv.id}
                  >
                    <Sparkles size={13} /> Generate AI Reply Draft
                  </button>
                  {latestResp && (
                    <span className={`badge ${latestResp.approvalStatus === 'PUBLISHED' ? 'badge-green' : 'badge-amber'}`}>
                      {latestResp.approvalStatus}
                    </span>
                  )}
                </div>

                <textarea
                  className="textarea"
                  value={editedText}
                  onChange={(e) => setDraftEdits((p) => ({ ...p, [rv.id]: e.target.value }))}
                  placeholder="AI reply draft appears here (or write manually)..."
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!editedText.trim() || busyId === rv.id}
                    onClick={() => approveReply(rv)}
                  >
                    <Send size={13} /> Approve &amp; Publish Reply
                  </button>
                  {editedText && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        navigator.clipboard.writeText(editedText);
                        setMsg({ type: 'green', text: 'Reply copied!' });
                      }}
                    >
                      <Copy size={13} /> Copy
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
