// =========================================================================
// LUMAINT — PLUGIN AI VISION, KNOWLEDGE BASE & VALIDASI MESIN (TARIK PLANNING)
// File: am-vision-kb.js (Dipasang tepat setelah am-module.js)
// Perbaikan:
// - Mesin dengan baris kosong / tidak beroperasi diabaikan total (tidak dibuat tiket)
// - Validasi keras mencocokkan Kelompok Mesin (O-Ring Shiftly, Teflon 2 Mgg, dll)
//   serta Hari/Aturan Generator Aktif (tidak hanya mengandalkan jawaban AI)
// - Tidak mengubah database, Abnormality, EWO, RBAC, atau fitur lain
// =========================================================================
(function () {
  if (typeof state === 'undefined' || typeof window.amUi === 'undefined') {
    console.warn('am-vision-kb.js: Pastikan dimuat setelah am-module.js');
    return;
  }

  const DEFAULT_KB = {
    sopMaintenance:
      '- AM O-Ring Nozzle (Shiftly): Periksa dan ganti O-Ring pada seluruh nozzle aktif mesin yang beroperasi pada shift tersebut. Hanya dibuat jika mesin benar-benar tertulis jalan di kolom Shift 1/2/3.\n' +
      '- Penggantian Teflon (2 Mingguan): Ganti teflon jaw depan/belakang, periksa silicone pad, dan tes hasil sealing. HANYA diturunkan pada Hari Sabtu minggu ke-2 siklus 2 mingguan, kecuali tertulis eksplisit di kolom Keterangan.\n' +
      '- Basic Condition (CLIT): Clean, Lubricate, Inspect, Tighten pada 8 bagian standar mesin. Hanya dibuat jika diperintahkan secara eksplisit.\n' +
      '- Persiapan Mesin: Flushing jalur, cek nozzle/clamp, setting guide & parameter HMI sebelum shift berikutnya berjalan.',
    ticketStandard:
      '- Format deskripsi singkat, teknis, dan langsung ke inti pekerjaan.\n' +
      '- Jangan menempelkan teks mentah tabel seperti jumlah MP, TRG, atau nomor PO ke dalam deskripsi tiket.\n' +
      '- Contoh baik: "Pelaksanaan pemeriksaan dan penggantian O-Ring Nozzle pada mesin AR60PM2 18 (Shift 1). Pastikan seluruh nozzle aktif terpasang rapat dan terdokumentasi Before/After."',
    glossary:
      'AM = Autonomous Maintenance\n' +
      'S1 = Shift 1 (06:00 - 14:00)\n' +
      'S2 = Shift 2 (14:00 - 22:00)\n' +
      'S3 = Shift 3 (22:00 - 06:00)\n' +
      'APK 18 / LIRTM007 = AR60PM2 18\n' +
      'APK 23 / LIRTM010 = AR60P 23\n' +
      'LIRTS015 = SUNPACK\n' +
      'LIM08020 = APL4S 21 8L\n' +
      'LIM08024 = APL4S 25 8L\n' +
      'LIM08026 = APL4S 27 8L\n' +
      'LIM08037 = APL4S 22 8L\n' +
      'LIM08038 = APL4S 23 8L\n' +
      'LIM08023 = APL4S 24 8L\n' +
      'LIM08002 = APL4S 02 8L\n' +
      'LIM06001 = APL4S 31 6L',
    exampleTickets:
      '1. Mesin: APL4S 21 8L | Kegiatan: Ganti Teflon Rutin (2 Mingguan) | Deskripsi: Penggantian teflon jaw depan dan belakang pada mesin APL4S 21 8L sesuai jadwal 2 mingguan. Lakukan tes hasil sealing dan dokumentasi foto Before/After.\n' +
      '2. Mesin: AR60PM2 18 | Kegiatan: AM O-Ring Nozzle (Shiftly) | Deskripsi: Pemeriksaan dan penggantian O-Ring nozzle mesin AR60PM2 18 pada Shift 1. Pastikan seluruh nozzle aktif terpasang rapat dan tidak menetes.\n' +
      '3. Mesin: APL4S 23 8L | Kegiatan: AM Terjadwal (Keterangan Planning) | Deskripsi: Pelaksanaan AM terjadwal 1 jam sesuai instruksi planning pada APL4S 23 8L. Verifikasi kondisi standar dan dokumentasi Before/After.'
  };

  const DEFAULT_VISION_CFG = {
    apiKey: '',
    model: 'gemini-flash-latest'
  };

  function ensureKbAndVisionConfig() {
    if (!state.amConfig) return;
    if (!state.amConfig.knowledgeBase || typeof state.amConfig.knowledgeBase !== 'object') {
      state.amConfig.knowledgeBase = { ...DEFAULT_KB };
    } else {
      state.amConfig.knowledgeBase = { ...DEFAULT_KB, ...state.amConfig.knowledgeBase };
    }
    if (!state.amConfig.aiVisionCfg || typeof state.amConfig.aiVisionCfg !== 'object') {
      state.amConfig.aiVisionCfg = { ...DEFAULT_VISION_CFG };
    }
    if (!Array.isArray(state.amConfig.planningSelectedMachines)) {
      state.amConfig.planningSelectedMachines = (state.amConfig.machines || []).map(m => m.code);
    }
  }
  ensureKbAndVisionConfig();

  window.amVisionState = {
    lastExcludedCount: 0,
    lastExcludedMachines: []
  };

  // =========================================================================
  // 1. VALIDASI MESIN, KELOMPOK MESIN & ATURAN GENERATOR AKTIF
  // =========================================================================
  function getSelectedMachineCodesSet() {
    ensureKbAndVisionConfig();
    return new Set((state.amConfig.planningSelectedMachines || []).map(c => String(c).toUpperCase().trim()));
  }

  function resolveMachineConfigExact(rawName) {
    const up = String(rawName || '').toUpperCase().trim();
    if (!up) return null;
    const machines = state.amConfig?.machines || [];
    for (const m of machines) {
      if (m.code.toUpperCase() === up) return m;
      if (up.includes(m.code.toUpperCase())) return m;
      if (Array.isArray(m.alias) && m.alias.some(al => al && up.includes(String(al).toUpperCase()))) {
        return m;
      }
    }
    return null;
  }

  function getWeekIdxFromAnchor(dateStr) {
    const target = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    const anchor = new Date((state.amConfig?.anchorMonday || '2026-12-14') + 'T00:00:00');
    const getMon = d => {
      const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const day = dt.getDay();
      dt.setDate(dt.getDate() + (day === 0 ? -6 : 1 - day));
      return dt;
    };
    const diffDays = Math.floor((getMon(target) - getMon(anchor)) / 86400000);
    return Math.max(0, Math.floor(diffDays / 7));
  }

  // Validasi apakah jenis kegiatan memang diizinkan untuk mesin & tanggal tersebut sesuai setting Admin
  function isActivityAllowedForMachineAndDate(mCfg, actId, dateStr, shiftCode, isFromKeterangan = false) {
    if (!mCfg || !actId) return false;
    const rules = (state.amConfig.generatorRules || []).filter(r => r.enabled && r.activityId === actId);

    // 1. Cek kecocokan Kelompok Mesin (checkbox di Setting Nozzle & Siklus Mesin)
    if (actId === 'ORING_SHIFTLY' && !mCfg.oringShiftly) return false;
    if (actId === 'ROLLING_MINGGUAN' && !mCfg.oringWeeklyMo) return false;
    if (actId === 'TEFLON_2MINGGUAN' && !mCfg.teflon2Weekly && !isFromKeterangan) return false;
    if (actId === 'BASIC_CONDITION' && !mCfg.basicInspection && !isFromKeterangan) return false;

    // 2. Jika ada aturan di Parameter Generator yang mengatur kegiatan ini, patuhi status aktif, shift & harinya
    const allRulesForAct = (state.amConfig.generatorRules || []).filter(r => r.activityId === actId);
    if (allRulesForAct.length > 0 && !isFromKeterangan) {
      if (rules.length === 0) return false; // Aturan kegiatan ini dimatikan (tidak dicentang) oleh Admin

      const dt = new Date((dateStr || window.amUi.planDate) + 'T08:00:00');
      const dow = dt.getDay();
      const dom = dt.getDate();
      const wkIdx = getWeekIdxFromAnchor(dateStr || window.amUi.planDate);

      const matchedAnyRule = rules.some(r => {
        if (Array.isArray(r.shifts) && r.shifts.length && shiftCode && !r.shifts.includes(shiftCode)) return false;
        if (r.freqType === 'WEEKLY') {
          return (r.daysOfWeek || [1]).includes(dow);
        }
        if (r.freqType === 'BIWEEKLY') {
          return (wkIdx % 2 === 1) && (r.daysOfWeek || [1]).includes(dow);
        }
        if (r.freqType === 'MONTHLY_DATES') {
          return (r.datesOfMonth || []).map(Number).includes(dom);
        }
        if (r.freqType === 'DAILY') {
          return !r.daysOfWeek?.length || r.daysOfWeek.includes(dow);
        }
        return true; // PLAN_RUNNING_SHIFT / PLAN_PREP_NEXT / PLAN_KETERANGAN
      });
      if (!matchedAnyRule) return false;
    }

    return true;
  }

  function filterTicketsByCheckedMachines(tickets, enforceRuleValidation = false) {
    const allowedSet = getSelectedMachineCodesSet();
    const kept = [];
    const excludedNames = new Set();

    (tickets || []).forEach(t => {
      const mCfg = resolveMachineConfigExact(t.machineName);
      if (!mCfg || !allowedSet.has(mCfg.code.toUpperCase())) {
        excludedNames.add(t.machineName || 'Tidak Dikenal');
        return;
      }
      if (enforceRuleValidation && !isActivityAllowedForMachineAndDate(mCfg, t.amType, t.planDate, t.shiftCode, t.amType === 'AM_KETERANGAN')) {
        excludedNames.add(`${mCfg.code} (${t.typeLabel} tidak sesuai jadwal/kelompok)`);
        return;
      }
      kept.push({ ...t, machineName: mCfg.code });
    });

    window.amVisionState.lastExcludedCount = (tickets || []).length - kept.length;
    window.amVisionState.lastExcludedMachines = [...excludedNames];
    return kept;
  }

  function buildStandardTicketDescription(item) {
    const shiftLabel = item.shiftCode === 'S1' ? 'Shift 1' : item.shiftCode === 'S2' ? 'Shift 2' : item.shiftCode === 'S3' ? 'Shift 3' : (item.shiftCode || 'Shift -');
    const actLabel = item.typeLabel || 'Kegiatan AM';
    const mach = item.machineName || '[Mesin Perlu Konfirmasi]';
    if (item.amType === 'ORING_SHIFTLY') {
      return `Pelaksanaan pemeriksaan dan penggantian O-Ring Nozzle pada mesin ${mach} (${shiftLabel}). Pastikan seluruh nozzle aktif terpasang rapat, tidak bocor, dan terdokumentasi Before/After.`;
    }
    if (item.amType === 'TEFLON_2MINGGUAN') {
      return `Penggantian teflon rutin 2 mingguan pada mesin ${mach} (${shiftLabel}). Periksa kondisi jaw/silicone pad, lakukan tes sealing, dan lengkapi dokumentasi Before/After.`;
    }
    if (item.amType === 'ROLLING_MINGGUAN') {
      return `Pelaksanaan jadwal rolling mingguan MO (O-Ring & Seal) pada mesin ${mach} (${shiftLabel}). Pastikan seluruh poin sesuai standar dan terdokumentasi Before/After.`;
    }
    if (item.amType === 'BASIC_CONDITION') {
      return `Pengecekan Basic Condition (CLIT) pada mesin ${mach} (${shiftLabel}). Periksa seluruh poin standar mesin dan lengkapi dokumentasi Before/After.`;
    }
    if (item.amType === 'PERSIAPAN_MESIN') {
      return `Persiapan mesin ${mach} pada ${shiftLabel} sebelum shift berikutnya beroperasi. Pastikan jalur bersih, nozzle/clamp rapat, dan parameter sesuai standar.`;
    }
    return `${actLabel} pada mesin ${mach} (${shiftLabel}). Lakukan pemeriksaan sesuai standar maintenance dan lengkapi dokumentasi Before/After.`;
  }

  window.amTogglePlanningMachine = function (code, checked) {
    ensureKbAndVisionConfig();
    const set = new Set(state.amConfig.planningSelectedMachines || []);
    if (checked) set.add(code);
    else set.delete(code);
    state.amConfig.planningSelectedMachines = [...set];
    if (typeof window.saveAmConfig === 'function') window.saveAmConfig();
    renderCurrentView();
  };

  window.amSelectAllPlanningMachines = function (selectAll) {
    ensureKbAndVisionConfig();
    state.amConfig.planningSelectedMachines = selectAll
      ? (state.amConfig.machines || []).map(m => m.code)
      : [];
    if (typeof window.saveAmConfig === 'function') window.saveAmConfig();
    renderCurrentView();
  };

  // =========================================================================
  // 2. MODAL KNOWLEDGE BASE & PENGATURAN AI VISION (ADMIN)
  // =========================================================================
  window.amOpenKbModal = function () {
    ensureKbAndVisionConfig();
    const kb = state.amConfig.knowledgeBase;
    const vc = state.amConfig.aiVisionCfg;
    const masterList = (state.amConfig.machines || [])
      .map(m => `${m.code} (Alias: ${(m.alias || []).join(', ')} | ${m.activeNozzles || 0} Nozzle)`)
      .join('\n');

    document.getElementById('actionModalContent').className =
      'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto pb-safe';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white sticky top-0 z-10 flex justify-between items-center text-xs font-bold">
        <span>Knowledge Base &amp; AI Vision — Tarik Planning</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveKbModal(event)" class="p-4 space-y-3.5 text-xs">
        <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-3 space-y-2">
          <div class="font-bold text-brand uppercase text-[11px]">Pengaturan AI Vision (Gemini API)</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div class="sm:col-span-2">
              <label class="font-semibold block mb-1">Gemini API Key (untuk membaca gambar/screenshot planning)</label>
              <input id="kbApiKey" type="password" value="${escapeAttr(vc.apiKey || '')}" placeholder="AIzaSy..." class="sap-input px-2.5 py-1.5 font-mono" />
            </div>
            <div>
              <label class="font-semibold block mb-1">Model Vision</label>
              <input id="kbModel" type="text" list="kbModelList" value="${escapeAttr(vc.model || 'gemini-flash-latest')}" placeholder="gemini-flash-latest" class="sap-input px-2.5 py-1.5 font-mono text-xs" />
              <datalist id="kbModelList">
                <option value="gemini-flash-latest"></option>
                <option value="gemini-2.5-flash-lite"></option>
                <option value="gemini-2.5-pro"></option>
                <option value="gemini-2.0-flash"></option>
              </datalist>
              <button type="button" onclick="amCheckVisionModels()" class="mt-1.5 px-2.5 py-1 rounded bg-white border border-[#0A6ED1] text-brand text-[10px] font-bold">
                ↻ Cek Model Aktif API Key
              </button>
            </div>
          </div>
          <div class="text-[10px] text-[#556B82]">API Key hanya dipakai saat Admin mengunggah file gambar (JPG/PNG/WEBP) pada fitur Tarik Planning.</div>
        </div>

        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-1">
          <label class="font-bold text-[#354A5F] block">1. Master Data Mesin (Otomatis dari Konfigurasi Mesin AM)</label>
          <textarea readonly rows="3" class="sap-input p-2 bg-slate-100 text-[11px] font-mono">${escapeHtml(masterList)}</textarea>
        </div>

        <div>
          <label class="font-bold text-[#354A5F] block mb-1">2. SOP &amp; Standar Maintenance</label>
          <textarea id="kbSop" rows="4" class="sap-input p-2.5 text-xs">${escapeHtml(kb.sopMaintenance || '')}</textarea>
        </div>

        <div>
          <label class="font-bold text-[#354A5F] block mb-1">3. Standar Penulisan Tiket Perusahaan</label>
          <textarea id="kbTicketStd" rows="3" class="sap-input p-2.5 text-xs">${escapeHtml(kb.ticketStandard || '')}</textarea>
        </div>

        <div>
          <label class="font-bold text-[#354A5F] block mb-1">4. Kamus Istilah Teknis &amp; Singkatan</label>
          <textarea id="kbGlossary" rows="4" class="sap-input p-2.5 text-xs font-mono">${escapeHtml(kb.glossary || '')}</textarea>
        </div>

        <div>
          <label class="font-bold text-[#354A5F] block mb-1">5. Contoh Tiket yang Sudah Benar</label>
          <textarea id="kbExamples" rows="3" class="sap-input p-2.5 text-xs">${escapeHtml(kb.exampleTickets || '')}</textarea>
        </div>

        <div class="flex gap-2 pt-1">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Knowledge Base &amp; AI Vision</button>
          <button type="button" onclick="closeActionModal()" class="px-4 py-2.5 border rounded-lg font-bold">Tutup</button>
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSaveKbModal = async function (e) {
    e.preventDefault();
    ensureKbAndVisionConfig();
    state.amConfig.aiVisionCfg = {
      apiKey: document.getElementById('kbApiKey').value.trim(),
      model: document.getElementById('kbModel').value.trim() || 'gemini-flash-latest'
    };
    state.amConfig.knowledgeBase = {
      sopMaintenance: document.getElementById('kbSop').value.trim(),
      ticketStandard: document.getElementById('kbTicketStd').value.trim(),
      glossary: document.getElementById('kbGlossary').value.trim(),
      exampleTickets: document.getElementById('kbExamples').value.trim()
    };
    if (typeof window.saveAmConfig === 'function') await window.saveAmConfig();
    document.getElementById('actionModalContent').className =
      'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe';
    closeActionModal();
    showToast('Knowledge Base & Pengaturan AI Vision disimpan!');
  };

  window.amCheckVisionModels = async function () {
    const key = (document.getElementById('kbApiKey')?.value || '').trim();
    if (!key) return showToast('Isi Gemini API Key terlebih dahulu!', 'error');
    showToast('Mengecek daftar model untuk API Key Anda...', 'info');
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
      const j = await r.json();
      const usable = (j.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name))
        .map(m => m.name.replace(/^models\//, ''));
      if (!usable.length) return showToast('Tidak ada model generateContent yang ditemukan.', 'error');
      const dl = document.getElementById('kbModelList');
      if (dl) dl.innerHTML = usable.map(n => `<option value="${n}"></option>`).join('');
      const flash = usable.find(n => /flash/i.test(n) && !/image|tts|audio/i.test(n)) || usable[0];
      const inp = document.getElementById('kbModel');
      if (inp) inp.value = flash;
      showToast(`Model aktif ditemukan: ${flash} (klik Simpan)`);
    } catch (err) {
      showToast('Gagal cek model: ' + (err.message || err), 'error');
    }
  };

  // =========================================================================
  // 3. AI VISION EXTRACTOR (GAMBAR / SCREENSHOT PLANNING)
  // =========================================================================
  function fileToBase64Raw(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const res = String(r.result || '');
        const parts = res.split(',');
        resolve({ mimeType: file.type || 'image/jpeg', data: parts[1] || '' });
      };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  async function extractPlanningFromImageWithVision(file) {
    ensureKbAndVisionConfig();
    const apiKey = (state.amConfig.aiVisionCfg?.apiKey || '').trim();
    const model = (state.amConfig.aiVisionCfg?.model || 'gemini-flash-latest').trim();
    if (!apiKey) {
      amOpenKbModal();
      throw new Error('API Key AI Vision belum diisi. Silakan isi di modal Knowledge Base & AI Vision.');
    }

    const allowedCodes = [...getSelectedMachineCodesSet()];
    if (!allowedCodes.length) {
      throw new Error('Belum ada mesin yang dicentang pada Validasi Mesin Tarik Planning.');
    }

    const imgObj = await fileToBase64Raw(file);
    const kb = state.amConfig.knowledgeBase;
    const actList = (state.amConfig.activityTypes || []).map(a => `${a.id}: ${a.label}`).join('\n');
    const machMaster = (state.amConfig.machines || [])
      .filter(m => allowedCodes.includes(m.code.toUpperCase()))
      .map(m => {
        const allowedActs = [];
        if (m.oringShiftly) allowedActs.push('ORING_SHIFTLY');
        if (m.teflon2Weekly) allowedActs.push('TEFLON_2MINGGUAN');
        if (m.oringWeeklyMo) allowedActs.push('ROLLING_MINGGUAN');
        if (m.basicInspection) allowedActs.push('BASIC_CONDITION');
        return `- ${m.code} (Alias: ${(m.alias || []).join(', ')}) | Kelompok aktif: ${allowedActs.join(', ') || 'Tidak ada'}`;
      })
      .join('\n');

    const prompt =
      `Anda adalah AI Vision untuk aplikasi maintenance LUMAINT.\n` +
      `Tugas: Baca gambar/screenshot dokumen planning dengan teliti, pahami hubungan baris (mesin) dan kolom (SHIFT 1 / SHIFT 2 / SHIFT 3 / KETERANGAN).\n\n` +
      `ATURAN KERAS (WAJIB DIPATUHI):\n` +
      `1. HANYA proses mesin yang ada pada daftar berikut:\n${machMaster}\n` +
      `2. JIKA BARIS SEBUAH MESIN KOSONG (tidak ada Regu/Variant/PO/kegiatan pada kolom SHIFT 1, SHIFT 2, maupun SHIFT 3, dan tidak disebut di kolom KETERANGAN), JANGAN MASUKKAN mesin tersebut ke dalam array "items"! Abaikan sepenuhnya.\n` +
      `3. Untuk mesin yang masuk kelompok ORING_SHIFTLY, buat 1 item per shift HANYA untuk shift yang benar-benar berisi jadwal produksi (contoh: jika jalan di SHIFT 1 dan SHIFT 2 saja, buat 2 item: S1 dan S2; jangan buat S3).\n` +
      `4. JANGAN membuat item TEFLON_2MINGGUAN kecuali hari pada tanggal planning adalah HARI SABTU minggu ke-2 ATAU tertulis eksplisit di kolom KETERANGAN.\n` +
      `5. JANGAN mengarang kegiatan. Jika ada teks kegiatan di gambar yang kabur/tidak terbaca jelas, baru set "needsConfirmation": true beserta alasannya.\n` +
      `6. Gunakan Knowledge Base berikut sebagai referensi:\n` +
      `[SOP]\n${kb.sopMaintenance}\n\n` +
      `[STANDAR PENULISAN TIKET]\n${kb.ticketStandard}\n\n` +
      `[KAMUS ISTILAH]\n${kb.glossary}\n\n` +
      `[CONTOH TIKET BENAR]\n${kb.exampleTickets}\n\n` +
      `[DAFTAR KODE KEGIATAN AM]\n${actList}\n\n` +
      `Keluarkan HANYA JSON valid dengan format:\n` +
      `{\n` +
      `  "planDate": "YYYY-MM-DD (tanggal planning, abaikan Tgl.Berlaku SOP)",\n` +
      `  "items": [\n` +
      `    {\n` +
      `      "machineCode": "Kode mesin persis dari daftar",\n` +
      `      "activityId": "Kode kegiatan persis dari daftar (misal ORING_SHIFTLY / AM_KETERANGAN)",\n` +
      `      "activityName": "Nama kegiatan",\n` +
      `      "planDate": "YYYY-MM-DD",\n` +
      `      "shiftCode": "S1 | S2 | S3",\n` +
      `      "executionTime": "Jam pelaksanaan jika ada atau kosong",\n` +
      `      "hasScheduledActivity": true,\n` +
      `      "description": "Deskripsi teknis singkat sesuai standar perusahaan",\n` +
      `      "needsConfirmation": false,\n` +
      `      "confirmationNote": ""\n` +
      `    }\n` +
      `  ]\n` +
      `}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: imgObj.mimeType, data: imgObj.data } }
          ]
        }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!resp.ok) {
      const errTxt = await resp.text();
      throw new Error(`API Vision error (${resp.status}): ${errTxt.slice(0, 140)}`);
    }

    const json = await resp.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim());
    const items = Array.isArray(parsed.items) ? parsed.items : [];

    // Filter keras: buang item kosong / tidak beroperasi / tanpa activityId valid
    const validRawItems = items.filter(it => {
      if (it.hasScheduledActivity === false) return false;
      const noteLow = String(it.confirmationNote || '').toLowerCase();
      if (/tidak ada kegiatan|kosong|tidak beroperasi|tidak jalan|off/.test(noteLow)) return false;
      const hasValidAct = (state.amConfig.activityTypes || []).some(a => a.id === it.activityId);
      if (!hasValidAct) return false;
      return true;
    });

    const mapped = validRawItems.map(it => {
      const mCfg = resolveMachineConfigExact(it.machineCode);
      const exactCode = mCfg ? mCfg.code : '';
      const act = (state.amConfig.activityTypes || []).find(a => a.id === it.activityId);
      const dt = /^\d{4}-\d{2}-\d{2}$/.test(it.planDate || '')
        ? it.planDate
        : (/^\d{4}-\d{2}-\d{2}$/.test(parsed.planDate || '') ? parsed.planDate : window.amUi.planDate);
      const sh = ['S1', 'S2', 'S3'].includes(it.shiftCode) ? it.shiftCode : '';
      const grup = sh && typeof getShiftMapForDate === 'function'
        ? (getShiftMapForDate(new Date(dt + 'T08:00:00'))[sh] || 'A')
        : 'A';
      const needsConf = !!it.needsConfirmation || !exactCode || !sh;

      return {
        amType: act.id,
        typeLabel: it.activityName || act.label,
        targetRole: act.defaultTargetRole || 'MO',
        planDate: dt,
        shiftCode: sh || 'S1',
        grup,
        executionTime: it.executionTime || '',
        machineName: exactCode || it.machineCode || 'PERLU KONFIRMASI',
        activeNozzles: mCfg ? mCfg.activeNozzles : 8,
        suggestedMo: '',
        directAssignee: '',
        detail: (it.description || '').trim() || buildStandardTicketDescription({
          shiftCode: sh || 'S1', typeLabel: act.label, machineName: exactCode, amType: act.id
        }),
        needsConfirmation: needsConf,
        confirmationNote: it.confirmationNote || (needsConf ? 'Sebagian data (shift/mesin) tidak terbaca jelas di gambar. Harap periksa sebelum konfirmasi.' : '')
      };
    });

    // Validasi keras: hanya mesin tercentang + cocok kelompok mesin & hari/aturan generator aktif
    const filtered = filterTicketsByCheckedMachines(mapped, true);
    return {
      sourceFileName: `AI Vision: ${file.name}`,
      planDate: /^\d{4}-\d{2}-\d{2}$/.test(parsed.planDate || '') ? parsed.planDate : window.amUi.planDate,
      keteranganNotes: [],
      tickets: filtered
    };
  }

  // =========================================================================
  // 4. WRAP amHandleScheduleFile & GENERATOR AGAR VALIDASI MESIN SELALU AKTIF
  // =========================================================================
  const _origHandleScheduleFile = window.amHandleScheduleFile;
  window.amHandleScheduleFile = async function (e) {
    const file = e.target.files?.[0];
    if (!file) return;
    ensureKbAndVisionConfig();

    const ext = file.name.split('.').pop().toLowerCase();
    const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

    if (isImage) {
      showToast(`AI Vision sedang membaca ${file.name}...`, 'info');
      try {
        const res = await extractPlanningFromImageWithVision(file);
        window.amUi.parsedPreview = res;
        renderCurrentView();
        const excl = window.amVisionState.lastExcludedCount;
        showToast(
          `AI Vision selesai: ${res.tickets.length} tiket valid` +
          (excl > 0 ? ` (${excl} item tidak sesuai/kosong diabaikan)` : '')
        );
      } catch (err) {
        showToast(err.message || 'Gagal membaca gambar planning.', 'error');
      } finally {
        e.target.value = '';
      }
      return;
    }

    await _origHandleScheduleFile(e);
    if (window.amUi.parsedPreview && Array.isArray(window.amUi.parsedPreview.tickets)) {
      const cleaned = filterTicketsByCheckedMachines(window.amUi.parsedPreview.tickets, true).map(t => ({
        ...t,
        detail: buildStandardTicketDescription(t)
      }));
      window.amUi.parsedPreview.tickets = cleaned;
      renderCurrentView();
      if (window.amVisionState.lastExcludedCount > 0) {
        showToast(`${window.amVisionState.lastExcludedCount} item diabaikan karena mesin tidak dicentang / tidak sesuai jadwal.`, 'info');
      }
    }
  };

  const _origRunAdminGen = window.amRunAdminRuleGenerator;
  if (typeof _origRunAdminGen === 'function') {
    window.amRunAdminRuleGenerator = function (specificRuleId = '') {
      _origRunAdminGen(specificRuleId);
      if (window.amUi.parsedPreview && Array.isArray(window.amUi.parsedPreview.tickets)) {
        window.amUi.parsedPreview.tickets = filterTicketsByCheckedMachines(window.amUi.parsedPreview.tickets, false).map(t => ({
          ...t,
          detail: buildStandardTicketDescription(t)
        }));
        renderCurrentView();
      }
    };
  }

  // =========================================================================
  // 5. INJEKSI UI MINIMAL DI HALAMAN INPUT SCHEDULE
  // =========================================================================
  const _origRenderViewVision = renderCurrentView;
  renderCurrentView = function () {
    _origRenderViewVision();
    if (!state.currentUser || state.currentView !== 'am_admin') return;
    ensureKbAndVisionConfig();

    const container = document.getElementById('appContainer');
    if (!container) return;

    const fileInput = container.querySelector('input[type="file"][onchange*="amHandleScheduleFile"]');
    if (fileInput) {
      fileInput.setAttribute('accept', '.xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp');
      const labelEl = fileInput.closest('label');
      if (labelEl) {
        const titleSpan = labelEl.querySelector('span.text-brand');
        if (titleSpan) titleSpan.textContent = 'Klik untuk Upload Excel (.xlsx/.csv), PDF, atau Gambar/Screenshot Planning';
      }
    }

    const btnGroup = container.querySelector('button[onclick*="amOpenManualModal"]')?.parentElement;
    if (btnGroup && !document.getElementById('amBtnKbVision')) {
      btnGroup.insertAdjacentHTML(
        'afterbegin',
        `<button id="amBtnKbVision" type="button" onclick="amOpenKbModal()" class="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-bold">🧠 Knowledge Base &amp; AI Vision</button>`
      );
    }

    const uploadGrid = fileInput?.closest('.grid');
    if (uploadGrid && !document.getElementById('amMachineFilterBox')) {
      const selSet = getSelectedMachineCodesSet();
      const machs = state.amConfig.machines || [];
      uploadGrid.insertAdjacentHTML(
        'beforebegin',
        `
        <div id="amMachineFilterBox" class="bg-[#F8FAFC] border border-[#DDE2E7] rounded-xl p-3 space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-bold text-[#354A5F] uppercase text-[11px]">Validasi Mesin Tarik Planning (${selSet.size}/${machs.length} Dipilih)</span>
              <div class="text-[10px] text-[#6A6D70]">Hanya mesin yang dicentang di bawah ini yang diizinkan ditarik dari Excel, PDF, maupun Gambar AI Vision.</div>
            </div>
            <div class="flex gap-1.5">
              <button type="button" onclick="amSelectAllPlanningMachines(true)" class="px-2.5 py-1 rounded bg-white border text-[10px] font-bold text-brand">Pilih Semua</button>
              <button type="button" onclick="amSelectAllPlanningMachines(false)" class="px-2.5 py-1 rounded bg-white border text-[10px] font-bold text-[#BB0000]">Kosongkan</button>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${machs.map(m => {
              const chk = selSet.has(m.code.toUpperCase());
              return `
                <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer text-[11px] font-semibold ${chk ? 'bg-[#EBF4FD] border-[#0A6ED1] text-brand' : 'bg-white border-[#DDE2E7] text-[#6A6D70]'}">
                  <input type="checkbox" ${chk ? 'checked' : ''} onchange="amTogglePlanningMachine('${escapeAttr(m.code)}', this.checked)" class="accent-[#0A6ED1]" />
                  <span>${escapeHtml(m.code)}</span>
                </label>
              `;
            }).join('')}
          </div>
          ${window.amVisionState.lastExcludedCount > 0 ? `
            <div class="text-[11px] text-[#E9730C] bg-[#FEF3E8] border border-[#FAD4B4] rounded-lg px-2.5 py-1.5">
              <strong>Filter Aktif:</strong> ${window.amVisionState.lastExcludedCount} item diabaikan karena mesin tidak dicentang / tidak sesuai kelompok jadwal (${escapeHtml(window.amVisionState.lastExcludedMachines.join(', '))}).
            </div>
          ` : ''}
        </div>
        `
      );
    }

    const pv = window.amUi.parsedPreview;
    if (pv && Array.isArray(pv.tickets) && pv.tickets.length) {
      const previewRows = container.querySelectorAll('.max-h-96 > div');
      previewRows.forEach((rowEl, idx) => {
        const d = pv.tickets[idx];
        if (!d || rowEl.querySelector('.am-editable-desc')) return;
        const oldDescEl = rowEl.querySelector('.truncate');
        if (oldDescEl) {
          const warnHtml = d.needsConfirmation
            ? `<div class="mt-1 px-2 py-1 rounded bg-[#FEF3E8] border border-[#FAD4B4] text-[#B45309] text-[10px] font-bold">⚠ Perlu Konfirmasi: ${escapeHtml(d.confirmationNote || 'Data tidak terbaca jelas')}</div>`
            : '';
          const timeHtml = d.executionTime
            ? `<div class="text-[10px] text-[#0F766E] font-semibold mt-0.5">Jam Pelaksanaan: ${escapeHtml(d.executionTime)}</div>`
            : '';
          oldDescEl.outerHTML = `
            ${timeHtml}
            ${warnHtml}
            <textarea rows="2" onchange="amUpdateDraftField(${idx}, 'detail', this.value)" class="am-editable-desc sap-input mt-1 p-1.5 text-[11px] leading-snug bg-white">${escapeHtml(d.detail || '')}</textarea>
          `;
        }
      });
    }
  };
})();