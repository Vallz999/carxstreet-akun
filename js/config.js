// config.js
// ==========================================================
// config.js
// Data awal / nilai bawaan aplikasi
// ==========================================================

// Daftar nomor paket yang dijual
export const PACKAGES = [1, 2, 3, 4, 5, 6, 7];

// Kunci penyimpanan di browser (localStorage)
export const STORAGE_KEY = "carxstreet_akun_v1";

// Riwayat penjualan (untuk Insight) disimpan berapa hari
export const RETENTION_DAYS = 7;

// Stok dianggap "menipis" kalau jumlahnya segini atau kurang
export const LOW_STOCK_LIMIT = 3;

// Kode yang bisa dipakai di template teks
export const PLACEHOLDERS = [
  "{PAKET}",
  "{EMAIL}",
  "{PASSWORD}",
  "{TANGGAL}",
  "{GARANSI}",
];

// Template Teks 1: info login untuk customer
export const DEFAULT_TEMPLATE_LOGIN = `PAKET {PAKET}
EMAIL : {EMAIL}
PASSWORD : {PASSWORD}
Masukkan akun ini langsung ke gamenya / Log-in via game.
jika sudah pernah login sebelumnya, cara Log-outnya :
Setting > Sinkronisasi > Keluar > Masukkan akun yang sudah di berikan.
Jika berhasil Log-in, Kabari DONE.`;

// Template Teks 2: invoice garansi setelah customer bilang DONE
export const DEFAULT_TEMPLATE_INVOICE = `DONE
PAKET {PAKET}
email : {EMAIL}
pw : {PASSWORD}
Tanggal pembelian :
{TANGGAL}
Masa garansi hingga :
{GARANSI}
Note :
Jika jumlah Silver & Gold di akun sudah mulai menipis atau habis, kami juga menyediakan layanan top up seperti yang tertera pada foto kedua, jika sewaktu-waktu berminat, bisa kabari kita.
Simpan data akun ini / Favoritkan di Whatsapp agar tidak hilang atau terhapus.
Terimakasih banyak udah order disini.`;

// Pengaturan bawaan (bisa diubah user lewat tab Setting)
export const DEFAULT_SETTINGS = {
  password: "11223344",

  // Nomor customer berikutnya (bisa diubah di tab Setting)
  nextCust: 1,

  // Masa garansi per paket, dalam bulan
  warranty: { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4 },

  // Harga per paket, dalam rupiah
  prices: {
    1: 30000,
    2: 50000,
    3: 70000,
    4: 100000,
    5: 250000,
    6: 350000,
    7: 600000,
  },

  templateLogin: DEFAULT_TEMPLATE_LOGIN,
  templateInvoice: DEFAULT_TEMPLATE_INVOICE,
};

// Bentuk data kosong saat pertama kali dipakai
export function createEmptyState() {
  const stock = {};
  const done = {};
  PACKAGES.forEach((p) => {
    stock[p] = [];
    done[p] = [];
  });

  return {
    stock,                                           // { 1: [email, ...], 2: [...], ... }
    done,                                            // akun terjual per paket: { 1: [{ id, email, ts }], ... }
    sales: [],                                       // riwayat penjualan (7 hari, untuk Insight)
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    rev: 0,                                          // nomor versi data (untuk sinkron)
  };
}