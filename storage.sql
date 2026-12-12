-- SHOII STORE — Supabase Storage Buckets & Policies
-- Run this in the Supabase SQL Editor AFTER schema.sql.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('account-images', 'account-images', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('feedback-images', 'feedback-images', true, 15728640, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('site-assets', 'site-assets', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Public read access for published marketplace & feedback images
CREATE POLICY "Public read account images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'account-images');

CREATE POLICY "Public read feedback images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'feedback-images');

CREATE POLICY "Public read site assets"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'site-assets');

-- Admin-only upload, update, and delete across all store buckets
CREATE POLICY "Admins upload store images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('account-images', 'feedback-images', 'site-assets')
    AND public.is_admin()
  );

CREATE POLICY "Admins update store images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('account-images', 'feedback-images', 'site-assets')
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id IN ('account-images', 'feedback-images', 'site-assets')
    AND public.is_admin()
  );

CREATE POLICY "Admins delete store images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('account-images', 'feedback-images', 'site-assets')
    AND public.is_admin()
  );
