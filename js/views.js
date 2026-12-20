// views.js
// ==========================================================
// views.js
// Tampilan tiap tab. Hanya membuat HTML dari data.
// Aksi tombol (data-action) dijalankan oleh app.js.
// ==========================================================

import { PACKAGES, LOW_STOCK_LIMIT, PLACEHOLDERS } from "./config.js";
import {
  esc,
  formatRupiah,
  formatDateTimeShort,
  fillTemplate,
  lastDays,
  contactName,
} from "./utils.js";
import {
  getState,
  stockCount,
  emptyPackages,
  findSale,
  salesOn,
  todayKey,
  recapFor,
  soldTodayByPackage,
  accountListFor,
} from "./store.js";

// Kondisi tampilan yang tidak perlu disimpan permanen
export const ui = {
  tab: "ambil",
  shownId: null,       // akun yang sedang ditampilkan teksnya
  armedId: null,       // tombol yang sedang menunggu konfirmasi "Yakin?"
  daySel: null,        // hari yang dipilih di tab Insight
  notice: "",          // pesan hasil refill di tab Stok
  soldOpen: new Set(), // paket yang daftar terjualnya sedang dibuka
};

// Judul dan subjudul tiap tab (dipakai topbar)
export const TAB_META = {
  ambil: { title: "Ambil Akun", sub: "Pilih paket yang dibeli customer" },
  stok: { title: "Stok", sub: "Refill stok akun dari admin" },
  insight: { title: "Insight", sub: "Rekap penjualan harian" },
  setting: { title: "Setting", sub: "Harga, garansi, dan template teks" },
};

const ICON_WARN =
  '<svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/></svg>';
const ICON_COPY =
  '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>';

// Tombol dua tahap: tap pertama berubah jadi "Yakin?", tap kedua baru dijalankan
function confirmBtn(action, id, label, confirmLabel) {
  const armed = ui.armedId === id;
  return `<button class="btn btn-sm ${armed ? "btn-confirm" : "btn-ghost"}"
            data-action="${action}" data-id="${esc(id)}">${armed ? confirmLabel : label}</button>`;
}

// ---------- Tab: Ambil Akun ----------

function saleRow(sale) {
  return `
    <div class="list-row">
      <div class="list-main">
        <div class="list-title">Paket ${sale.pkg} · ${esc(sale.email)}</div>
        <div class="list-sub">${formatDateTimeShort(sale.ts)} · ${formatRupiah(sale.price)}</div>
      </div>
      <button class="btn btn-ghost btn-sm" data-action="show" data-id="${esc(sale.id)}">Lihat</button>
      ${confirmBtn("return", sale.id, "Kembalikan", "Yakin?")}
    </div>`;
}

function viewAmbil() {
  const { settings } = getState();
  const empty = emptyPackages();
  let html = "";

  if (empty.length) {
    html += `<div class="alert">${ICON_WARN}<div>Stok habis: Paket ${empty.join(", ")}.
      Minta restock ke admin, lalu isi di tab <b>Stok</b>.</div></div>`;
  }

  // Kartu paket
  html += `<div class="card"><div class="pkg-grid">`;
  for (const p of PACKAGES) {
    const n = stockCount(p);
    const cls = n === 0 ? "empty" : n <= LOW_STOCK_LIMIT ? "low" : "";
    const label =
      n === 0 ? "Habis, refill dulu" : `Stok: ${n}${n <= LOW_STOCK_LIMIT ? " (menipis)" : ""}`;
    html += `
      <button class="pkg-card" data-action="take" data-pkg="${p}" ${n ? "" : "disabled"}>
        <span class="pkg-name">Paket ${p}</span>
        <span class="pkg-price">${formatRupiah(settings.prices[p])}</span>
        <span class="pkg-meta">Garansi ${settings.warranty[p]} bulan</span>
        <span class="pkg-stock ${cls}">${label}</span>
      </button>`;
  }
  html += `</div></div>`;

  // Hasil ambil akun: nama kontak (paling atas), info login, invoice garansi
  const cur = ui.shownId ? findSale(ui.shownId) : null;
  if (cur) {
    html += `
      <div class="card" id="res" style="scroll-margin-top:16px">
        <div class="card-head">
          <div>
            <div class="card-title">Paket ${cur.pkg}</div>
            <div class="card-sub">${esc(cur.email)}</div>
          </div>
          ${confirmBtn("return", cur.id, "Kembalikan akun", "Yakin kembalikan?")}
        </div>

        <div class="codebox">
          <div class="codebox-head">
            <span class="codebox-title">Teks 3 · Nama kontak (garansi sampai)</span>
            <button class="btn btn-sm" data-action="copy-contact">${ICON_COPY} Copy</button>
          </div>
          <pre>${esc(contactName(cur))}</pre>
        </div>

        <div class="codebox">
          <div class="codebox-head">
            <span class="codebox-title">Teks 1 · Info login</span>
            <button class="btn btn-sm" data-action="copy-login">${ICON_COPY} Copy</button>
          </div>
          <pre>${esc(fillTemplate(settings.templateLogin, cur, settings.password))}</pre>
        </div>

        <div class="codebox" style="margin-bottom:0">
          <div class="codebox-head">
            <span class="codebox-title">Teks 2 · Invoice garansi</span>
            <button class="btn btn-sm" data-action="copy-invoice">${ICON_COPY} Copy</button>
          </div>
          <pre>${esc(fillTemplate(settings.templateInvoice, cur, settings.password))}</pre>
        </div>
      </div>`;
  }

  // Terjual hari ini (terbaru di atas)
  const today = salesOn(todayKey()).reverse();
  html += `
    <div class="card">
      <div class="card-head">
        <div class="card-title">Terjual hari ini</div>
        <span class="badge">${today.length}</span>
      </div>
      ${today.length ? today.map(saleRow).join("") : '<div class="empty-note">Belum ada penjualan hari ini.</div>'}
    </div>`;

  return html;
}

// ---------- Tab: Stok ----------

// Panel daftar akun satu paket: yang terjual hari ini diberi "(done)",
// sisa stok yang belum terjual tetap ditampilkan tanpa tanda.
function soldPanel(p) {
  const { sold, stock, text } = accountListFor(p);
  const total = sold.length + stock.length;
  const open = ui.soldOpen.has(p);

  return `
    <div class="codebox ${open ? "" : "hidden"}" id="sold-${p}" style="margin:14px 0 0">
      ${
        total
          ? `<div class="codebox-head">
               <span class="codebox-title">Daftar akun · ${sold.length} done dari ${total}</span>
               <button class="btn btn-sm" data-action="copy-sold" data-pkg="${p}">${ICON_COPY} Copy</button>
             </div>
             <pre>${esc(text)}</pre>`
          : '<div class="empty-note">Belum ada akun di paket ini.</div>'
      }
    </div>`;
}

function viewStok() {
  let html = "";

  if (ui.notice) {
    html += `<div class="alert alert-success">${esc(ui.notice)}</div>`;
  }

  for (const p of PACKAGES) {
    const n = stockCount(p);
    const list = getState().stock[p];
    const soldCount = soldTodayByPackage(p).length;
    const open = ui.soldOpen.has(p);

    html += `
      <div class="card">
        <div class="card-head">
          <div class="card-title">Paket ${p}</div>
          <span class="badge ${n === 0 ? "badge-empty" : n <= LOW_STOCK_LIMIT ? "badge-warn" : ""}">
            ${n === 0 ? "HABIS" : n + " akun"}
          </span>
        </div>

        <div class="field">
          <label class="label" for="add-${p}">Refill: paste stok dari admin (satu akun per baris)</label>
          <textarea class="textarea" id="add-${p}"
            placeholder="areawall@cream.pink&#10;cubgate@cream.pink&#10;westaxe@cream.pink"></textarea>
        </div>

        <div class="row">
          <button class="btn btn-sm" data-action="add-stock" data-pkg="${p}">Tambah stok</button>
          <button class="btn btn-ghost btn-sm" data-action="toggle-sold" data-pkg="${p}">
            ${open ? "Tutup daftar terjual" : `Lihat terjual (${soldCount})`}
          </button>
        </div>

        ${soldPanel(p)}

        ${
          n
            ? `<details class="fold"><summary>Lihat daftar stok (${n})</summary>
                 <pre>${esc(list.join("\n"))}</pre></details>`
            : ""
        }
      </div>`;
  }
  return html;
}

// ---------- Tab: Insight ----------

function viewInsight() {
  const days = lastDays(7);
  if (!ui.daySel || !days.includes(ui.daySel)) ui.daySel = days[0];
  const r = recapFor(ui.daySel);

  return `
    <div class="card">
      <div class="field" style="margin-bottom:0">
        <label class="label" for="daySelect">Pilih hari (riwayat 7 hari terakhir)</label>
        <select class="select" id="daySelect">
          ${days
            .map(
              (d, i) =>
                `<option value="${d}" ${d === ui.daySel ? "selected" : ""}>${i === 0 ? "Hari ini · " : ""}${d}</option>`
            )
            .join("")}
        </select>
      </div>
    </div>

    <div class="stats">
      <div class="stat">
        <div class="stat-label">Pendapatan</div>
        <div class="stat-value">${formatRupiah(r.total)}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Customer</div>
        <div class="stat-value">${r.count}</div>
      </div>
    </div>

    <div class="card">
      <div class="codebox" style="margin-bottom:0">
        <div class="codebox-head">
          <span class="codebox-title">Rekap siap copy</span>
          <button class="btn btn-sm" data-action="copy-recap">${ICON_COPY} Copy</button>
        </div>
        <pre>${esc(r.text)}</pre>
      </div>
    </div>

    <p class="muted" style="font-size:13px">
      Rekap hari ini mulai dari nol tiap jam 00.00. Data lebih dari 7 hari dihapus otomatis.
    </p>`;
}

// ---------- Tab: Setting ----------

function viewSetting() {
  const s = getState().settings;
  const resetArmed = ui.armedId === "tpl";
  const restoreArmed = ui.armedId === "restore";

  return `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px">Password akun</div>
      <input class="input" id="set-password" value="${esc(s.password)}">
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:4px">Nomor customer berikutnya</div>
      <p class="card-sub" style="margin-bottom:12px">
        Dipakai di nama kontak (contoh: cus ${esc(s.nextCust)} 30k). Naik otomatis tiap ambil akun.
        Ubah di sini kalau mau mulai dari angka lain.
      </p>
      <input class="input" type="number" inputmode="numeric" min="0"
        id="set-next-cust" value="${s.nextCust}">
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px">Harga dan garansi per paket</div>
      ${PACKAGES.map(
        (p) => `
        <div class="grid-2" style="margin-bottom:10px">
          <div>
            <label class="label" for="set-price-${p}">Paket ${p} · harga (Rp)</label>
            <input class="input" type="number" inputmode="numeric" min="0"
              id="set-price-${p}" value="${s.prices[p]}">
          </div>
          <div>
            <label class="label" for="set-warranty-${p}">Garansi (bulan)</label>
            <input class="input" type="number" inputmode="numeric" min="1"
              id="set-warranty-${p}" value="${s.warranty[p]}">
          </div>
        </div>`
      ).join("")}
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:4px">Template teks</div>
      <p class="card-sub" style="margin-bottom:14px">
        Kode otomatis: ${PLACEHOLDERS.map((c) => `<code>${c}</code>`).join(" ")}
      </p>
      <div class="field">
        <label class="label" for="set-tpl-login">Teks 1 · Info login</label>
        <textarea class="textarea textarea-lg" id="set-tpl-login">${esc(s.templateLogin)}</textarea>
      </div>
      <div class="field" style="margin-bottom:0">
        <label class="label" for="set-tpl-invoice">Teks 2 · Invoice garansi</label>
        <textarea class="textarea textarea-lg" id="set-tpl-invoice">${esc(s.templateInvoice)}</textarea>
      </div>
    </div>

    <div class="row" style="margin-bottom:16px">
      <button class="btn" data-action="save-settings">Simpan pengaturan</button>
      <button class="btn btn-ghost ${resetArmed ? "btn-confirm" : ""}" data-action="reset-templates" data-id="tpl">
        ${resetArmed ? "Yakin reset template?" : "Reset template"}
      </button>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:4px">Cadangan data</div>
      <p class="card-sub" style="margin-bottom:12px">
        Data tersimpan di server dan tersinkron di semua perangkat. Tetap simpan salinan cadangan
        di tempat aman (misalnya catatan WA) sebagai jaga-jaga.
      </p>
      <div class="row" style="margin-bottom:12px">
        <button class="btn btn-ghost btn-sm" data-action="backup-copy">Salin cadangan</button>
      </div>
      <div class="field">
        <label class="label" for="backupText">Pulihkan: paste teks cadangan di sini</label>
        <textarea class="textarea" id="backupText" placeholder="Paste teks cadangan..."></textarea>
      </div>
      <button class="btn btn-ghost btn-sm ${restoreArmed ? "btn-confirm" : ""}" data-action="backup-restore" data-id="restore">
        ${restoreArmed ? "Yakin? Data sekarang akan diganti" : "Pulihkan data"}
      </button>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:4px">Akun</div>
      <p class="card-sub" style="margin-bottom:12px">
        Keluar dari aplikasi di perangkat ini. Data tetap aman di server.
      </p>
      ${confirmBtn("logout", "logout", "Keluar", "Yakin keluar?")}
    </div>`;
}

// ---------- Pintu utama ----------

const VIEWS = {
  ambil: viewAmbil,
  stok: viewStok,
  insight: viewInsight,
  setting: viewSetting,
};

export function renderView(tab) {
  return VIEWS[tab]();
}