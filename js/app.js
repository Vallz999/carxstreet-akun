// app.js
// ==========================================================
// app.js
// Penghubung: login, navigasi, aksi tombol, render ulang tampilan.
// ==========================================================

import {
  getState,
  subscribe,
  startStore,
  stopStore,
  isReady,
  isFromCache,
  takeAccount,
  returnAccount,
  findSale,
  addStock,
  recapFor,
  updateSettings,
  resetTemplates,
  replaceState,
  todayKey,
  todayTotal,
  cleanup,
  stockCount,
  soldTodayByPackage,
  accountListFor,
} from "./store.js";
import {
  exportBackup,
  importBackup,
  signIn,
  logOut,
  onAuth,
} from "./storage.js";
import { PACKAGES } from "./config.js";
import {
  copyText,
  fillTemplate,
  formatDateLong,
  formatRupiah,
  contactName,
  toast,
} from "./utils.js";
import { ui, TAB_META, renderView } from "./views.js";

// ---------- Elemen halaman ----------

const $view = document.getElementById("view");
const $title = document.getElementById("pageTitle");
const $sub = document.getElementById("pageSub");
const $date = document.getElementById("todayDate");
const $total = document.getElementById("todayTotal");
const $sync = document.getElementById("syncStatus");

const $appRoot = document.getElementById("appRoot");
const $loginScreen = document.getElementById("loginScreen");
const $loginForm = document.getElementById("loginForm");
const $loginEmail = document.getElementById("loginEmail");
const $loginPassword = document.getElementById("loginPassword");
const $loginError = document.getElementById("loginError");
const $loginBtn = document.getElementById("loginBtn");

const LOADING_HTML = '<div class="empty-note">Memuat data…</div>';

// ---------- Render ----------

// Bagian yang selalu diperbarui: judul, tanggal, total di sidebar, tab aktif, status sinkron
function renderChrome() {
  const meta = TAB_META[ui.tab];
  $title.textContent = meta.title;
  $sub.textContent = meta.sub;
  $date.textContent = formatDateLong();
  $total.textContent = formatRupiah(todayTotal());

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === ui.tab);
  });

  if ($sync) {
    const offline = !navigator.onLine || isFromCache();
    $sync.textContent = offline ? "● Menyambung…" : "● Tersinkron";
    $sync.classList.toggle("is-offline", offline);
  }
}

// Apakah user sedang mengetik di kolom isian?
function isTyping() {
  const el = document.activeElement;
  return !!el && $view.contains(el) && /INPUT|TEXTAREA|SELECT/.test(el.tagName);
}

// force = true untuk aksi dari user sendiri.
// Perubahan dari perangkat lain tidak menimpa tampilan kalau kamu sedang mengetik.
function render(force = true) {
  renderChrome();
  if (!isReady()) {
    $view.innerHTML = LOADING_HTML;
    return;
  }
  if (!force && isTyping()) return;
  $view.innerHTML = renderView(ui.tab);
}

// ---------- Layar login / aplikasi ----------

function showLogin() {
  $appRoot.classList.add("hidden");
  $loginScreen.classList.remove("hidden");
  $loginBtn.disabled = false;
  $loginBtn.textContent = "Masuk";
}

function showApp() {
  $loginScreen.classList.add("hidden");
  $appRoot.classList.remove("hidden");
}

function loginMessage(err) {
  switch (err && err.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "Email atau password salah.";
    case "auth/too-many-requests":
      return "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
    case "auth/network-request-failed":
      return "Tidak ada koneksi internet.";
    default:
      return "Gagal masuk. Coba lagi.";
  }
}

$loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  $loginError.textContent = "";
  $loginBtn.disabled = true;
  $loginBtn.textContent = "Memeriksa…";
  try {
    await signIn($loginEmail.value.trim(), $loginPassword.value);
    // Selanjutnya ditangani onAuth di bawah
  } catch (err) {
    $loginError.textContent = loginMessage(err);
    $loginBtn.disabled = false;
    $loginBtn.textContent = "Masuk";
  }
});

// Dipanggil saat halaman dibuka dan setiap status login berubah
onAuth(async (user) => {
  if (!user) {
    stopStore();
    ui.shownId = null;
    ui.armedId = null;
    $loginPassword.value = "";
    showLogin();
    return;
  }

  showApp();
  $view.innerHTML = LOADING_HTML;

  const ok = await startStore(async (err) => {
    // Gagal membaca data, paling sering karena akun ini tidak punya izin
    const denied = err && err.code === "permission-denied";
    $loginError.textContent = denied
      ? "Akun ini tidak punya izin untuk membuka data."
      : "Gagal memuat data. Periksa koneksi internet.";
    await logOut();
  });

  if (ok) render();
});

// ---------- Navigasi ----------

document.addEventListener("click", (e) => {
  const tabBtn = e.target.closest("[data-tab]");
  if (!tabBtn) return;
  ui.tab = tabBtn.dataset.tab;
  ui.armedId = null;
  ui.notice = "";
  render();
  window.scrollTo({ top: 0 });
});

// ---------- Tombol dua tahap ("Yakin?") ----------

// Mengembalikan true kalau ini tap kedua (boleh dijalankan).
function confirmed(id) {
  if (ui.armedId === id) {
    ui.armedId = null;
    return true;
  }
  ui.armedId = id;
  render();
  setTimeout(() => {
    if (ui.armedId === id) {
      ui.armedId = null;
      render(false);
    }
  }, 4000);
  return false;
}

// ---------- Aksi tombol ----------

const val = (id) => document.getElementById(id)?.value ?? "";

const actions = {
  async take(btn) {
    const pkg = Number(btn.dataset.pkg);
    const sale = await takeAccount(pkg);
    if (!sale) {
      // Kalau gagal karena koneksi, pesannya sudah ditampilkan oleh store
      if (stockCount(pkg) === 0) toast("Stok paket ini habis");
      return;
    }
    ui.shownId = sale.id;
    render();
    document.getElementById("res")?.scrollIntoView({ behavior: "smooth", block: "start" });
  },

  show(btn) {
    ui.shownId = btn.dataset.id;
    render();
    document.getElementById("res")?.scrollIntoView({ behavior: "smooth", block: "start" });
  },

  async return(btn) {
    const id = btn.dataset.id;
    if (!confirmed(id)) return;
    if (await returnAccount(id)) {
      if (ui.shownId === id) ui.shownId = null;
      render();
      toast("Akun dikembalikan ke stok");
    }
  },

  "copy-login"() {
    const sale = findSale(ui.shownId);
    if (!sale) return;
    const s = getState().settings;
    copyText(fillTemplate(s.templateLogin, sale, s.password));
  },

  "copy-invoice"() {
    const sale = findSale(ui.shownId);
    if (!sale) return;
    const s = getState().settings;
    copyText(fillTemplate(s.templateInvoice, sale, s.password));
  },

  // Salin nama kontak, contoh: cus 100 30k (19-01-2027)
  "copy-contact"() {
    const sale = findSale(ui.shownId);
    if (!sale) return;
    copyText(contactName(sale));
  },

  async "add-stock"(btn) {
    const pkg = Number(btn.dataset.pkg);
    const box = document.getElementById("add-" + pkg);
    const result = await addStock(pkg, box.value);
    if (!result) return; // gagal koneksi, pesan sudah tampil

    const { added, duplicates } = result;
    if (!added && !duplicates) {
      toast("Tidak ada email yang terbaca");
      return;
    }
    ui.notice = added
      ? `${added} akun masuk ke Paket ${pkg}` +
        (duplicates ? ` (${duplicates} dobel dilewati)` : "")
      : `Semua akun sudah ada (${duplicates} dobel dilewati)`;
    box.value = "";
    render();
    toast(ui.notice);
  },

  // Buka/tutup daftar akun satu paket (done + sisa stok).
  // Tidak menggambar ulang halaman, jadi teks yang sedang kamu paste
  // di kotak refill tidak hilang.
  "toggle-sold"(btn) {
    const pkg = Number(btn.dataset.pkg);
    const panel = document.getElementById("sold-" + pkg);
    if (!panel) return;

    if (ui.soldOpen.has(pkg)) {
      ui.soldOpen.delete(pkg);
    } else {
      ui.soldOpen.add(pkg);
    }

    const open = ui.soldOpen.has(pkg);
    panel.classList.toggle("hidden", !open);
    btn.textContent = open
      ? "Tutup daftar terjual"
      : `Lihat terjual (${soldTodayByPackage(pkg).length})`;
  },

  // Salin daftar akun satu paket: "email (done)" untuk yang terjual,
  // lalu sisa stok tanpa tanda
  "copy-sold"(btn) {
    const pkg = Number(btn.dataset.pkg);
    const { sold, stock, text } = accountListFor(pkg);
    if (!sold.length && !stock.length) {
      toast("Belum ada akun di paket ini");
      return;
    }
    copyText(text);
  },

  "copy-recap"() {
    copyText(recapFor(ui.daySel || todayKey()).text);
  },

  async "save-settings"() {
    const prices = {};
    const warranty = {};
    PACKAGES.forEach((p) => {
      const price = parseInt(val("set-price-" + p), 10);
      const months = parseInt(val("set-warranty-" + p), 10);
      if (price >= 0) prices[p] = price;
      if (months > 0) warranty[p] = months;
    });

    // nomor customer berikutnya (dilewati kalau kosong/tidak valid)
    const nextCust = parseInt(val("set-next-cust"), 10);

    const ok = await updateSettings({
      password: val("set-password").trim(),
      nextCust: Number.isInteger(nextCust) ? nextCust : undefined,
      prices,
      warranty,
      templateLogin: val("set-tpl-login"),
      templateInvoice: val("set-tpl-invoice"),
    });
    if (ok) toast("Pengaturan disimpan ✓");
  },

  async "reset-templates"() {
    if (!confirmed("tpl")) return;
    if (await resetTemplates()) {
      render();
      toast("Template dikembalikan ke bawaan");
    }
  },

  "backup-copy"() {
    copyText(exportBackup(getState()));
    toast("Cadangan tersalin. Simpan di tempat aman.");
  },

  async "backup-restore"() {
    const text = val("backupText").trim();
    if (!text) {
      toast("Paste teks cadangan dulu");
      return;
    }
    if (!confirmed("restore")) return;
    const restored = importBackup(text);
    if (!restored) {
      toast("Teks cadangan tidak valid");
      render();
      return;
    }
    if (await replaceState(restored)) {
      ui.shownId = null;
      render();
      toast("Data berhasil dipulihkan ✓");
    }
  },

  async logout() {
    if (!confirmed("logout")) return;
    await logOut(); // layar login muncul lewat onAuth
  },
};

// Hanya satu aksi berjalan dalam satu waktu, supaya tap ganda
// tidak mengambil dua akun sekaligus.
let busy = false;

$view.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn || btn.disabled) return;
  const run = actions[btn.dataset.action];
  if (!run || busy) return;

  busy = true;
  try {
    await run(btn);
  } finally {
    busy = false;
  }
});

// Ganti hari di tab Insight
$view.addEventListener("change", (e) => {
  if (e.target.id === "daySelect") {
    ui.daySel = e.target.value;
    render();
  }
});

// ---------- Jalan ----------

// Data berubah (termasuk dari perangkat lain): gambar ulang dengan aman
subscribe(() => render(false));

// Status koneksi berubah: perbarui tulisan "Tersinkron / Menyambung"
window.addEventListener("online", () => renderChrome());
window.addEventListener("offline", () => renderChrome());

// Tiap 30 detik: cek pergantian hari (jam 00.00)
let lastDay = todayKey();
setInterval(() => {
  const now = todayKey();
  if (now !== lastDay) {
    lastDay = now;
    cleanup();
    render(false);
  }
}, 30000);