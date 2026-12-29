-- HYRASTORE CUSTOMER ACCOUNTS + PERSISTENT CART + ORDER HISTORY
-- Jalankan satu kali di Supabase SQL Editor setelah schema HYRASTORE tersedia.
-- Tidak menghapus tabel atau riwayat pesanan. Akun pelanggan dinonaktifkan (soft delete), bukan menghapus auth.users.

-- Pastikan kolom profil tersedia. Role pelanggan menjadi default untuk pendaftaran baru.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT 'customer';

-- Buat/sinkronkan profil otomatis saat Supabase Auth membuat user.
-- HYRASTORE memakai Email Auth dengan alias internal <nomorHP>@customers.hyrastore.invalid
-- agar pelanggan tetap login memakai nomor HP + password tanpa SMS/OTP.
-- Nomor HP asli disimpan di user metadata dan public.profiles.phone.
CREATE OR REPLACE FUNCTION public.hyra_handle_new_customer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name',''), 'Pelanggan HYRASTORE'),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'phone',''), NEW.phone),
    'customer',
    true
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(NULLIF(EXCLUDED.full_name,''), public.profiles.full_name),
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hyra_auth_user_profile ON auth.users;
CREATE TRIGGER hyra_auth_user_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.hyra_handle_new_customer();

-- Helper untuk membatasi akun yang dinonaktifkan.
CREATE OR REPLACE FUNCTION public.hyra_customer_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_active = true
  );
$$;
REVOKE ALL ON FUNCTION public.hyra_customer_is_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hyra_customer_is_active() TO authenticated;

-- Profil: pelanggan hanya melihat profil sendiri; admin dapat mengelola daftar pelanggan.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "HYRA customers read own profile" ON public.profiles;
CREATE POLICY "HYRA customers read own profile" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "HYRA customers update own profile" ON public.profiles;
CREATE POLICY "HYRA customers update own profile" ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid() AND is_active = true)
WITH CHECK (id = auth.uid() AND role = 'customer');
DROP POLICY IF EXISTS "HYRA admins manage customer profiles" ON public.profiles;
CREATE POLICY "HYRA admins manage customer profiles" ON public.profiles
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

-- Keranjang lintas perangkat, terikat pada akun pelanggan.
CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  variant text NOT NULL DEFAULT '',
  size text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, product_id, variant, size)
);
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "HYRA customers manage own cart" ON public.cart_items;
CREATE POLICY "HYRA customers manage own cart" ON public.cart_items
FOR ALL TO authenticated
USING (customer_id = auth.uid() AND public.hyra_customer_is_active())
WITH CHECK (customer_id = auth.uid() AND public.hyra_customer_is_active());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;

-- Pastikan pelanggan aktif hanya dapat melihat pesanan miliknya; admin tetap dapat melihat semua. Akun nonaktif kehilangan akses baca tanpa menghapus riwayat.
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "HYRA customers read own orders" ON public.orders;
CREATE POLICY "HYRA customers read own orders" ON public.orders
FOR SELECT TO authenticated
USING ((customer_id = auth.uid() AND public.hyra_customer_is_active()) OR public.is_admin());
GRANT SELECT ON public.orders TO authenticated;

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "HYRA customers read own order items" ON public.order_items;
CREATE POLICY "HYRA customers read own order items" ON public.order_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id AND ((o.customer_id = auth.uid() AND public.hyra_customer_is_active()) OR public.is_admin())
  )
);
GRANT SELECT ON public.order_items TO authenticated;

-- Nomor HP harus unik agar satu nomor hanya dapat memiliki satu akun pelanggan.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_customer_phone_unique
ON public.profiles (phone)
WHERE phone IS NOT NULL AND phone <> '';

-- Sinkronkan nomor HP pada profil saat metadata auth berubah (mis. update akun).
CREATE OR REPLACE FUNCTION public.hyra_sync_customer_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles
  SET phone = COALESCE(NULLIF(NEW.raw_user_meta_data->>'phone',''), NEW.phone),
      full_name = COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name',''), full_name)
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS hyra_auth_user_profile_update ON auth.users;
CREATE TRIGGER hyra_auth_user_profile_update
AFTER UPDATE OF phone, raw_user_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.hyra_sync_customer_profile();

-- PENGATURAN SUPABASE:
-- 1. Authentication > Sign In / Providers > Email: Enabled.
-- 2. Matikan Confirm email, lalu Save changes.
-- 3. Authentication > Sign In / Providers > Phone: biarkan Disabled.
-- 4. Jangan aktifkan Phone Auth/Twilio untuk metode login ini.
-- Frontend mengubah nomor HP menjadi alias email internal sebelum memanggil Supabase Auth.
-- Email alias menggunakan domain .invalid dan tidak ditujukan untuk pengiriman email.
