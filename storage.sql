-- SHOII STORE: STORAGE BUCKETS & SECURE POLICIES

-- 1. Create buckets
INSERT INTO storage.buckets
(id, name, public, file_size_limit, allowed_mime_types)
VALUES
(
  'account-images',
  'account-images',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
),
(
  'feedback-images',
  'feedback-images',
  true,
  15728640,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
),
(
  'site-assets',
  'site-assets',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id)
DO UPDATE SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;


-- 2. Remove old SHOII storage policies
DROP POLICY IF EXISTS "Public read account images" ON storage.objects;
DROP POLICY IF EXISTS "Public read feedback images" ON storage.objects;
DROP POLICY IF EXISTS "Public read site assets" ON storage.objects;

DROP POLICY IF EXISTS "Admins upload store images" ON storage.objects;
DROP POLICY IF EXISTS "Admins update store images" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete store images" ON storage.objects;


-- 3. Public read access
CREATE POLICY "Public read account images"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'account-images');


CREATE POLICY "Public read feedback images"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'feedback-images');


CREATE POLICY "Public read site assets"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'site-assets');


-- 4. Admin-only upload
CREATE POLICY "Admins upload store images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id IN (
    'account-images',
    'feedback-images',
    'site-assets'
  )
  AND public.is_admin()
);


-- 5. Admin-only update
CREATE POLICY "Admins update store images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id IN (
    'account-images',
    'feedback-images',
    'site-assets'
  )
  AND public.is_admin()
)
WITH CHECK (
  bucket_id IN (
    'account-images',
    'feedback-images',
    'site-assets'
  )
  AND public.is_admin()
);


-- 6. Admin-only delete
CREATE POLICY "Admins delete store images"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id IN (
    'account-images',
    'feedback-images',
    'site-assets'
  )
  AND public.is_admin()
);
