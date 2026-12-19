# Panduan Rilis ke Google Play Store (Signed `.aab`)

Workflow **`.github/workflows/build-aab-release.yml`** sudah disiapkan untuk membangun file **`MLBB-SERVER-PING-release.aab`** bertanda tangan yang menargetkan **Android 16 (API 36)** menggunakan **Capacitor 8** dan **Java 21**.

---

## 1. Buat Upload Keystore (`.jks`)

Jalankan perintah ini sekali saja di komputer (butuh `keytool` dari JDK):

```bash
keytool -genkey -v -keystore upload-keystore.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Simpan file `upload-keystore.jks` dan password-nya di tempat yang aman (jangan pernah di-commit ke GitHub!).

Lalu ubah file keystore ke format Base64:

- **Linux / macOS:**
  ```bash
  base64 -w 0 upload-keystore.jks
  ```
- **Windows (PowerShell):**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-keystore.jks"))
  ```

---

## 2. Tambahkan 4 GitHub Secrets

Di repo GitHub Anda, buka **Settings → Secrets and variables → Actions → New repository secret**, lalu tambahkan:

| Nama Secret | Isi |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Hasil Base64 dari `upload-keystore.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | Password keystore |
| `ANDROID_KEY_ALIAS` | Alias key (contoh: `upload`) |
| `ANDROID_KEY_PASSWORD` | Password key |

---

## 3. Jalankan Build `.aab`

1. Buka tab **Actions** di repo GitHub Anda.
2. Pilih workflow **Build Play Store AAB (Release)**.
3. Klik **Run workflow**, isi `version_name` (mis. `1.0.0`) dan biarkan `version_code` kosong (otomatis naik memakai nomor run), atau buat git tag `v1.0.0`.
4. Setelah sukses (centang hijau), unduh artifact **`MLBB-SERVER-PING-AAB-RELEASE`** yang berisi **`MLBB-SERVER-PING-release.aab`**.

---

## 4. Checklist Sebelum Upload ke Play Console

- **Target API:** Sudah menggunakan Capacitor 8 (`compileSdkVersion 36`, `targetSdkVersion 36`).
- **Nama & Hak Merek:** Tambahkan penjelasan bahwa aplikasi ini alat bantu *unofficial* / tidak berafiliasi dengan Moonton (mis. *"Server Ping Tool for MLBB"*).
- **Deklarasi Foreground Service (`specialUse`):** Siapkan video demo singkat yang memperlihatkan gelembung ping melayang saat bermain/di home screen, untuk diunggah ke formulir *App content → Foreground service permissions*.
- **Aset Toko:** Ikon `512×512 PNG`, Feature Graphic `1024×500 PNG`, minimal 2 screenshot HP, dan URL **Privacy Policy**.
- **Closed Testing (akun pribadi baru):** Wajib minimal **12 tester** yang tetap *opt-in* selama **14 hari berturut-turut** sebelum rilis ke **Production**.
