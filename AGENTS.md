# PingATAR Agent Reference

Bu dosya, PingATAR projesinde calisan gelistiriciler ve AI ajanlari icin teknik referanstir.

## Proje Kimligi

- Uygulama adi: PingATAR
- Uygulama tipi: Tauri v2 masaustu ping monitoru
- Surum: 0.1.0
- Uygulama kimligi: `me.bykemalh.pingatar`

## Surum Kaynaklari

Surum guncellemesi yaparken asagidaki 3 dosya birlikte guncellenmelidir:

1. `package.json` -> `version`
2. `src-tauri/Cargo.toml` -> `package.version`
3. `src-tauri/tauri.conf.json` -> `version`

## Teknoloji Yigini

- Frontend: React 19 + TypeScript + Vite 7 + TailwindCSS
- State yonetimi: Zustand
- UI ikonlari: Lucide React
- Backend: Rust + Tauri 2
- Ping motoru: `surge-ping`
- Kalici veri: SQLite (`rusqlite`, bundled)
- Log oturumlari: JSON satir formatinda text dosyalari

## Yapi ve Moduller

- `src/App.tsx`: Ust seviye layout, header kontrolleri, modal ac/kapa, fullscreen ve tablo bolme ayari.
- `src/components/pages/hosts-page.tsx`: Host tablosu.
  - `1 bolme`: Tum alanlari gosteren detayli satir tablosu.
  - `2/3/4 bolme`: `status`, `label`, `ip`, `latency` odakli kompakt gorunum.
- `src/components/hosts/host-detail-sheet.tsx`: Satir tiklandiginda acilan detay paneli, grafik ve son loglar.
- `src/store/use-pingatar-store.ts`: Uygulama durumu, aksiyonlar, bildirimler, tema, filtreler.
- `src/lib/api.ts`: Tauri command wrapper katmani.
- `src-tauri/src/lib.rs`: Tum Tauri command tanimlari ve uygulama setup.
- `src-tauri/src/monitor.rs`: Host bazli async ping dongusu ve event yayinlari.
- `src-tauri/src/db.rs`: SQLite schema, CRUD, import/export, rapor, metrik hesaplama.
- `src-tauri/src/session_logger.rs`: Oturum dosyasi olusturma, log satiri append ve son satir okuma.

## Temel Ozellikler

- Host ekleme/guncelleme/silme
- Tek host veya tum hostlar icin start/stop
- Canli ping loglari ve aktif log oturumu
- Host detay paneli (latency gecmisi + son 20 log)
- Subnet bazli bolum eslestirme
- Notlar ve bildirimler
- JSON/CSV import-export (host ve history)
- Basit PDF rapor export
- Header gizle/goster, fullscreen, tablo kolon bolme (1/2/3/4)

## Veri ve Sinirlar

- Host limiti: 500 (`MAX_HOSTS`)
- Ping araligi: 1..300 saniye
- Payload boyutu: 8..1400 byte
- `get_recent_logs` limit araligi: 1..5000 (varsayilan 300)
- `get_live_log_lines` limit araligi: 1..5000 (backend varsayilan 20)

## Runtime Davranisi

1. Uygulama acilisinda:
   - App data dizini olusturulur.
   - `pingatar.db` acilir/olusturulur.
   - Session logger yeni oturum dosyasi acabilir.
   - Kayitli monitor ayarlari yuklenir.
   - Monitoring acik hostlar otomatik baslatilir.
2. Her host icin ayri async ping dongusu calisir.
3. Her olcumde:
   - DB host metrikleri ve `ping_results` tablosu guncellenir.
   - Frontend'e `host-updated` eventi gonderilir.
   - Session log satiri yazilir ve `log-line` eventi gonderilir.

## Kalici Dosyalar

- SQLite: `<app_data_dir>/pingatar.db`
- Session loglar: `<app_data_dir>/session-logs/*.txt`

Tipik app data konumlari:

- Windows: `%APPDATA%/me.bykemalh.pingatar`
- Linux: `~/.local/share/me.bykemalh.pingatar`
- macOS: `~/Library/Application Support/me.bykemalh.pingatar`

## Agent Icin Degisiklik Kontrol Listesi

- Yeni backend command eklersen:
  - `src-tauri/src/lib.rs` command fonksiyonu + `invoke_handler`
  - `src/lib/api.ts` wrapper
  - Gerekirse `src/lib/types.ts` tipleri
  - Gerekirse store aksiyonlari
- Host veri modeli degisirse:
  - Rust model (`src-tauri/src/models.rs`)
  - DB schema/mapper (`src-tauri/src/db.rs`)
  - TS model (`src/lib/types.ts`)
  - UI kolonlari/store kullanimi
- Surum bump yaparken 3 surum dosyasini senkron tut.

## Derleme Komut Ozeti

- Bagimlilik kur: `pnpm install`
- Frontend dev: `pnpm dev`
- Desktop dev: `pnpm tauri dev`
- Frontend build: `pnpm build`
- Desktop bundle: `pnpm tauri build`

## Notlar

- Linux/macOS/Windows tarafinda ICMP izinleri ortama gore farkli olabilir.
- Bazi sistemlerde ping icin ek yetki (admin/root veya raw socket yetkisi) gerekebilir.
- Uretim buildinde bundle boyutu uyarisi alinabilir; kod bolme daha sonra optimize edilebilir.
