-- DAPUR HYRA V39: kolom foto profil pelanggan
-- Jalankan sekali di Supabase SQL Editor.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;

-- Pastikan pelanggan hanya dapat memperbarui baris profil miliknya sendiri.
-- Kebijakan existing HYRA customers update own profile tetap dipakai.
