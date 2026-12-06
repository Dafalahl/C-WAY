# C-WAY — Blind Curve Early Warning System (Web Dashboard & Data Mining)

Dashboard pemantauan real-time dan analitik *data mining* untuk **C-WAY (Sistem Peringatan Dini Kecelakaan Tikungan Buta)** berbasis **IoT (ESP32 + LiDAR Benewake TFS20-L), LoRa P2P 433 MHz, dan Supabase Cloud**.

Proyek ini dioptimalkan pada mata kuliah **Teknologi Sistem Terintegrasi — Pertemuan 14 (Optimasi Kinerja Sistem Terintegrasi)** oleh **Kelompok 4**:
- **Muhammad Dafa Falah Labib** (Coordinator)
- **Salwa Aurelia**

---

## Arsitektur & Struktur Branch

| Branch | Deskripsi | Deployment URL |
| :--- | :--- | :--- |
| **`baseline`** | Kondisi awal sebelum optimasi (Next.js 16.4.6 di Vercel `iad1`) | `https://c-way.vercel.app` |
| **`optimized`** | Versi hasil optimasi multi-lapisan di Cloudflare Workers Edge (`SIN` / `vinext`) | `https://c-way.donateme.workers.dev` |

### Alur Data Sistem Terintegrasi
1. **Edge IoT (`NODE-A` — ESP32 + LiDAR TFS20-L)** mendeteksi jarak & kecepatan kendaraan pada lintasan miniatur 60 cm, menghitung skor risiko dengan *Fuzzy Logic*, mengirim peringatan instan via **LoRa 433 MHz** ke `NODE-B` (layar OLED), serta mengunggah log secara asinkron (FreeRTOS *worker task* di Core 0) ke REST API **Supabase PostgreSQL (`ap-south-1` Mumbai)**.
2. **Edge Web Worker (`Cloudflare Workers SIN`)** melayani aplikasi dashboard dan endpoint `/api/traffic` dengan *multi-layer caching*, *field selection*, dan *incremental polling*.

---

## Tahapan Optimasi (1 Perubahan per Commit/Tag)

Seluruh perubahan pada branch `optimized` dikerjakan bertahap dan diukur ulang pada setiap langkah:

1. **`step-0b-migrasi-cloudflare`** — **Migrasi Infrastruktur ke Edge Computing (Cloudflare Workers + `vinext`)**
   - Memindahkan eksekusi server dari Vercel Serverless (`iad1` — US East) ke Cloudflare Workers Edge (`SIN` — Singapura) sehingga jarak jaringan ke pengguna (Indonesia) dan database Supabase (`ap-south-1` — Mumbai) terpangkas drastis.
2. **`step-1-polling`** — **Incremental Polling (`?since_id=`) & Visibility Pause**
   - Mengubah mekanisme polling 2 detik agar hanya mengambil baris baru sejak `id` terakhir (`?since_id=<id>`) serta menghentikan polling otomatis saat tab browser tidak aktif (`visibilitychange`). Ukuran payload saat tidak ada data baru turun **99,9%** (`17.789 B` → `11 B`).
3. **`step-2-field-selection`** — **Optimasi Query & Payload API (`SELECT` Kolom Spesifik + Reuse Client)**
   - Mengganti `SELECT *` menjadi pemilihan kolom spesifik (`id,created_at,distance_cm,speed_kmh,risk_score,status`) dan menggunakan kembali (*reuse*) instans klien Supabase antar-request. Ukuran payload penuh 100 baris turun **29,2%** (`17.789 B` → `12.589 B`).
4. **`step-3-code-splitting`** — **Frontend Code Splitting & Lazy Loading (`IntersectionObserver`)**
   - Memisahkan pustaka grafik berat `Recharts` (`~361 kB`) ke chunk terpisah dan menunda pemuatannya hingga komponen mendekati area pandang. Bundle JS utama halaman turun **95,1%** (`378,32 kB` → `18,36 kB`), memangkas kerja *main-thread* mobile sebesar **55%** (`2,0 s` → `0,9 s`).
5. **`step-4-edge-caching`** — **Multi-Layer Edge Caching (HTML Shell Cache + API Cache-Aside TTL 2 Detik)**
   - Menambahkan cache HTML dokumen `/` (`TTL 60 s` + `stale-while-revalidate 300 s`) di Worker serta pola *Cache-Aside* berumur `2 detik` pada `/api/traffic` untuk meredam lonjakan query database berulang saat beban puncak tanpa mengurangi kesegaran data real-time.
6. **`step-5-lcp-preload`** — **Eliminasi Waterfall Peta & Preload Tile LCP (`fetchpriority="high"`)**
   - Menghapus rantai *dynamic import* ganda pada `CurveMap`, menyelaraskan soket `preconnect` non-CORS, dan melakukan `preload` tile peta utama untuk menekan LCP mobile ke bawah target `< 2,5 s`.

---

## Ringkasan Hasil Pengukuran (Sebelum vs Sesudah)

### 1. Audit Lighthouse (Median dari 5 Run per Kondisi)

| Metrik | Baseline Vercel (Mobile) | Optimized Cloudflare (Mobile) | Perubahan (Mobile) | Baseline Vercel (Desktop) | Optimized Cloudflare (Desktop) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Performance Score** | 88 | **98** | **+10 poin** | 100 | **99** |
| **LCP** *(target < 2500 ms)* | 3265,8 ms | **2342,7 ms** | **−28,3%** | 747,3 ms | **764,9 ms** |
| **TBT** *(proxy INP < 200 ms)* | 240,0 ms | **19,0 ms** | **−92,1%** | 0 ms | **0 ms** |
| **FCP** | 931,0 ms | **972,5 ms** | +4,5% | 275,9 ms | **319,5 ms** |
| **CLS** *(target < 0,1)* | 0,003 | **0** | **−100%** | 0,0009 | **0,0009** |
| **Speed Index** | 1621,1 ms | **1773,7 ms** | +9,4% | 715,9 ms | **817,2 ms** |
| **Server Response Time** | 28 ms | **177 ms** *(lulus < 200 ms)* | — | 29 ms | **96 ms** *(lulus < 200 ms)* |

### 2. Uji Beban `k6` (2 Menit, Ramping hingga 40 VUs Paralel)

| Metrik | Baseline Vercel | Optimized Cloudflare | Perubahan | Status Target SLA |
| :--- | :---: | :---: | :---: | :---: |
| **API `/api/traffic` — Avg** | 647,89 ms | **184,31 ms** | **−71,6%** | — |
| **API `/api/traffic` — Median** | 524,75 ms | **151,22 ms** | **−71,2%** | — |
| **API `/api/traffic` — p(95)** | 988,73 ms *(Gagal)* | **361,24 ms** | **−63,5%** | **Lulus (`< 500 ms`)** |
| **Halaman `/` — p(95)** | 109,57 ms | **227,21 ms** | — | **Lulus (`< 500 ms`)** |
| **Total HTTP Duration — p(95)** | 912,77 ms | **293,44 ms** | **−67,9%** | **Lulus (`< 500 ms`)** |
| **Throughput (`http_reqs`)** | 14,80 req/s (1789 req) | **15,25 req/s (1850 req)** | **+3,0%** | — |
| **Error Rate (`http_req_failed`)** | 0,00% | **0,00%** | Stabil | **Lulus (`< 1%`)** |

### 3. Efisiensi Payload & Jaringan

| Metrik | Baseline | Optimized | Penghematan |
| :--- | :---: | :---: | :---: |
| **Ukuran Payload Penuh `/api/traffic` (100 baris)** | 17.789 B | **12.589 B** | **−29,2%** |
| **Ukuran Payload Polling Saat Idle (`?since_id=`)** | 17.789 B | **11 B** | **−99,94%** |
| **Transfer Polling per Menit (1 Tab, Uncompressed)** | ~533,7 KB/menit | **~0,33 KB/menit** | **−99,94%** |
| **Ukuran Bundle Utama Halaman (`page-*.js`)** | 378,32 kB | **18,36 kB** | **−95,1%** |

---

## Menjalankan Proyek Secara Lokal

1. **Instalasi dependensi**:
   ```bash
   npm install
   ```
2. **Konfigurasi Environment Variables** (`.env.local`):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<your-server-key>
   ```
3. **Mode Pengembangan**:
   - Next.js standar: `npm run dev`
   - Vite / `vinext` (Cloudflare runtime): `npm run dev:vinext`
4. **Build & Deploy ke Cloudflare Workers**:
   ```bash
   npm run build:vinext
   npm run deploy:vinext
   ```
