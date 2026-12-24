// =========================================================================
// LUMAINT — MODUL AUTONOMOUS MAINTENANCE (AM) MANDIRI (PLUGIN SAFE-MODE)
// File: am-module.js (Tanpa merusak Abnormality & EWO yang sudah berjalan)
// Fitur:
// 1. Parser Excel (.xlsx/.csv) & PDF Planning Produksi MIM (Shift 1/2/3 + Keterangan)
// 2. Auto-Rolling MO 1 Minggu 1x untuk Penggantian O-Ring & Teflon
// 3. Master Config Nozzle Fleksibel (1-20 Nozzle On/Off per mesin) oleh Admin
// 4. Alur Tiket: Admin/Auto -> Staff Wajib Assign (OP/MO sesuai Grup Shift) ->
//    Eksekusi (Kondisi & Foto Before/After + Checklist Nozzle) -> Verifikasi Staff
// =========================================================================
(function () {
  const AM_KEYS = {
    TICKETS: 'lumaint_app_am_tickets',
    CONFIG: 'lumaint_app_am_config'
  };

  // Default Konfigurasi Mesin Liquid 2 (bisa ditambah/diedit Admin dari UI tanpa ubah kode)
  const DEFAULT_AM_CONFIG = {
    anchorMonday: '2026-12-14', // Patokan minggu ke-1 untuk hitungan 2 mingguan & rolling MO
    nozzleMax: 16,
    machines: [
      // Mesin Penggantian Teflon Rutin (2 Minggu sekali, awal minggu)
      { code: 'APL4S 21 8L', alias: ['APL4S 21', 'LIM08020'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 22 8L', alias: ['APL4S 22', 'LIM08037'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 23 8L', alias: ['APL4S 23', 'LIM08038'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 24 8L', alias: ['APL4S 24', 'LIM08023'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 25 8L', alias: ['APL4S 25', 'LIM08024'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 27 8L', alias: ['APL4S 27', 'LIM08026'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 29 8L', alias: ['APL4S 29', 'LIM08028'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 02 8L', alias: ['APL4S 02', 'LIM08002'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      { code: 'APL4S 31 6L', alias: ['APL4S 31', 'LIM06001'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 6, basicInspection: true },
      // Mesin ARP60 & Sunpack (O-Ring Shiftly + Checklist Nozzle Dinamis)
      { code: 'AR60PM2 18', alias: ['APK 18', 'AR60PM2 18', 'LIRTM007', 'ARP60 18'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 12, basicInspection: true },
      { code: 'AR60P 23', alias: ['APK 23', 'AR60P 23', 'LIRTM010', 'ARP60 23'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 12, basicInspection: true },
      { code: 'SUNPACK', alias: ['SUNPACK', 'LIRTS015'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 8, basicInspection: true },
      // Mesin Lain di Planning Liquid 2
      { code: 'HUITUO 01', alias: ['HUITUO 01', 'LIFLB008'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, basicInspection: true },
      { code: 'XIANFEI 04', alias: ['XIANFEI 04', 'LIFLB010'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, basicInspection: true },
      { code: 'XIANFEI 05', alias: ['XIANFEI 05', 'LIFLB014'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, basicInspection: true },
      { code: 'XIANFEI 08', alias: ['XIANFEI 08', 'LIFLB012'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, basicInspection: true },
      { code: 'XIANFEI 09', alias: ['XIANFEI 09', 'LIFLB013'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, basicInspection: true },
      { code: 'XIANFEI 10', alias: ['XIANFEI 10', 'LIFLB025'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, basicInspection: true },
      { code: 'YIYUAN 01', alias: ['YIYUAN 01', 'LIFLB031'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 10, basicInspection: true },
      { code: 'VEGA 01', alias: ['VEGA 01', 'LIFLB011'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 8, basicInspection: true }
    ]
  };

  state.amTickets = safeGet(AM_KEYS.TICKETS, []);
  state.amConfig = { ...DEFAULT_AM_CONFIG, ...safeGet(AM_KEYS.CONFIG, {}) };
  if (!Array.isArray(state.amConfig.machines) || !state.amConfig.machines.length) {
    state.amConfig.machines = DEFAULT_AM_CONFIG.machines;
  }

  const amUi = {
    filterGrup: 'ALL',
    filterType: 'ALL',
    search: '',
    parsedPreview: null, // Hasil baca Excel/PDF sebelum digenerate jadi tiket
    planDate: new Date().toISOString().slice(0, 10)
  };

  const pendingAmIds = new Set();
  let amChannel = null;

  // =========================================================================
  // 1. LOADER LIBRARY EXCEL (SheetJS) & PDF (PDF.js) ON-DEMAND
  // =========================================================================
  function ensureXlsxLib() {
    return new Promise((resolve, reject) => {
      if (window.XLSX) return resolve(window.XLSX);
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => resolve(window.XLSX);
      sc.onerror = () => reject(new Error('Gagal memuat library Excel. Cek internet.'));
      document.head.appendChild(sc);
    });
  }

  function ensurePdfLib() {
    return new Promise((resolve, reject) => {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      sc.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      sc.onerror = () => reject(new Error('Gagal memuat library pembaca PDF. Cek internet.'));
      document.head.appendChild(sc);
    });
  }

  // =========================================================================
  // 2. SUPABASE SYNC KHUSUS TABEL am_tickets & amConfig
  // =========================================================================
  function makeAmId() {
    return typeof makeUniqueTicketId === 'function'
      ? makeUniqueTicketId('AM')
      : 'AM-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5).toUpperCase();
  }

  function sortAmDesc(arr) {
    return (arr || []).slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  async function pushAmTicket(ticket) {
    state.amTickets = sortAmDesc([ticket, ...state.amTickets.filter(x => x.id !== ticket.id)]);
    safeSet(AM_KEYS.TICKETS, state.amTickets);

    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      pendingAmIds.add(ticket.id);
      const copy = JSON.parse(JSON.stringify(ticket));
      if (typeof uploadPhotoToSupabase === 'function') {
        if (copy.fotoBefore) copy.fotoBefore = await uploadPhotoToSupabase(copy.fotoBefore, `${copy.id}_am_before`);
        if (copy.fotoAfter) copy.fotoAfter = await uploadPhotoToSupabase(copy.fotoAfter, `${copy.id}_am_after`);
      }
      const { error } = await sbClient.from('am_tickets').upsert({
        id: copy.id,
        status: copy.status || 'UNASSIGNED',
        grup: copy.grup || '',
        updated_at: new Date().toISOString(),
        data: copy
      });
      if (error) throw error;
      state.amTickets = sortAmDesc([copy, ...state.amTickets.filter(x => x.id !== copy.id)]);
      safeSet(AM_KEYS.TICKETS, state.amTickets);
    } catch (err) {
      console.warn('AM Supabase sync info:', err.message || err);
    } finally {
      pendingAmIds.delete(ticket.id);
    }
  }

  async function pullAmTickets() {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const { data, error } = await sbClient.from('am_tickets').select('data');
      if (error || !data) return;
      const map = new Map();
      data.forEach(r => { if (r.data && r.data.id) map.set(r.data.id, r.data); });
      state.amTickets.forEach(t => { if (t && pendingAmIds.has(t.id)) map.set(t.id, t); });
      if (map.size > 0) {
        const merged = sortAmDesc([...map.values()]);
        const oldSig = state.amTickets.map(t => `${t.id}:${t.status}:${t.executorName}`).join('|');
        const newSig = merged.map(t => `${t.id}:${t.status}:${t.executorName}`).join('|');
        state.amTickets = merged;
        safeSet(AM_KEYS.TICKETS, state.amTickets);
        if (oldSig !== newSig && typeof refreshUiSafely === 'function') refreshUiSafely();
      }
    } catch {}
  }

  function saveAmConfig() {
    safeSet(AM_KEYS.CONFIG, state.amConfig);
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: 'amConfig', value: state.amConfig });
    }
  }

  function setupAmRealtime() {
    if (typeof sbClient === 'undefined' || !sbClient || amChannel) return;
    try {
      amChannel = sbClient
        .channel('lumaint-am-rt-' + Math.random().toString(36).slice(2, 6))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'am_tickets' }, payload => {
          if (payload.new?.data) {
            const t = payload.new.data;
            state.amTickets = sortAmDesc([t, ...state.amTickets.filter(x => x.id !== t.id)]);
            safeSet(AM_KEYS.TICKETS, state.amTickets);
            if (typeof refreshUiSafely === 'function') refreshUiSafely();
          }
        })
        .subscribe();
    } catch {}
  }

  // Kaitkan ke applyConfigEntry & pullFromCloud tanpa merusak fungsi asli
  const _origApplyCfgAm = applyConfigEntry;
  applyConfigEntry = function (key, val) {
    if (key === 'amConfig' && val && typeof val === 'object') {
      state.amConfig = { ...DEFAULT_AM_CONFIG, ...val };
      safeSet(AM_KEYS.CONFIG, state.amConfig);
      return;
    }
    _origApplyCfgAm(key, val);
  };

  const _origPullAm = pullFromCloud;
  pullFromCloud = async function (manual = false) {
    await _origPullAm(manual);
    setupAmRealtime();
    await pullAmTickets();
  };

  // =========================================================================
  // 3. ENGINE ROLLING MO MINGGUAN & DETEKSI GRUP SHIFT
  // =========================================================================
  function getWeekIndex(dateStr) {
    const target = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    const anchor = new Date((state.amConfig.anchorMonday || '2026-12-14') + 'T00:00:00');
    const diffDays = Math.floor((getMondayOfDate(target) - getMondayOfDate(anchor)) / 86400000);
    return Math.max(0, Math.floor(diffDays / 7));
  }

  // Rolling MO 1 minggu 1x berdasarkan grup (A, B, C, atau NS) dan urutan mesin
  function getSuggestedRollingMo(grup, dateStr, machineIdx = 0) {
    const mos = state.users.filter(u =>
      (u.role || '').toUpperCase() === 'MO' &&
      (u.grup || '').toUpperCase() === (grup || 'A').toUpperCase() &&
      ((state.rosterOverrides[u.idUser]?.status || 'NORMAL') !== 'CUTI')
    );
    if (!mos.length) return '';
    const wk = getWeekIndex(dateStr);
    // Setiap minggu bergeser 1 MO dalam grup tersebut
    return mos[(wk + machineIdx) % mos.length].idUser;
  }

  function getGroupForShiftOnDate(shiftCode, dateStr) {
    const d = dateStr ? new Date(dateStr + 'T08:00:00') : new Date();
    const map = typeof getShiftMapForDate === 'function' ? getShiftMapForDate(d) : { S1: 'A', S2: 'C', S3: 'B' };
    return map[shiftCode] || 'A';
  }

  function matchMachineConfig(rawName) {
    const up = String(rawName || '').toUpperCase().trim();
    if (!up) return null;
    return state.amConfig.machines.find(m => {
      if (up.includes(m.code.toUpperCase())) return true;
      return (m.alias || []).some(al => al && up.includes(al.toUpperCase()));
    }) || null;
  }

  // =========================================================================
  // 4. PARSER EXCEL (.XLSX/.CSV) & PDF PLANNING PRODUKSI HARIAN
  // =========================================================================
  const IND_MONTHS = {
    JANUARI: '01', FEBRUARI: '02', MARET: '03', APRIL: '04', MEI: '05', JUNI: '06',
    JULI: '07', AGUSTUS: '08', SEPTEMBER: '09', OKTOBER: '10', NOVEMBER: '11', DESEMBER: '12'
  };

  function extractDateFromText(txt) {
    const m = String(txt || '').toUpperCase().match(/(\d{1,2})\s+(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(\d{4})/);
    if (m) {
      return `${m[3]}-${IND_MONTHS[m[2]]}-${String(m[1]).padStart(2, '0')}`;
    }
    return amUi.planDate || new Date().toISOString().slice(0, 10);
  }

  function parseMatrixRowsToTickets(rows2D, sourceFileName) {
    const flatText = rows2D.map(r => r.join(' ')).join('\n');
    const planDate = extractDateFromText(flatText);
    const wkIdx = getWeekIndex(planDate);
    const isBiweeklyTeflonWeek = (wkIdx % 2 === 1); // Start di minggu ke-2 (index ganjil: 1, 3, 5...)
    const dayOfWeek = new Date(planDate + 'T08:00:00').getDay(); // 1 = Senin, 2 = Selasa (awal minggu)

    // Cari kolom Mesin dan batas Shift 1, Shift 2, Shift 3 dari baris header Excel
    let s1Col = 2, s2Col = 8, s3Col = 14, machineCol = 1;
    rows2D.slice(0, 12).forEach(row => {
      row.forEach((cell, idx) => {
        const v = String(cell || '').toUpperCase().trim();
        if (v === 'MESIN') machineCol = idx;
        if (v.includes('SHIFT 1') || v === 'SHIFT1') s1Col = idx;
        if (v.includes('SHIFT 2') || v === 'SHIFT2') s2Col = idx;
        if (v.includes('SHIFT 3') || v === 'SHIFT3') s3Col = idx;
      });
    });

    const draftTickets = [];
    const keteranganNotes = [];

    // 1. Scan baris demi baris untuk jadwal mesin Shift 1 / 2 / 3 & baris KETERANGAN
    let inKeterangan = false;
    rows2D.forEach((row) => {
      const rowStr = row.map(c => String(c || '').trim()).filter(Boolean).join(' ');
      if (!rowStr) return;

      if (/KETERANGAN\s*:/i.test(rowStr)) {
        inKeterangan = true;
        const cleanKet = rowStr.replace(/.*KETERANGAN\s*:\s*/i, '').trim();
        if (cleanKet) keteranganNotes.push(cleanKet);
        return;
      }
      if (inKeterangan) {
        if (/^\(|SUKESI|ANDRE|RECKY|HERLI/i.test(rowStr)) { inKeterangan = false; return; }
        if (rowStr.length > 4) keteranganNotes.push(rowStr);
      }

      const rawMesin = String(row[machineCol] || row[1] || row[0] || '').trim();
      const cfg = matchMachineConfig(rawMesin);
      if (!cfg) return;

      // Cek apakah masing-masing shift aktif (ada isian Regu / Variant / PO)
      const sliceHasRun = (startC, endC) => {
        const seg = row.slice(startC, endC).map(x => String(x || '').trim()).filter(Boolean);
        return seg.length >= 2 ? seg.join(' • ') : '';
      };
      const s1Info = sliceHasRun(s1Col, s2Col);
      const s2Info = sliceHasRun(s2Col, s3Col);
      const s3Info = sliceHasRun(s3Col, s3Col + 6);
      const shiftsRun = [
        { code: 'S1', info: s1Info, grup: getGroupForShiftOnDate('S1', planDate) },
        { code: 'S2', info: s2Info, grup: getGroupForShiftOnDate('S2', planDate) },
        { code: 'S3', info: s3Info, grup: getGroupForShiftOnDate('S3', planDate) }
      ];

      // A. AM Penggantian/Cek O-Ring Shiftly (khusus mesin ARP60 / Sunpack yang jalan di shift tsb)
      if (cfg.oringShiftly) {
        shiftsRun.forEach((sh, idx) => {
          if (!sh.info) return;
          draftTickets.push({
            amType: 'ORING_SHIFTLY',
            typeLabel: 'AM O-Ring Nozzle (Shiftly)',
            targetRole: 'MO',
            planDate,
            shiftCode: sh.code,
            grup: sh.grup,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 12,
            suggestedMo: getSuggestedRollingMo(sh.grup, planDate, idx),
            detail: `Mesin aktif ${sh.code} (${sh.info}). Cek & ganti O-Ring Nozzle 1-${cfg.activeNozzles}.`
          });
        });
      }

      // B. AM Persiapan Mesin untuk Shift Berikutnya (jika shift sebelumnya off, lalu shift berikutnya jalan)
      if (!s1Info && s2Info) {
        const prepGrup = getGroupForShiftOnDate('S1', planDate);
        draftTickets.push({
          amType: 'PERSIAPAN_MESIN',
          typeLabel: 'AM Persiapan Mesin (Untuk S2)',
          targetRole: 'OP_MO',
          planDate,
          shiftCode: 'S1',
          grup: prepGrup,
          machineName: cfg.code,
          activeNozzles: cfg.activeNozzles || 0,
          suggestedMo: getSuggestedRollingMo(prepGrup, planDate, 1),
          detail: `Persiapan start produksi Shift 2 (${s2Info}). Pastikan setting, nozzle & kebersihan siap.`
        });
      }
      if (!s2Info && s3Info) {
        const prepGrup = getGroupForShiftOnDate('S2', planDate);
        draftTickets.push({
          amType: 'PERSIAPAN_MESIN',
          typeLabel: 'AM Persiapan Mesin (Untuk S3)',
          targetRole: 'OP_MO',
          planDate,
          shiftCode: 'S2',
          grup: prepGrup,
          machineName: cfg.code,
          activeNozzles: cfg.activeNozzles || 0,
          suggestedMo: getSuggestedRollingMo(prepGrup, planDate, 2),
          detail: `Persiapan start produksi Shift 3 (${s3Info}). Pastikan setting, nozzle & kebersihan siap.`
        });
      }
    });

    // 2. Tangkap catatan khusus di kolom KETERANGAN (Contoh: "APL4S 23 8L ADA AM 1 JAM")
    keteranganNotes.forEach((note, idx) => {
      if (/AM\b|TEFLON|ORING|O-RING|NOZZLE|MAINTENANCE/i.test(note)) {
        const matched = matchMachineConfig(note);
        const g = getGroupForShiftOnDate('S1', planDate);
        draftTickets.push({
          amType: 'AM_KETERANGAN',
          typeLabel: 'AM Terjadwal (Keterangan Planning)',
          targetRole: 'MO',
          planDate,
          shiftCode: 'S1',
          grup: g,
          machineName: matched ? matched.code : 'MESIN SESUAI KETERANGAN',
          activeNozzles: matched ? matched.activeNozzles : 8,
          suggestedMo: getSuggestedRollingMo(g, planDate, idx),
          detail: `Instruksi Planning: "${note}"`
        });
      }
    });

    // 3. Jadwal Rutin Mingguan (Rolling MO 1 Minggu 1x O-Ring & Teflon 2 Mingguan di awal minggu: Senin/Selasa)
    if (dayOfWeek === 1 || dayOfWeek === 2) {
      state.amConfig.machines.forEach((cfg, mIdx) => {
        const g = getGroupForShiftOnDate('S1', planDate);
        // Rolling MO 1 minggu 1x untuk O-Ring & Teflon
        if (cfg.oringWeeklyMo) {
          draftTickets.push({
            amType: 'ROLLING_MINGGUAN',
            typeLabel: 'Rolling Mingguan MO (O-Ring & Seal)',
            targetRole: 'MO',
            planDate,
            shiftCode: 'S1',
            grup: g,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 8,
            suggestedMo: getSuggestedRollingMo(g, planDate, mIdx),
            detail: `Jadwal Rolling MO 1 Minggu 1x: Pemeriksaan & penggantian O-Ring/Teflon mesin ${cfg.code}.`
          });
        }
        // Penggantian Teflon Rutin APL4S 8L setiap 2 minggu sekali (awal minggu ke-2)
        if (cfg.teflon2Weekly && isBiweeklyTeflonWeek) {
          draftTickets.push({
            amType: 'TEFLON_2MINGGUAN',
            typeLabel: 'Ganti Teflon Rutin (2 Mingguan)',
            targetRole: 'MO',
            planDate,
            shiftCode: 'S1',
            grup: g,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 8,
            suggestedMo: getSuggestedRollingMo(g, planDate, mIdx + 1),
            detail: `Jadwal 2 Mingguan (Minggu Aktif): Penggantian Teflon rutin mesin ${cfg.code}.`
          });
        }
      });
    }

    return {
      sourceFileName,
      planDate,
      isBiweeklyTeflonWeek,
      keteranganNotes,
      tickets: draftTickets
    };
  }

  // Handler upload file Excel (.xlsx / .xls / .csv) atau PDF (.pdf)
  window.amHandleScheduleFile = async function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    showToast(`Membaca file ${file.name}...`, 'info');

    try {
      let rows2D = [];
      if (['xlsx', 'xls', 'csv'].includes(ext)) {
        const XLSX = await ensureXlsxLib();
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        rows2D = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

        // Cek juga jika file Excel menggunakan format TabelJadwal Sederhana (Kolom: Mesin, Kegiatan, Shift, Grup)
        const hdr = (rows2D[0] || []).map(x => String(x || '').toUpperCase());
        if (hdr.includes('KEGIATAN') || hdr.includes('JENIS_AM')) {
          const simpleDrafts = rows2D.slice(1).filter(r => r[0] && r[1]).map((r, idx) => {
            const mCfg = matchMachineConfig(r[0]);
            const sh = String(r[2] || 'S1').toUpperCase();
            const gr = String(r[3] || getGroupForShiftOnDate(sh, amUi.planDate)).toUpperCase();
            return {
              amType: 'CUSTOM_EXCEL',
              typeLabel: String(r[1]),
              targetRole: String(r[4] || 'MO').toUpperCase(),
              planDate: r[5] || amUi.planDate,
              shiftCode: sh,
              grup: gr,
              machineName: mCfg ? mCfg.code : String(r[0]),
              activeNozzles: mCfg ? mCfg.activeNozzles : Number(r[6] || 0),
              suggestedMo: getSuggestedRollingMo(gr, amUi.planDate, idx),
              detail: String(r[7] || r[1])
            };
          });
          amUi.parsedPreview = {
            sourceFileName: file.name,
            planDate: amUi.planDate,
            isBiweeklyTeflonWeek: false,
            keteranganNotes: ['Format Template Jadwal AM Langsung'],
            tickets: simpleDrafts
          };
          renderCurrentView();
          showToast(`${simpleDrafts.length} jadwal AM terbaca dari template Excel!`);
          return;
        }
      } else if (ext === 'pdf') {
        const pdfjsLib = await ensurePdfLib();
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          // Kelompokkan teks PDF berdasarkan posisi baris koordinat Y
          const yMap = new Map();
          content.items.forEach(it => {
            const y = Math.round(it.transform[5] / 4) * 4;
            if (!yMap.has(y)) yMap.set(y, []);
            yMap.get(y).push({ x: it.transform[4], str: it.str });
          });
          [...yMap.entries()]
            .sort((a, b) => b[0] - a[0])
            .forEach(([, items]) => {
              const sorted = items.sort((a, b) => a.x - b.x).map(i => i.str.trim()).filter(Boolean);
              if (sorted.length) rows2D.push(sorted);
            });
        }
        if (rows2D.length < 3) {
          showToast('PDF ini berupa hasil foto/scan gambar. Gunakan file Excel (.xlsx) atau PDF export asli agar akurat.', 'error');
        }
      } else {
        return showToast('Gunakan file format .xlsx, .csv, atau .pdf!', 'error');
      }

      amUi.parsedPreview = parseMatrixRowsToTickets(rows2D, file.name);
      amUi.planDate = amUi.parsedPreview.planDate;
      renderCurrentView();
      showToast(`Berhasil mengekstrak ${amUi.parsedPreview.tickets.length} rencana tiket AM!`);
    } catch (err) {
      showToast('Gagal membaca file: ' + (err.message || err), 'error');
    }
  };

  // Tombol Quick-Generate Rutin (Basic Condition Semua Mesin / Rolling Mingguan tanpa upload file)
  window.amQuickGenerateRoutine = function (mode) {
    const planDate = document.getElementById('amPlanDateInput')?.value || amUi.planDate;
    amUi.planDate = planDate;
    const shiftInfo = getActiveShiftInfo();
    const sCode = shiftInfo.code === 'OFF' ? 'S1' : shiftInfo.code;
    const grup = getGroupForShiftOnDate(sCode, planDate);

    const drafts = [];
    state.amConfig.machines.forEach((cfg, idx) => {
      if (mode === 'BASIC_CONDITION' && cfg.basicInspection) {
        drafts.push({
          amType: 'BASIC_CONDITION',
          typeLabel: 'Basic Condition Inspection',
          targetRole: 'OP_MO',
          planDate,
          shiftCode: sCode,
          grup,
          machineName: cfg.code,
          activeNozzles: cfg.activeNozzles || 0,
          suggestedMo: getSuggestedRollingMo(grup, planDate, idx),
          detail: `Pengecekan Basic Condition & kebersihan standar mesin ${cfg.code} (CLIT: Clean, Lubricate, Inspect, Tighten).`
        });
      } else if (mode === 'ROLLING_WEEKLY' && (cfg.oringWeeklyMo || cfg.teflon2Weekly)) {
        drafts.push({
          amType: 'ROLLING_MINGGUAN',
          typeLabel: 'Rolling Mingguan MO (O-Ring & Teflon)',
          targetRole: 'MO',
          planDate,
          shiftCode: sCode,
          grup,
          machineName: cfg.code,
          activeNozzles: cfg.activeNozzles || 8,
          suggestedMo: getSuggestedRollingMo(grup, planDate, idx),
          detail: `Jadwal Rolling MO 1 Minggu 1x penggantian O-Ring & cek Teflon mesin ${cfg.code}.`
        });
      }
    });

    amUi.parsedPreview = {
      sourceFileName: mode === 'BASIC_CONDITION' ? 'Generator Basic Condition Semua Mesin' : 'Generator Rolling MO Mingguan',
      planDate,
      isBiweeklyTeflonWeek: getWeekIndex(planDate) % 2 === 1,
      keteranganNotes: [],
      tickets: drafts
    };
    renderCurrentView();
    showToast(`${drafts.length} draft tiket siap diterbitkan!`);
  };

  window.amDownloadExcelTemplate = function () {
    const csv = [
      'MESIN,KEGIATAN,SHIFT,GRUP,TARGET_ROLE,TANGGAL,JUMLAH_NOZZLE,DETAIL_INSTRUKSI',
      '"AR60PM2 18","AM O-Ring Nozzle Shiftly","S1","A","MO","' + amUi.planDate + '","12","Cek & ganti O-Ring Nozzle aktif"',
      '"APL4S 23 8L","Penggantian Teflon 2 Mingguan","S1","A","MO","' + amUi.planDate + '","8","Ganti teflon seal head rutin"',
      '"XIANFEI 05","Basic Condition Inspection","S2","C","OP_MO","' + amUi.planDate + '","12","Pengecekan baut, sensor & kebocoran"',
      '"APL4S 31 6L","AM Persiapan Mesin Shift Berikutnya","S1","A","OP","' + amUi.planDate + '","6","Persiapan start produksi Shift 2"'
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'TEMPLATE_JADWAL_AM_LUMAINT.csv';
    a.click();
  };

  window.amRemoveDraftItem = function (idx) {
    if (!amUi.parsedPreview) return;
    amUi.parsedPreview.tickets.splice(idx, 1);
    renderCurrentView();
  };

  window.amPublishDraftTickets = async function () {
    if (!amUi.parsedPreview || !amUi.parsedPreview.tickets.length) return;
    const u = state.currentUser;
    const list = amUi.parsedPreview.tickets;
    showToast(`Menerbitkan ${list.length} tiket AM ke grup...`, 'info');

    for (const d of list) {
      const t = {
        id: makeAmId(),
        createdAt: new Date().toISOString(),
        createdBy: u.idUser,
        sourceFile: amUi.parsedPreview.sourceFileName,
        planDate: d.planDate,
        shiftCode: d.shiftCode,
        grup: d.grup,
        machineName: d.machineName,
        amType: d.amType,
        typeLabel: d.typeLabel,
        targetRole: d.targetRole, // 'OP' | 'MO' | 'OP_MO'
        activeNozzles: Number(d.activeNozzles) || 0,
        suggestedMo: d.suggestedMo || '',
        detail: d.detail,
        status: 'UNASSIGNED', // Wajib di-assign Staff dulu ke OP/MO!
        assignedBy: '',
        executorName: '',
        executorRole: '',
        startedAt: '',
        finishedAt: '',
        verifiedAt: '',
        verifiedBy: '',
        condBefore: '',
        condAfter: '',
        nozzleChecks: {}, // { 1: true, 2: true ... }
        sparepartUsed: '',
        fotoBefore: '',
        fotoAfter: '',
        helpRequested: false,
        helpNote: ''
      };
      await pushAmTicket(t);
    }

    const groupsHit = [...new Set(list.map(x => x.grup))];
    groupsHit.forEach(g => {
      pushNotif(`[JADWAL AM BARU] ${list.filter(x => x.grup === g).length} tiket AM (${amUi.parsedPreview.planDate}) turun ke Grup ${g}. Mohon Staff lakukan Assign.`, { targetGroup: g });
    });

    amUi.parsedPreview = null;
    navigateTo('am_staff');
    showToast(`${list.length} tiket AM berhasil turun ke Wadah Staff!`);
  };

  // Input Tiket AM Manual Satuan oleh Admin / Staff
  window.amSubmitManualTicket = async function (e) {
    e.preventDefault();
    const mCode = document.getElementById('amManMachine').value;
    const cfg = matchMachineConfig(mCode);
    const sh = document.getElementById('amManShift').value;
    const dt = document.getElementById('amManDate').value;
    const gr = document.getElementById('amManGrup').value;
    const tp = document.getElementById('amManType').value;
    const roleTarget = document.getElementById('amManRole').value;
    const det = document.getElementById('amManDetail').value.trim();

    const typeNames = {
      ORING_SHIFTLY: 'AM O-Ring Nozzle (Shiftly)',
      TEFLON_2MINGGUAN: 'Ganti Teflon Rutin (2 Mingguan)',
      ROLLING_MINGGUAN: 'Rolling Mingguan MO (O-Ring & Teflon)',
      BASIC_CONDITION: 'Basic Condition Inspection',
      PERSIAPAN_MESIN: 'AM Persiapan Mesin Shift Berikutnya'
    };

    const t = {
      id: makeAmId(),
      createdAt: new Date().toISOString(),
      createdBy: state.currentUser.idUser,
      sourceFile: 'Input Manual',
      planDate: dt,
      shiftCode: sh,
      grup: gr,
      machineName: mCode,
      amType: tp,
      typeLabel: typeNames[tp] || tp,
      targetRole: roleTarget,
      activeNozzles: cfg ? cfg.activeNozzles : 0,
      suggestedMo: getSuggestedRollingMo(gr, dt, 0),
      detail: det,
      status: 'UNASSIGNED',
      assignedBy: '',
      executorName: '',
      executorRole: '',
      startedAt: '',
      finishedAt: '',
      verifiedAt: '',
      verifiedBy: '',
      condBefore: '',
      condAfter: '',
      nozzleChecks: {},
      sparepartUsed: '',
      fotoBefore: '',
      fotoAfter: '',
      helpRequested: false,
      helpNote: ''
    };

    await pushAmTicket(t);
    pushNotif(`[TIKET AM] ${t.typeLabel} — ${t.machineName} turun ke Staff Grup ${gr}.`, { targetGroup: gr });
    closeActionModal();
    renderAll();
    showToast(`Tiket AM ${t.machineName} dibuat!`);
  };

  // =========================================================================
  // 5. ALUR WAJIB ASSIGN STAFF -> EKSEKUSI OP/MO -> VERIFIKASI STAFF
  // =========================================================================
  function canStaffManageAm(grup) {
    const u = state.currentUser;
    if (!u) return false;
    const r = getNormalizedRole(u);
    if (r === 'ADMIN' || r === 'PLANNER') return true;
    return r === 'STAFF' && (u.grup || '').toUpperCase() === (grup || '').toUpperCase();
  }

  window.amOpenAssignModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    // Ambil daftar OP dan MO sesuai grup jam kerjanya (+ MO yang sedang OT ke grup tersebut)
    const candidates = state.users.filter(u => {
      const r = getNormalizedRole(u);
      if (r !== 'OPERATOR' && r !== 'MO') return false;
      if (t.targetRole === 'MO' && r !== 'MO') return false;
      if (t.targetRole === 'OP' && r !== 'OPERATOR') return false;
      const sameGrup = (u.grup || '').toUpperCase() === (t.grup || '').toUpperCase();
      const ov = state.rosterOverrides[u.idUser] || {};
      const isOtHere = ov.status === 'OT' && (ov.otGrup || '').toUpperCase() === (t.grup || '').toUpperCase();
      if (ov.status === 'CUTI') return false;
      return sameGrup || isOtHere;
    });

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Assign Tiket AM Grup ${escapeHtml(t.grup)} — ${escapeHtml(t.machineName)}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amConfirmAssign(event, '${t.id}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3 space-y-1">
          <div class="font-bold text-[#E9730C]">${escapeHtml(t.typeLabel)} (${escapeHtml(t.shiftCode)} • ${escapeHtml(t.planDate)})</div>
          <div class="text-[#22262A]">${escapeHtml(t.detail)}</div>
          ${t.suggestedMo ? `<div class="text-[11px] text-[#5D36FF] font-bold pt-1">🔄 Rekomendasi Rolling Mingguan MO: ${escapeHtml(t.suggestedMo)}</div>` : ''}
        </div>
        <div>
          <label class="block font-semibold mb-1">Pilih Eksekutor (${t.targetRole === 'MO' ? 'Khusus MO' : t.targetRole === 'OP' ? 'Khusus Operator' : 'OP / MO'} Grup ${escapeHtml(t.grup)}) *</label>
          <select id="amSelExec" required class="sap-input px-3 py-2.5 text-xs font-semibold">
            <option value="">-- Pilih Nama Personil Grup ${escapeHtml(t.grup)} --</option>
            ${candidates.map(c => {
              const r = getNormalizedRole(c);
              const isRec = c.idUser === t.suggestedMo;
              return `<option value="${escapeAttr(c.idUser)}|${r}" ${isRec ? 'selected' : ''}>[${r}] ${escapeHtml(c.idUser)} ${isRec ? '★ (Jadwal Rolling)' : ''}</option>`;
            }).join('')}
          </select>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Assign Tugas Sekarang</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amConfirmAssign = async function (e, id) {
    e.preventDefault();
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const [name, role] = document.getElementById('amSelExec').value.split('|');
    t.executorName = name;
    t.executorRole = role || 'MO';
    t.assignedBy = state.currentUser.idUser;
    t.status = 'ASSIGNED';
    await pushAmTicket(t);
    pushNotif(`[TUGAS AM] ${t.typeLabel} di ${t.machineName} ditugaskan Staff kepada ${name}.`, { targetUser: name, targetGroup: t.grup });
    closeActionModal();
    renderAll();
    showToast(`Berhasil di-assign ke ${name}!`);
  };

  // Tombol "Mulai Kerjakan"
  window.amStartWork = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    t.status = 'IN_PROGRESS';
    if (!t.startedAt) t.startedAt = new Date().toISOString();
    await pushAmTicket(t);
    renderAll();
    amOpenExecuteModal(id);
  };

  // Tombol "Minta Bantuan" (Standar aplikasi jika OP/MO butuh bantuan saat AM)
  window.amRequestHelp = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const note = prompt(`Tulis kendala pada ${t.machineName} untuk memanggil bantuan MO/Staff Grup ${t.grup}:`, t.helpNote || 'Ada baut/nozzle macet, butuh bantuan MO');
    if (!note) return;
    t.helpRequested = true;
    t.helpNote = note.trim();
    await pushAmTicket(t);
    pushNotif(`[BANTUAN AM] ${t.executorName} minta bantuan di ${t.machineName}: ${t.helpNote}`, { targetGroup: t.grup });
    renderAll();
    showToast('Sinyal bantuan dikirim ke Staff & MO Grup ' + t.grup);
  };

  // Modal Eksekusi Lengkap: Kondisi Before, Foto Before, Checklist Dinamis Nozzle 1-N, Kondisi After, Foto After
  let amDraftBeforeImg = '', amDraftAfterImg = '';
  window.amOpenExecuteModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    amDraftBeforeImg = t.fotoBefore || '';
    amDraftAfterImg = t.fotoAfter || '';
    const mCfg = matchMachineConfig(t.machineName);
    const nozCount = mCfg ? Number(mCfg.activeNozzles) : Number(t.activeNozzles || 0);
    const showNozzles = nozCount > 0 && ['ORING_SHIFTLY', 'ROLLING_MINGGUAN', 'TEFLON_2MINGGUAN', 'AM_KETERANGAN'].includes(t.amType);

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 bg-[#107E3E] text-white flex justify-between items-center text-xs font-bold">
        <span>Eksekusi AM — ${escapeHtml(t.machineName)}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSubmitExecution(event, '${t.id}', ${showNozzles ? nozCount : 0})" class="p-4 space-y-3.5 text-xs">
        <div class="bg-[#F8FAFC] border rounded-xl p-2.5 space-y-0.5">
          <div class="font-bold text-brand">${escapeHtml(t.typeLabel)}</div>
          <div class="text-[11px] text-[#6A6D70]">${escapeHtml(t.detail)}</div>
        </div>

        <!-- 1. KONDISI & FOTO BEFORE -->
        <div class="bg-[#FEF3E8]/60 border border-[#FAD4B4] rounded-xl p-3 space-y-2">
          <div class="font-bold text-[#E9730C] uppercase text-[11px]">1. Kondisi Before (Sebelum AM) *</div>
          <textarea id="amCondBefore" required rows="2" placeholder="Tulis kondisi awal sebelum dikerjakan (misal: O-ring nozzle 3 & 7 getas, teflon mulai aus)..." class="sap-input p-2">${escapeHtml(t.condBefore || '')}</textarea>
          <div class="flex items-center justify-between">
            <label class="px-3 py-1.5 rounded-lg bg-white border border-[#BFC6CE] font-bold cursor-pointer text-[11px]">
              📷 Ambil Foto Before
              <input type="file" accept="image/*" capture="environment" class="hidden" onchange="amUploadExecPhoto(event, 'before')" />
            </label>
            <button type="button" onclick="amUseSamplePhoto('before')" class="text-[11px] text-[#E9730C] font-bold">Foto Contoh</button>
          </div>
          <img id="amPrevBefore" src="${escapeAttr(amDraftBeforeImg)}" class="${amDraftBeforeImg ? '' : 'hidden'} h-28 w-full object-cover rounded-lg border" />
        </div>

        <!-- 2. CHECKLIST NOZZLE FLEKSIBEL (SESUAI SETTING ADMIN) -->
        ${showNozzles ? `
          <div class="bg-[#EBF4FD]/60 border border-[#B3D7FF] rounded-xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-bold text-brand uppercase text-[11px]">2. Checklist Nozzle Aktif (1 – ${nozCount}) *</span>
              <button type="button" onclick="document.querySelectorAll('.am-noz-cb').forEach(c => c.checked = true)" class="text-[11px] font-bold text-brand underline">Centang Semua</button>
            </div>
            <div class="grid grid-cols-4 sm:grid-cols-4 gap-1.5">
              ${Array.from({ length: nozCount }, (_, i) => i + 1).map(n => `
                <label class="flex items-center gap-1.5 bg-white border rounded-lg px-2 py-1.5 cursor-pointer font-semibold text-[11px]">
                  <input type="checkbox" id="amNoz_${n}" ${t.nozzleChecks?.[n] ? 'checked' : ''} class="am-noz-cb w-4 h-4 accent-[#0A6ED1]" />
                  <span>Noz ${n}</span>
                </label>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- 3. KONDISI & FOTO AFTER -->
        <div class="bg-[#EAF8F0]/70 border border-[#BAE8CD] rounded-xl p-3 space-y-2">
          <div class="font-bold text-[#107E3E] uppercase text-[11px]">${showNozzles ? '3.' : '2.'} Kondisi After (Sesudah AM) &amp; Part *</div>
          <textarea id="amCondAfter" required rows="2" placeholder="Tulis hasil setelah dikerjakan (misal: Seluruh O-ring terpasang rapat, tes jalan tidak bocor)..." class="sap-input p-2">${escapeHtml(t.condAfter || '')}</textarea>
          <input id="amPartUsed" required type="text" value="${escapeAttr(t.sparepartUsed || '')}" placeholder="Part yang diganti (contoh: O-Ring Viton 12 pcs / Teflon 1 set / Nihil) *" class="sap-input px-2.5 py-2" />
          <div class="flex items-center justify-between">
            <label class="px-3 py-1.5 rounded-lg bg-white border border-[#BFC6CE] font-bold cursor-pointer text-[11px]">
              📷 Ambil Foto After
              <input type="file" accept="image/*" capture="environment" class="hidden" onchange="amUploadExecPhoto(event, 'after')" />
            </label>
            <button type="button" onclick="amUseSamplePhoto('after')" class="text-[11px] text-[#107E3E] font-bold">Foto Contoh</button>
          </div>
          <img id="amPrevAfter" src="${escapeAttr(amDraftAfterImg)}" class="${amDraftAfterImg ? '' : 'hidden'} h-28 w-full object-cover rounded-lg border" />
        </div>

        <button type="submit" class="w-full py-3 rounded-xl bg-[#107E3E] text-white font-bold uppercase shadow">Simpan Before/After &amp; Lapor Selesai</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amUploadExecPhoto = async function (e, which) {
    const f = e.target.files[0];
    if (!f) return;
    const b64 = await compressImage(f);
    if (which === 'before') {
      amDraftBeforeImg = b64;
      const el = document.getElementById('amPrevBefore');
      el.src = b64; el.classList.remove('hidden');
    } else {
      amDraftAfterImg = b64;
      const el = document.getElementById('amPrevAfter');
      el.src = b64; el.classList.remove('hidden');
    }
  };

  window.amUseSamplePhoto = function (which) {
    if (which === 'before') {
      amDraftBeforeImg = makeImg('AM Kondisi Before', '#B45309', '#E9730C');
      const el = document.getElementById('amPrevBefore');
      el.src = amDraftBeforeImg; el.classList.remove('hidden');
    } else {
      amDraftAfterImg = makeImg('AM Kondisi After OK', '#107E3E', '#18A052');
      const el = document.getElementById('amPrevAfter');
      el.src = amDraftAfterImg; el.classList.remove('hidden');
    }
  };

  window.amSubmitExecution = async function (e, id, nozCount) {
    e.preventDefault();
    if (!amDraftBeforeImg || !amDraftAfterImg) {
      return showToast('Foto Kondisi Before dan Foto Kondisi After wajib diisi!', 'error');
    }
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;

    const checks = {};
    if (nozCount > 0) {
      let checkedCnt = 0;
      for (let i = 1; i <= nozCount; i++) {
        const ok = !!document.getElementById('amNoz_' + i)?.checked;
        checks[i] = ok;
        if (ok) checkedCnt++;
      }
      if (checkedCnt < nozCount && !confirm(`Baru ${checkedCnt} dari ${nozCount} nozzle yang dicentang. Tetap kirim laporan?`)) {
        return;
      }
    }

    t.condBefore = document.getElementById('amCondBefore').value.trim();
    t.condAfter = document.getElementById('amCondAfter').value.trim();
    t.sparepartUsed = document.getElementById('amPartUsed').value.trim();
    t.fotoBefore = amDraftBeforeImg;
    t.fotoAfter = amDraftAfterImg;
    t.nozzleChecks = checks;
    if (!t.startedAt) t.startedAt = new Date().toISOString();
    t.finishedAt = new Date().toISOString();
    t.helpRequested = false;
    t.status = 'WAITING_VERIFY';

    await pushAmTicket(t);
    pushNotif(`[VERIFIKASI AM] ${t.machineName} selesai dikerjakan oleh ${t.executorName}. Menunggu verifikasi Staff Grup ${t.grup}.`, { targetGroup: t.grup });
    closeActionModal();
    renderAll();
    showToast('Laporan AM terkirim ke Verifikasi Staff!');
  };

  window.amVerifyTicket = async function (id, approve) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    if (approve) {
      t.status = 'CLOSED';
      t.verifiedAt = new Date().toISOString();
      t.verifiedBy = state.currentUser.idUser;
      await pushAmTicket(t);
      pushNotif(`[AM CLOSED] ${t.machineName} (${t.typeLabel}) diverifikasi OK oleh ${t.verifiedBy}.`, { targetUser: t.executorName, targetGroup: t.grup });
      showToast(`Tiket AM ${t.machineName} CLOSED!`);
    } else {
      const reason = prompt('Alasan dikembalikan ke eksekutor:');
      if (!reason) return;
      t.status = 'IN_PROGRESS';
      t.helpNote = `Revisi Staff (${state.currentUser.idUser}): ${reason}`;
      await pushAmTicket(t);
      pushNotif(`[REVISI AM] ${t.machineName} dikembalikan ke ${t.executorName}: ${reason}`, { targetUser: t.executorName });
      showToast('Tiket dikembalikan untuk revisi.', 'info');
    }
    renderAll();
  };

  // =========================================================================
  // 6. PENGATURAN NOZZLE FLEKSIBEL (CHECKBOX 1-20 ON/OFF PER MESIN OLEH ADMIN)
  // =========================================================================
  window.amOpenMachineConfigModal = function (idx = -1) {
    const m = idx >= 0
      ? state.amConfig.machines[idx]
      : { code: '', alias: [], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 12, basicInspection: true };
    const maxN = 20;

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Setting Parameter AM & Nozzle — ' + escapeHtml(m.code) : 'Tambah Mesin AM Baru'}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveMachineConfig(event, ${idx})" class="p-4 space-y-3.5 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="font-semibold block mb-1">Nama / Kode Mesin *</label>
            <input id="amCfgCode" required value="${escapeAttr(m.code)}" placeholder="Contoh: AR60PM2 18" class="sap-input px-3 py-2" />
          </div>
          <div>
            <label class="font-semibold block mb-1">Kata Kunci di File Excel/PDF (koma)</label>
            <input id="amCfgAlias" value="${escapeAttr((m.alias || []).join(', '))}" placeholder="APK 18, LIRTM007" class="sap-input px-3 py-2" />
          </div>
        </div>

        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2">
          <div class="font-bold text-[#354A5F] uppercase text-[11px]">Aturan Jadwal Otomatis Mesin Ini</div>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgShiftly" type="checkbox" ${m.oringShiftly ? 'checked' : ''} class="w-4 h-4 accent-[#E9730C]" /> <span><strong>O-Ring Nozzle Shiftly</strong> (Otomatis turun tiket tiap mesin aktif di Shift 1/2/3)</span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgWeekly" type="checkbox" ${m.oringWeeklyMo ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" /> <span><strong>Rolling Mingguan MO (1 Minggu 1x)</strong> untuk ganti O-Ring &amp; cek Teflon</span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgTeflon" type="checkbox" ${m.teflon2Weekly ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> <span><strong>Ganti Teflon Rutin 2 Minggu Sekali</strong> (Start minggu ke-2 awal minggu)</span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgBasic" type="checkbox" ${m.basicInspection ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" /> <span>Ikut <strong>Basic Condition Inspection</strong></span></label>
        </div>

        <div class="bg-[#EBF4FD]/60 border border-[#B3D7FF] rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-bold text-brand uppercase text-[11px]">Jumlah Nozzle Aktif (Centang Nozzle yang Aktif)</span>
            <span id="amNozCountLabel" class="px-2 py-0.5 rounded bg-[#0A6ED1] text-white font-bold text-[10px]">${m.activeNozzles || 0} Aktif</span>
          </div>
          <div class="grid grid-cols-5 gap-1.5">
            ${Array.from({ length: maxN }, (_, i) => i + 1).map(n => `
              <label class="flex items-center gap-1 bg-white border rounded px-2 py-1 cursor-pointer text-[11px] font-semibold">
                <input type="checkbox" class="am-cfg-noz-cb w-3.5 h-3.5 accent-[#0A6ED1]" value="${n}" ${n <= (m.activeNozzles || 0) ? 'checked' : ''}
                  onchange="document.getElementById('amNozCountLabel').textContent = document.querySelectorAll('.am-cfg-noz-cb:checked').length + ' Aktif'" />
                <span>#${n}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Konfigurasi Mesin</button>
          ${idx >= 0 ? `<button type="button" onclick="amDeleteMachineConfig(${idx})" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSaveMachineConfig = function (e, idx) {
    e.preventDefault();
    const checkedNoz = document.querySelectorAll('.am-cfg-noz-cb:checked').length;
    const code = document.getElementById('amCfgCode').value.trim();
    const alias = document.getElementById('amCfgAlias').value.split(',').map(x => x.trim()).filter(Boolean);
    const rec = {
      code,
      alias: alias.length ? alias : [code],
      oringShiftly: document.getElementById('amCfgShiftly').checked,
      oringWeeklyMo: document.getElementById('amCfgWeekly').checked,
      teflon2Weekly: document.getElementById('amCfgTeflon').checked,
      basicInspection: document.getElementById('amCfgBasic').checked,
      activeNozzles: checkedNoz
    };
    if (idx >= 0) state.amConfig.machines[idx] = rec;
    else state.amConfig.machines.push(rec);
    saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast(`Parameter ${code} (${checkedNoz} nozzle aktif) disimpan!`);
  };

  window.amDeleteMachineConfig = function (idx) {
    const m = state.amConfig.machines[idx];
    if (!m || !confirm(`Hapus konfigurasi mesin ${m.code}?`)) return;
    state.amConfig.machines.splice(idx, 1);
    saveAmConfig();
    closeActionModal();
    renderCurrentView();
  };

  window.amOpenManualModal = function () {
    const shift = getActiveShiftInfo();
    const sCode = shift.code === 'OFF' ? 'S1' : shift.code;
    const g = shift.activeGroup === '-' ? 'A' : shift.activeGroup;
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Buat Tiket AM Manual</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSubmitManualTicket(event)" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Tanggal *</label><input id="amManDate" type="date" required value="${amUi.planDate}" class="sap-input px-2.5 py-2" /></div>
          <div><label class="font-semibold block mb-1">Shift *</label><select id="amManShift" class="sap-input px-2.5 py-2">${['S1', 'S2', 'S3'].map(s => `<option value="${s}" ${s === sCode ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Grup Tujuan *</label><select id="amManGrup" class="sap-input px-2.5 py-2">${['A', 'B', 'C', 'NS'].map(gr => `<option value="${gr}" ${gr === g ? 'selected' : ''}>Grup ${gr}</option>`).join('')}</select></div>
          <div><label class="font-semibold block mb-1">Target Eksekutor *</label><select id="amManRole" class="sap-input px-2.5 py-2"><option value="MO">MO</option><option value="OP">Operator (OP)</option><option value="OP_MO">OP atau MO</option></select></div>
        </div>
        <div>
          <label class="font-semibold block mb-1">Mesin *</label>
          <select id="amManMachine" class="sap-input px-2.5 py-2">
            ${state.amConfig.machines.map(m => `<option value="${escapeAttr(m.code)}">${escapeHtml(m.code)} (${m.activeNozzles} Nozzle)</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Jenis Kegiatan AM *</label>
          <select id="amManType" class="sap-input px-2.5 py-2">
            <option value="ORING_SHIFTLY">AM O-Ring Nozzle (Shiftly)</option>
            <option value="ROLLING_MINGGUAN">Rolling Mingguan MO (O-Ring &amp; Teflon)</option>
            <option value="TEFLON_2MINGGUAN">Ganti Teflon Rutin (2 Mingguan)</option>
            <option value="PERSIAPAN_MESIN">AM Persiapan Mesin Shift Berikutnya</option>
            <option value="BASIC_CONDITION">Basic Condition Inspection</option>
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Instruksi Detail *</label>
          <textarea id="amManDetail" required rows="2" placeholder="Tulis detail pekerjaan AM..." class="sap-input p-2.5"></textarea>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Terbitkan ke Wadah Staff</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  // =========================================================================
  // 7. TAMPILAN UI 5 SUB-MENU AM (SESUAI STANDAR SAP FIORI LUMAINT)
  // =========================================================================
  function amStatusBadge(st) {
    const map = {
      UNASSIGNED: ['Menunggu Assign Staff', 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]'],
      ASSIGNED: ['Ditugaskan', 'bg-[#EBF4FD] text-[#0A6ED1] border-[#B3D7FF]'],
      IN_PROGRESS: ['Dikerjakan', 'bg-[#F2EEFF] text-[#5D36FF] border-[#D5C9FF]'],
      WAITING_VERIFY: ['Verifikasi Staff', 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]'],
      CLOSED: ['Closed', 'bg-[#EAF8F0] text-[#107E3E] border-[#BAE8CD]']
    };
    const [lbl, cls] = map[st] || [st, 'bg-slate-100 text-slate-600'];
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls} whitespace-nowrap">${lbl}</span>`;
  }

  function getAmCounts() {
    const u = state.currentUser;
    if (!u) return { total: 0, staff: 0, op: 0, mo: 0 };
    const role = getNormalizedRole(u);
    const myName = u.idUser;
    const myGrup = (u.grup || '').toUpperCase();

    const staffCnt = state.amTickets.filter(t =>
      (t.status === 'UNASSIGNED' || t.status === 'WAITING_VERIFY' || t.helpRequested) &&
      (role === 'ADMIN' || role === 'PLANNER' || t.grup === myGrup)
    ).length;

    const opCnt = state.amTickets.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      t.executorRole === 'OPERATOR' &&
      (role !== 'OPERATOR' ? (role === 'ADMIN' || t.grup === myGrup) : t.executorName === myName)
    ).length;

    const moCnt = state.amTickets.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      t.executorRole === 'MO' &&
      (role !== 'MO' ? (role === 'ADMIN' || t.grup === myGrup) : t.executorName === myName)
    ).length;

    let personalTotal = 0;
    if (role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER') personalTotal = staffCnt;
    else if (role === 'MO') personalTotal = moCnt;
    else personalTotal = opCnt;

    return { total: personalTotal, staff: staffCnt, op: opCnt, mo: moCnt };
  }

  function renderAmTicketCard(t, actionButtonsHtml) {
    const nozTotal = Object.keys(t.nozzleChecks || {}).length;
    const nozOk = Object.values(t.nozzleChecks || {}).filter(Boolean).length;
    return `
      <div class="sap-card rounded-xl overflow-hidden flex flex-col ${t.helpRequested ? 'border-[#BB0000] ring-1 ring-[#BB0000]' : ''}">
        <div class="px-3 py-2 bg-[#F8FAFC] border-b flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold text-[#354A5F] tabular-nums">${escapeHtml(t.planDate)} • ${escapeHtml(t.shiftCode)} (Grup ${escapeHtml(t.grup)})</span>
          ${amStatusBadge(t.status)}
        </div>
        <div class="p-3.5 flex-1 space-y-2 text-xs">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-extrabold text-sm text-[#22262A]">${escapeHtml(t.machineName)}</div>
              <div class="text-[11px] font-bold text-[#E9730C]">${escapeHtml(t.typeLabel)}</div>
            </div>
            ${t.activeNozzles ? `<span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold text-[10px] shrink-0">${t.activeNozzles} Nozzle</span>` : ''}
          </div>
          <p class="text-[#556B82] leading-snug">${escapeHtml(t.detail)}</p>

          ${t.executorName ? `
            <div class="text-[11px] bg-[#F3F5F7] px-2.5 py-1.5 rounded-lg">
              Eksekutor: <strong class="text-brand">${escapeHtml(t.executorName)}</strong> (${escapeHtml(t.executorRole)})
              ${t.assignedBy ? `<span class="text-[#6A6D70]">• Assign: ${escapeHtml(t.assignedBy)}</span>` : ''}
            </div>
          ` : t.suggestedMo ? `
            <div class="text-[11px] bg-[#F2EEFF] text-[#5D36FF] px-2.5 py-1.5 rounded-lg font-semibold">
              🔄 Jadwal Rolling MO: <strong>${escapeHtml(t.suggestedMo)}</strong>
            </div>
          ` : ''}

          ${t.helpRequested ? `
            <div class="text-[11px] bg-[#FDECEC] text-[#BB0000] px-2.5 py-1.5 rounded-lg font-bold">
              🆘 Minta Bantuan: ${escapeHtml(t.helpNote)}
            </div>
          ` : t.helpNote ? `
            <div class="text-[11px] bg-[#FEF3E8] text-[#E9730C] px-2.5 py-1.5 rounded-lg font-semibold">
              📝 ${escapeHtml(t.helpNote)}
            </div>
          ` : ''}

          ${(t.condBefore || t.condAfter) ? `
            <div class="bg-[#EAF8F0] border border-[#BAE8CD] rounded-lg p-2.5 space-y-1 text-[11px]">
              <div><strong>Before:</strong> ${escapeHtml(t.condBefore)}</div>
              <div><strong>After:</strong> ${escapeHtml(t.condAfter)}</div>
              ${nozTotal ? `<div><strong>Checklist Nozzle:</strong> ${nozOk}/${nozTotal} OK</div>` : ''}
              <div><strong>Part:</strong> ${escapeHtml(t.sparepartUsed || '-')}</div>
              <div class="flex gap-2 pt-1">
                ${t.fotoBefore ? `<img src="${escapeAttr(t.fotoBefore)}" onclick="viewPhotoLightbox('${escapeAttr(t.fotoBefore)}','Before ${escapeAttr(t.machineName)}')" class="w-14 h-12 object-cover rounded border cursor-zoom-in" />` : ''}
                ${t.fotoAfter ? `<img src="${escapeAttr(t.fotoAfter)}" onclick="viewPhotoLightbox('${escapeAttr(t.fotoAfter)}','After ${escapeAttr(t.machineName)}')" class="w-14 h-12 object-cover rounded border border-[#107E3E] cursor-zoom-in" />` : ''}
              </div>
            </div>
          ` : ''}
        </div>
        <div class="px-3 py-2.5 bg-[#F8FAFC] border-t flex flex-wrap gap-1.5">
          ${actionButtonsHtml}
        </div>
      </div>
    `;
  }

  function viewAmLauncher() {
    const role = getNormalizedRole();
    const cnt = getAmCounts();
    const cards = [
      { id: 'am_admin', label: 'Input Schedule & Nozzle', desc: 'Upload Excel/PDF Planning & Setting Nozzle', icon: 'calendar', tint: 'bg-[#EBF4FD] text-[#0A6ED1]', badge: 0, show: role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER' },
      { id: 'am_staff', label: 'Wadah Tiket Staff', desc: 'Assign OP/MO sesuai Grup & Verifikasi', icon: 'users', tint: 'bg-[#FEF3E8] text-[#E9730C]', badge: cnt.staff, show: true },
      { id: 'am_op', label: 'Wadah AM Operator', desc: 'Persiapan Mesin & Basic Condition OP', icon: 'check', tint: 'bg-[#EAF8F0] text-[#107E3E]', badge: cnt.op, show: role !== 'MO' },
      { id: 'am_mo', label: 'Wadah AM Maintenance (MO)', desc: 'Rolling O-Ring, Teflon & Nozzle 1-16', icon: 'wrench', tint: 'bg-[#F2EEFF] text-[#5D36FF]', badge: cnt.mo, show: role !== 'OPERATOR' },
      { id: 'am_history', label: 'History & Laporan AM', desc: 'Arsip Before/After & Export CSV', icon: 'history', tint: 'bg-[#ECEFF3] text-[#354A5F]', badge: 0, show: true }
    ];

    const shift = getActiveShiftInfo();
    const wk = getWeekIndex(amUi.planDate);

    return `
      <div class="space-y-4">
        <div class="sap-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs text-[#556B82]">
            Shift Saat Ini: <strong class="text-brand">${escapeHtml(shift.label)} (Grup ${escapeHtml(shift.activeGroup)})</strong> •
            Siklus Minggu Ke-${wk + 1}: <strong class="text-[#5D36FF]">${wk % 2 === 1 ? 'Minggu Aktif Ganti Teflon 2-Mingguan + Rolling MO' : 'Minggu Rolling MO O-Ring'}</strong>
          </div>
          ${(role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER') ? `
            <button onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tiket AM Manual</button>
          ` : ''}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          ${cards.filter(c => c.show).map(c => `
            <button onclick="navigateTo('${c.id}')" class="relative sap-card rounded-xl p-3.5 text-left flex flex-col gap-2.5 active:scale-95 transition hover:border-[#0A6ED1]">
              ${waBadgeHtml(c.badge)}
              <div class="w-10 h-10 rounded-lg ${c.tint} flex items-center justify-center">${svgIcon(c.icon, 'w-5 h-5')}</div>
              <div>
                <div class="text-xs font-bold text-[#22262A]">${c.label}</div>
                <div class="text-[11px] text-[#6A6D70] leading-snug">${c.desc}</div>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function viewAmAdminSchedule() {
    const pv = amUi.parsedPreview;
    return `
      <div class="space-y-4">
        <!-- KOTAK 1: UPLOAD EXCEL / PDF PLANNING -->
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-xs uppercase text-[#354A5F]">1. Upload File Planning Produksi (Excel .xlsx / PDF) &amp; Generator Rutin</h3>
              <p class="text-[11px] text-[#6A6D70]">Otomatis mendeteksi Mesin jalan Shift 1/2/3, Persiapan Shift Berikutnya, baris KETERANGAN AM, serta Rolling Mingguan MO.</p>
            </div>
            <div class="flex gap-2">
              <button onclick="amDownloadExcelTemplate()" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white text-[11px] font-bold">⬇ Template CSV</button>
              <button onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-[11px] font-bold">+ Input Manual</button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
            <label class="md:col-span-2 border-2 border-dashed border-[#0A6ED1] bg-[#EBF4FD]/40 hover:bg-[#EBF4FD] rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer text-center transition">
              ${svgIcon('file', 'w-6 h-6 text-brand mb-1')}
              <span class="text-xs font-bold text-brand">Klik untuk Upload File Excel (.xlsx / .csv) atau PDF Planning</span>
              <span class="text-[11px] text-[#6A6D70]">Mendukung format Planning Departemen Liquid 2 (MIM/LIQ2/GEN/FRM033) &amp; Template Jadwal AM</span>
              <input type="file" accept=".xlsx,.xls,.csv,.pdf" class="hidden" onchange="amHandleScheduleFile(event)" />
            </label>

            <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2 text-xs">
              <div>
                <label class="font-bold text-[10px] text-[#6A6D70] uppercase block mb-1">Tanggal Jadwal Rutin</label>
                <input id="amPlanDateInput" type="date" value="${amUi.planDate}" onchange="amUi.planDate=this.value" class="sap-input px-2.5 py-1.5 text-xs" />
              </div>
              <button onclick="amQuickGenerateRoutine('ROLLING_WEEKLY')" class="w-full py-2 rounded-lg bg-[#5D36FF] text-white font-bold text-[11px]">🔄 Generate Rolling MO Mingguan</button>
              <button onclick="amQuickGenerateRoutine('BASIC_CONDITION')" class="w-full py-2 rounded-lg bg-[#107E3E] text-white font-bold text-[11px]">✓ Generate Basic Condition Semua Mesin</button>
            </div>
          </div>

          <!-- PREVIEW HASIL PARSER SEBELUM DITERBITKAN -->
          ${pv ? `
            <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3.5 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-xs font-bold text-[#E9730C]">Preview Hasil Baca: ${escapeHtml(pv.sourceFileName)} (${pv.tickets.length} Tiket)</div>
                  <div class="text-[11px] text-[#556B82]">Tanggal Planning: <strong>${escapeHtml(pv.planDate)}</strong> ${pv.keteranganNotes.length ? `• Keterangan Terbaca: <em>"${escapeHtml(pv.keteranganNotes.join('; '))}"</em>` : ''}</div>
                </div>
                <div class="flex gap-2">
                  <button onclick="amUi.parsedPreview=null; renderCurrentView();" class="px-3 py-1.5 rounded-lg bg-white border text-xs font-bold">Batal</button>
                  <button onclick="amPublishDraftTickets()" class="px-4 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold shadow">✓ Terbitkan Semua ke Wadah Staff</button>
                </div>
              </div>
              <div class="max-h-72 overflow-y-auto bg-white rounded-lg border divide-y text-xs">
                ${pv.tickets.map((d, idx) => `
                  <div class="p-2.5 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-bold">${escapeHtml(d.machineName)} — <span class="text-[#E9730C]">${escapeHtml(d.typeLabel)}</span></div>
                      <div class="text-[11px] text-[#6A6D70]">${d.shiftCode} (Grup ${d.grup}) • Target: ${d.targetRole} ${d.suggestedMo ? `• Rolling MO: <strong>${escapeHtml(d.suggestedMo)}</strong>` : ''}</div>
                      <div class="text-[11px] text-[#22262A] truncate">${escapeHtml(d.detail)}</div>
                    </div>
                    <button onclick="amRemoveDraftItem(${idx})" class="px-2 py-1 rounded text-[#BB0000] font-bold hover:bg-[#FDECEC]">✕</button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <!-- KOTAK 2: MASTER KONFIGURASI MESIN & CHECKBOX NOZZLE FLEKSIBEL -->
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-xs uppercase text-[#354A5F]">2. Pengaturan Fleksibel Nozzle (1–20 On/Off) &amp; Siklus AM per Mesin</h3>
              <p class="text-[11px] text-[#6A6D70]">Klik <strong>Setting Nozzle</strong> jika ada perubahan jumlah nozzle aktif/off di tiap mesin.</p>
            </div>
            <div class="flex items-center gap-2">
              <div class="text-[11px] flex items-center gap-1 bg-[#F8FAFC] border rounded-lg px-2.5 py-1">
                <span>Patokan Senin Minggu-1:</span>
                <input type="date" value="${state.amConfig.anchorMonday}" onchange="state.amConfig.anchorMonday=this.value; saveAmConfig(); showToast('Patokan minggu disimpan!');" class="border rounded px-1.5 py-0.5 text-[11px] font-bold" />
              </div>
              <button onclick="amOpenMachineConfigModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Mesin AM</button>
            </div>
          </div>

          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                <tr>
                  <th class="p-2.5">Mesin</th>
                  <th class="p-2.5 text-center">Nozzle Aktif</th>
                  <th class="p-2.5 text-center">O-Ring Shiftly</th>
                  <th class="p-2.5 text-center">Rolling MO 1x/Mgg</th>
                  <th class="p-2.5 text-center">Teflon 2 Mgg</th>
                  <th class="p-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                ${state.amConfig.machines.map((m, idx) => `
                  <tr class="hover:bg-[#F8FAFC]">
                    <td class="p-2.5 font-bold">${escapeHtml(m.code)}</td>
                    <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded-full bg-[#EBF4FD] text-brand font-bold text-[11px]">${m.activeNozzles || 0} Nozzle</span></td>
                    <td class="p-2.5 text-center">${m.oringShiftly ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${m.oringWeeklyMo ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${m.teflon2Weekly ? '✅' : '—'}</td>
                    <td class="p-2.5 text-right">
                      <button onclick="amOpenMachineConfigModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Setting Nozzle</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function viewAmStaffBucket() {
    const u = state.currentUser;
    const myGrup = (u.grup || '').toUpperCase();
    const curFilter = amUi.filterGrup === 'ALL' && getNormalizedRole(u) === 'STAFF' ? myGrup : amUi.filterGrup;

    const list = state.amTickets.filter(t =>
      t.status !== 'CLOSED' &&
      (curFilter === 'ALL' || t.grup === curFilter)
    );
    const needAssign = list.filter(t => t.status === 'UNASSIGNED');
    const needVerify = list.filter(t => t.status === 'WAITING_VERIFY');
    const inProg = list.filter(t => t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS');

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1.5 overflow-x-auto pb-1">
            ${['ALL', 'A', 'B', 'C', 'NS'].map(g => `
              <button onclick="amUi.filterGrup='${g}'; renderCurrentView();" class="px-3 py-1.5 rounded-full text-xs font-bold border ${curFilter === g ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">${g === 'ALL' ? 'Semua Grup' : 'Grup ' + g}</button>
            `).join('')}
          </div>
          ${(getNormalizedRole(u) !== 'OPERATOR' && getNormalizedRole(u) !== 'MO') ? `<button onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tiket Manual</button>` : ''}
        </div>

        ${needVerify.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-[#107E3E]">✔ Menunggu Verifikasi Selesai Staff (${needVerify.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needVerify.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, ok
                  ? `<button onclick="amVerifyTicket('${t.id}', false)" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] text-xs font-bold">Revisi</button>
                     <button onclick="amVerifyTicket('${t.id}', true)" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">Verifikasi &amp; Close</button>`
                  : `<span class="text-[11px] text-[#6A6D70]">Menunggu Staff Grup ${escapeHtml(t.grup)}</span>`
                );
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="space-y-2">
          <div class="text-xs font-bold uppercase text-[#E9730C]">📋 Wajib Assign ke OP / MO (${needAssign.length})</div>
          ${needAssign.length === 0 ? `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#6A6D70]">Semua tiket AM sudah di-assign.</div>` : `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needAssign.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, ok
                  ? `<button onclick="amOpenAssignModal('${t.id}')" class="w-full py-2 rounded-lg btn-brand text-xs font-bold">Pilih &amp; Assign OP/MO Grup ${escapeHtml(t.grup)}</button>`
                  : `<span class="text-[11px] text-[#6A6D70]">Menunggu Assign Staff Grup ${escapeHtml(t.grup)}</span>`
                );
              }).join('')}
            </div>
          `}
        </div>

        ${inProg.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-brand">🔧 Sedang Berjalan di OP / MO (${inProg.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${inProg.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, ok
                  ? `<button onclick="amOpenAssignModal('${t.id}')" class="w-full py-2 rounded-lg border border-[#0A6ED1] text-brand bg-white text-xs font-bold">Ganti Personil (Re-Assign)</button>`
                  : `<span class="text-[11px] text-[#6A6D70]">Sedang dikerjakan ${escapeHtml(t.executorName)}</span>`
                );
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function viewAmExecutorBucket(roleTarget) {
    const u = state.currentUser;
    const myRole = getNormalizedRole(u);
    const list = state.amTickets.filter(t => {
      if (t.status !== 'ASSIGNED' && t.status !== 'IN_PROGRESS') return false;
      if (t.executorRole !== roleTarget) return false;
      if (myRole === roleTarget) return t.executorName === u.idUser;
      if (myRole === 'STAFF') return t.grup === u.grup;
      return true;
    });

    if (!list.length) {
      return `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada tiket AM aktif pada wadah ini.</div>`;
    }

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map(t => {
          const canExec = u.idUser === t.executorName || isAdminNS(u);
          const btns = !canExec
            ? `<span class="text-[11px] text-[#6A6D70]">Ditugaskan ke ${escapeHtml(t.executorName)}</span>`
            : `
              ${t.status === 'ASSIGNED'
                ? `<button onclick="amStartWork('${t.id}')" class="flex-1 py-2 rounded-lg btn-brand text-xs font-bold">▶ Kerjakan</button>`
                : `<button onclick="amOpenExecuteModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">✓ Isi Before/After &amp; Selesai</button>`}
              <button onclick="amRequestHelp('${t.id}')" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] bg-white text-xs font-bold">Bantuan</button>
            `;
          return renderAmTicketCard(t, btns);
        }).join('')}
      </div>
    `;
  }

  window.amExportCsv = function () {
    const h = ['ID', 'Tanggal_Plan', 'Shift', 'Grup', 'Mesin', 'Jenis_AM', 'Eksekutor', 'Role', 'Status', 'Kondisi_Before', 'Kondisi_After', 'Nozzle_OK', 'Part_Diganti', 'Verifikator'];
    const rows = state.amTickets.map(t => {
      const nozTotal = Object.keys(t.nozzleChecks || {}).length;
      const nozOk = Object.values(t.nozzleChecks || {}).filter(Boolean).length;
      return [
        t.id, t.planDate, t.shiftCode, t.grup, `"${t.machineName}"`, `"${t.typeLabel}"`,
        `"${t.executorName || ''}"`, t.executorRole || '', t.status,
        `"${(t.condBefore || '').replace(/"/g, '""')}"`,
        `"${(t.condAfter || '').replace(/"/g, '""')}"`,
        nozTotal ? `${nozOk}/${nozTotal}` : '-',
        `"${(t.sparepartUsed || '').replace(/"/g, '""')}"`,
        `"${t.verifiedBy || ''}"`
      ].join(',');
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[h.join(','), ...rows].join('\n')], { type: 'text/csv' }));
    a.download = `LUMAINT_AM_REPORT_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  function viewAmHistory() {
    const q = (amUi.search || '').toLowerCase();
    const rows = state.amTickets.filter(t =>
      !q || `${t.machineName} ${t.typeLabel} ${t.executorName} ${t.grup} ${t.planDate}`.toLowerCase().includes(q)
    );
    return `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <input type="text" value="${escapeAttr(amUi.search)}" oninput="amUi.search=this.value; renderCurrentView();" placeholder="Cari mesin, teknisi, tanggal, grup..." class="sap-input px-3 py-2 text-xs max-w-xs" />
          <button onclick="amExportCsv()" class="px-3.5 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold flex items-center gap-1.5">${svgIcon('dl', 'w-3.5 h-3.5')} Export CSV AM</button>
        </div>
        ${rows.length === 0 ? `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada riwayat tiket AM.</div>` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${rows.map(t => renderAmTicketCard(t, `<span class="text-[11px] text-[#6A6D70]">ID: ${t.id} ${t.verifiedBy ? `• Verified: ${escapeHtml(t.verifiedBy)}` : ''}</span>`)).join('')}
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // 8. HOOK KE NAVIGASI UTAMA LUMAINT TANPA MENGUBAH KODE LAMA
  // =========================================================================
  const _origOpenMain = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'am') {
      navigateTo('am_menu');
      return;
    }
    _origOpenMain(modId, label);
  };

  const _origGetBack = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'am_menu') return 'home';
    if (v && v.startsWith('am_')) return 'am_menu';
    return _origGetBack(v);
  };

  const _origBadgesAm = getAllBadges;
  getAllBadges = function () {
    const b = _origBadgesAm();
    b.am = getAmCounts().total;
    return b;
  };

  const _origIsEditingAm = isUserEditingForm;
  isUserEditingForm = function () {
    if (state.currentView === 'am_admin') return true;
    return _origIsEditingAm();
  };

  const _origChromeAm = renderChrome;
  renderChrome = function () {
    _origChromeAm();
    if (!state.currentUser) return;
    const amTitles = {
      am_menu: ['Autonomous Maintenance (AM)', 'Jadwal, Rolling MO & Basic Condition'],
      am_admin: ['Input Schedule & Nozzle AM', 'Autonomous Maintenance'],
      am_staff: ['Wadah Tiket Staff (Assign & Verif)', 'Autonomous Maintenance'],
      am_op: ['Wadah AM Operator', 'Autonomous Maintenance'],
      am_mo: ['Wadah AM Maintenance (MO)', 'Autonomous Maintenance'],
      am_history: ['History & Laporan AM', 'Autonomous Maintenance']
    };
    if (amTitles[state.currentView]) {
      const [t, sub] = amTitles[state.currentView];
      const back = getBackTarget(state.currentView);
      document.getElementById('topBarLeft').innerHTML = `
        <button onclick="navigateTo('${back}')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('back', 'w-4 h-4')}</button>
        <button onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('home', 'w-4 h-4')}</button>
        <div class="min-w-0 leading-tight pl-1"><div class="font-bold text-sm truncate">${escapeHtml(t)}</div><div class="text-[10px] text-slate-300 truncate">${escapeHtml(sub)}</div></div>
      `;
      if (typeof applyBrandLogoToDom === 'function') applyBrandLogoToDom();
    }
  };

  const _origRenderViewAm = renderCurrentView;
  renderCurrentView = function () {
    const v = state.currentView;
    const el = document.getElementById('appContainer');
    if (state.currentUser && v && v.startsWith('am_')) {
      if (v === 'am_menu') el.innerHTML = viewAmLauncher();
      else if (v === 'am_admin') el.innerHTML = viewAmAdminSchedule();
      else if (v === 'am_staff') el.innerHTML = viewAmStaffBucket();
      else if (v === 'am_op') el.innerHTML = viewAmExecutorBucket('OPERATOR');
      else if (v === 'am_mo') el.innerHTML = viewAmExecutorBucket('MO');
      else if (v === 'am_history') el.innerHTML = viewAmHistory();
      return;
    }
    _origRenderViewAm();

    // Aktifkan tampilan kartu AM di Home (hilangkan efek redup "Segera Hadir" khusus tombol AM)
    if (state.currentUser && v === 'home') {
      document.querySelectorAll('#appContainer button').forEach(btn => {
        if ((btn.getAttribute('onclick') || '').includes("'am'")) {
          btn.classList.remove('opacity-80');
          const sub = btn.querySelector('.text-\\[10px\\]');
          if (sub) sub.textContent = 'Jadwal, Nozzle & Rolling';
        }
      });
    }
  };

  // Jalankan sinkronisasi awal AM
  setTimeout(() => {
    setupAmRealtime();
    pullAmTickets();
    renderAll();
  }, 400);
})();