# PingATAR

PingATAR, Tauri v2 tabanli bir masaustu ping izleme uygulamasidir.
React + TypeScript arayuzu ile host durumlarini canli izler, Rust backend ile ping olcumlerini yapar,
sonuclari SQLite veritabanina ve session log dosyalarina yazar.

## Surum Bilgisi

- Uygulama surumu: `0.1.0`
- Uygulama kimligi: `me.bykemalh.pingatar`
- Surum dosyalari:
  - `package.json`
  - `src-tauri/Cargo.toml`
  - `src-tauri/tauri.conf.json`

## Ana Ozellikler

- Host ekleme, guncelleme, silme
- Tek host veya tum hostlar icin start/stop
- Canli status, latency, packet loss takibi
- Host detay paneli (latency gecmisi + son loglar)
- Subnet bazli bolum eslestirme
- Notlar ve bildirimler
- JSON/CSV import-export
- Basit PDF rapor export
- Header gizle/goster, fullscreen, 1/2/3/4 bolmeli tablo

## Teknoloji Yigini

- Frontend: React 19, TypeScript, Vite 7, TailwindCSS
- State: Zustand
- Backend: Rust, Tauri 2
- Ping engine: `surge-ping`
- Kalici veri: SQLite (`rusqlite` bundled)

## Gereksinimler (Tum Platformlar)

Asagidaki araclar tum sistemlerde gereklidir:

1. Git
2. Node.js `20+` (onerilen LTS)
3. `pnpm` (proje komutlari `pnpm` ile tanimlidir)
4. Rust stable toolchain (`rustup`, `cargo`)

`pnpm` kurulum icin (onerilen):

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

Rust kurulum:

```bash
curl https://sh.rustup.rs -sSf | sh
rustup default stable
```

## Platforma Gore Ek Gereksinimler

### Windows

- Windows 10/11
- Microsoft Visual Studio C++ Build Tools (Desktop development with C++)
- Microsoft Edge WebView2 Runtime

Not:
- Tauri masaustu derlemesi icin MSVC toolchain gereklidir.
- Installer hedeflerine gore ek araclar gerekebilir (ornegin MSI icin WiX).

### Linux

Dagitimina gore Tauri/WebKit bagimliliklari gereklidir.

Ubuntu/Debian (ornek):

```bash
sudo apt update
sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  patchelf
```

Eger `libwebkit2gtk-4.1-dev` yoksa, bazi dagitimlarda `libwebkit2gtk-4.0-dev` kullanilir.

Fedora (ornek):

```bash
sudo dnf install -y \
  webkit2gtk4.1-devel \
  gtk3-devel \
  libappindicator-gtk3-devel \
  librsvg2-devel \
  patchelf
```

### macOS

- macOS 12+
- Xcode Command Line Tools

Kurulum:

```bash
xcode-select --install
```

Not:
- Sadece lokal calistirma icin Command Line Tools yeterlidir.
- Signed/notarized dagitim icin Apple gelistirici sertifikasi gerekir.

## Kurulum

```bash
git clone <repo-url>
cd PingATAR
pnpm install
```

## Gelistirme Modunda Calistirma

Frontend (sadece web):

```bash
pnpm dev
```

Desktop (Tauri + React birlikte):

```bash
pnpm tauri dev
```

## Derleme (Build)

### Frontend build

```bash
pnpm build
```

Uretilen dosyalar: `dist/`

### Desktop bundle

```bash
pnpm tauri build
```

Uretilen paketler: `src-tauri/target/release/bundle/`

Platforma gore cikti tipleri degisir:
- Windows: `.exe`, `.msi` (hedefe gore)
- Linux: `.deb`, `.AppImage`, vb.
- macOS: `.app`, `.dmg`

## Runtime Veri Konumlari

Uygulama calisirken kalici veriler app data dizinine yazilir:

- SQLite: `pingatar.db`
- Session loglar: `session-logs/*.txt`

Tipik konumlar:

- Windows: `%APPDATA%/me.bykemalh.pingatar`
- Linux: `~/.local/share/me.bykemalh.pingatar`
- macOS: `~/Library/Application Support/me.bykemalh.pingatar`

## Siklikla Karsilasilan Durumlar

1. `pnpm` bulunamiyor
   - `corepack enable` ve `corepack prepare pnpm@latest --activate` calistirin.

2. Linux derlemede WebKit/GTK hatasi
   - Yukaridaki Linux bagimliliklarini kurun.

3. Ping olcumu yapilamiyor
   - Bazi sistemlerde ICMP icin admin/root veya raw socket izni gerekebilir.

4. Build sirasinda "chunk larger than 500 kB" uyarisi
   - Bu su an bilinen bir bundle boyutu uyarisidir; uygulama yine de build olur.

## Hizli Komut Ozeti

```bash
pnpm install
pnpm dev
pnpm tauri dev
pnpm build
pnpm tauri build
```
