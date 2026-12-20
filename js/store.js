// store.js
// ==========================================================
// store.js
// Logika utama: ambil akun, kembalikan, refill, rekap penjualan.
// Data hidup di Firebase. Di sini ada salinan lokal yang selalu
// disinkronkan dengan server, jadi tampilan tetap cepat.
// Semua perubahan data lewat transaksi (aman antar perangkat).
// ==========================================================

import {
  PACKAGES,
  DEFAULT_TEMPLATE_LOGIN,
  DEFAULT_TEMPLATE_INVOICE,
  createEmptyState,
} from "./config.js";
import { subscribeState, transact } from "./storage.js";
import {
  dayKey,
  formatK,
  formatRupiah,
  parseEmails,
  toast,
} from "./utils.js";

let state = createEmptyState();
let ready = false;      // sudah menerima data dari Firebase?
let fromCache = false;  // true = data dari cache (belum tentu terbaru / offline)
let unsubscribe = null;
const listeners = new Set();

// ---------- Dasar ----------

export function getState() {
  return state;
}

export function isReady() {
  return ready;
}

export function isFromCache() {
  return fromCache;
}

// Daftarkan fungsi yang dipanggil setiap data berubah (untuk render ulang)
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => fn(state));
}

// Mulai mendengarkan data dari Firebase (dipanggil setelah login).
// Mengembalikan Promise: true kalau data pertama sudah diterima,
// false kalau gagal (misalnya tidak punya izin).
export function startStore(onError) {
  return new Promise((resolve) => {
    unsubscribe = subscribeState(
      ({ state: incoming, fromCache: fc }) => {
        fromCache = fc;
        // Abaikan data yang lebih lama dari yang sudah kita punya
        if (!ready || incoming.rev >= state.rev) state = incoming;
        if (!ready) {
          ready = true;
          resolve(true);
        }
        notify();
      },
      (err) => {
        if (onError) onError(err);
        resolve(false);
      }
    );
  });
}

// Berhenti mendengarkan dan kosongkan data lokal (dipanggil saat logout)
export function stopStore() {
  if (unsubscribe) unsubscribe();
  unsubscribe = null;
  ready = false;
  fromCache = false;
  state = createEmptyState();
  notify();
}

// Jalankan satu perubahan data lewat transaksi.
// Mengembalikan hasil { value, wrote }, atau null kalau gagal (misalnya offline).
async function run(mutator) {
  try {
    const res = await transact(mutator);
    state = res.state;
    notify();
    return res;
  } catch (err) {
    console.error(err);
    toast("Gagal terhubung ke server. Cek internet lalu coba lagi.");
    return null;
  }
}

// ---------- Stok ----------

export function stockCount(pkg) {
  return state.stock[pkg].length;
}

export function emptyPackages() {
  return PACKAGES.filter((p) => state.stock[p].length === 0);
}

// Tambah stok dari teks yang di-paste.
// Email yang sudah ada di stok atau sudah terjual (7 hari) dilewati.
// Mengembalikan { added, duplicates }, atau null kalau gagal.
export async function addStock(pkg, text) {
  const emails = parseEmails(text);

  const res = await run((s) => {
    const known = new Set(
      [
        ...PACKAGES.flatMap((p) => s.stock[p]),
        ...s.sales.map((x) => x.email),
      ].map((e) => e.toLowerCase())
    );

    let added = 0;
    let duplicates = 0;

    for (const email of emails) {
      const key = email.toLowerCase();
      if (known.has(key)) {
        duplicates++;
        continue;
      }
      known.add(key);
      s.stock[pkg].push(email);
      added++;
    }

    return { write: added > 0, value: { added, duplicates } };
  });

  return res ? res.value : null;
}

// ---------- Ambil & kembalikan akun ----------

// Ambil akun berikutnya dari paket. Dicek ke server saat itu juga,
// jadi akun yang sama tidak mungkin keluar di dua perangkat.
// Mengembalikan data penjualan, atau null kalau stok habis / gagal.
export async function takeAccount(pkg) {
  const res = await run((s) => {
    if (!s.stock[pkg].length) return { write: false, value: null };

    const sale = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      pkg,
      email: s.stock[pkg].shift(),
      ts: Date.now(),
      price: s.settings.prices[pkg],   // harga saat itu
      wm: s.settings.warranty[pkg],    // garansi saat itu (bulan)
      cust: s.settings.nextCust,       // nomor customer
    };

    s.settings.nextCust += 1;
    s.sales.push(sale);
    return { write: true, value: sale };
  });

  return res ? res.value : null;
}

// Batalkan penjualan: akun kembali ke urutan paling depan stok
// dan dihapus dari rekap penjualan. Mengembalikan true kalau berhasil.
export async function returnAccount(id) {
  const res = await run((s) => {
    const i = s.sales.findIndex((x) => x.id === id);
    if (i < 0) return { write: false, value: false };

    const [sale] = s.sales.splice(i, 1);
    s.stock[sale.pkg].unshift(sale.email);

    // Kalau yang dikembalikan adalah customer paling akhir,
    // nomornya dipakai ulang supaya urutan tidak bolong.
    if (sale.cust != null && sale.cust === s.settings.nextCust - 1) {
      s.settings.nextCust -= 1;
    }
    return { write: true, value: true };
  });

  return res ? res.value : false;
}

export function findSale(id) {
  return state.sales.find((s) => s.id === id) || null;
}

// ---------- Penjualan & rekap ----------

// Penjualan pada hari tertentu (key format "19-12-2026"), urutan lama ke baru
export function salesOn(key) {
  return state.sales.filter((s) => dayKey(s.ts) === key);
}

export function todayKey() {
  return dayKey(Date.now());
}

// Akun terjual hari ini untuk satu paket (urutan lama ke baru).
// Akun yang sudah dikembalikan tidak ikut karena sudah dihapus dari penjualan.
export function soldTodayByPackage(pkg) {
  return salesOn(todayKey()).filter((s) => s.pkg === pkg);
}

// Daftar akun satu paket untuk setoran malam:
// akun terjual hari ini (diberi "(done)") lalu sisa stok yang belum terjual.
// Mengembalikan { sold, stock, text }.
export function accountListFor(pkg) {
  const sold = soldTodayByPackage(pkg);
  const stock = state.stock[pkg];
  const text = [...sold.map((s) => `${s.email} (done)`), ...stock].join("\n");
  return { sold, stock, text };
}

export function todayTotal() {
  return salesOn(todayKey()).reduce((sum, s) => sum + s.price, 0);
}

// Rekap penjualan satu hari, format seperti Contoh 3.
// Mengembalikan { text, count, total }.
export function recapFor(key) {
  const list = salesOn(key);
  const isToday = key === todayKey();

  let text = isToday ? "Penjualan hari ini" : `Penjualan ${key}`;
  let total = 0;

  for (const pkg of PACKAGES) {
    const items = list.filter((s) => s.pkg === pkg);
    if (!items.length) continue;
    total += items.reduce((sum, s) => sum + s.price, 0);
    text += `\nPaket ${pkg} (${formatK(items[0].price)}) = ${items.length} customer`;
  }

  if (!list.length) {
    text += "\n(belum ada penjualan)";
  } else {
    text += `\n\nTotal = ${formatRupiah(total)} (${list.length} customer)`;
  }

  return { text, count: list.length, total };
}

// ---------- Pengaturan ----------

// patch contoh: { password, nextCust, prices: {...}, warranty: {...}, templateLogin, templateInvoice }
// Mengembalikan true kalau berhasil.
export async function updateSettings(patch) {
  const res = await run((s) => {
    const st = s.settings;
    if (patch.password) st.password = patch.password;
    if (Number.isInteger(patch.nextCust) && patch.nextCust >= 0) {
      st.nextCust = patch.nextCust;
    }
    if (patch.prices) Object.assign(st.prices, patch.prices);
    if (patch.warranty) Object.assign(st.warranty, patch.warranty);
    if (patch.templateLogin) st.templateLogin = patch.templateLogin;
    if (patch.templateInvoice) st.templateInvoice = patch.templateInvoice;
    return { write: true, value: true };
  });
  return !!res;
}

export async function resetTemplates() {
  const res = await run((s) => {
    s.settings.templateLogin = DEFAULT_TEMPLATE_LOGIN;
    s.settings.templateInvoice = DEFAULT_TEMPLATE_INVOICE;
    return { write: true, value: true };
  });
  return !!res;
}

// ---------- Pembersihan harian ----------

// Dipanggil berkala dari app.js saat ganti hari.
// Data lebih dari 7 hari sudah otomatis disaring tiap kali data dibaca,
// jadi di sini cukup menggambar ulang.
export function cleanup() {
  notify();
}

// ---------- Impor cadangan ----------

// Ganti seluruh data dengan isi cadangan. Mengembalikan true kalau berhasil.
export async function replaceState(newState) {
  const res = await run((s) => {
    s.stock = newState.stock;
    s.sales = newState.sales;
    s.settings = newState.settings;
    return { write: true, value: true };
  });
  return !!res;
}