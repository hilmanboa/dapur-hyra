-- DAPUR HYRA: hapus akun pelanggan beserta seluruh riwayat pesanannya secara atomik.
-- Jalankan SATU KALI di Supabase SQL Editor sebagai project owner.
-- Hanya admin terautentikasi yang dapat memanggil RPC ini.
-- Dampak: order_items, order_status_history, orders, cart_items, profiles, dan auth.users dihapus.
-- Tindakan ini permanen. Pastikan kebijakan retensi/akuntansi toko mengizinkan penghapusan transaksi.

CREATE OR REPLACE FUNCTION public.hyra_admin_delete_customer(p_customer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya admin yang dapat menghapus pelanggan.';
  END IF;

  IF p_customer_id IS NULL OR p_customer_id = auth.uid() THEN
    RAISE EXCEPTION 'ID pelanggan tidak valid.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_customer_id AND p.role = 'customer'
  ) THEN
    RAISE EXCEPTION 'Pelanggan tidak ditemukan.';
  END IF;

  DELETE FROM public.order_items oi
  USING public.orders o
  WHERE oi.order_id = o.id AND o.customer_id = p_customer_id;

  DELETE FROM public.order_status_history osh
  USING public.orders o
  WHERE osh.order_id = o.id AND o.customer_id = p_customer_id;

  DELETE FROM public.orders WHERE customer_id = p_customer_id;
  DELETE FROM public.cart_items WHERE customer_id = p_customer_id;

  DELETE FROM public.profiles
  WHERE id = p_customer_id AND role = 'customer';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted = 0 THEN
    RAISE EXCEPTION 'Profil pelanggan gagal dihapus.';
  END IF;

  DELETE FROM auth.users WHERE id = p_customer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Identitas login pelanggan tidak ditemukan; transaksi dibatalkan.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.hyra_admin_delete_customer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hyra_admin_delete_customer(uuid) TO authenticated;
