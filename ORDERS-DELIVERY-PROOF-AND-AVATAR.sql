-- HYRASTORE PROFILE AVATAR + ORDER DELIVERY PROOF STORAGE
-- Jalankan sekali di Supabase SQL Editor.
-- Bucket public agar foto profil/bukti kirim dapat dilihat dari URL.
-- Upload foto profil hanya boleh ke folder bernama ID akun sendiri.
-- Upload bukti pengiriman hanya boleh oleh admin.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('hyrastore-images','hyrastore-images',true,5242880,
 ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET
 public=true,file_size_limit=5242880,
 allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp'];

-- Avatar: path = <auth.uid()>/<filename>
DROP POLICY IF EXISTS "HYRA customer avatar read public" ON storage.objects;
DROP POLICY IF EXISTS "HYRA customer upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "HYRA customer update own avatar" ON storage.objects;
DROP POLICY IF EXISTS "HYRA customer delete own avatar" ON storage.objects;
DROP POLICY IF EXISTS "HYRA avatar public read" ON storage.objects;
DROP POLICY IF EXISTS "HYRA avatar insert own folder" ON storage.objects;
DROP POLICY IF EXISTS "HYRA avatar update own folder" ON storage.objects;
DROP POLICY IF EXISTS "HYRA avatar delete own folder" ON storage.objects;

CREATE POLICY "HYRA avatar public read" ON storage.objects
FOR SELECT TO public
USING (bucket_id='hyrastore-images');

CREATE POLICY "HYRA avatar insert own folder" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]=auth.uid()::text
);

CREATE POLICY "HYRA avatar update own folder" ON storage.objects
FOR UPDATE TO authenticated
USING (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]=auth.uid()::text
)
WITH CHECK (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]=auth.uid()::text
);

CREATE POLICY "HYRA avatar delete own folder" ON storage.objects
FOR DELETE TO authenticated
USING (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]=auth.uid()::text
);

-- Delivery proof: admin only. Object path begins with order-proofs/
DROP POLICY IF EXISTS "HYRA admin upload order proofs" ON storage.objects;
DROP POLICY IF EXISTS "HYRA admin update order proofs" ON storage.objects;
CREATE POLICY "HYRA admin upload order proofs" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]='order-proofs'
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin')
);
CREATE POLICY "HYRA admin update order proofs" ON storage.objects
FOR UPDATE TO authenticated
USING (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]='order-proofs'
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin')
)
WITH CHECK (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]='order-proofs'
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin')
);

-- Kolom bukti kirim pada pesanan.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_proof_url text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipped_at timestamptz;


-- Admin dapat menghapus file bukti pengiriman saat foto diganti/dihapus.
DROP POLICY IF EXISTS "HYRA admin delete order proofs" ON storage.objects;
CREATE POLICY "HYRA admin delete order proofs" ON storage.objects
FOR DELETE TO authenticated
USING (
 bucket_id='hyrastore-images'
 AND (storage.foldername(name))[1]='order-proofs'
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin')
);
