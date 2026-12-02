# DESIGN.md — Sistem Monitoring Kedaluwarsa Bahan Makanan (FEFO Ledger)

## Phase 0: Brief
- **Subject:** Sistem Monitoring Kedaluwarsa Bahan Makanan untuk UMKM Makanan dan Minuman (terhubung penuh ke REST API `https://be-manpro-production.up.railway.app` berdasarkan `openapi.json` v1.0.0).
- **Audience:** Pemilik UMKM (`pemilik`) dan staf dapur/gudang (`karyawan`) yang memantau masa simpan bahan baku secara FEFO (First Expired, First Out).
- **Job of the Site:** Menyajikan status kedaluwarsa batch secara instan dalam < 3 detik, menghubungkan seluruh 17 endpoint API (autentikasi OAuth2, health probe, master bahan, batch FEFO, monitoring ringkasan, pengaturan ambang pengingat, dan audit log keamanan) dengan layer API client dan error handling yang presisi.
- **Language:** Bahasa Indonesia (sesuai domain API dan prompt).
- **Stack:** **Next.js (App Router, TypeScript)** — dipilih karena aplikasi memiliki rute dinamis (`/ingredients/[id]`), form CRUD interaktif, autentikasi token, dan kebutuhan SSR metadata/SEO per halaman sekaligus performa produksi optimal.

---

## Phase 1: Concept Exploration (3 Territories)

| Kriteria | A. Day-Dot & Cold-Room Ledger (Material) | B. Shelf-Life Chronometer (Process) | C. Kartu Kendali Gudang (Place/Culture) |
|---|---|---|---|
| **Idea** | Setiap bahan dan batch adalah label tanggal dapur (*day-dot*) yang tersusun di rak pendingin berdasarkan urutan FEFO: dari yang lewat masa simpan di kiri hingga stok aman di kanan. | Seluruh sistem bekerja sebagai kronometer hitung mundur masa simpan, di mana setiap batch memiliki jarum sisa hari yang bergerak mendekati garis ambang pengingat. | Halaman diorganisasi seperti papan kartu kendali stok fisik gudang UMKM dengan stempel inspeksi dan catatan mutasi. |
| **Anchor** | Praktik dapur komersial F&B: stempel kode batch, label sisa hari, dan aturan pengeluaran barang FEFO (*First Expired, First Out*). | Perhitungan deterministik `days_remaining` dan `reminder_days_threshold` pada API monitoring. | Administrasi gudang bahan pangan harian di UMKM kuliner Indonesia. |
| **Layout** | Grid arsitektural 12 kolom dengan garis pemisah tipis, daftar indeks tabular FEFO, dan mistar horizon kedaluwarsa. | Radial/linear chronometer di hero + tabel kronologis. | Kolom kartu fisik dengan tab indeks di atas. |
| **Motion Verb** | **Stamp & Settle** (ketukan cepat lalu mengunci posisi, seperti stempel tanggal batch yang menekan label lalu tersusun rapi). | **Tick & Drift** (detak stabil dengan penyusutan progresif). | **Clip & Flip** (menyelipkan dan membalik kartu stok). |
| **Signature** | **Mistar Horizon FEFO (FEFO Shelf-Horizon Ruler)**: garis waktu interaktif yang memetakan seluruh batch dari `KEDALUWARSA` → `MENDEKATI_KEDALUWARSA` (zona batas `reminder_days_threshold`) → `AMAN`, lengkap dengan jarum waktu aktif yang tetap berdetak halus saat diam. | Dial kronometer raksasa yang terhubung scroll. | Tumpukan kartu yang tersortir ulang saat filter status berubah. |
| **Screenshot** | Header empat sudut presisi + tipografi display Archivo lebar + Mistar Horizon FEFO dengan angka tabular sisa hari (`-03H`, `+02H`, `+45H`) dan lencana status day-dot. | Angka hitung mundur raksasa di tengah dial. | Papan kartu stok berjajar. |
| **O / F / Fe / P** | **4 / 5 / 5 / 1** | 3 / 4 / 4 / 2 | 3 / 4 / 5 / 2 |

**Keputusan:** Pilih **Konsep A (Day-Dot & Cold-Room Ledger)** dengan sentuhan **kartu inspeksi detail batch** dari Konsep C pada halaman detail bahan (`/ingredients/[id]`) dan halaman 404 (*Batch Tidak Ditemukan*). Portability = 1 karena aturan layout, skala angka sisa hari, mistar FEFO, dan kode warna status hanya bermakna untuk logistik bahan pangan mudah rusak.

### Concept Card
```text
Idea:        Setiap bahan baku dan batch adalah label stempel dapur yang tersusun pada garis waktu FEFO dari kedaluwarsa hingga aman.
Metaphor:    Rak pendingin & stempel tanggal kedaluwarsa dapur profesional (Day-Dot & Cold-Room Ledger).
Signature:   Mistar Horizon FEFO: penggaris kronologis interaktif yang memetakan sisa hari batch terhadap ambang pengingat global, dengan jarum telemetri yang terus bernapas saat diam.
Emotion:     Tenang, terukur, sigap, seperti inspeksi dapur bersih sebelum jam operasional dimulai.
Motion verb: Stamp and settle (mengetuk cepat dengan presisi mekanis lalu mengunci di baris FEFO).
Screenshot:  Frame penuh dengan tipografi display Archivo, mistar horizon FEFO berlapis garis ukur, angka tabular sisa hari berlabel status, dan indikator koneksi backend real-time.
```

---

## Phase 2: Art Direction System

### Palette (Cold-Room Enamel & Day-Dot Signal)
- `--c-bg`: `#F3F5F4` (Cold-room porcelain / stainless enamel off-white — bukan cream/terracotta)
- `--c-surface`: `#FFFFFF` (Clean prep-card surface untuk area tabel & modal)
- `--c-fg`: `#0D1110` (Cast-iron ink, kontras > 15:1 pada `--c-bg`)
- `--c-muted`: `#4E5855` (Stainless slate muted, kontras ~6.8:1 pada `--c-bg`, lolos AA/AAA)
- `--c-line`: `rgba(13, 17, 16, 0.14)` (Etched hairline dividers)
- `--c-accent`: `#0F766E` (Cold-steel teal — aksen interaktif utama, kontras > 5.2:1 pada putih/off-white)
- `--c-curtain`: `#0D1110` (Tirai transisi halaman)
- **Status Day-Dot Semantic Tokens (AA compliant):**
  - `AMAN`: ink `#14532D`, bg `#DCFCE7`, border `#86EFAC`
  - `MENDEKATI_KEDALUWARSA`: ink `#7C2D12`, bg `#FFEDD5`, border `#FDBA74`
  - `KEDALUWARSA`: ink `#7F1D1D`, bg `#FEE2E2`, border `#FCA5A5`

### Typography (3 Roles, Self-hosted via `next/font/google`)
- **Display (`--f-display`):** `Archivo` (variable weight `400..900` & width `62..125`) — karakter industrial-stencil dapur/kemasan pangan, dipakai untuk judul hero, penanda halaman, dan angka metrik besar. Tracking `-0.04em` di ukuran mega/xl, line-height `0.88`.
- **Body & UI (`--f-body`):** `Instrument Sans` (`400`, `500`, `600`, `700`) — geometris bersih dan sangat terbaca untuk bahasa Indonesia di label form, tabel, dan pesan error. Ukuran body `16px–17px`, line-height `1.5`.
- **Data / Telemetry (`--f-mono`):** `IBM Plex Mono` (`400`, `500`, `600`) — khusus angka `tabular-nums`, kode batch (`BCH-001`), format tanggal `YYYY-MM-DD`, `days_remaining`, dan audit JSON.

### Fluid Scale
- `--t-mega`: `clamp(3.25rem, 1.1rem + 9vw, 9.5rem)`
- `--t-xl`: `clamp(2.25rem, 1.2rem + 4vw, 4.75rem)`
- `--t-l`: `clamp(1.5rem, 1.15rem + 1.5vw, 2.5rem)`
- `--t-m`: `clamp(1.15rem, 1.05rem + 0.45vw, 1.4rem)`
- `--t-body`: `clamp(0.975rem, 0.94rem + 0.18vw, 1.0625rem)`
- `--t-s`: `0.875rem`
- `--t-xs`: `0.75rem`

### Grid, Rhythm & Shape
- **Grid:** 12 kolom pada desktop (`--gutter: clamp(1rem, 0.6rem + 1.8vw, 2.5rem)`), 4 kolom pada mobile (`390px`).
- **Garis Vertikal Utama:** Kolom 1 (label/indeks), Kolom 4 (konten/tabel utama), Kolom 9 (aksi/telemetri sekunder).
- **Shape:** Satu aturan sudut konsisten `--radius: 4px` (tegas seperti label kemasan terpotong rapi; pill `999px` hanya untuk lencana status *day-dot* agar langsung terbedakan sebagai tag fisik).
- **Motion Language:** Easing `expo.out` (pintu pendingin terbuka cepat dan berhenti halus), `expo.inOut` untuk tirai transisi, `power3.out` untuk respons hover (`<= 0.35s`). Idle state: jarum telemetri pada Mistar Horizon FEFO dan titik pulsa `health` bergerak halus pada satu `gsap.ticker`, berhenti di luar viewport dan mati total saat `prefers-reduced-motion: reduce`.

### Composition Plan per Section (Home `/`)
1. **Top Corner Telemetry Bar (`Header`):** Kiri: Identitas brand + tautan beranda; Tengah-kanan: Navigasi utama (`Monitoring`, `Batch FEFO`, `Bahan Baku`, `Pengaturan`, `Audit Log` — disesuaikan peran); Kanan: Status API Live + User chip / tombol `Masuk`.
2. **Hero & Live Health Band (Poster + Statement + Data):** Judul display `Archivo` yang tegas + ringkasan singkat + panel status `GET /api/v1/health` langsung dari Railway + CTA aksi cepat.
3. **Signature Moment — Mistar Horizon FEFO (Horizontal Chronological Ruler):** Skala waktu interaktif dari kedaluwarsa (`< 0 hari`), zona ambang pengingat (`0 .. reminder_days_threshold`), hingga aman (`> threshold`), menampilkan pin batch aktual (saat masuk) atau simulasi interaktif terlabel jelas (saat belum masuk) + jarum jam operasional aktif.
4. **Ringkasan Monitoring & Antrean Prioritas (Asymmetric Pair / Index Ledger):** 4 angka tabular (`Total Batch`, `Kedaluwarsa`, `Mendekati`, `Aman`) di kiri, daftar prioritas `expired_items` dan `nearing_expiry_items` dengan aksi edit/hapus langsung di kanan.
5. **Footer Finale:** Identitas sistem, tautan ke seluruh modul + link Swagger/Backend base URL, ringkasan peran aktif & hak cipta.

### Genericness Test
- *Apakah model generik akan menghasilkan ini?* Tidak. Model generik akan membuat sidebar abu-abu gelap dengan 4 kartu putih `rounded-xl shadow-sm` dan chart bulat generik. Di sini kita memakai bahasa visual **Cold-Room Porcelain & Day-Dot Ledger**, tipografi **Archivo + Instrument Sans + IBM Plex Mono**, Mistar Horizon FEFO dengan jarum idle ticker, dan transisi tirai terintegrasi di semua 7 rute aplikasi.
