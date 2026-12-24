# D.Printing Hub — Local SEO Autopilot (v1.0)

AI-powered Local SEO & Google Maps Growth Platform built specifically for **D.Printing Hub** (`https://dprintinghub.com`, Rawalpindi, Pakistan).

## Quick Start

```bash
cd local-seo-autopilot
npm install
npx prisma generate
npx prisma db push
node prisma/seed.js
npm run dev
```

Open **http://localhost:3001**.

---

## Connecting Your API Keys (`local-seo-autopilot/.env`)

### 1. Gemini AI (Recommended for Photo + Video SEO Analysis)
Get your API key from Google AI Studio and set:
```env
AI_PROVIDER="gemini"
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-2.5-flash"
```
*(Or set `AI_PROVIDER="openai"` and `OPENAI_API_KEY="..."` for OpenAI image vision.)*

### 2. Google OAuth (Google Business Profile + Search Console)
1. Open Google Cloud Console → Create/select your project.
2. Enable:
   - **My Business Account Management API**
   - **My Business Business Information API**
   - **Google Search Console API**
   - **PageSpeed Insights API** (optional)
3. Configure OAuth Consent Screen & create **OAuth Client ID (Web Application)**.
4. Add Authorized Redirect URI:
   ```
   http://localhost:3001/api/integrations/google/callback
   ```
5. Paste into `.env`:
   ```env
   GOOGLE_CLIENT_ID="your-client-id"
   GOOGLE_CLIENT_SECRET="your-client-secret"
   GOOGLE_REDIRECT_URI="http://localhost:3001/api/integrations/google/callback"
   GOOGLE_SEARCH_CONSOLE_SITE_URL="https://dprintinghub.com/"
   ```
6. Restart the app and click **Connect Google Account** under **Settings & Integrations**.

> **Note:** Google Business Profile API access requires Google's project approval. Until approved, the platform stays 100% usable in **Ready-to-Publish Queue** mode (AI writes SEO heading, caption, alt text, and reply drafts for 1-click copy).

### 3. Switching to PostgreSQL for Production
Change `provider = "sqlite"` to `provider = "postgresql"` in `prisma/schema.prisma`, set `DATABASE_URL` to your PostgreSQL URL, and run `npx prisma db push`.

---

## Policy & Data Integrity
- Never invents Google rankings, search volumes, reviews, or traffic metrics.
- Never scrapes Google Maps.
- Never adds artificial keywords to the official business name.
- Every profile update, post publish, and review reply requires explicit owner approval.
