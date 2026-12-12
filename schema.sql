-- SHOII STORE — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Run this entire script in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Admin Users (Role-based access control)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = auth.uid()
      AND lower(email) = 'adminshoiimain@gmail.com'
  );
$$;

CREATE POLICY "Admins can view own admin record"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 2. Free Fire Accounts Marketplace
CREATE TABLE IF NOT EXISTS public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text NOT NULL DEFAULT ('FF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5))),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_lkr integer CHECK (price_lkr IS NULL OR price_lkr >= 0),
  price_label text DEFAULT '',
  status text NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Sold')),
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read accounts"
  ON public.accounts FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admins can insert accounts"
  ON public.accounts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update accounts"
  ON public.accounts FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete accounts"
  ON public.accounts FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 3. Customer Feedback Screenshots (Original Quality)
CREATE TABLE IF NOT EXISTS public.feedback_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  image_url text NOT NULL,
  storage_path text,
  customer_name text,
  message text,
  rating integer CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
  is_visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.feedback_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read visible feedback"
  ON public.feedback_items FOR SELECT
  TO anon, authenticated
  USING (is_visible = true OR public.is_admin());

CREATE POLICY "Admins can insert feedback"
  ON public.feedback_items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update feedback"
  ON public.feedback_items FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete feedback"
  ON public.feedback_items FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. Sensitivity Generator: Brands, Models & Custom Admin Presets
CREATE TABLE IF NOT EXISTS public.device_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  os_type text NOT NULL CHECK (os_type IN ('android', 'ios')),
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (os_type, name)
);

CREATE TABLE IF NOT EXISTS public.device_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.device_brands(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (brand_id, name)
);

CREATE TABLE IF NOT EXISTS public.sensitivity_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  os_type text NOT NULL CHECK (os_type IN ('android', 'ios')),
  brand_name text NOT NULL,
  model_name text NOT NULL,
  ram_gb text,
  performance_tier text,
  play_style text,
  general integer NOT NULL CHECK (general BETWEEN 0 AND 200),
  red_dot integer NOT NULL CHECK (red_dot BETWEEN 0 AND 200),
  scope_2x integer NOT NULL CHECK (scope_2x BETWEEN 0 AND 200),
  scope_4x integer NOT NULL CHECK (scope_4x BETWEEN 0 AND 200),
  sniper_scope integer NOT NULL CHECK (sniper_scope BETWEEN 0 AND 200),
  free_look integer NOT NULL CHECK (free_look BETWEEN 0 AND 200),
  notes text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.device_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensitivity_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read active brands" ON public.device_brands FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
CREATE POLICY "Admins manage brands" ON public.device_brands FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read active models" ON public.device_models FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
CREATE POLICY "Admins manage models" ON public.device_models FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read active presets" ON public.sensitivity_presets FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
CREATE POLICY "Admins manage presets" ON public.sensitivity_presets FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5. Help Center Items
CREATE TABLE IF NOT EXISTS public.help_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL DEFAULT 'General',
  question text NOT NULL,
  answer text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_visible boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.help_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read visible help items"
  ON public.help_items FOR SELECT
  TO anon, authenticated
  USING (is_visible = true OR public.is_admin());

CREATE POLICY "Admins manage help items"
  ON public.help_items FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Website Content Settings
CREATE TABLE IF NOT EXISTS public.site_content (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read site content"
  ON public.site_content FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admins manage site content"
  ON public.site_content FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. Updated_at trigger helper
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_accounts_updated ON public.accounts;
CREATE TRIGGER trg_accounts_updated BEFORE UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_help_updated ON public.help_items;
CREATE TRIGGER trg_help_updated BEFORE UPDATE ON public.help_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_site_content_updated ON public.site_content;
CREATE TRIGGER trg_site_content_updated BEFORE UPDATE ON public.site_content FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 8. Default Site Content (Editable by Admin — no fabricated sales/inventory claims)
INSERT INTO public.site_content (key, value) VALUES
  ('announcement_text', 'SHOII STORE • Official Sri Lanka Free Fire Account Marketplace • Direct WhatsApp Support: 075 860 0336'),
  ('hero_badge', 'SRI LANKA • OFFICIAL FREE FIRE STORE'),
  ('hero_title', 'PREMIUM FREE FIRE ACCOUNTS & PRO TOOLS'),
  ('hero_description', 'Explore verified Free Fire account listings, generate device-tailored starting sensitivity presets, and connect directly with Admin SHOII on WhatsApp.'),
  ('featured_note', 'All account listings are managed directly by Admin SHOII. Confirm availability and details on WhatsApp before payment.'),
  ('contact_phone', '075 860 0336'),
  ('whatsapp_number', '94758600336')
ON CONFLICT (key) DO NOTHING;

-- 9. Default Help Center Content (Clearly editable by Admin)
INSERT INTO public.help_items (category, question, answer, sort_order) VALUES
  ('Ordering', 'How do I purchase a Free Fire account?', 'Browse the Free Fire Account Store, click "View Details" on any available listing to inspect all screenshots and the LKR price, then click "Order via WhatsApp". Your pre-filled message will open directly with Admin SHOII to confirm availability and next steps.', 1),
  ('Ordering', 'How does WhatsApp ordering work?', 'All orders are handled directly through our official WhatsApp (075 860 0336 / +94 75 860 0336) so you can verify live availability, ask questions about bindings or skins, and receive guided account handover.', 2),
  ('Availability', 'How do I know if an account is still available?', 'Each listing shows an Available or Sold badge. Because accounts can be reserved quickly, always message Admin SHOII on WhatsApp with the Account ID before sending payment.', 3),
  ('Warranty', 'What warranty information applies to accounts?', 'Warranty terms are confirmed directly by Admin SHOII at the time of purchase. Please ask on WhatsApp for the exact coverage period and conditions before completing your order. (Admin: update this section in the Admin Dashboard with your exact policy.)', 4),
  ('Payment', 'What payment instructions should I follow?', 'Only send payments to the official details provided directly by Admin SHOII on 075 860 0336. Never send money to unverified third-party numbers, and always keep your transaction receipt. (Admin: customize accepted payment methods in Admin Dashboard.)', 5),
  ('Support', 'What should I keep private during order support?', 'Never post passwords, OTPs, recovery codes, or personal banking credentials publicly. Only share necessary verification details privately with Admin SHOII during official handover.', 6)
ON CONFLICT DO NOTHING;
