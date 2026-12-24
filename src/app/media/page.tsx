'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Upload,
  Sparkles,
  Copy,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Film,
  Image as ImageIcon,
  Send,
} from 'lucide-react';

interface MediaAsset {
  id: string;
  originalName: string;
  publicUrl: string;
  mimeType: string;
  mediaType: 'IMAGE' | 'VIDEO';
  fileSizeBytes: number;
  isDuplicate: boolean;
  category: string;
  aiAnalyzed: boolean;
  aiProvider: string | null;
  aiHeading: string | null;
  aiDescription: string | null;
  aiAltText: string | null;
  aiCaption: string | null;
  aiSuggestedCta: string | null;
  aiKeywords: string | null;
  aiDetectedService: string | null;
  gbpUploadStatus: string;
  createdAt: string;
}

const CATEGORIES = [
  'ALL',
  'Banners',
  'Standee printing',
  'LED frames',
  'Business cards',
  'Brochures',
  'Packaging',
  'Sign boards',
  'Completed projects',
  'Shop and production photos',
];

export default function MediaManagerPage() {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; provider: string; model: string } | null>(null);
  const [filter, setFilter] = useState('ALL');
  const [hint, setHint] = useState('');
  const [uploadCategory, setUploadCategory] = useState('');
  const [autoCreatePost, setAutoCreatePost] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<{ type: 'green' | 'amber' | 'red'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function load(cat = filter) {
    const res = await fetch(`/api/media?category=${encodeURIComponent(cat)}`);
    const json = await res.json();
    setAssets(json.assets || []);
    setAiStatus(json.aiStatus || null);
  }

  useEffect(() => {
    load(filter);
  }, [filter]);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setMessage(null);
    let uploadedCount = 0;
    let lastNotice = '';
    try {
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('hint', hint);
        if (uploadCategory) fd.append('category', uploadCategory);
        fd.append('autoCreatePost', String(autoCreatePost));

        const res = await fetch('/api/media', { method: 'POST', body: fd });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Upload failed');
        uploadedCount++;
        if (json.duplicateWarning) lastNotice = json.duplicateWarning;
        if (json.aiError) lastNotice = `Uploaded, but AI returned: ${json.aiError}`;
      }
      setHint('');
      setMessage({
        type: lastNotice ? 'amber' : 'green',
        text: lastNotice
          ? `${uploadedCount} file(s) uploaded. Notice: ${lastNotice}`
          : aiStatus?.configured
            ? `${uploadedCount} file(s) uploaded, analyzed by AI Vision, and queued for post approval!`
            : `${uploadedCount} file(s) uploaded${autoCreatePost ? ' & draft post created' : ''}. Add GEMINI_API_KEY in .env to enable automatic AI image/video SEO caption writing.`,
      });
      await load(filter);
    } catch (err) {
      setMessage({ type: 'red', text: err instanceof Error ? err.message : 'Upload failed' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function rerunAi(id: string) {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/media/${id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI analysis failed');
      setMessage({ type: 'green', text: 'AI Vision analysis completed! Heading, caption, and alt text updated.' });
      await load(filter);
    } catch (err) {
      setMessage({ type: 'red', text: err instanceof Error ? err.message : 'AI analysis failed' });
    } finally {
      setBusyId(null);
    }
  }

  async function sendToPostQueue(asset: MediaAsset) {
    setBusyId(asset.id);
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: asset.aiHeading || asset.originalName.replace(/\.[^.]+$/, ''),
          body:
            asset.aiCaption ||
            `Original printing project completed by D.Printing Hub, Rawalpindi. Category: ${asset.category}. Contact 0332-0004002 for custom inquiries.`,
          category: asset.category,
          ctaType: (asset.aiSuggestedCta as 'CALL' | 'LEARN_MORE' | 'ORDER' | 'BOOK') || 'LEARN_MORE',
          altText: asset.aiAltText,
          mediaAssetId: asset.id,
          aiGenerated: asset.aiAnalyzed,
          aiProvider: asset.aiProvider,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create post');
      setMessage({ type: 'green', text: 'Draft Google Post created! Open Google Posts Manager to preview & approve.' });
    } catch (err) {
      setMessage({ type: 'red', text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAsset(id: string) {
    if (!confirm('Delete this media file from the library?')) return;
    await fetch(`/api/media/${id}`, { method: 'DELETE' });
    await load(filter);
  }

  function copyText(text: string) {
    navigator.clipboard.writeText(text);
    setMessage({ type: 'green', text: 'Copied to clipboard!' });
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Photo &amp; Media Manager — AI Auto-SEO Studio</h1>
          <p>
            Upload original D.Printing Hub photos or videos. AI detects the product/service, writes an
            SEO-friendly heading, Google Post caption &amp; alt text, checks duplicates, and prepares a
            draft for your explicit approval before uploading to Google Business Profile.
          </p>
        </div>
        <div className="header-actions">
          <Link href="/posts" className="btn btn-outline">
            Open Posts Approval Queue
          </Link>
        </div>
      </div>

      {!aiStatus?.configured && (
        <div className="notice notice-amber">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>AI Vision Key Pending:</strong> Add <code>GEMINI_API_KEY</code> (recommended —
            supports both Photos &amp; Videos!) or <code>OPENAI_API_KEY</code> inside{' '}
            <code>local-seo-autopilot/.env</code> and restart the server. Uploads still work now and
            can be analyzed with 1 click once your key is added.
          </div>
        </div>
      )}

      {message && (
        <div className={`notice notice-${message.type}`}>
          {message.type === 'green' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <div>{message.text}</div>
        </div>
      )}

      {/* Upload Studio */}
      <div className="card">
        <div className="card-title">Smart Photo / Video Upload</div>
        <p className="card-sub">
          Supported: JPG, PNG, WebP (images) &amp; MP4, MOV, WebM (videos, up to 40MB).
        </p>

        <div className="grid-2" style={{ marginBottom: 14 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Optional Project Context (helps AI stay 100% accurate)</label>
            <input
              className="input"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="e.g., 3x6ft Roll-up standee printed for a clinic in Saddar, Rawalpindi"
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Category Override (leave Auto for AI detection)</label>
            <select
              className="select"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
            >
              <option value="">Auto-detect with AI</option>
              {CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            fontWeight: 600,
            marginBottom: 14,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={autoCreatePost}
            onChange={(e) => setAutoCreatePost(e.target.checked)}
          />
          Automatically create a Google Post draft (Pending Approval) for every uploaded photo/video
        </label>

        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Upload size={28} style={{ color: 'var(--red)', marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            {uploading ? 'Uploading & running AI SEO analysis...' : 'Click or drag & drop printing photos / videos here'}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
            Original files are saved locally with duplicate SHA-256 detection. Never auto-published without approval.
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`btn btn-sm ${filter === c ? 'btn-dark' : 'btn-outline'}`}
            onClick={() => setFilter(c)}
          >
            {c === 'ALL' ? 'All Media' : c}
          </button>
        ))}
      </div>

      {/* Media Library Grid */}
      {assets.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <strong>No original photos or videos uploaded yet</strong>
            Upload your first finished printing project above — Panaflex, Standee, LED frame, Visiting
            Cards, or Packaging!
          </div>
        </div>
      ) : (
        <div className="media-grid">
          {assets.map((asset) => {
            const keywords: string[] = asset.aiKeywords ? JSON.parse(asset.aiKeywords) : [];
            return (
              <div key={asset.id} className="media-card">
                <div className="media-thumb">
                  {asset.mediaType === 'VIDEO' ? (
                    <video src={asset.publicUrl} controls muted preload="metadata" />
                  ) : (
                    <img src={asset.publicUrl} alt={asset.aiAltText || asset.originalName} />
                  )}
                </div>
                <div className="media-body">
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="badge badge-slate">
                      {asset.mediaType === 'VIDEO' ? <Film size={11} /> : <ImageIcon size={11} />}
                      {asset.category}
                    </span>
                    {asset.aiAnalyzed ? (
                      <span className="badge badge-green">
                        <Sparkles size={11} /> AI Ready
                      </span>
                    ) : (
                      <span className="badge badge-amber">Not Analyzed</span>
                    )}
                    {asset.isDuplicate && <span className="badge badge-red">Duplicate</span>}
                    <span className="badge badge-blue">{asset.gbpUploadStatus}</span>
                  </div>

                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {asset.aiHeading || asset.originalName}
                  </div>

                  {asset.aiCaption && (
                    <p style={{ fontSize: 12.5, color: 'var(--ink-2)', margin: 0, lineHeight: 1.5 }}>
                      {asset.aiCaption}
                    </p>
                  )}

                  {asset.aiAltText && (
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', background: 'var(--surface-soft)', padding: '6px 8px', borderRadius: 6 }}>
                      <strong>Alt Text:</strong> {asset.aiAltText}
                    </div>
                  )}

                  {keywords.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {keywords.map((k) => (
                        <span key={k} className="badge badge-slate" style={{ fontSize: 10 }}>
                          {k}
                        </span>
                      ))}
                    </div>
                  )}

                  <div style={{ fontSize: 11, color: '#7c7c84', marginTop: 'auto', paddingTop: 6 }}>
                    {(asset.fileSizeBytes / 1024).toFixed(0)} KB · {new Date(asset.createdAt).toLocaleDateString('en-PK')}
                    {asset.aiProvider ? ` · ${asset.aiProvider}` : ''}
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => rerunAi(asset.id)}
                      disabled={busyId === asset.id}
                    >
                      <Sparkles size={12} /> {asset.aiAnalyzed ? 'Re-Analyze' : 'Analyze with AI'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => sendToPostQueue(asset)}
                      disabled={busyId === asset.id}
                    >
                      <Send size={12} /> Create Post
                    </button>
                    {asset.aiCaption && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => copyText(`${asset.aiHeading || ''}\n\n${asset.aiCaption}`)}
                        title="Copy Heading & Caption"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={() => deleteAsset(asset.id)}
                      title="Delete"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="notice notice-blue">
        <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Note:</strong> Original photos and descriptive captions help real customers trust
          your printing quality. We do not claim EXIF geotagging or filenames directly manipulate
          Google Maps rankings.
        </div>
      </div>
    </div>
  );
}
