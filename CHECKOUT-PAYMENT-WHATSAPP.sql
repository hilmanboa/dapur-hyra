-- HYRASTORE CHECKOUT PAYMENT CONFIGURATION
-- Jalankan di Supabase SQL Editor setelah migrasi utama.
-- Menyimpan pilihan metode pembayaran di store_settings.setting_value.
-- QRIS disimpan di bucket hyrastore-images pada folder payment-qr/.

ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS payment_method text;

INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES (
  'hyrastore-images','hyrastore-images',true,5242880,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public=true,
  file_size_limit=5242880,
  allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "HYRA admin upload payment QR" ON storage.objects;
DROP POLICY IF EXISTS "HYRA admin update payment QR" ON storage.objects;
DROP POLICY IF EXISTS "HYRA admin delete payment QR" ON storage.objects;

CREATE POLICY "HYRA admin upload payment QR"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id='hyrastore-images'
  AND (storage.foldername(name))[1]='payment-qr'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=auth.uid() AND p.role='admin'
  )
);

CREATE POLICY "HYRA admin update payment QR"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id='hyrastore-images'
  AND (storage.foldername(name))[1]='payment-qr'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=auth.uid() AND p.role='admin'
  )
)
WITH CHECK (
  bucket_id='hyrastore-images'
  AND (storage.foldername(name))[1]='payment-qr'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=auth.uid() AND p.role='admin'
  )
);

CREATE POLICY "HYRA admin delete payment QR"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id='hyrastore-images'
  AND (storage.foldername(name))[1]='payment-qr'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=auth.uid() AND p.role='admin'
  )
);

-- Nomor WhatsApp awal toko (bisa diubah dari Admin > Pengaturan).
INSERT INTO public.store_settings (setting_key,setting_value,is_public)
VALUES ('store_whatsapp','{"phone":"6285161231423"}'::jsonb,true)
ON CONFLICT (setting_key) DO NOTHING;

-- Contoh konfigurasi awal. QRIS wajib diunggah ulang melalui Admin agar URL valid.
INSERT INTO public.store_settings (setting_key,setting_value,is_public)
VALUES (
 'payment_methods',
 '[
  {"id":"pay-qris","name":"QRIS","type":"qris","description":"Scan QRIS untuk membayar pesanan.","active":true,"qr_image":""},
  {"id":"pay-bank","name":"Transfer Bank","type":"bank","description":"Transfer ke rekening toko.","active":true,"account_number":"","account_name":""},
  {"id":"pay-cod","name":"Bayar di tempat","type":"cod","description":"Bayar saat pesanan diterima.","active":true}
 ]'::jsonb,
 true
)
ON CONFLICT (setting_key) DO NOTHING;
