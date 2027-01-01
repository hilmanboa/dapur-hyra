# HYRASTORE Checkout & Payment Update

1. Jalankan `CHECKOUT-PAYMENT-WHATSAPP.sql` di Supabase SQL Editor.
2. Buka Admin > Pengaturan.
3. Kelola metode pembayaran: tambah, edit, sembunyikan/aktifkan, atau hapus.
4. Untuk QRIS, unggah gambar QRIS ketika membuat atau mengedit metode QRIS.
5. Untuk Bank/E-wallet, isi nomor rekening/akun dan nama pemilik.
6. Nomor WhatsApp toko dapat diubah dari bagian Profil Toko di halaman Pengaturan. Default: 085161231424.
7. Checkout tidak lagi menampilkan pilihan waktu pengiriman. Setelah pesanan berhasil dibuat, halaman langsung membuka WhatsApp dengan rincian item, jumlah, total, metode pembayaran, dan alamat.
8. Uji dengan akun pelanggan dan admin Supabase yang aktif. Pastikan RLS `store_settings` mengizinkan admin membaca/menulis dan pelanggan membaca baris yang `is_public=true`.

Catatan:
- Gambar QRIS menggunakan bucket `hyrastore-images`, folder `payment-qr/`.
- QRIS wajib memiliki gambar sebelum pelanggan dapat memilih dan mengirim pesanan dengan metode tersebut.
- COD adalah metode pembayaran tersendiri; pelanggan tetap hanya dapat memilih satu metode pembayaran.
- Browser harus mengizinkan pembukaan tautan WhatsApp.
