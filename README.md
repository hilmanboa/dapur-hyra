# HYRASTORE — Supabase Integration v1

## What's connected
- Supabase JS v2 client using the project URL and browser-safe publishable key.
- Public storefront product/category reads from Supabase.
- Admin pages require Supabase Auth and `profiles.role = 'admin'`.
- Admin product create/edit (soft-delete by setting `is_active=false`).
- Admin category create/edit and activate/deactivate directly from `/admin/categories.html`; category records are saved in Supabase.
- Product image upload to the `hyrastore-images` Storage bucket.
- Customer signup/login.
- Checkout requires a signed-in customer and calls the secure `hyra_create_order` RPC.
- Customer orders page reads only the signed-in customer's orders.
- Admin customer notices are saved in `store_settings` and displayed on the storefront slider.

## Required one-time setup
1. In Supabase SQL Editor, run `SUPABASE-INTEGRATION-MIGRATION.sql` once, after the original 9-table schema and Storage policies.
2. Confirm the `hyrastore-images` bucket exists and is public, with 5 MB and image/jpeg,image/png,image/webp limits.
3. Confirm both intended admin users have `profiles.role = 'admin'`.
4. In Authentication > URL Configuration, add the final deployed site URL to Site URL / Redirect URLs. For local testing, add `http://127.0.0.1:8098/**` if supported, or `http://127.0.0.1:8098`.
5. Serve this folder over localhost or HTTPS; do not open HTML with file://.

## Local test from Termux
```bash
cd /sdcard/Download
unzip -o HYRASTORE-SUPABASE-INTEGRATED.zip
cd HYRASTORE-FRESH-UI-EXACT
python -m http.server 8098
```
Open `http://127.0.0.1:8098`.

- Storefront: `/`
- Customer/admin sign in: `/login.html`
- Admin dashboard: `/admin/dashboard.html`
- Admin products: `/admin/products.html`
- Admin settings/notices: `/admin/settings.html`

## Important limitations in v1
- Customer, inventory, reports, payment and banner admin screens still need their own Supabase CRUD workflows. Category management is now connected.
- Payment is manual; no payment gateway is connected.
- Admin product editing currently supports name, category, price, stock and optional image upload. Variant management is a next phase.
- The browser publishable key is intentionally public. Never add a Supabase secret/service_role key or database password to frontend files.


## Upload foto dari HP (V4)
- Admin > Kategori: pilih foto langsung dari galeri, lihat preview, lalu simpan.
- Admin > Produk: pilih foto langsung dari galeri, lihat preview, lalu simpan.
- Foto disimpan ke Supabase Storage bucket `hyrastore-images`, folder `categories/` atau `products/`.
- Pastikan bucket `hyrastore-images` tetap public untuk pembacaan gambar dan Storage Policies sudah mengizinkan `SELECT` untuk publik serta `INSERT/UPDATE/DELETE` hanya untuk akun admin yang terautentikasi.
- Format yang diterima: JPG, PNG, WebP. Maksimal 5 MB per foto.
- Halaman depan dan halaman Categories mengambil kategori aktif dari tabel `categories`, termasuk foto `image_url`.


## V4.1 – Perbaikan pemuatan terpisah
Kategori dan produk sekarang dimuat secara independen. Jika SELECT tabel `products` ditolak oleh RLS, kategori aktif tetap dapat muncul. Jika kategori gagal, halaman menampilkan pesan khusus untuk izin tabel `categories`.


## Revisi Profile & Admin Login
- Halaman Profile pelanggan menampilkan sambutan, tentang toko, informasi pelayanan, dan tombol WhatsApp.
- Admin dapat mengubah semua informasi tersebut dari Admin > Pengaturan toko > Profil toko untuk pelanggan.
- Login admin kini hanya meminta email dan password serta memeriksa role `admin` di tabel `profiles`.
- Pengaturan profil menggunakan `store_settings` dengan key `store_profile` dan `store_whatsapp`; pastikan kebijakan SELECT publik untuk baris `is_public=true` dan kebijakan INSERT/UPDATE hanya admin sudah aktif.
- Tidak ada secret/service-role key di frontend.


## Perbaikan izin produk (wajib sebelum input produk)
1. Buka Supabase → SQL Editor → New query.
2. Buka file `FIX-PRODUCT-PERMISSIONS.sql`, salin seluruh isinya, lalu Run.
3. Pastikan hasil query sukses. Script ini tidak menghapus data; script memberi izin baca produk/kategori/foto dan izin kelola khusus admin melalui `public.is_admin()`.
4. Refresh halaman Admin Produk. Kategori akan dimuat dari tabel `categories`; foto dipilih langsung dari galeri HP dan diunggah ke bucket `hyrastore-images`.
5. Produk aktif akan otomatis tampil di halaman depan HYRASTORE setelah berhasil disimpan.

Jika fungsi `public.is_admin()` belum tersedia, jangan jalankan script ini dulu; kirim screenshot error SQL agar policy disesuaikan dengan fungsi role yang ada di project.


## Akun pelanggan, keranjang, dan riwayat belanja

1. Jalankan `CUSTOMER-ACCOUNTS-CART-ORDERS.sql` satu kali di Supabase SQL Editor. Script menambah profil pelanggan otomatis, tabel `cart_items`, dan RLS. Tidak menghapus data lama.
2. Di Supabase Dashboard buka Authentication → Providers → Phone dan aktifkan Phone provider. Untuk pendaftaran/login nomor HP + password tanpa OTP, matikan Phone confirmations. Jika konfirmasi diaktifkan, Supabase tetap akan meminta OTP sesuai pengaturan provider.
3. Pelanggan daftar melalui `customer-auth.html` dengan nama, nomor HP, dan password. Nomor HP harus format Indonesia; contoh 0812... otomatis menjadi +62812...
4. Keranjang tersimpan di Supabase saat pelanggan login dan dipulihkan saat login kembali. Pelanggan dapat melihat riwayat pesanan pada `orders.html`.
5. Admin melihat daftar akun pada `admin/customers.html`. Tombol Nonaktifkan adalah soft-delete: akun diblokir dari penggunaan aplikasi, tetapi riwayat pesanan tetap disimpan. Penghapusan permanen dari Supabase Auth tidak dilakukan dari browser karena membutuhkan server-side Admin API/Edge Function dengan secret key.

**Penting:** Jangan pernah memasukkan `service_role` atau `sb_secret` ke file JavaScript/browser. Pastikan fungsi `public.is_admin()` sudah tersedia dan role admin pada `profiles` tetap dipertahankan.


## Login pelanggan nomor HP + password (tanpa OTP)

Versi ini memakai Supabase **Email Auth** di belakang layar dengan alias internal
`nomorHP@customers.hyrastore.invalid`. Pelanggan tetap hanya mengisi nama, nomor HP,
dan password. Password tetap diproses oleh Supabase Auth; jangan membuat kolom password
di tabel `profiles`.

1. Di Supabase, buka Authentication → Sign In / Providers → Email.
2. Pastikan Email provider Enabled dan **Confirm email OFF**, lalu Save changes.
3. Pastikan Phone provider tetap Disabled (tidak perlu Twilio).
4. Jalankan `CUSTOMER-ACCOUNTS-CART-ORDERS.sql` di SQL Editor setelah memastikan
   tabel dasar HYRASTORE (`profiles`, `products`, `orders`, `order_items`) sudah ada.
5. Buka `customer-auth.html`, daftar akun baru, lalu uji login kembali dengan nomor HP
   dan password yang sama.

Catatan: alias email internal tidak dapat menerima email reset password. Fitur lupa
password berbasis OTP/WhatsApp memerlukan alur verifikasi tambahan dan belum diaktifkan.

## Revisi keamanan keranjang dan pelanggan
- Keranjang lokal kini dipisahkan berdasarkan ID akun Supabase (`hyra_cart_<user-id>`), sehingga akun yang berganti pada perangkat yang sama tidak melihat keranjang lokal akun sebelumnya.
- Keranjang tamu memakai penyimpanan terpisah (`hyra_cart_guest`). Keranjang cloud tetap disimpan pada tabel `cart_items` berdasarkan `customer_id`.
- Policy SQL riwayat pesanan dan detail pesanan memeriksa status pelanggan aktif. Menonaktifkan pelanggan tidak menghapus data pesanan, tetapi menghentikan akses baca pelanggan tersebut.
- Jalankan ulang bagian policy orders/order_items dari `CUSTOMER-ACCOUNTS-CART-ORDERS.sql` di Supabase SQL Editor setelah backup. SQL menggunakan `DROP POLICY IF EXISTS` agar policy bernama sama dapat diperbarui.


## Varian, ukuran, harga berbeda, dan galeri foto per varian (DAPUR HYRA)
1. **Sebelum memakai fitur ini**, buka Supabase → SQL Editor → New query.
2. Jalankan seluruh isi `PRODUCT-VARIANTS-AND-GALLERY.sql` satu kali. Script membuat tabel `product_variants` dan `product_variant_images`, policy RLS untuk admin/publik, serta memperbarui RPC checkout agar harga dan stok varian dihitung dari database.
3. Pastikan `public.is_admin()` tersedia dan akun admin memiliki `profiles.role = 'admin'`. Upload foto menggunakan bucket `hyrastore-images` yang sama.
4. Buka Admin → Produk → Edit/Tambah produk. Bagian **Varian & ukuran produk** dapat menambah beberapa kombinasi, masing-masing dengan nama varian, ukuran, harga, stok, dan beberapa foto.
5. Pelanggan memilih varian dan ukuran di detail produk. Harga/stok berubah mengikuti pilihan. Foto varian tampil sebagai galeri yang bisa digeser (swipe) atau ditekan tombol panah.
6. Harga yang dipakai saat checkout divalidasi lagi oleh fungsi database. Jangan hanya mengandalkan harga yang ditampilkan di browser.

Produk yang belum memiliki varian tetap menggunakan harga, stok, dan foto produk utama seperti sebelumnya.
