// storage.js
// ==========================================================
// storage.js
// Penyimpanan di Firebase (Firestore) + login (Authentication).
// Semua data aplikasi disimpan dalam satu dokumen: app/state
// ==========================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  onSnapshot,
  runTransaction,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

import { firebaseConfig } from "./firebase-config.js";
import {
  PACKAGES,
  RETENTION_DAYS,
  DEFAULT_SETTINGS,
  createEmptyState,
} from "./config.js";

// ---------- Firebase ----------

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Cache offline supaya tampilan tetap muncul walau sinyal jelek.
// Kalau browser tidak mendukung, pakai mode biasa.
let db;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  db = getFirestore(app);
}

const stateRef = doc(db, "app", "state");

// ---------- Login ----------

export function signIn(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function logOut() {
  return signOut(auth);
}

// cb(user) dipanggil saat status login berubah. user = null kalau belum login.
export function onAuth(cb) {
  return onAuthStateChanged(auth, cb);
}

// ---------- Merapikan data ----------

// Kalau ada bagian yang hilang atau rusak, tetap aman,
// dan pengaturan baru di versi berikutnya otomatis terisi nilai bawaan.
function normalize(raw) {
  const state = createEmptyState();
  if (!raw || typeof raw !== "object") return state;

  PACKAGES.forEach((p) => {
    const list = raw.stock && raw.stock[p];
    state.stock[p] = Array.isArray(list) ? list.filter(Boolean) : [];
  });

  state.sales = Array.isArray(raw.sales)
    ? raw.sales.filter((s) => s && s.id && s.pkg && s.email && s.ts)
    : [];

  // [BARU] Daftar akun terjual per paket ("done"). Tidak dihapus oleh waktu,
  // hanya direset saat paket diisi ulang dari stok kosong (diatur di store.js).
  // Data lama yang belum punya daftar ini diisi dari riwayat penjualan.
  PACKAGES.forEach((p) => {
    const saved = raw.done && raw.done[p];
    if (Array.isArray(saved)) {
      state.done[p] = saved.filter((d) => d && d.id && d.email);
    } else {
      state.done[p] = state.sales
        .filter((s) => Number(s.pkg) === p)
        .sort((a, b) => a.ts - b.ts)
        .map((s) => ({ id: s.id, email: s.email, ts: s.ts }));
    }
  });

  const s = raw.settings || {};
  state.settings = {
    ...DEFAULT_SETTINGS,
    ...s,
    warranty: { ...DEFAULT_SETTINGS.warranty, ...(s.warranty || {}) },
    prices: { ...DEFAULT_SETTINGS.prices, ...(s.prices || {}) },
  };
  state.settings.nextCust = Number.isInteger(state.settings.nextCust)
    ? state.settings.nextCust
    : DEFAULT_SETTINGS.nextCust;

  state.rev = Number(raw.rev) || 0;
  return state;
}

// Hapus penjualan yang lebih tua dari RETENTION_DAYS (7 hari).
// Ini hanya untuk riwayat penjualan (Insight). Daftar "done" tidak ikut dihapus.
export function pruneSales(state) {
  const limit = Date.now() - RETENTION_DAYS * 86400000;
  state.sales = state.sales.filter((s) => s.ts >= limit);
}

// ---------- Baca data (live) ----------

// cb({ state, fromCache }) dipanggil saat pertama dibuka dan setiap data berubah,
// termasuk perubahan dari perangkat lain. Mengembalikan fungsi untuk berhenti.
// onError(error) dipanggil kalau gagal membaca (misalnya tidak punya izin).
export function subscribeState(cb, onError) {
  return onSnapshot(
    stateRef,
    (snap) => {
      const state = normalize(snap.exists() ? snap.data() : null);
      pruneSales(state);
      cb({ state, fromCache: snap.metadata.fromCache });
    },
    (err) => onError && onError(err)
  );
}

// ---------- Ubah data (aman antar perangkat) ----------

// Baca data terbaru dari server, ubah lewat mutator, lalu simpan sebagai satu langkah utuh.
// Kalau ada perangkat lain yang mengubah data di saat bersamaan,
// Firebase otomatis mengulang dengan data terbaru, jadi tidak ada akun yang keluar dua kali.
//
// mutator(state) mengubah state langsung, lalu mengembalikan
//   { write: true,  value: ... }  -> disimpan
//   { write: false, value: ... }  -> tidak disimpan (misalnya stok habis)
//
// Mengembalikan { state, value, wrote }.
export function transact(mutator) {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(stateRef);
    const state = normalize(snap.exists() ? snap.data() : null);
    pruneSales(state);

    const out = mutator(state) || {};

    if (out.write) {
      state.rev = Date.now();
      // JSON bolak-balik membuang nilai undefined yang ditolak Firestore
      tx.set(stateRef, JSON.parse(JSON.stringify(state)));
    }
    return { state, value: out.value, wrote: !!out.write };
  });
}

// ---------- Cadangan manual ----------

export function exportBackup(state) {
  return JSON.stringify(state, null, 2);
}

// Mengembalikan state baru dari teks cadangan, atau null kalau tidak valid
export function importBackup(text) {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== "object" || !raw.stock) return null;
    const state = normalize(raw);
    pruneSales(state);
    return state;
  } catch {
    return null;
  }
}