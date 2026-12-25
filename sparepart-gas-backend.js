// =========================================================================
// LUMAINT — BACKEND GOOGLE APPS SCRIPT: SPAREPART STD PT JEPANG
// File: sparepart-gas-backend.gs
// Cara Pakai di Google Sheets Baru Anda:
// 1. Buka Google Sheets baru -> Extensions -> Apps Script -> Tempel seluruh kode ini.
// 2. Jalankan fungsi `setupSparepartSheets()` 1x untuk otomatis membuat 3 Tab Standar:
//    - MASTER_SPAREPART
//    - HISTORY_PERMINTAAN
//    - MAPPING_ATASAN
// 3. Simpan Token WhatsApp Gateway secara AMAN (tidak terekspos di frontend):
//    Buka Project Settings (ikon roda gigi di kiri) -> Script Properties -> Add script property:
//    - WA_PROVIDER : FONNTE  (atau WABLAS / CUSTOM_WEBHOOK)
//    - WA_TOKEN    : isi_token_api_whatsapp_anda
//    - WA_ENDPOINT : (opsional jika memakai CUSTOM_WEBHOOK / Wablas domain khusus)
// 4. Klik Deploy -> New deployment -> Select type: Web app
//    - Execute as: Me
//    - Who has access: Anyone
//    Salin Web App URL (berakhiran /exec) ke menu Sparepart -> Master & Konfigurasi di LUMAINT.
// =========================================================================

const SHEET_MASTER = 'MASTER_SPAREPART';
const SHEET_HISTORY = 'HISTORY_PERMINTAAN';
const SHEET_SUPERVISORS = 'MAPPING_ATASAN';

function setupSparepartSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Tab MASTER_SPAREPART
  let shMaster = ss.getSheetByName(SHEET_MASTER);
  if (!shMaster) {
    shMaster = ss.insertSheet(SHEET_MASTER);
    shMaster.appendRow(['MID', 'PART_NAME', 'DESCRIPTION', 'MACHINE', 'PHOTO_URL', 'STATUS']);
    shMaster.getRange('A1:F1').setFontWeight('bold').setBackground('#354A5F').setFontColor('#FFFFFF');
    shMaster.setFrozenRows(1);
  }

  // 2. Tab HISTORY_PERMINTAAN
  let shHist = ss.getSheetByName(SHEET_HISTORY);
  if (!shHist) {
    shHist = ss.insertSheet(SHEET_HISTORY);
    shHist.appendRow([
      'REQ_NO', 'TANGGAL_WAKTU', 'NAMA_PEMOHON', 'ID_PEMOHON', 'JABATAN_GRUP',
      'KODE_MID', 'NAMA_DAN_DESKRIPSI_PART', 'JUMLAH_PERMINTAAN', 'ITEMS_JSON',
      'ALASAN_PERMINTAAN', 'NAMA_ATASAN_LANGSUNG', 'NO_WA_ATASAN',
      'STATUS_PERMINTAAN', 'STATUS_NOTIFIKASI_WA', 'LOG_WA'
    ]);
    shHist.getRange('A1:O1').setFontWeight('bold').setBackground('#0A6ED1').setFontColor('#FFFFFF');
    shHist.setFrozenRows(1);
  }

  // 3. Tab MAPPING_ATASAN
  let shSup = ss.getSheetByName(SHEET_SUPERVISORS);
  if (!shSup) {
    shSup = ss.insertSheet(SHEET_SUPERVISORS);
    shSup.appendRow(['ID_USER', 'NIK', 'ROLE', 'GRUP', 'NAMA_ATASAN_LANGSUNG', 'NO_WA_ATASAN']);
    shSup.getRange('A1:F1').setFontWeight('bold').setBackground('#107E3E').setFontColor('#FFFFFF');
    shSup.setFrozenRows(1);
  }
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'master_json') {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_MASTER);
    if (!sh) return jsonOut({ ok: false, error: 'Tab MASTER_SPAREPART belum dibuat.' });
    const vals = sh.getDataRange().getValues();
    return jsonOut({ ok: true, rows: vals });
  }
  return jsonOut({ ok: true, service: 'LUMAINT Sparepart STD Backend Ready' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    setupSparepartSheets();
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || 'submit_request';
    const req = body.request || {};
    const waMessage = body.waMessage || '';

    if (!req.reqNo) {
      return jsonOut({ ok: false, sheetSaved: false, waSent: false, waError: 'Nomor permintaan kosong.' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const shHist = ss.getSheetByName(SHEET_HISTORY);
    const existingRowIdx = findRowByReqNo(shHist, req.reqNo);

    // Format ringkasan multi-part untuk kolom Google Sheets
    const items = Array.isArray(req.items) ? req.items : [];
    const midsJoined = items.map(function (i) { return i.mid; }).join('; ');
    const partsJoined = items.map(function (i) { return i.partName + ' (' + (i.description || '-') + ') [x' + i.qty + ']'; }).join(' | ');
    const totalQty = req.totalQty || items.reduce(function (a, b) { return a + (Number(b.qty) || 1); }, 0);

    // 1. SIMPAN TERLEBIH DAHULU KE GOOGLE SHEETS (TANPA DUPLIKAT JIKA RETRY / UPDATE)
    if (existingRowIdx < 0) {
      shHist.appendRow([
        req.reqNo,
        req.createdAt || new Date().toISOString(),
        req.requesterName || '',
        req.requesterId || '',
        (req.requesterRole || '') + ' - Grup ' + (req.requesterGrup || ''),
        midsJoined,
        partsJoined,
        totalQty,
        JSON.stringify(items),
        req.reason || '',
        req.supervisorName || '',
        req.supervisorWa || '',
        req.status || 'Menunggu Tindak Lanjut Atasan',
        'PROSES',
        ''
      ]);
    } else if (action === 'update_status') {
      shHist.getRange(existingRowIdx, 13).setValue(req.status || 'Diperbarui');
      return jsonOut({ ok: true, sheetSaved: true, waSent: true, reqNo: req.reqNo });
    }

    const targetRow = existingRowIdx > 0 ? existingRowIdx : shHist.getLastRow();

    // 2. KIRIM NOTIFIKASI WHATSAPP OTOMATIS DARI SERVER (KREDENSIAL AMAN DI SCRIPT PROPERTIES)
    let waResult = { sent: false, error: '' };
    if (action === 'submit_request' || action === 'retry_wa') {
      waResult = sendWhatsAppViaGateway(req.supervisorWa, waMessage);
      shHist.getRange(targetRow, 12).setValue(req.supervisorWa || '');
      shHist.getRange(targetRow, 14).setValue(waResult.sent ? 'TERKIRIM' : 'GAGAL');
      shHist.getRange(targetRow, 15).setValue(waResult.sent ? ('Terkirim ' + new Date().toLocaleString('id-ID')) : waResult.error);
    }

    return jsonOut({
      ok: true,
      reqNo: req.reqNo,
      sheetSaved: true,
      waSent: waResult.sent,
      waError: waResult.error
    });
  } catch (err) {
    return jsonOut({
      ok: false,
      sheetSaved: false,
      waSent: false,
      waError: String(err && err.message ? err.message : err)
    });
  } finally {
    lock.releaseLock();
  }
}

function findRowByReqNo(sheet, reqNo) {
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const colA = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < colA.length; i++) {
    if (String(colA[i][0]).trim().toUpperCase() === String(reqNo).trim().toUpperCase()) {
      return i + 2;
    }
  }
  return -1;
}

function sendWhatsAppViaGateway(targetPhone, messageText) {
  const cleanPhone = String(targetPhone || '').replace(/[^0-9]/g, '');
  if (!cleanPhone) return { sent: false, error: 'Nomor WhatsApp atasan kosong.' };

  const props = PropertiesService.getScriptProperties();
  const provider = (props.getProperty('WA_PROVIDER') || 'FONNTE').toUpperCase().trim();
  const token = (props.getProperty('WA_TOKEN') || '').trim();
  const customEndpoint = (props.getProperty('WA_ENDPOINT') || '').trim();

  if (!token) {
    return { sent: false, error: 'WA_TOKEN belum diisi pada Script Properties Google Apps Script.' };
  }

  try {
    let url = '';
    let options = {};

    if (provider === 'FONNTE') {
      url = customEndpoint || 'https://api.fonnte.com/send';
      options = {
        method: 'post',
        headers: { Authorization: token },
        payload: { target: cleanPhone, message: messageText, countryCode: '62' },
        muteHttpExceptions: true
      };
    } else if (provider === 'WABLAS') {
      url = customEndpoint || 'https://pati.wablas.com/api/send-message';
      options = {
        method: 'post',
        headers: { Authorization: token },
        payload: { phone: cleanPhone, message: messageText },
        muteHttpExceptions: true
      };
    } else {
      if (!customEndpoint) return { sent: false, error: 'WA_ENDPOINT belum diisi untuk provider CUSTOM_WEBHOOK.' };
      url = customEndpoint;
      options = {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ to: cleanPhone, phone: cleanPhone, message: messageText }),
        muteHttpExceptions: true
      };
    }

    const res = UrlFetchApp.fetch(url, options);
    const code = res.getResponseCode();
    const txt = res.getContentText();
    if (code >= 200 && code < 300) {
      try {
        const j = JSON.parse(txt);
        if (j.status === false) return { sent: false, error: j.reason || j.message || txt.slice(0, 120) };
      } catch (e) {}
      return { sent: true, error: '' };
    }
    return { sent: false, error: 'HTTP ' + code + ': ' + txt.slice(0, 120) };
  } catch (e) {
    return { sent: false, error: String(e && e.message ? e.message : e) };
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
