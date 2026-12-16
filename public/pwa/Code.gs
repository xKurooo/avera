/**
 * ============================================================================
 * AVÉRA — Google Apps Script (.gs) Paket Lengkap (Opsi C)
 * Sistem Umpan Balik Pengguna, Log Aktivitas PWA, Rumus Kustom, & Rekap Email
 * ============================================================================
 *
 * CARA MEMASANG DI GOOGLE SHEETS (4 LANGKAH MUDAH):
 * 1. Buat file Google Sheets baru di Google Drive (beri nama: "Dashboard Manajemen AVÉRA").
 * 2. Klik menu "Extensions" (Ekstensi) -> "Apps Script".
 * 3. Hapus kode bawaan, tempel seluruh isi file Code.gs ini, lalu klik ikon Simpan (Ctrl+S).
 * 4. Muat ulang Google Sheets -> akan muncul menu baru "AVÉRA Admin" di baris atas:
 *    - Klik "1. Siapkan Tabel & Dashboard" untuk membuat 3 tab laporan otomatis.
 *    - (Opsional) Untuk menerima kiriman langsung dari halaman pwa/index.html:
 *      Di Apps Script klik "Deploy" -> "New deployment" -> pilih jenis "Web app" ->
 *      Execute as: "Me" -> Who has access: "Anyone" -> klik "Deploy", lalu salin Web App URL-nya
 *      ke variabel GAS_WEB_APP_URL di dalam berkas pwa/index.html.
 */

const AVERA_CONFIG = {
  TIMEZONE: "Asia/Jakarta",
  SHEET_FEEDBACK: "Ulasan_Pengguna",
  SHEET_LOGS: "Log_Aktivitas_PWA",
  SHEET_SUMMARY: "Ringkasan_Manajemen",
  // Palet Earth Tone resmi AVÉRA untuk tampilan header laporan di Google Sheets
  COLOR_COCOA: "#442D1C",
  COLOR_IVORY: "#F8F1E3",
  COLOR_BATTER: "#E8D1A7",
  COLOR_CARAMEL: "#84592B",
  // Ubah ke true bila ingin menerima notifikasi email instan saat ada rating <= 2
  NOTIFY_LOW_RATING: false,
};

const ALLOWED_SEGMENTS = ["Pria", "Wanita", "Wanita Berhijab"];
const ALLOWED_ACTIVITIES = [
  "kunjungan_portal",
  "klik_buka_aplikasi",
  "klik_install_aplikasi",
  "unduh_qr_code",
  "salin_tautan",
];

/**
 * Menampilkan menu "AVÉRA Admin" secara otomatis saat Google Sheets dibuka.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("AVÉRA Admin")
    .addItem("1. Siapkan Tabel & Dashboard", "setupAveraSheets")
    .addItem("2. Isi Data Contoh Presentasi", "seedSampleData")
    .addItem("3. Perbarui Waktu Ringkasan", "refreshSummaryTimestamp")
    .addSeparator()
    .addItem("4. Kirim Rekap Laporan ke Email", "sendWeeklyReportEmail")
    .addToUi();
}

/**
 * RUMUS KUSTOM GOOGLE SHEETS
 * Mengubah angka rata-rata rating (1-5) menjadi kategori kepuasan manajerial.
 * Contoh pemakaian di sel Sheets: =AVERA_KATEGORI_KEPUASAN(B5)
 *
 * @param {number} rataRata Nilai rata-rata rating antara 1 sampai 5.
 * @return {string} Label status kepuasan pengguna.
 * @customfunction
 */
function AVERA_KATEGORI_KEPUASAN(rataRata) {
  const nilai = Number(rataRata);
  if (!nilai || isNaN(nilai) || nilai <= 0) return "Belum Ada Data";
  if (nilai >= 4.5) return "Sangat Memuaskan";
  if (nilai >= 3.8) return "Memuaskan";
  if (nilai >= 3.0) return "Cukup Baik";
  return "Perlu Evaluasi";
}

/**
 * Membuat dan merapikan 3 tab laporan otomatis di Google Sheets:
 * 1) Ulasan_Pengguna
 * 2) Log_Aktivitas_PWA
 * 3) Ringkasan_Manajemen (lengkap dengan rumus KPI otomatis)
 */
function setupAveraSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllSheets_(ss);
  SpreadsheetApp.getUi().alert(
    "AVÉRA Admin",
    "Ketiga tab laporan (Ulasan_Pengguna, Log_Aktivitas_PWA, dan Ringkasan_Manajemen) berhasil disiapkan!",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * Endpoint HTTP GET (Web App)
 * Mengembalikan ringkasan statistik publik dalam format JSON untuk pengecekan status integrasi.
 */
function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllSheets_(ss);
  const stats = collectKpiStats_(ss);

  return jsonResponse_({
    status: "ok",
    brand: "AVÉRA",
    updatedAtWib: nowWib_(),
    metrics: stats,
  });
}

/**
 * Endpoint HTTP POST (Web App)
 * Menerima kiriman ulasan pengguna (type: "feedback") maupun log aktivitas anonim (type: "log")
 * dari portal PWA AVÉRA (pwa/index.html).
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ status: "error", message: "Data kiriman kosong." });
    }

    const payload = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureAllSheets_(ss);

    if (payload.type === "feedback") {
      return handleFeedbackPost_(ss, payload);
    }

    if (payload.type === "log") {
      return handleActivityLogPost_(ss, payload);
    }

    return jsonResponse_({ status: "error", message: "Tipe data tidak dikenali." });
  } catch (err) {
    return jsonResponse_({
      status: "error",
      message: "Gagal memproses kiriman data.",
    });
  }
}

/**
 * Menyimpan baris ulasan pengguna ke tab Ulasan_Pengguna secara aman.
 */
function handleFeedbackPost_(ss, payload) {
  const sheet = ss.getSheetByName(AVERA_CONFIG.SHEET_FEEDBACK);
  const waktu = nowWib_();
  const nama = sanitizeCell_(payload.name || "Pengunjung Anonim", 60);
  const segmen = ALLOWED_SEGMENTS.indexOf(payload.segment) !== -1 ? payload.segment : "Wanita";
  const ratingRaw = Math.round(Number(payload.rating) || 5);
  const rating = Math.min(5, Math.max(1, ratingRaw));
  const masukan = sanitizeCell_(payload.comment || "-", 300);
  const sumber = sanitizeCell_(payload.source || "Portal PWA", 40);

  sheet.appendRow([waktu, nama, segmen, rating, masukan, sumber]);

  // Notifikasi email opsional jika ada ulasan kritis agar tim cepat menindaklanjuti
  if (AVERA_CONFIG.NOTIFY_LOW_RATING && rating <= 2) {
    const adminEmail = Session.getActiveUser().getEmail();
    if (adminEmail) {
      MailApp.sendEmail({
        to: adminEmail,
        subject: "[AVÉRA] Perhatian: Masukan Pengguna Baru (Rating " + rating + "/5)",
        body:
          "Waktu: " + waktu + " WIB\n" +
          "Nama: " + nama + "\n" +
          "Segmen Gaya: " + segmen + "\n" +
          "Rating: " + rating + "/5\n" +
          "Masukan: " + masukan + "\n",
      });
    }
  }

  return jsonResponse_({ status: "ok", saved: "feedback", timestamp: waktu });
}

/**
 * Menyimpan log aktivitas operasional PWA secara anonim (tanpa data akun/email/foto pribadi).
 */
function handleActivityLogPost_(ss, payload) {
  const sheet = ss.getSheetByName(AVERA_CONFIG.SHEET_LOGS);
  const waktu = nowWib_();
  const aktivitas =
    ALLOWED_ACTIVITIES.indexOf(payload.activity) !== -1
      ? payload.activity
      : "kunjungan_portal";
  const perangkat = sanitizeCell_(payload.device || "Web Browser", 50);
  const sumber = sanitizeCell_(payload.source || "pwa/index.html", 50);

  sheet.appendRow([waktu, aktivitas, perangkat, sumber]);
  return jsonResponse_({ status: "ok", saved: "log", timestamp: waktu });
}

/**
 * Mengirim email ringkasan KPI operasional AVÉRA ke akun Gmail pemilik spreadsheet.
 */
function sendWeeklyReportEmail() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllSheets_(ss);

  const recipient = Session.getActiveUser().getEmail();
  if (!recipient) {
    throw new Error("Alamat email pengguna aktif tidak ditemukan.");
  }

  const stats = collectKpiStats_(ss);
  const statusKepuasan = AVERA_KATEGORI_KEPUASAN(stats.averageRating);

  const body = [
    "Halo Tim Manajemen AVÉRA,",
    "",
    "Berikut adalah rekapitulasi laporan operasional & umpan balik pengguna AVÉRA per " + nowWib_() + " WIB:",
    "",
    "1. KEPUASAN PENGGUNA",
    "   - Total Ulasan Masuk : " + stats.totalReviews + " ulasan",
    "   - Rata-rata Rating   : " + stats.averageRating + " / 5.00 (" + statusKepuasan + ")",
    "   - Segmen Pria        : " + stats.segmentPria + " ulasan",
    "   - Segmen Wanita      : " + stats.segmentWanita + " ulasan",
    "   - Wanita Berhijab    : " + stats.segmentHijab + " ulasan",
    "",
    "2. AKTIVITAS PORTAL PWA & QR CODE",
    "   - Total Kunjungan Portal : " + stats.totalVisits,
    "   - Klik Buka Aplikasi     : " + stats.totalOpenClicks,
    "   - Klik Install Aplikasi  : " + stats.totalInstallClicks,
    "   - Unduh QR Code          : " + stats.totalQrDownloads,
    "",
    "Tautan Spreadsheet Lengkap:",
    ss.getUrl(),
    "",
    "Salam,",
    "Sistem Pelaporan Otomatis AVÉRA (.gs)",
  ].join("\n");

  MailApp.sendEmail({
    to: recipient,
    subject: "Laporan Operasional & Kepuasan Pengguna AVÉRA — " + nowWib_(),
    body: body,
  });

  try {
    SpreadsheetApp.getUi().alert(
      "Email Terkirim",
      "Rekap laporan manajerial AVÉRA telah dikirim ke: " + recipient,
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (_) {
    // Abaikan dialog UI jika fungsi dijalankan otomatis lewat pemicu jadwal (trigger)
  }
}

/**
 * Opsional: Jalankan sekali dari editor Apps Script bila ingin laporan email terkirim
 * otomatis setiap hari Senin pukul 08.00 WIB.
 */
function setupWeeklyMondayTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "sendWeeklyReportEmail") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("sendWeeklyReportEmail")
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(8)
    .create();
}

/**
 * Mengisi data contoh realistis untuk keperluan demo presentasi di kelas.
 */
function seedSampleData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllSheets_(ss);

  const feedbackSheet = ss.getSheetByName(AVERA_CONFIG.SHEET_FEEDBACK);
  const logSheet = ss.getSheetByName(AVERA_CONFIG.SHEET_LOGS);
  const waktu = nowWib_();

  const sampleFeedbacks = [
    [waktu, "Raka P.", "Pria", 5, "Manekin 3D maskulinnya keren, gampang putar 360 derajat buat cek kecocokan warna.", "Portal PWA"],
    [waktu, "Nadia S.", "Wanita Berhijab", 5, "Suka banget karena pilihan hijabnya langsung selaras dengan undertone warm aku.", "Portal PWA"],
    [waktu, " Clara A.", "Wanita", 4, "Tampilan liquid glass earth tone-nya estetik dan ringan dibuka dari HP.", "Portal PWA"],
  ];

  const sampleLogs = [
    [waktu, "kunjungan_portal", "Android Mobile", "pwa/index.html"],
    [waktu, "klik_install_aplikasi", "Android Mobile", "pwa/index.html"],
    [waktu, "kunjungan_portal", "iPhone Safari", "pwa/index.html"],
    [waktu, "klik_buka_aplikasi", "iPhone Safari", "pwa/index.html"],
    [waktu, "unduh_qr_code", "Windows Laptop", "pwa/index.html"],
  ];

  sampleFeedbacks.forEach(function (row) {
    feedbackSheet.appendRow(row);
  });
  sampleLogs.forEach(function (row) {
    logSheet.appendRow(row);
  });

  refreshSummaryTimestamp();
  SpreadsheetApp.getUi().alert(
    "Data Contoh Ditambahkan",
    "3 ulasan contoh dan 5 log aktivitas PWA berhasil dimasukkan. Silakan cek tab Ringkasan_Manajemen!",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * Memperbarui catatan waktu terakhir diperbarui pada tab Ringkasan_Manajemen.
 */
function refreshSummaryTimestamp() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllSheets_(ss);
  const summary = ss.getSheetByName(AVERA_CONFIG.SHEET_SUMMARY);
  summary.getRange("B2").setValue(nowWib_() + " WIB");
}

/* ============================================================================
 * FUNGSI PEMBANTU INTERNAL (PRIVATE HELPERS)
 * ============================================================================ */

function ensureAllSheets_(ss) {
  // 1. Tab Ulasan_Pengguna
  let fb = ss.getSheetByName(AVERA_CONFIG.SHEET_FEEDBACK);
  if (!fb) {
    fb = ss.insertSheet(AVERA_CONFIG.SHEET_FEEDBACK);
    const headers = [
      "Waktu (WIB)",
      "Nama / Inisial",
      "Segmen Gaya",
      "Rating (1-5)",
      "Masukan / Komentar",
      "Sumber",
    ];
    fb.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeaderRange_(fb.getRange(1, 1, 1, headers.length));
    fb.setFrozenRows(1);
    fb.setColumnWidths(1, 1, 155);
    fb.setColumnWidths(2, 2, 145);
    fb.setColumnWidths(4, 1, 110);
    fb.setColumnWidths(5, 1, 340);
    fb.setColumnWidths(6, 1, 120);
  }

  // 2. Tab Log_Aktivitas_PWA
  let logs = ss.getSheetByName(AVERA_CONFIG.SHEET_LOGS);
  if (!logs) {
    logs = ss.insertSheet(AVERA_CONFIG.SHEET_LOGS);
    const headers = ["Waktu (WIB)", "Jenis Aktivitas", "Perangkat", "Sumber Halaman"];
    logs.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeaderRange_(logs.getRange(1, 1, 1, headers.length));
    logs.setFrozenRows(1);
    logs.setColumnWidths(1, 4, 175);
  }

  // 3. Tab Ringkasan_Manajemen
  let summary = ss.getSheetByName(AVERA_CONFIG.SHEET_SUMMARY);
  if (!summary) {
    summary = ss.insertSheet(AVERA_CONFIG.SHEET_SUMMARY, 0);
    summary.getRange("A1:C1").setValues([["INDIKATOR KINERJA (KPI) AVÉRA", "NILAI", "KETERANGAN"]]);
    styleHeaderRange_(summary.getRange("A1:C1"));

    const rows = [
      ["Pembaruan Terakhir", nowWib_() + " WIB", "Waktu sinkronisasi laporan"],
      ["Total Ulasan Pengguna", "=COUNTA(Ulasan_Pengguna!A2:A)", "Jumlah responden umpan balik"],
      ["Rata-rata Rating (1-5)", "=IFERROR(ROUND(AVERAGE(Ulasan_Pengguna!D2:D), 2), 0)", "=AVERA_KATEGORI_KEPUASAN(B4)"],
      ["Responden Segmen Pria", '=COUNTIF(Ulasan_Pengguna!C2:C, "Pria")', "Segmen gaya maskulin"],
      ["Responden Segmen Wanita", '=COUNTIF(Ulasan_Pengguna!C2:C, "Wanita")', "Segmen gaya feminin"],
      ["Responden Wanita Berhijab", '=COUNTIF(Ulasan_Pengguna!C2:C, "Wanita Berhijab")', "Segmen gaya santun berhijab"],
      ["Total Kunjungan Portal PWA", '=COUNTIF(Log_Aktivitas_PWA!B2:B, "kunjungan_portal")', "Pembukaan halaman QR/PWA"],
      ["Total Klik Buka Aplikasi", '=COUNTIF(Log_Aktivitas_PWA!B2:B, "klik_buka_aplikasi")', "Konversi ke aplikasi utama"],
      ["Total Klik Install Aplikasi", '=COUNTIF(Log_Aktivitas_PWA!B2:B, "klik_install_aplikasi")', "Minat pemasangan ke layar HP"],
      ["Total Unduh QR Code", '=COUNTIF(Log_Aktivitas_PWA!B2:B, "unduh_qr_code")', "Unduhan materi promosi QR"],
    ];

    summary.getRange(2, 1, rows.length, 3).setValues(rows);
    summary.getRange(2, 1, rows.length, 1).setFontWeight("bold");
    summary.getRange(2, 1, rows.length, 3).setBackground(AVERA_CONFIG.COLOR_IVORY);
    summary.setFrozenRows(1);
    summary.setColumnWidth(1, 240);
    summary.setColumnWidth(2, 150);
    summary.setColumnWidth(3, 240);
  }
}

function styleHeaderRange_(range) {
  range
    .setBackground(AVERA_CONFIG.COLOR_COCOA)
    .setFontColor(AVERA_CONFIG.COLOR_IVORY)
    .setFontWeight("bold")
    .setHorizontalAlignment("left");
}

function collectKpiStats_(ss) {
  const fb = ss.getSheetByName(AVERA_CONFIG.SHEET_FEEDBACK);
  const logs = ss.getSheetByName(AVERA_CONFIG.SHEET_LOGS);

  const fbLast = fb.getLastRow();
  let totalReviews = 0;
  let sumRating = 0;
  let segmentPria = 0;
  let segmentWanita = 0;
  let segmentHijab = 0;

  if (fbLast >= 2) {
    const fbValues = fb.getRange(2, 3, fbLast - 1, 2).getValues();
    totalReviews = fbValues.length;
    for (let i = 0; i < fbValues.length; i++) {
      const seg = String(fbValues[i][0]);
      const rat = Number(fbValues[i][1]) || 0;
      sumRating += rat;
      if (seg === "Pria") segmentPria++;
      else if (seg === "Wanita Berhijab") segmentHijab++;
      else segmentWanita++;
    }
  }

  const logLast = logs.getLastRow();
  let totalVisits = 0;
  let totalOpenClicks = 0;
  let totalInstallClicks = 0;
  let totalQrDownloads = 0;

  if (logLast >= 2) {
    const logValues = logs.getRange(2, 2, logLast - 1, 1).getValues();
    for (let j = 0; j < logValues.length; j++) {
      const act = String(logValues[j][0]);
      if (act === "kunjungan_portal") totalVisits++;
      else if (act === "klik_buka_aplikasi") totalOpenClicks++;
      else if (act === "klik_install_aplikasi") totalInstallClicks++;
      else if (act === "unduh_qr_code") totalQrDownloads++;
    }
  }

  return {
    totalReviews: totalReviews,
    averageRating: totalReviews > 0 ? Number((sumRating / totalReviews).toFixed(2)) : 0,
    segmentPria: segmentPria,
    segmentWanita: segmentWanita,
    segmentHijab: segmentHijab,
    totalVisits: totalVisits,
    totalOpenClicks: totalOpenClicks,
    totalInstallClicks: totalInstallClicks,
    totalQrDownloads: totalQrDownloads,
  };
}

/**
 * Mencegah injeksi rumus berbahaya (Formula Injection) di Google Sheets.
 */
function sanitizeCell_(value, maxLength) {
  let clean = String(value || "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, maxLength);
  if (/^[=+\-@]/.test(clean)) {
    clean = "'" + clean;
  }
  return clean || "-";
}

function nowWib_() {
  return Utilities.formatDate(new Date(), AVERA_CONFIG.TIMEZONE, "dd/MM/yyyy HH:mm:ss");
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
