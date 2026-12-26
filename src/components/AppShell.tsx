'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Store,
  Search,
  MapPin,
  Users,
  MessageSquareQuote,
  MessageCircle,
  CalendarPlus,
  ImagePlus,
  Globe,
  BookMarked,
  Sparkles,
  BarChart3,
  FileText,
  Settings,
  Menu,
  X,
  ExternalLink,
  Upload,
} from 'lucide-react';

const NAV_GROUPS = [
  {
    label: 'Command Center',
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard },
      { href: '/media', label: 'Photo & Media Manager', icon: ImagePlus },
      { href: '/posts', label: 'Google Posts Manager', icon: CalendarPlus },
      { href: '/recommendations', label: 'AI Recommendations', icon: Sparkles },
    ],
  },
  {
    label: 'Google Business Profile',
    items: [
      { href: '/profile', label: 'Business Profile & Audit', icon: Store },
      { href: '/reviews', label: 'Review Management', icon: MessageSquareQuote },
      { href: '/whatsapp-queue', label: 'WhatsApp Review Queue', icon: MessageCircle },
    ],
  },
  {
    label: 'Local SEO & Growth',
    items: [
      { href: '/keywords', label: 'Local Keyword Research', icon: Search },
      { href: '/rank-tracker', label: 'Maps Rank Tracker', icon: MapPin },
      { href: '/competitors', label: 'Competitor Analysis', icon: Users },
      { href: '/seo-audit', label: 'Website SEO Audit', icon: Globe },
      { href: '/citations', label: 'Local Citation Manager', icon: BookMarked },
    ],
  },
  {
    label: 'Insights & System',
    items: [
      { href: '/analytics', label: 'Performance Analytics', icon: BarChart3 },
      { href: '/reports', label: 'Reports', icon: FileText },
      { href: '/settings', label: 'Settings & Integrations', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const currentTitle =
    NAV_GROUPS.flatMap((g) => g.items).find((item) =>
      item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
    )?.label || 'Local SEO Autopilot';

  return (
    <div className="app-shell">
      <div className={`sidebar-overlay ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-dot">D.</div>
          <div>
            <strong>D.Printing Hub</strong>
            <span>Local SEO Autopilot v1.0</span>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ marginLeft: 'auto', color: '#fff', borderColor: '#333' }}
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <React.Fragment key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nav-link ${active ? 'active' : ''}`}
                    onClick={() => setOpen(false)}
                  >
                    <Icon />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </React.Fragment>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div>Rawalpindi, Pakistan</div>
          <div style={{ marginTop: 4 }}>
            <a href="https://maps.app.goo.gl/7mt1vd97MPDdNYPV7" target="_blank" rel="noreferrer">
              Open Maps Profile ↗
            </a>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <span className="topbar-title">{currentTitle}</span>
          </div>
          <div className="topbar-right">
            <a
              href="https://dprintinghub.com"
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline btn-sm"
            >
              <ExternalLink size={13} />
              <span>dprintinghub.com</span>
            </a>
            <Link href="/media" className="btn btn-primary btn-sm">
              <Upload size={13} />
              <span>Upload Photo / Video</span>
            </Link>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
