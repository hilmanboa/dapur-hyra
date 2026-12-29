-- HYRASTORE: FIX PERMISSION PRODUK + FOTO PRODUK
-- Jalankan SATU KALI di Supabase SQL Editor. Tidak menghapus data.
-- Mengasumsikan fungsi public.is_admin() sudah tersedia seperti policy kategori/pesanan.

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON TABLE public.products, public.product_images, public.categories TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products, public.product_images TO authenticated;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active products" ON public.products;
CREATE POLICY "Public can view active products"
ON public.products FOR SELECT TO anon, authenticated
USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins can manage products" ON public.products;
CREATE POLICY "Admins can manage products"
ON public.products FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public can view product images" ON public.product_images;
CREATE POLICY "Public can view product images"
ON public.product_images FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND (p.is_active = true OR public.is_admin())));

DROP POLICY IF EXISTS "Admins can manage product images" ON public.product_images;
CREATE POLICY "Admins can manage product images"
ON public.product_images FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Pastikan sequence (jika tabel memakai identity/serial) bisa dipakai role authenticated.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
