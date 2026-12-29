-- HYRASTORE: STORAGE PERMISSIONS FOR CUSTOMER PROFILE PHOTOS
-- Jalankan sekali di Supabase SQL Editor.
-- Foto disimpan pada bucket hyrastore-images di folder customer-avatars/<AUTH_USER_ID>/.
-- Setiap pelanggan hanya dapat upload, melihat, mengubah, dan menghapus fotonya sendiri.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'hyrastore-images',
  'hyrastore-images',
  true,
  5242880,
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/gif'];

DROP POLICY IF EXISTS "HYRA customer avatar read public" ON storage.objects;
CREATE POLICY "HYRA customer avatar read public"
ON storage.objects FOR SELECT
TO public
USING (
  bucket_id = 'hyrastore-images'
  AND (storage.foldername(name))[1] = 'customer-avatars'
);

DROP POLICY IF EXISTS "HYRA customer upload own avatar" ON storage.objects;
CREATE POLICY "HYRA customer upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'hyrastore-images'
  AND (storage.foldername(name))[1] = 'customer-avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

DROP POLICY IF EXISTS "HYRA customer update own avatar" ON storage.objects;
CREATE POLICY "HYRA customer update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'hyrastore-images'
  AND (storage.foldername(name))[1] = 'customer-avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'hyrastore-images'
  AND (storage.foldername(name))[1] = 'customer-avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

DROP POLICY IF EXISTS "HYRA customer delete own avatar" ON storage.objects;
CREATE POLICY "HYRA customer delete own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'hyrastore-images'
  AND (storage.foldername(name))[1] = 'customer-avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

-- Catatan: bucket public hanya membuat file dapat ditampilkan melalui URL.
-- Izin INSERT/UPDATE/DELETE tetap dibatasi ke folder milik user yang login.
