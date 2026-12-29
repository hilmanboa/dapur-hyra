-- DAPUR HYRA: hapus pesanan beserta item dan riwayat secara atomik.
-- Jalankan SATU KALI di Supabase SQL Editor sebagai project owner.
-- Hanya admin yang dapat memanggil fungsi ini dari aplikasi.
CREATE OR REPLACE FUNCTION public.hyra_admin_delete_order(p_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin') THEN
    RAISE EXCEPTION 'Akses ditolak: hanya admin yang dapat menghapus pesanan.';
  END IF;
  DELETE FROM public.order_items WHERE order_id = p_order_id;
  DELETE FROM public.order_status_history WHERE order_id = p_order_id;
  DELETE FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pesanan tidak ditemukan atau sudah dihapus.'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.hyra_admin_delete_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hyra_admin_delete_order(uuid) TO authenticated;
