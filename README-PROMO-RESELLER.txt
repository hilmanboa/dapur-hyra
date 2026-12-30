FITUR KODE PROMO RESELLER DAPUR HYRA

PENTING: Sebelum fitur digunakan, jalankan file PROMO-RESELLER-SETUP.sql satu kali di Supabase Dashboard > SQL Editor > New query > Run.

Fitur:
- Pelanggan memasukkan kode promo pada Keranjang lalu menekan Apply.
- Diskon otomatis Rp5.000 per unit produk (dapat diubah admin per kode).
- Kode promo menyimpan nama reseller.
- Admin dapat menambah, mengedit, mengaktifkan/nonaktifkan, dan menghapus kode di Admin > Pengaturan > Kode promo reseller.
- Harga diskon dan total pesanan dihitung ulang di database saat checkout, bukan hanya tampilan browser.
- Jika kode dinonaktifkan setelah pelanggan menerapkannya, checkout akan menolak kode tersebut.

Contoh kode awal: DEWIHYRA (reseller Dewi), diskon Rp5.000/unit.
