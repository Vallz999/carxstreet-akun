// ==========================================================
// utils.js
// Fungsi bantu: format angka, tanggal, garansi, copy, toast
// ==========================================================

// ---------- Format angka ----------

// 600000 -> "Rp600.000"
export function formatRupiah(n) {
  return "Rp" + Number(n).toLocaleString("id-ID");
}

// 30000 -> "30k", 125000 -> "125k", 1500 -> "Rp1.500"
export function formatK(n) {
  return n % 1000 === 0 ? n / 1000 + "k" : formatRupiah(n);
}

// ---------- Tanggal ----------

const pad2 = (n) => String(n).padStart(2, "0");

// timestamp / Date -> "19-12-2026"
export function formatDate(ts) {
  const d = new Date(ts);
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
}

// Kunci hari, dipakai untuk mengelompokkan penjualan per hari
export const dayKey = formatDate;

// Tanggal panjang untuk topbar: "Sabtu, 19 Desember 2026"
export function formatDateLong(ts = Date.now()) {
  return new Date(ts).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Jam singkat untuk riwayat: "19 Des, 10.29"
export function formatDateTimeShort(ts) {
  return new Date(ts).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Tambah bulan ke tanggal, aman untuk akhir bulan
// contoh: 31 Jan + 1 bulan = 28/29 Feb (bukan lompat ke Maret)
export function addMonths(ts, months) {
  const d = new Date(ts);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, daysInMonth));
  return d;
}

// Daftar kunci hari untuk N hari terakhir (hari ini lebih dulu)
export function lastDays(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(dayKey(Date.now() - i * 86400000));
  }
  return out;
}

// ---------- Template teks ----------

// Isi template dengan data penjualan.
// sale = { pkg, email, ts, wm }
export function fillTemplate(template, sale, password) {
  return template
    .replace(/\{PAKET\}/g, sale.pkg)
    .replace(/\{EMAIL\}/g, sale.email)
    .replace(/\{PASSWORD\}/g, password)
    .replace(/\{TANGGAL\}/g, formatDate(sale.ts))
    .replace(/\{GARANSI\}/g, formatDate(addMonths(sale.ts, sale.wm)));
}

// ---------- Nama kontak & setoran ----------

// Nama kontak untuk disimpan di HP, contoh: "cus 100 30k (19-01-2027)"
// = customer ke-100, beli harga 30k, garansi sampai 19-01-2027.
// Penjualan lama (sebelum fitur ini) belum punya nomor, jadi tampil "?".
export function contactName(sale) {
  const no = sale.cust ?? "?";
  const until = formatDate(addMonths(sale.ts, sale.wm));
  return `cus ${no} ${formatK(sale.price)} (${until})`;
}

// Daftar akun terjual untuk setoran ke admin, satu per baris:
// areawall@cream.pink (done)
export function soldListText(sales) {
  return sales.map((s) => `${s.email} (done)`).join("\n");
}

// ---------- Email ----------

// Ambil semua email dari teks bebas (satu per baris, dipisah spasi, koma, dll).
// Domain bebas, tidak dibatasi @cream.pink saja.
export function parseEmails(text) {
  return (text.match(/[^\s@,;]+@[^\s@,;]+\.[A-Za-z0-9.-]+/g) || []).map((e) =>
    e.trim()
  );
}

// ---------- Keamanan tampilan ----------

// Cegah teks dari luar (email, template) dianggap kode HTML
export function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

// ---------- Copy ke clipboard ----------

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Cadangan untuk browser yang menolak clipboard API
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {}
    ta.remove();
  }
  toast("Tersalin ✓");
}

// ---------- Toast (notifikasi kecil di bawah) ----------

let toastTimer;

export function toast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}