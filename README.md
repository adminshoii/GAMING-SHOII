# SHOII STORE — Official Free Fire Account Marketplace

A production-oriented Free Fire account marketplace, device-based sensitivity generator, original-quality customer feedback gallery, and Supabase-backed Admin Dashboard.

## Project Structure

- `index.html` — Single-page customer marketplace website (Sidebar dashboard layout, Hero split showcase, Account Store with LKR pricing & multi-image modal, 7-step Sensitivity Generator, Original-quality Customer Feedback Gallery + Fullscreen Zoomable Lightbox, Help Center Accordion, WhatsApp integration).
- `admin.html` — Separate Owner Admin Dashboard protected by Supabase Authentication and PostgreSQL Row Level Security (RLS).
- `css/theme.css`, `css/store.css`, `css/admin.css` — Modular dark gaming theme (`#030712`, `#071426`, `#168CFF`, `#43D5FF`, `#F5F8FF`).
- `js/config.js` / `js/config.example.js` — Public runtime configuration (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, WhatsApp number).
- `js/data-defaults.js` — Device brand/model catalog, default Help Center FAQs, and original feedback screenshots.
- `js/sensitivity.js` — Rule-based sensitivity generator with admin-managed custom preset override.
- `js/supabase-client.js` — Supabase Auth, REST, and original-quality Storage client with static `store-data.json` fallback.
- `js/store-app.js` — Customer marketplace controller.
- `js/admin-app.js` — Admin dashboard controller.
- `supabase/schema.sql` — PostgreSQL tables, RLS policies, `is_admin()` helper, and default site/help content.
- `supabase/storage.sql` — Storage buckets (`account-images`, `feedback-images`, `site-assets`) and admin-only upload policies.
- `assets/` — Original SHOII STORE logo, promo poster, and original unblurred customer feedback screenshots.

---

## Backend Setup (Supabase — Required for Live Multi-Device Admin)

GitHub Pages is a static frontend host and does not provide authentication or a database by itself. Connect Supabase for live multi-device persistence:

1. **Create a Supabase Project** at [supabase.com](https://supabase.com).
2. **Run Database Schema**:
   - Open **SQL Editor** in Supabase.
   - Paste and run `supabase/schema.sql`.
3. **Run Storage Configuration**:
   - In **SQL Editor**, paste and run `supabase/storage.sql`.
4. **Create Your Owner Admin Account**:
   - Go to **Authentication → Users → Add user** and create your admin email + password.
   - Copy the user's **UUID** (`id`), then run in SQL Editor:
     ```sql
     INSERT INTO public.admin_users (user_id, email, role)
     VALUES ('PASTE-USER-UUID-HERE', 'your-admin-email@example.com', 'owner');
     ```
5. **Configure Frontend**:
   - Copy your **Project URL** and **anon public key** from **Project Settings → API**.
   - Paste them into `js/config.js`:
     ```js
     window.SHOII_CONFIG = {
       SUPABASE_URL: "https://your-project-ref.supabase.co",
       SUPABASE_ANON_KEY: "your-public-anon-key",
       WHATSAPP_NUMBER: "94758600336",
       WHATSAPP_DISPLAY: "075 860 0336",
       STORE_NAME: "SHOII STORE"
     };
     ```
   - **Security Note:** Never put `service_role` keys or passwords in `js/config.js` or commit `.env` secrets to GitHub.

---

## Local Testing

Serve the folder over HTTP (required for ES Modules):

```bash
cd shoii-store
python3 -m http.server 8080
```

Then open `http://localhost:8080` for the customer store and `http://localhost:8080/admin.html` for the Admin Dashboard.

Run automated verification checks from the project root:

```bash
node verify.mjs
```

---

## GitHub Pages Deployment

1. Create a GitHub repository and push the contents of `shoii-store/` to the `main` branch.
2. In GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `/root`)**.
3. Your live site will publish at `https://<username>.github.io/<repo>/`.
4. Because `admin.html` uses Supabase Auth + PostgreSQL RLS, unauthorized visitors cannot access or modify any database records or storage buckets even when `admin.html` is hosted publicly.
