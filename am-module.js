// =========================================================================
// LUMAINT — MODUL AUTONOMOUS MAINTENANCE (AM) V2.1
// Fix V2.1:
// - Fix tombol pilih Jenis Kegiatan & Tab di Master Standar tidak bisa diklik (window.amUi)
// - Fix gambar Foto Standar default pecah akibat karakter '&' pada SVG
// - Seluruh fungsi V2 (Wajib Foto B/A per Poin/Nozzle, +Tambah MO Bantuan, GSheet, Planning) UTUH
// =========================================================================
(function () {
  const AM_KEYS = {
    TICKETS: 'lumaint_app_am_tickets',
    CONFIG: 'lumaint_app_am_config'
  };

  function escSvgText(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeStdSvg(title, subtitle, c1 = '#0A6ED1', c2 = '#354A5F') {
    const safeTitle = escSvgText(title);
    const safeSub = escSvgText(subtitle);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="14" y="14" width="392" height="212" rx="12" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2" stroke-dasharray="6,4"/><text x="50%" y="44%" fill="#FFFFFF" font-family="sans-serif" font-size="16" font-weight="bold" text-anchor="middle">STANDAR: ${safeTitle}</text><text x="50%" y="62%" fill="#E2E8F0" font-family="sans-serif" font-size="13" text-anchor="middle">${safeSub}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }

  // Master Kegiatan + Poin Standar Default (Bisa diubah/ditambah Admin via UI atau GSheet!)
  const DEFAULT_ACTIVITY_TYPES = [
    {
      id: 'ORING_SHIFTLY',
      label: 'AM O-Ring Nozzle (Shiftly)',
      mode: 'NOZZLE',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'O-Ring utuh, elastis (tidak getas/robek), terpasang presisi di alur nozzle & tidak menetes saat tes tekanan.',
      stdPhoto: makeStdSvg('O-RING NOZZLE', 'Utuh, Rapat & Tidak Menetes', '#0A6ED1', '#1E3A8A'),
      points: []
    },
    {
      id: 'ROLLING_MINGGUAN',
      label: 'Rolling Mingguan MO (O-Ring & Seal)',
      mode: 'NOZZLE',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'Seluruh O-Ring & seal nozzle diganti/dicek sesuai jadwal rolling mingguan, ulir bersih dari kerak produk.',
      stdPhoto: makeStdSvg('ROLLING O-RING & SEAL', 'Ulir Bersih & Seal Baru Presisi', '#5D36FF', '#312E81'),
      points: []
    },
    {
      id: 'TEFLON_2MINGGUAN',
      label: 'Ganti Teflon Rutin (2 Mingguan)',
      mode: 'POINTS',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'Teflon mulus tanpa goresan/gosong, ketebalan rata, hasil sealing rapat sempurna.',
      stdPhoto: makeStdSvg('PENGGANTIAN TEFLON', 'Permukaan Mulus & Presisi', '#0284C7', '#0F172A'),
      points: [
        { name: 'Teflon Jaw / Heater Depan', stdCond: 'Permukaan teflon rata, tidak gosong/sobek, kencang', stdPhoto: makeStdSvg('Teflon Depan', 'Tidak Sobek / Gosong', '#0284C7', '#1E293B') },
        { name: 'Teflon Jaw / Heater Belakang', stdCond: 'Permukaan teflon rata, tidak terkelupas, bersih dari sisa plastik', stdPhoto: makeStdSvg('Teflon Belakang', 'Bersih & Rata', '#0284C7', '#1E293B') },
        { name: 'Rubber / Silicone Pad Penekan', stdCond: 'Karet penekan kenyal, tidak penyok/retak, posisi lurus', stdPhoto: makeStdSvg('Silicone Pad', 'Permukaan Rata & Kenyal', '#0284C7', '#1E293B') },
        { name: 'Tes Hasil Sealing & Kebocoran', stdCond: 'Jalankan sampel: hasil seal kuat, rapi, tidak bocor saat ditekan', stdPhoto: makeStdSvg('Tes Sealing', 'Seal Rapat Tidak Bocor', '#107E3E', '#064E3B') }
      ]
    },
    {
      id: 'BASIC_CONDITION',
      label: 'Pengecekan Mesin (Basic Condition)',
      mode: 'POINTS',
      defaultTargetRole: 'OP_MO',
      requireBeforeAfter: true,
      requirePartInput: false,
      stdCondition: 'Mesin bersih, baut kencang, pelumasan cukup, tidak ada kebocoran angin/cairan.',
      stdPhoto: makeStdSvg('BASIC CONDITION (CLIT)', 'Clean, Lubricate, Inspect, Tighten', '#107E3E', '#064E3B'),
      points: [
        { name: '1. Area Frame & Body Utama', stdCond: 'Bersih dari tumpahan cairan, debu & sisa kemasan', stdPhoto: makeStdSvg('1. Frame & Body', 'Bersih Tanpa Tumpahan Cairan', '#107E3E', '#14532D') },
        { name: '2. Unit Filling Valve & Piping', stdCond: 'Sambungan clamp/pipa rapat, tidak ada rembesan produk', stdPhoto: makeStdSvg('2. Filling & Piping', 'Clamp Kencang & Kering', '#107E3E', '#14532D') },
        { name: '3. Pneumatic, Regulator & Selang PU', stdCond: 'Tekanan angin sesuai std (5-6 Bar), tidak ada selang bocor/tertekuk', stdPhoto: makeStdSvg('3. Pneumatic 5-6 Bar', 'Tidak Ada Bocor Angin', '#107E3E', '#14532D') },
        { name: '4. Conveyor, Guide Rail & Rantai', stdCond: 'Lancar, pelumasan cukup, baut guide tidak kendor', stdPhoto: makeStdSvg('4. Conveyor & Rail', 'Baut Kencang & Terlumasi', '#107E3E', '#14532D') },
        { name: '5. Sensor Photoelectric & Proximity', stdCond: 'Lensa sensor bersih, bracket kokoh, indikator menyala responsif', stdPhoto: makeStdSvg('5. Sensor & Bracket', 'Lensa Bersih & Fokus Tepat', '#107E3E', '#14532D') },
        { name: '6. Unit Capping / Sealing Head', stdCond: 'Head bersih, spring/torsi normal, tidak merusak tutup/kemasan', stdPhoto: makeStdSvg('6. Capping / Sealing', 'Torsi Normal & Bersih', '#107E3E', '#14532D') },
        { name: '7. Panel HMI, Tombol & Kabel', stdCond: 'Layar HMI bersih, pintu panel rapat, tidak ada kabel terkelupas', stdPhoto: makeStdSvg('7. Panel & HMI', 'Tertutup Rapat & Aman', '#107E3E', '#14532D') },
        { name: '8. Safety Cover, Interlock & Emergency', stdCond: 'Cover terpasang utuh, baut lengkap, tombol Emergency berfungsi', stdPhoto: makeStdSvg('8. Safety & Cover', 'Cover Lengkap & Aman', '#107E3E', '#14532D') }
      ]
    },
    {
      id: 'PERSIAPAN_MESIN',
      label: 'AM Persiapan Mesin (Shift Berikutnya)',
      mode: 'POINTS',
      defaultTargetRole: 'OP_MO',
      requireBeforeAfter: true,
      requirePartInput: false,
      stdCondition: 'Jalur bersih, change-part sesuai varian berikutnya, parameter siap start tanpa kendala.',
      stdPhoto: makeStdSvg('PERSIAPAN SHIFT BERIKUTNYA', 'Siap Running Tepat Waktu', '#E9730C', '#7C2D12'),
      points: [
        { name: '1. Flushing / Kebersihan Jalur Produk', stdCond: 'Jalur tangki & nozzle bersih dari sisa varian sebelumnya', stdPhoto: makeStdSvg('1. Kebersihan Jalur', 'Bebas Sisa Produk Lama', '#E9730C', '#7C2D12') },
        { name: '2. Pengecekan Nozzle & Koneksi Selang', stdCond: 'Nozzle lengkap, lurus, tidak mampet & clamp terpasang kuat', stdPhoto: makeStdSvg('2. Nozzle & Selang', 'Rapat & Tidak Mampet', '#E9730C', '#7C2D12') },
        { name: '3. Setting Guide, Change Part & Kemasan', stdCond: 'Lebar rail & ukuran starwheel/holder sesuai varian shift berikutnya', stdPhoto: makeStdSvg('3. Guide & Change Part', 'Sesuai Ukuran Varian Baru', '#E9730C', '#7C2D12') },
        { name: '4. Verifikasi Parameter HMI & Tekanan', stdCond: 'Resep HMI, suhu heater & tekanan angin sesuai standar SOP', stdPhoto: makeStdSvg('4. Parameter HMI', 'Suhu & Tekanan Sesuai Std', '#E9730C', '#7C2D12') }
      ]
    },
    {
      id: 'AM_KETERANGAN',
      label: 'AM Terjadwal (Keterangan Planning)',
      mode: 'NOZZLE',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'Seluruh item kerja AM 1 Jam pada keterangan planning diselesaikan & dites normal.',
      stdPhoto: makeStdSvg('AM TERJADWAL PLANNING', 'Sesuai Instruksi Planning Produksi', '#0A6ED1', '#1E293B'),
      points: []
    }
  ];

  function makeNozArr(n) {
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  const DEFAULT_AM_CONFIG = {
    anchorMonday: '2026-12-14',
    gsheetStdCsvUrl: '',
    gsheetMachCsvUrl: '',
    okLabel: 'OK (Sesuai Standar)',
    ngLabel: 'TIDAK OK (Ada Temuan)',
    actionOptions: [
      'Bersihkan & Kencangkan Sesuai Standar',
      'Ganti O-Ring / Seal Baru',
      'Ganti Teflon Baru',
      'Adjustment / Setting Ulang',
      'Lubrikasi / Pelumasan Ulang',
      'Butuh Follow-Up Tiket Abnormality / Part Baru'
    ],
    ticketParams: {
      mandatoryPhotoPerPoint: true,
      mandatoryNoteOnNg: true,
      autoCreateAbnOnNg: false
    },
    activityTypes: DEFAULT_ACTIVITY_TYPES,
    machines: [
      { code: 'APL4S 21 8L', alias: ['APL4S 21', 'LIM08020'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 22 8L', alias: ['APL4S 22', 'LIM08037'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 23 8L', alias: ['APL4S 23', 'LIM08038'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 24 8L', alias: ['APL4S 24', 'LIM08023'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 25 8L', alias: ['APL4S 25', 'LIM08024'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 27 8L', alias: ['APL4S 27', 'LIM08026'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 29 8L', alias: ['APL4S 29', 'LIM08028'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 02 8L', alias: ['APL4S 02', 'LIM08002'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 31 6L', alias: ['APL4S 31', 'LIM06001'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 6, enabledNozzles: makeNozArr(6), basicInspection: true },
      { code: 'AR60PM2 18', alias: ['APK 18', 'AR60PM2 18', 'LIRTM007', 'ARP60 18'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'AR60P 23', alias: ['APK 23', 'AR60P 23', 'LIRTM010', 'ARP60 23'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'SUNPACK', alias: ['SUNPACK', 'LIRTS015'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'HUITUO 01', alias: ['HUITUO 01', 'LIFLB008'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 04', alias: ['XIANFEI 04', 'LIFLB010'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 05', alias: ['XIANFEI 05', 'LIFLB014'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 08', alias: ['XIANFEI 08', 'LIFLB012'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 09', alias: ['XIANFEI 09', 'LIFLB013'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 10', alias: ['XIANFEI 10', 'LIFLB025'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'YIYUAN 01', alias: ['YIYUAN 01', 'LIFLB031'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 10, enabledNozzles: makeNozArr(10), basicInspection: true },
      { code: 'VEGA 01', alias: ['VEGA 01', 'LIFLB011'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true }
    ]
  };

  // Auto-perbaiki SVG lama yang sempat pecah akibat karakter '&' tanpa menimpa foto upload asli Admin
  function repairBrokenDefaultSvg(photoUrl, fallbackTitle, fallbackSub) {
    if (!photoUrl) return makeStdSvg(fallbackTitle, fallbackSub);
    if (photoUrl.startsWith('data:image/svg+xml;base64,')) {
      try {
        const decoded = decodeURIComponent(escape(atob(photoUrl.split(',')[1])));
        if (/&(?!amp;|lt;|gt;|quot;|#39;)/.test(decoded)) {
          return makeStdSvg(fallbackTitle, fallbackSub);
        }
      } catch {
        return makeStdSvg(fallbackTitle, fallbackSub);
      }
    }
    return photoUrl;
  }

  function normalizeAmConfig(raw) {
    const cfg = { ...DEFAULT_AM_CONFIG, ...(raw || {}) };
    cfg.ticketParams = { ...DEFAULT_AM_CONFIG.ticketParams, ...(raw?.ticketParams || {}) };
    if (!Array.isArray(cfg.actionOptions) || !cfg.actionOptions.length) cfg.actionOptions = DEFAULT_AM_CONFIG.actionOptions.slice();
    if (!Array.isArray(cfg.activityTypes) || !cfg.activityTypes.length) cfg.activityTypes = JSON.parse(JSON.stringify(DEFAULT_ACTIVITY_TYPES));
    if (!Array.isArray(cfg.machines) || !cfg.machines.length) cfg.machines = JSON.parse(JSON.stringify(DEFAULT_AM_CONFIG.machines));

    cfg.activityTypes = cfg.activityTypes.map(a => ({
      ...a,
      stdPhoto: repairBrokenDefaultSvg(a.stdPhoto, a.label, 'Standar AM'),
      points: (a.points || []).map(p => ({
        ...p,
        stdPhoto: repairBrokenDefaultSvg(p.stdPhoto, p.name, 'Kondisi Standar OK')
      }))
    }));

    cfg.machines = cfg.machines.map(m => {
      const en = Array.isArray(m.enabledNozzles) && m.enabledNozzles.length
        ? m.enabledNozzles.map(Number).filter(Boolean).sort((a, b) => a - b)
        : makeNozArr(Number(m.activeNozzles) || 0);
      return { ...m, enabledNozzles: en, activeNozzles: en.length };
    });
    return cfg;
  }

  state.amTickets = safeGet(AM_KEYS.TICKETS, []);
  state.amConfig = normalizeAmConfig(safeGet(AM_KEYS.CONFIG, {}));

  // PENTING: Ekspos amUi ke window agar semua tombol onclick di HTML bisa mengaksesnya!
  const amUi = window.amUi = {
    filterGrup: 'ALL',
    search: '',
    parsedPreview: null,
    planDate: new Date().toISOString().slice(0, 10),
    selectedActId: 'BASIC_CONDITION',
    stdTab: 'activities' // activities | params | gsheet
  };

  window.amSelectActivity = function (actId) {
    amUi.selectedActId = actId;
    renderCurrentView();
  };

  window.amSelectStdTab = function (tabName) {
    amUi.stdTab = tabName;
    renderCurrentView();
  };

  window.amSetFilterGrup = function (g) {
    amUi.filterGrup = g;
    renderCurrentView();
  };

  let amExecDraft = null;
  const pendingAmIds = new Set();
  let amChannel = null;

  // =========================================================================
  // 1. LOADER LIBRARY EXCEL & PDF
  // =========================================================================
  function ensureXlsxLib() {
    return new Promise((resolve, reject) => {
      if (window.XLSX) return resolve(window.XLSX);
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => resolve(window.XLSX);
      sc.onerror = () => reject(new Error('Gagal memuat library Excel.'));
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
      sc.onerror = () => reject(new Error('Gagal memuat library PDF.'));
      document.head.appendChild(sc);
    });
  }

  // =========================================================================
  // 2. SUPABASE REAL-TIME SYNC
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
        if (copy.fotoBefore) copy.fotoBefore = await uploadPhotoToSupabase(copy.fotoBefore, `${copy.id}_am_b`);
        if (copy.fotoAfter) copy.fotoAfter = await uploadPhotoToSupabase(copy.fotoAfter, `${copy.id}_am_a`);
        if (Array.isArray(copy.pointResults)) {
          for (let i = 0; i < copy.pointResults.length; i++) {
            const pr = copy.pointResults[i];
            if (pr.fotoBefore && pr.fotoBefore.startsWith('data:image/')) {
              pr.fotoBefore = await uploadPhotoToSupabase(pr.fotoBefore, `${copy.id}_pt${i + 1}_b`);
            }
            if (pr.fotoAfter && pr.fotoAfter.startsWith('data:image/')) {
              pr.fotoAfter = await uploadPhotoToSupabase(pr.fotoAfter, `${copy.id}_pt${i + 1}_a`);
            }
          }
        }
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
      console.warn('AM Supabase sync:', err.message || err);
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
        const oldSig = state.amTickets.map(t => `${t.id}:${t.status}:${t.executorName}:${(t.assistExecutors || []).join(',')}:${t.helpRequested}`).join('|');
        const newSig = merged.map(t => `${t.id}:${t.status}:${t.executorName}:${(t.assistExecutors || []).join(',')}:${t.helpRequested}`).join('|');
        state.amTickets = merged;
        safeSet(AM_KEYS.TICKETS, state.amTickets);
        if (oldSig !== newSig && typeof refreshUiSafely === 'function') refreshUiSafely();
      }
    } catch {}
  }

  async function saveAmConfig() {
    state.amConfig = normalizeAmConfig(state.amConfig);
    safeSet(AM_KEYS.CONFIG, state.amConfig);
    if (typeof uploadPhotoToSupabase === 'function' && typeof sbClient !== 'undefined' && sbClient) {
      for (const act of state.amConfig.activityTypes) {
        if (act.stdPhoto && act.stdPhoto.startsWith('data:image/') && !act.stdPhoto.startsWith('data:image/svg+xml')) {
          act.stdPhoto = await uploadPhotoToSupabase(act.stdPhoto, `am_std_${act.id}`);
        }
        for (let i = 0; i < (act.points || []).length; i++) {
          const pt = act.points[i];
          if (pt.stdPhoto && pt.stdPhoto.startsWith('data:image/') && !pt.stdPhoto.startsWith('data:image/svg+xml')) {
            pt.stdPhoto = await uploadPhotoToSupabase(pt.stdPhoto, `am_std_${act.id}_p${i + 1}`);
          }
        }
      }
      safeSet(AM_KEYS.CONFIG, state.amConfig);
    }
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: 'amConfig', value: state.amConfig });
    }
  }
  window.saveAmConfig = saveAmConfig;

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

  const _origApplyCfgAm = applyConfigEntry;
  applyConfigEntry = function (key, val) {
    if (key === 'amConfig' && val && typeof val === 'object') {
      state.amConfig = normalizeAmConfig(val);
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
  // 3. GENERATOR POIN STANDAR DINAMIS (NOZZLE AKTIF ATAU LIST BAGIAN MESIN)
  // =========================================================================
  function getActivityDef(amType) {
    return state.amConfig.activityTypes.find(a => a.id === amType) || state.amConfig.activityTypes[0];
  }

  function matchMachineConfig(rawName) {
    const up = String(rawName || '').toUpperCase().trim();
    if (!up) return null;
    return state.amConfig.machines.find(m => {
      if (up.includes(m.code.toUpperCase())) return true;
      return (m.alias || []).some(al => al && up.includes(al.toUpperCase()));
    }) || null;
  }

  function buildRequiredPointsForTicket(t) {
    const act = getActivityDef(t.amType);
    const mCfg = matchMachineConfig(t.machineName);

    if (act && act.mode === 'NOZZLE') {
      const nozList = (mCfg && Array.isArray(mCfg.enabledNozzles) && mCfg.enabledNozzles.length)
        ? mCfg.enabledNozzles
        : makeNozArr(Number(t.activeNozzles) || 8);

      return nozList.map(n => ({
        key: `NOZ_${n}`,
        name: `Nozzle #${n}`,
        stdCond: act.stdCondition || 'O-Ring & Nozzle bersih, rapat, tidak bocor/menetes.',
        stdPhoto: repairBrokenDefaultSvg(act.stdPhoto, `Nozzle #${n}`, 'O-Ring Utuh & Tidak Bocor')
      }));
    }

    if (act && Array.isArray(act.points) && act.points.length) {
      const filtered = act.points.filter(p => !p.machineFilter || t.machineName.toUpperCase().includes(p.machineFilter.toUpperCase()));
      const sourcePts = filtered.length ? filtered : act.points;
      return sourcePts.map((p, idx) => ({
        key: `PT_${idx + 1}`,
        name: p.name,
        stdCond: p.stdCond || act.stdCondition || 'Sesuai standar operasional mesin.',
        stdPhoto: repairBrokenDefaultSvg(p.stdPhoto || act.stdPhoto, p.name, 'Kondisi Standar OK')
      }));
    }

    return [{
      key: 'PT_1',
      name: t.machineName,
      stdCond: act?.stdCondition || 'Kondisi bersih, kencang & berfungsi normal.',
      stdPhoto: repairBrokenDefaultSvg(act?.stdPhoto, t.machineName, 'Kondisi Standar')
    }];
  }

  // =========================================================================
  // 4. ROLLING MO MINGGUAN & PARSER EXCEL/PDF PLANNING
  // =========================================================================
  function getWeekIndex(dateStr) {
    const target = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    const anchor = new Date((state.amConfig.anchorMonday || '2026-12-14') + 'T00:00:00');
    const diffDays = Math.floor((getMondayOfDate(target) - getMondayOfDate(anchor)) / 86400000);
    return Math.max(0, Math.floor(diffDays / 7));
  }

  function getSuggestedRollingMo(grup, dateStr, machineIdx = 0) {
    const mos = state.users.filter(u =>
      (u.role || '').toUpperCase() === 'MO' &&
      (u.grup || '').toUpperCase() === (grup || 'A').toUpperCase() &&
      ((state.rosterOverrides[u.idUser]?.status || 'NORMAL') !== 'CUTI')
    );
    if (!mos.length) return '';
    const wk = getWeekIndex(dateStr);
    return mos[(wk + machineIdx) % mos.length].idUser;
  }

  function getGroupForShiftOnDate(shiftCode, dateStr) {
    const d = dateStr ? new Date(dateStr + 'T08:00:00') : new Date();
    const map = typeof getShiftMapForDate === 'function' ? getShiftMapForDate(d) : { S1: 'A', S2: 'C', S3: 'B' };
    return map[shiftCode] || 'A';
  }

  const IND_MONTHS = {
    JANUARI: '01', FEBRUARI: '02', MARET: '03', APRIL: '04', MEI: '05', JUNI: '06',
    JULI: '07', AGUSTUS: '08', SEPTEMBER: '09', OKTOBER: '10', NOVEMBER: '11', DESEMBER: '12'
  };

  function extractDateFromText(txt) {
    const m = String(txt || '').toUpperCase().match(/(\d{1,2})\s+(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(\d{4})/);
    if (m) return `${m[3]}-${IND_MONTHS[m[2]]}-${String(m[1]).padStart(2, '0')}`;
    return amUi.planDate || new Date().toISOString().slice(0, 10);
  }

  function parseMatrixRowsToTickets(rows2D, sourceFileName) {
    const flatText = rows2D.map(r => r.join(' ')).join('\n');
    const planDate = extractDateFromText(flatText);
    const wkIdx = getWeekIndex(planDate);
    const isBiweeklyTeflonWeek = (wkIdx % 2 === 1);
    const dayOfWeek = new Date(planDate + 'T08:00:00').getDay();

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

      if (cfg.oringShiftly) {
        const act = getActivityDef('ORING_SHIFTLY');
        shiftsRun.forEach((sh, idx) => {
          if (!sh.info) return;
          draftTickets.push({
            amType: 'ORING_SHIFTLY',
            typeLabel: act.label,
            targetRole: act.defaultTargetRole || 'MO',
            planDate,
            shiftCode: sh.code,
            grup: sh.grup,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 8,
            suggestedMo: getSuggestedRollingMo(sh.grup, planDate, idx),
            detail: `Mesin aktif ${sh.code} (${sh.info}). Wajib dokumentasi Before/After seluruh ${cfg.activeNozzles} nozzle aktif.`
          });
        });
      }

      const prepAct = getActivityDef('PERSIAPAN_MESIN');
      if (!s1Info && s2Info) {
        const prepGrup = getGroupForShiftOnDate('S1', planDate);
        draftTickets.push({
          amType: 'PERSIAPAN_MESIN',
          typeLabel: prepAct.label,
          targetRole: prepAct.defaultTargetRole || 'OP_MO',
          planDate,
          shiftCode: 'S1',
          grup: prepGrup,
          machineName: cfg.code,
          activeNozzles: cfg.activeNozzles || 0,
          suggestedMo: getSuggestedRollingMo(prepGrup, planDate, 1),
          detail: `Persiapan start produksi Shift 2 (${s2Info}). Wajib dokumentasi ${prepAct.points.length} poin persiapan.`
        });
      }
      if (!s2Info && s3Info) {
        const prepGrup = getGroupForShiftOnDate('S2', planDate);
        draftTickets.push({
          amType: 'PERSIAPAN_MESIN',
          typeLabel: prepAct.label,
          targetRole: prepAct.defaultTargetRole || 'OP_MO',
          planDate,
          shiftCode: 'S2',
          grup: prepGrup,
          machineName: cfg.code,
          activeNozzles: cfg.activeNozzles || 0,
          suggestedMo: getSuggestedRollingMo(prepGrup, planDate, 2),
          detail: `Persiapan start produksi Shift 3 (${s3Info}). Wajib dokumentasi ${prepAct.points.length} poin persiapan.`
        });
      }
    });

    keteranganNotes.forEach((note, idx) => {
      if (/AM\b|TEFLON|ORING|O-RING|NOZZLE|MAINTENANCE/i.test(note)) {
        const matched = matchMachineConfig(note);
        const g = getGroupForShiftOnDate('S1', planDate);
        const act = getActivityDef('AM_KETERANGAN');
        draftTickets.push({
          amType: 'AM_KETERANGAN',
          typeLabel: act.label,
          targetRole: act.defaultTargetRole || 'MO',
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

    if (dayOfWeek === 1 || dayOfWeek === 2) {
      const rollAct = getActivityDef('ROLLING_MINGGUAN');
      const tefAct = getActivityDef('TEFLON_2MINGGUAN');
      state.amConfig.machines.forEach((cfg, mIdx) => {
        const g = getGroupForShiftOnDate('S1', planDate);
        if (cfg.oringWeeklyMo) {
          draftTickets.push({
            amType: 'ROLLING_MINGGUAN',
            typeLabel: rollAct.label,
            targetRole: rollAct.defaultTargetRole || 'MO',
            planDate,
            shiftCode: 'S1',
            grup: g,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 8,
            suggestedMo: getSuggestedRollingMo(g, planDate, mIdx),
            detail: `Jadwal Rolling MO 1 Minggu 1x (${cfg.activeNozzles} Nozzle Aktif wajib dokumentasi Before/After).`
          });
        }
        if (cfg.teflon2Weekly && isBiweeklyTeflonWeek) {
          draftTickets.push({
            amType: 'TEFLON_2MINGGUAN',
            typeLabel: tefAct.label,
            targetRole: tefAct.defaultTargetRole || 'MO',
            planDate,
            shiftCode: 'S1',
            grup: g,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 8,
            suggestedMo: getSuggestedRollingMo(g, planDate, mIdx + 1),
            detail: `Jadwal 2 Mingguan: Penggantian Teflon rutin mesin ${cfg.code} (${tefAct.points.length} poin standar).`
          });
        }
      });
    }

    return { sourceFileName, planDate, isBiweeklyTeflonWeek, keteranganNotes, tickets: draftTickets };
  }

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

        const hdr = (rows2D[0] || []).map(x => String(x || '').toUpperCase());
        if (hdr.includes('KEGIATAN') || hdr.includes('KODE_KEGIATAN')) {
          const simpleDrafts = rows2D.slice(1).filter(r => r[0] && r[1]).map((r, idx) => {
            const mCfg = matchMachineConfig(r[0]);
            const act = state.amConfig.activityTypes.find(a => a.id === String(r[1]).toUpperCase() || a.label.toUpperCase() === String(r[1]).toUpperCase()) || getActivityDef('BASIC_CONDITION');
            const sh = String(r[2] || 'S1').toUpperCase();
            const gr = String(r[3] || getGroupForShiftOnDate(sh, amUi.planDate)).toUpperCase();
            return {
              amType: act.id,
              typeLabel: act.label,
              targetRole: String(r[4] || act.defaultTargetRole || 'MO').toUpperCase(),
              planDate: r[5] || amUi.planDate,
              shiftCode: sh,
              grup: gr,
              machineName: mCfg ? mCfg.code : String(r[0]),
              activeNozzles: mCfg ? mCfg.activeNozzles : Number(r[6] || 8),
              suggestedMo: getSuggestedRollingMo(gr, amUi.planDate, idx),
              detail: String(r[7] || act.stdCondition)
            };
          });
          amUi.parsedPreview = { sourceFileName: file.name, planDate: amUi.planDate, isBiweeklyTeflonWeek: false, keteranganNotes: ['Template Jadwal AM'], tickets: simpleDrafts };
          renderCurrentView();
          showToast(`${simpleDrafts.length} jadwal AM terbaca!`);
          return;
        }
      } else if (ext === 'pdf') {
        const pdfjsLib = await ensurePdfLib();
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          const yMap = new Map();
          content.items.forEach(it => {
            const y = Math.round(it.transform[5] / 4) * 4;
            if (!yMap.has(y)) yMap.set(y, []);
            yMap.get(y).push({ x: it.transform[4], str: it.str });
          });
          [...yMap.entries()].sort((a, b) => b[0] - a[0]).forEach(([, items]) => {
            const sorted = items.sort((a, b) => a.x - b.x).map(i => i.str.trim()).filter(Boolean);
            if (sorted.length) rows2D.push(sorted);
          });
        }
      } else {
        return showToast('Gunakan file .xlsx, .csv, atau .pdf!', 'error');
      }

      amUi.parsedPreview = parseMatrixRowsToTickets(rows2D, file.name);
      amUi.planDate = amUi.parsedPreview.planDate;
      renderCurrentView();
      showToast(`Berhasil mengekstrak ${amUi.parsedPreview.tickets.length} rencana tiket AM!`);
    } catch (err) {
      showToast('Gagal membaca file: ' + (err.message || err), 'error');
    }
  };

  window.amQuickGenerateRoutine = function (actId) {
    const planDate = document.getElementById('amPlanDateInput')?.value || amUi.planDate;
    amUi.planDate = planDate;
    const shiftInfo = getActiveShiftInfo();
    const sCode = shiftInfo.code === 'OFF' ? 'S1' : shiftInfo.code;
    const grup = getGroupForShiftOnDate(sCode, planDate);
    const act = getActivityDef(actId);

    const drafts = [];
    state.amConfig.machines.forEach((cfg, idx) => {
      if (actId === 'BASIC_CONDITION' && !cfg.basicInspection) return;
      if (actId === 'ROLLING_MINGGUAN' && !cfg.oringWeeklyMo && !cfg.teflon2Weekly) return;
      const ptCount = act.mode === 'NOZZLE' ? (cfg.activeNozzles || 8) : (act.points?.length || 1);
      drafts.push({
        amType: act.id,
        typeLabel: act.label,
        targetRole: act.defaultTargetRole || 'OP_MO',
        planDate,
        shiftCode: sCode,
        grup,
        machineName: cfg.code,
        activeNozzles: cfg.activeNozzles || 0,
        suggestedMo: getSuggestedRollingMo(grup, planDate, idx),
        detail: `${act.label} pada ${cfg.code} (Wajib dokumentasi Before/After ${ptCount} ${act.mode === 'NOZZLE' ? 'Nozzle' : 'Bagian'}).`
      });
    });

    amUi.parsedPreview = {
      sourceFileName: `Generator: ${act.label}`,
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
      'MESIN,KODE_KEGIATAN,SHIFT,GRUP,TARGET_ROLE,TANGGAL,JUMLAH_NOZZLE,DETAIL_INSTRUKSI',
      `"AR60PM2 18","ORING_SHIFTLY","S1","A","MO","${amUi.planDate}","12","Penggantian & cek O-Ring 12 Nozzle aktif"`,
      `"APL4S 23 8L","TEFLON_2MINGGUAN","S1","A","MO","${amUi.planDate}","8","Ganti teflon seal head rutin"`,
      `"XIANFEI 05","BASIC_CONDITION","S2","C","OP_MO","${amUi.planDate}","12","Pengecekan 8 bagian Basic Condition Mesin"`,
      `"APL4S 31 6L","PERSIAPAN_MESIN","S1","A","OP","${amUi.planDate}","6","Persiapan start produksi Shift 2"`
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

  function createTicketObject(d, sourceName) {
    const base = {
      id: makeAmId(),
      createdAt: new Date().toISOString(),
      createdBy: state.currentUser.idUser,
      sourceFile: sourceName || 'Input Manual',
      planDate: d.planDate,
      shiftCode: d.shiftCode,
      grup: d.grup,
      machineName: d.machineName,
      amType: d.amType,
      typeLabel: d.typeLabel,
      targetRole: d.targetRole,
      activeNozzles: Number(d.activeNozzles) || 0,
      suggestedMo: d.suggestedMo || '',
      detail: d.detail,
      status: 'UNASSIGNED',
      assignedBy: '',
      executorName: '',
      executorRole: '',
      assistExecutors: [],
      startedAt: '',
      finishedAt: '',
      verifiedAt: '',
      verifiedBy: '',
      pointResults: [],
      sparepartUsed: '',
      generalNote: '',
      fotoBefore: '',
      fotoAfter: '',
      helpRequested: false,
      helpNote: ''
    };
    const reqPts = buildRequiredPointsForTicket(base);
    base.pointResults = reqPts.map(p => ({
      key: p.key,
      name: p.name,
      stdCond: p.stdCond,
      stdPhoto: p.stdPhoto,
      status: '',
      actionTaken: '',
      note: '',
      fotoBefore: '',
      fotoAfter: ''
    }));
    return base;
  }

  window.amPublishDraftTickets = async function () {
    if (!amUi.parsedPreview || !amUi.parsedPreview.tickets.length) return;
    const list = amUi.parsedPreview.tickets;
    showToast(`Menerbitkan ${list.length} tiket AM...`, 'info');
    for (const d of list) {
      const t = createTicketObject(d, amUi.parsedPreview.sourceFileName);
      await pushAmTicket(t);
    }
    [...new Set(list.map(x => x.grup))].forEach(g => {
      pushNotif(`[JADWAL AM BARU] ${list.filter(x => x.grup === g).length} tiket AM turun ke Grup ${g}. Mohon Staff Assign.`, { targetGroup: g });
    });
    amUi.parsedPreview = null;
    navigateTo('am_staff');
    showToast(`${list.length} tiket AM masuk ke Wadah Staff!`);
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
            ${state.amConfig.machines.map(m => `<option value="${escapeAttr(m.code)}">${escapeHtml(m.code)} (${m.activeNozzles} Nozzle Aktif)</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Jenis Kegiatan AM *</label>
          <select id="amManType" class="sap-input px-2.5 py-2">
            ${state.amConfig.activityTypes.map(a => `<option value="${escapeAttr(a.id)}">${escapeHtml(a.label)} (${a.mode === 'NOZZLE' ? 'Ikut Jumlah Nozzle Mesin' : (a.points?.length || 1) + ' Poin Bagian'})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Instruksi Detail *</label>
          <textarea id="amManDetail" required rows="2" placeholder="Tulis catatan tugas AM..." class="sap-input p-2.5"></textarea>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Terbitkan ke Wadah Staff</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSubmitManualTicket = async function (e) {
    e.preventDefault();
    const mCode = document.getElementById('amManMachine').value;
    const cfg = matchMachineConfig(mCode);
    const tp = document.getElementById('amManType').value;
    const act = getActivityDef(tp);
    const dt = document.getElementById('amManDate').value;
    const gr = document.getElementById('amManGrup').value;

    const t = createTicketObject({
      planDate: dt,
      shiftCode: document.getElementById('amManShift').value,
      grup: gr,
      machineName: mCode,
      amType: act.id,
      typeLabel: act.label,
      targetRole: document.getElementById('amManRole').value,
      activeNozzles: cfg ? cfg.activeNozzles : 8,
      suggestedMo: getSuggestedRollingMo(gr, dt, 0),
      detail: document.getElementById('amManDetail').value.trim()
    }, 'Input Manual');

    await pushAmTicket(t);
    pushNotif(`[TIKET AM] ${t.typeLabel} — ${t.machineName} (${t.pointResults.length} poin wajib foto) turun ke Staff Grup ${gr}.`, { targetGroup: gr });
    closeActionModal();
    renderAll();
    showToast(`Tiket AM ${t.machineName} dibuat!`);
  };

  // =========================================================================
  // 5. ASSIGN UTAMA & "+ TAMBAH MO BANTUAN"
  // =========================================================================
  function canStaffManageAm(grup) {
    const u = state.currentUser;
    if (!u) return false;
    const r = getNormalizedRole(u);
    if (r === 'ADMIN' || r === 'PLANNER') return true;
    return r === 'STAFF' && (u.grup || '').toUpperCase() === (grup || '').toUpperCase();
  }

  function isUserExecutorOfTicket(u, t) {
    if (!u || !t) return false;
    if (isAdminNS(u)) return true;
    return u.idUser === t.executorName || (t.assistExecutors || []).includes(u.idUser);
  }

  window.amOpenAssignModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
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
        <span>Assign Eksekutor Utama Grup ${escapeHtml(t.grup)} — ${escapeHtml(t.machineName)}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amConfirmAssign(event, '${t.id}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3 space-y-1">
          <div class="font-bold text-[#E9730C]">${escapeHtml(t.typeLabel)} (${escapeHtml(t.shiftCode)} • ${escapeHtml(t.planDate)})</div>
          <div class="text-[#22262A]">${escapeHtml(t.detail)}</div>
          ${t.suggestedMo ? `<div class="text-[11px] text-[#5D36FF] font-bold pt-1">🔄 Rekomendasi Rolling Mingguan MO: ${escapeHtml(t.suggestedMo)}</div>` : ''}
        </div>
        <div>
          <label class="block font-semibold mb-1">Pilih Eksekutor Utama (Grup ${escapeHtml(t.grup)}) *</label>
          <select id="amSelExec" required class="sap-input px-3 py-2.5 text-xs font-semibold">
            <option value="">-- Pilih Nama Personil --</option>
            ${candidates.map(c => {
              const r = getNormalizedRole(c);
              const isCur = t.executorName ? c.idUser === t.executorName : c.idUser === t.suggestedMo;
              return `<option value="${escapeAttr(c.idUser)}|${r}" ${isCur ? 'selected' : ''}>[${r}] ${escapeHtml(c.idUser)} ${c.idUser === t.suggestedMo ? '★ (Jadwal Rolling)' : ''}</option>`;
            }).join('')}
          </select>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Eksekutor Utama</button>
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
    if (t.status === 'UNASSIGNED') t.status = 'ASSIGNED';
    t.assistExecutors = (t.assistExecutors || []).filter(x => x !== name);
    await pushAmTicket(t);
    pushNotif(`[TUGAS AM] ${t.typeLabel} di ${t.machineName} ditugaskan kepada ${name}.`, { targetUser: name, targetGroup: t.grup });
    closeActionModal();
    renderAll();
    showToast(`Ditugaskan ke ${name}!`);
  };

  window.amOpenAddHelperModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const allMos = (typeof getMoStatusList === 'function' ? getMoStatusList() : state.users.filter(u => getNormalizedRole(u) === 'MO'))
      .filter(m => m.idUser !== t.executorName && (m.dutyState !== 'CUTI'));

    allMos.sort((a, b) => {
      const aSame = (a.grup || '') === t.grup ? 0 : 1;
      const bSame = (b.grup || '') === t.grup ? 0 : 1;
      return aSame - bSame;
    });

    const curAssists = t.assistExecutors || [];

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 bg-[#5D36FF] text-white flex justify-between items-center text-xs font-bold">
        <span>+ Tambah MO Bantuan — ${escapeHtml(t.machineName)}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amConfirmAddHelper(event, '${t.id}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#F2EEFF] border border-[#D5C9FF] rounded-xl p-3 space-y-1">
          <div class="font-bold text-[#5D36FF]">Eksekutor Utama Tetap: ${escapeHtml(t.executorName || '-')}</div>
          ${t.helpNote ? `<div class="text-[#BB0000] font-semibold">🆘 Permintaan Bantuan: "${escapeHtml(t.helpNote)}"</div>` : `<div class="text-[#556B82]">Pilih 1 atau lebih MO tambahan untuk membantu mengerjakan tiket ini bersama ${escapeHtml(t.executorName)}.</div>`}
        </div>
        <div class="max-h-64 overflow-y-auto space-y-2 pr-1">
          ${allMos.map(m => {
            const checked = curAssists.includes(m.idUser);
            const sameG = (m.grup || '') === t.grup;
            return `
              <label class="flex items-center justify-between gap-2 border rounded-xl p-2.5 cursor-pointer ${sameG ? 'bg-[#F7FDF9] border-[#BAE8CD]' : 'bg-white'}">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" name="amHelperMo" value="${escapeAttr(m.idUser)}" ${checked ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" />
                  <div class="min-w-0">
                    <div class="font-bold truncate">${escapeHtml(m.idUser)}</div>
                    <div class="text-[10px] text-[#6A6D70]">Grup ${escapeHtml(m.grup)} ${m.skill ? `• ${escapeHtml(m.skill)}` : ''}</div>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${sameG ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-[#F3F5F7] text-[#556B82]'}">${sameG ? 'Satu Grup' : 'Grup ' + escapeHtml(m.grup)}</span>
              </label>
            `;
          }).join('')}
        </div>
        <button type="submit" class="w-full py-2.5 bg-[#5D36FF] text-white rounded-lg font-bold">+ Tambahkan MO Bantuan Terpilih</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amConfirmAddHelper = async function (e, id) {
    e.preventDefault();
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const selected = [...document.querySelectorAll('input[name="amHelperMo"]:checked')].map(el => el.value);
    t.assistExecutors = selected;
    t.helpRequested = false;
    if (selected.length && t.helpNote && !t.helpNote.startsWith('[Dibantu')) {
      t.helpNote = `[Dibantu: ${selected.join(', ')}] ${t.helpNote}`;
    }
    await pushAmTicket(t);
    selected.forEach(moName => {
      pushNotif(`[BANTUAN AM] Anda ditambahkan membantu ${t.executorName} pada ${t.machineName} (${t.typeLabel}).`, { targetUser: moName, targetGroup: t.grup });
    });
    closeActionModal();
    renderAll();
    showToast(selected.length ? `MO Bantuan ditambahkan: ${selected.join(', ')}` : 'Daftar MO Bantuan diperbarui.');
  };

  // =========================================================================
  // 6. EKSEKUSI WAJIB DOKUMENTASI PER-POIN (OK / TIDAK OK + FOTO B/A TIAP ITEM)
  // =========================================================================
  window.amStartWork = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    t.status = 'IN_PROGRESS';
    if (!t.startedAt) t.startedAt = new Date().toISOString();
    await pushAmTicket(t);
    renderAll();
    amOpenExecuteModal(id);
  };

  window.amRequestHelp = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const note = prompt(`Tulis kendala pada ${t.machineName} untuk meminta tambahan MO Bantuan:`, 'Butuh tambahan personil MO untuk mempercepat pengerjaan');
    if (!note) return;
    t.helpRequested = true;
    t.helpNote = note.trim();
    await pushAmTicket(t);
    pushNotif(`[MINTA TAMBAH MO] ${t.executorName} meminta tambahan MO di ${t.machineName}: ${t.helpNote}`, { targetGroup: t.grup });
    renderAll();
    showToast('Permintaan Tambah MO dikirim ke Wadah Staff & rekan MO!');
  };

  function ensureTicketPointsReady(t) {
    const freshPts = buildRequiredPointsForTicket(t);
    if (!Array.isArray(t.pointResults) || t.pointResults.length !== freshPts.length) {
      const oldMap = new Map((t.pointResults || []).map(p => [p.key || p.name, p]));
      t.pointResults = freshPts.map(fp => {
        const prev = oldMap.get(fp.key) || oldMap.get(fp.name);
        return {
          key: fp.key,
          name: fp.name,
          stdCond: fp.stdCond,
          stdPhoto: fp.stdPhoto,
          status: prev?.status || '',
          actionTaken: prev?.actionTaken || '',
          note: prev?.note || '',
          fotoBefore: prev?.fotoBefore || '',
          fotoAfter: prev?.fotoAfter || ''
        };
      });
    } else {
      t.pointResults.forEach((pr, idx) => {
        pr.stdPhoto = repairBrokenDefaultSvg(pr.stdPhoto || freshPts[idx]?.stdPhoto, pr.name, 'Kondisi Standar OK');
      });
    }
  }

  window.amOpenExecuteModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    ensureTicketPointsReady(t);
    amExecDraft = {
      ticketId: t.id,
      sparepartUsed: t.sparepartUsed || '',
      generalNote: t.generalNote || '',
      points: JSON.parse(JSON.stringify(t.pointResults))
    };
    renderAmExecuteModalDom();
    document.getElementById('actionModal').classList.remove('hidden');
  };

  function countCompletedPoints(pts) {
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    return pts.filter(p => p.status && (!mustPhoto || (p.fotoBefore && p.fotoAfter))).length;
  }

  function renderAmExecuteModalDom() {
    if (!amExecDraft) return;
    const t = state.amTickets.find(x => x.id === amExecDraft.ticketId);
    if (!t) return;
    const act = getActivityDef(t.amType);
    const pts = amExecDraft.points;
    const doneCnt = countCompletedPoints(pts);
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    const actionsList = state.amConfig.actionOptions || [];

    const modalBox = document.getElementById('actionModalContent');
    modalBox.className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto pb-safe';

    modalBox.innerHTML = `
      <div class="px-4 py-3 bg-[#107E3E] text-white sticky top-0 z-20 flex justify-between items-center text-xs font-bold shadow">
        <div>
          <div>Eksekusi AM — ${escapeHtml(t.machineName)}</div>
          <div class="text-[10px] text-emerald-100 font-normal">${escapeHtml(t.typeLabel)} • Progres Wajib: <strong id="amProgCounter">${doneCnt}/${pts.length}</strong> Item Lengkap</div>
        </div>
        <button type="button" onclick="amSaveDraftAndClose()" class="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px]">Simpan Draft ✕</button>
      </div>

      <form onsubmit="amSubmitExecutionV2(event)" class="p-4 space-y-4 text-xs">
        <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <div class="font-bold text-brand">${escapeHtml(t.detail)}</div>
            <div class="text-[11px] text-[#556B82]">
              Tim Eksekutor: <strong>${escapeHtml(t.executorName)}</strong>
              ${(t.assistExecutors || []).length ? ` + Bantuan: <strong class="text-[#5D36FF]">${escapeHtml(t.assistExecutors.join(', '))}</strong>` : ''}
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-white border border-[#B3D7FF] text-brand font-bold text-[11px]">
            Wajib ${pts.length} Foto Before &amp; ${pts.length} Foto After
          </span>
        </div>

        <div class="space-y-3.5">
          ${pts.map((pt, idx) => {
            const isComplete = pt.status && (!mustPhoto || (pt.fotoBefore && pt.fotoAfter));
            return `
              <div id="amPtCard_${idx}" class="border-2 rounded-xl overflow-hidden ${isComplete ? 'border-[#107E3E]/60 bg-[#F7FDF9]' : pt.status === 'NG' ? 'border-[#BB0000]/60 bg-[#FFF8F8]' : 'border-[#DDE2E7] bg-white'}">
                <div class="px-3.5 py-2.5 bg-[#F8FAFC] border-b flex flex-wrap items-center justify-between gap-2">
                  <div class="font-extrabold text-xs text-[#22262A]">
                    <span class="inline-block w-5 h-5 rounded-full bg-[#354A5F] text-white text-center leading-5 text-[10px] mr-1">${idx + 1}</span>
                    ${escapeHtml(pt.name)}
                  </div>
                  <span id="amPtBadge_${idx}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isComplete ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-[#FEF3E8] text-[#E9730C]'}">
                    ${isComplete ? '✓ Lengkap' : 'Belum Lengkap'}
                  </span>
                </div>

                <div class="p-3.5 space-y-3">
                  <div class="bg-[#F3F5F7] rounded-xl p-2.5 flex gap-3 items-center">
                    ${pt.stdPhoto ? `
                      <img src="${escapeAttr(pt.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(pt.stdPhoto)}', 'Standar: ${escapeAttr(pt.name)}')"
                        class="w-20 h-14 object-cover rounded-lg border border-[#BFC6CE] shrink-0 cursor-zoom-in bg-white" title="Klik untuk perbesar Foto Standar" />
                    ` : ''}
                    <div class="min-w-0 flex-1">
                      <div class="text-[10px] font-bold uppercase text-brand">Kondisi Standar Acuan:</div>
                      <div class="text-[11px] text-[#22262A] leading-snug">${escapeHtml(pt.stdCond)}</div>
                    </div>
                  </div>

                  <div>
                    <label class="block text-[11px] font-bold text-[#354A5F] mb-1">Hasil Pengecekan Poin #${idx + 1} *</label>
                    <div class="grid grid-cols-2 gap-2">
                      <button type="button" id="amBtnOk_${idx}" onclick="amSetPointStatus(${idx}, 'OK')"
                        class="py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'OK' ? 'bg-[#107E3E] text-white border-[#107E3E] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}">
                        ✓ ${escapeHtml(state.amConfig.okLabel || 'OK')}
                      </button>
                      <button type="button" id="amBtnNg_${idx}" onclick="amSetPointStatus(${idx}, 'NG')"
                        class="py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'NG' ? 'bg-[#BB0000] text-white border-[#BB0000] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}">
                        ✕ ${escapeHtml(state.amConfig.ngLabel || 'TIDAK OK')}
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label class="block text-[10px] font-bold text-[#6A6D70] mb-1">Action / Tindakan yang Dilakukan</label>
                      <select onchange="amUpdatePointField(${idx}, 'actionTaken', this.value)" class="sap-input px-2.5 py-1.5 text-xs">
                        <option value="">-- Pilih Action Standar --</option>
                        ${actionsList.map(ac => `<option value="${escapeAttr(ac)}" ${pt.actionTaken === ac ? 'selected' : ''}>${escapeHtml(ac)}</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold text-[#6A6D70] mb-1">Catatan Kondisi (Wajib jika TIDAK OK)</label>
                      <input type="text" value="${escapeAttr(pt.note || '')}" oninput="amUpdatePointField(${idx}, 'note', this.value)"
                        placeholder="Misal: O-ring lama getas, sudah diganti baru..." class="sap-input px-2.5 py-1.5 text-xs" />
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-2.5 pt-1">
                    <div class="border rounded-xl p-2 bg-[#FEF3E8]/40 space-y-1.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[10px] font-bold text-[#E9730C] uppercase">Foto Before #${idx + 1} ${mustPhoto ? '*' : ''}</span>
                        <button type="button" onclick="amSamplePointPhoto(${idx}, 'before')" class="text-[10px] text-[#E9730C] font-bold underline">Contoh</button>
                      </div>
                      <label class="block border border-dashed border-[#E9730C] bg-white rounded-lg py-2 text-center cursor-pointer font-bold text-[11px] text-[#E9730C]">
                        📷 Foto Before
                        <input type="file" accept="image/*" capture="environment" class="hidden" onchange="amUploadPointPhoto(event, ${idx}, 'before')" />
                      </label>
                      <img id="amPtPrevB_${idx}" src="${escapeAttr(pt.fotoBefore || '')}" class="${pt.fotoBefore ? '' : 'hidden'} w-full h-24 object-cover rounded-lg border" />
                    </div>

                    <div class="border rounded-xl p-2 bg-[#EAF8F0]/50 space-y-1.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[10px] font-bold text-[#107E3E] uppercase">Foto After #${idx + 1} ${mustPhoto ? '*' : ''}</span>
                        <button type="button" onclick="amSamplePointPhoto(${idx}, 'after')" class="text-[10px] text-[#107E3E] font-bold underline">Contoh</button>
                      </div>
                      <label class="block border border-dashed border-[#107E3E] bg-white rounded-lg py-2 text-center cursor-pointer font-bold text-[11px] text-[#107E3E]">
                        📷 Foto After
                        <input type="file" accept="image/*" capture="environment" class="hidden" onchange="amUploadPointPhoto(event, ${idx}, 'after')" />
                      </label>
                      <img id="amPtPrevA_${idx}" src="${escapeAttr(pt.fotoAfter || '')}" class="${pt.fotoAfter ? '' : 'hidden'} w-full h-24 object-cover rounded-lg border" />
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-2.5">
          <div>
            <label class="block font-bold text-xs text-[#354A5F] mb-1">Total Part / Material yang Diganti ${act?.requirePartInput ? '*' : '(Opsional)'}</label>
            <input id="amExecPartInput" ${act?.requirePartInput ? 'required' : ''} type="text"
              value="${escapeAttr(amExecDraft.sparepartUsed)}"
              oninput="amUpdateExecMeta('sparepartUsed', this.value)"
              placeholder="Contoh: O-Ring Viton 8 pcs / Teflon 1 set / Nihil" class="sap-input px-3 py-2" />
          </div>
          <div>
            <label class="block font-bold text-xs text-[#354A5F] mb-1">Kesimpulan / Catatan Tambahan</label>
            <input id="amExecGenNote" type="text"
              value="${escapeAttr(amExecDraft.generalNote)}"
              oninput="amUpdateExecMeta('generalNote', this.value)"
              placeholder="Catatan tambahan setelah seluruh poin selesai..." class="sap-input px-3 py-2" />
          </div>
        </div>

        <div class="flex gap-2 sticky bottom-0 bg-white pt-2 pb-1 border-t">
          <button type="button" onclick="amSaveDraftAndClose()" class="px-4 py-3 rounded-xl border border-[#0A6ED1] text-brand font-bold">Simpan Draft</button>
          <button type="submit" class="flex-1 py-3 rounded-xl bg-[#107E3E] text-white font-bold uppercase shadow">Simpan Semua Dokumentasi &amp; Lapor Selesai</button>
        </div>
      </form>
    `;
  }

  window.amUpdateExecMeta = function (field, val) {
    if (amExecDraft) amExecDraft[field] = val;
  };

  function refreshPointCardStatusDom(idx) {
    if (!amExecDraft) return;
    const pt = amExecDraft.points[idx];
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    const isComplete = pt.status && (!mustPhoto || (pt.fotoBefore && pt.fotoAfter));

    const btnOk = document.getElementById(`amBtnOk_${idx}`);
    const btnNg = document.getElementById(`amBtnNg_${idx}`);
    if (btnOk) btnOk.className = `py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'OK' ? 'bg-[#107E3E] text-white border-[#107E3E] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}`;
    if (btnNg) btnNg.className = `py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'NG' ? 'bg-[#BB0000] text-white border-[#BB0000] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}`;

    const badge = document.getElementById(`amPtBadge_${idx}`);
    if (badge) {
      badge.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${isComplete ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-[#FEF3E8] text-[#E9730C]'}`;
      badge.textContent = isComplete ? '✓ Lengkap' : 'Belum Lengkap';
    }
    const card = document.getElementById(`amPtCard_${idx}`);
    if (card) {
      card.className = `border-2 rounded-xl overflow-hidden ${isComplete ? 'border-[#107E3E]/60 bg-[#F7FDF9]' : pt.status === 'NG' ? 'border-[#BB0000]/60 bg-[#FFF8F8]' : 'border-[#DDE2E7] bg-white'}`;
    }
    const counter = document.getElementById('amProgCounter');
    if (counter) counter.textContent = `${countCompletedPoints(amExecDraft.points)}/${amExecDraft.points.length}`;
  }

  window.amSetPointStatus = function (idx, st) {
    if (!amExecDraft) return;
    amExecDraft.points[idx].status = st;
    refreshPointCardStatusDom(idx);
  };

  window.amUpdatePointField = function (idx, field, val) {
    if (!amExecDraft) return;
    amExecDraft.points[idx][field] = val;
  };

  window.amUploadPointPhoto = async function (e, idx, which) {
    const f = e.target.files[0];
    if (!f || !amExecDraft) return;
    const b64 = await compressImage(f, 520);
    if (which === 'before') {
      amExecDraft.points[idx].fotoBefore = b64;
      const img = document.getElementById(`amPtPrevB_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    } else {
      amExecDraft.points[idx].fotoAfter = b64;
      const img = document.getElementById(`amPtPrevA_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    }
    refreshPointCardStatusDom(idx);
  };

  window.amSamplePointPhoto = function (idx, which) {
    if (!amExecDraft) return;
    const pt = amExecDraft.points[idx];
    const b64 = which === 'before'
      ? makeStdSvg(`BEFORE ${pt.name}`, 'Kondisi Awal Sebelum AM', '#B45309', '#78350F')
      : makeStdSvg(`AFTER ${pt.name}`, 'Kondisi Sesudah AM (OK)', '#107E3E', '#064E3B');
    if (which === 'before') {
      pt.fotoBefore = b64;
      const img = document.getElementById(`amPtPrevB_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    } else {
      pt.fotoAfter = b64;
      const img = document.getElementById(`amPtPrevA_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    }
    refreshPointCardStatusDom(idx);
  };

  window.amSaveDraftAndClose = async function () {
    if (amExecDraft) {
      const t = state.amTickets.find(x => x.id === amExecDraft.ticketId);
      if (t) {
        t.pointResults = amExecDraft.points;
        t.sparepartUsed = amExecDraft.sparepartUsed;
        t.generalNote = amExecDraft.generalNote;
        await pushAmTicket(t);
        showToast('Draft dokumentasi poin tersimpan.', 'info');
      }
    }
    amExecDraft = null;
    document.getElementById('actionModalContent').className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe';
    closeActionModal();
    renderAll();
  };

  window.amSubmitExecutionV2 = async function (e) {
    e.preventDefault();
    if (!amExecDraft) return;
    const t = state.amTickets.find(x => x.id === amExecDraft.ticketId);
    if (!t) return;

    const pts = amExecDraft.points;
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    const mustNgNote = state.amConfig.ticketParams.mandatoryNoteOnNg !== false;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p.status) {
        document.getElementById(`amPtCard_${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return showToast(`Poin #${i + 1} (${p.name}): Wajib pilih OK atau TIDAK OK!`, 'error');
      }
      if (mustPhoto && (!p.fotoBefore || !p.fotoAfter)) {
        document.getElementById(`amPtCard_${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return showToast(`Poin #${i + 1} (${p.name}): Wajib lengkapi Foto Before DAN Foto After!`, 'error');
      }
      if (p.status === 'NG' && mustNgNote && (!p.actionTaken && !p.note.trim())) {
        document.getElementById(`amPtCard_${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return showToast(`Poin #${i + 1} (${p.name}) berstatus TIDAK OK: Wajib isi Action / Catatan!`, 'error');
      }
    }

    showToast(`Mengupload ${pts.length * 2} foto dokumentasi ke server...`, 'info');
    t.pointResults = pts;
    t.sparepartUsed = amExecDraft.sparepartUsed.trim() || 'Nihil';
    t.generalNote = amExecDraft.generalNote.trim();
    t.fotoBefore = pts[0]?.fotoBefore || '';
    t.fotoAfter = pts[0]?.fotoAfter || '';
    if (!t.startedAt) t.startedAt = new Date().toISOString();
    t.finishedAt = new Date().toISOString();
    t.helpRequested = false;
    t.status = 'WAITING_VERIFY';

    const ngPts = pts.filter(p => p.status === 'NG');
    if (ngPts.length > 0 && state.amConfig.ticketParams.autoCreateAbnOnNg && typeof nextAbnId === 'function') {
      const u = state.currentUser;
      const abnTkt = {
        id: nextAbnId(),
        createdAt: new Date().toISOString(),
        reporterName: u.idUser,
        reporterNik: u.password,
        grup: t.grup,
        jabatan: u.role,
        jenisMesin: t.machineName,
        bagianMesin: `${t.machineName} — ${ngPts.map(x => x.name).join(', ')}`,
        jenisKerusakan: 'Temuan AM (TIDAK OK)',
        deskripsi: `[Auto dari AM ${t.id}] ${ngPts.map(x => `${x.name}: ${x.note || x.actionTaken}`).join(' | ')}`,
        fotoBefore: ngPts[0].fotoBefore || t.fotoBefore,
        kategori: 'Minor (White Tag)',
        pilihanEksekusi: 'Report ke MO',
        status: 'OPEN',
        executorName: '', returnedBy: '', executorGrup: '', isProject: false,
        returnReason: '', repairAction: '', sparepartUsed: '', fotoAfter: '', closedAt: ''
      };
      state.abnTickets.unshift(abnTkt);
      safeSet(KEYS.ABN_TICKETS, state.abnTickets);
      pushToCloud('upsert_abn', abnTkt);
    }

    await pushAmTicket(t);
    pushNotif(`[VERIFIKASI AM] ${t.machineName} (${pts.length} poin lengkap foto B/A) selesai oleh ${t.executorName}.`, { targetGroup: t.grup });
    document.getElementById('actionModalContent').className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe';
    amExecDraft = null;
    closeActionModal();
    renderAll();
    showToast('Seluruh dokumentasi Before/After tersimpan & dikirim ke Verifikasi Staff!');
  };

  window.amOpenDetailPointsModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    ensureTicketPointsReady(t);
    const pts = t.pointResults || [];
    const modalBox = document.getElementById('actionModalContent');
    modalBox.className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto pb-safe';
    modalBox.innerHTML = `
      <div class="px-4 py-3 sap-shell text-white sticky top-0 z-10 flex justify-between items-center text-xs font-bold">
        <span>Detail Dokumentasi AM (${pts.length} Poin) — ${escapeHtml(t.machineName)}</span>
        <button type="button" onclick="document.getElementById('actionModalContent').className='bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe'; closeActionModal();" class="px-2">✕</button>
      </div>
      <div class="p-4 space-y-3 text-xs">
        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-1">
          <div class="font-bold text-brand">${escapeHtml(t.typeLabel)} (${escapeHtml(t.planDate)} • ${escapeHtml(t.shiftCode)})</div>
          <div>Eksekutor Utama: <strong>${escapeHtml(t.executorName || '-')}</strong> ${(t.assistExecutors || []).length ? `• Bantuan: <strong>${escapeHtml(t.assistExecutors.join(', '))}</strong>` : ''}</div>
          <div>Part Diganti: <strong>${escapeHtml(t.sparepartUsed || '-')}</strong> ${t.generalNote ? `• Catatan: ${escapeHtml(t.generalNote)}` : ''}</div>
        </div>
        <div class="space-y-2.5">
          ${pts.map((p, i) => `
            <div class="border rounded-xl p-3 space-y-2 ${p.status === 'NG' ? 'border-[#F5B7B7] bg-[#FFF8F8]' : 'bg-white'}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold">#${i + 1} ${escapeHtml(p.name)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'OK' ? 'bg-[#EAF8F0] text-[#107E3E]' : p.status === 'NG' ? 'bg-[#FDECEC] text-[#BB0000]' : 'bg-slate-100 text-slate-600'}">
                  ${p.status === 'OK' ? '✓ OK' : p.status === 'NG' ? '✕ TIDAK OK' : 'Belum Diisi'}
                </span>
              </div>
              <div class="text-[11px] text-[#6A6D70]">Std: ${escapeHtml(p.stdCond)}</div>
              ${(p.actionTaken || p.note) ? `<div class="text-[11px] bg-[#F3F5F7] px-2.5 py-1.5 rounded"><strong>Action:</strong> ${escapeHtml(p.actionTaken || '-')} ${p.note ? `• <em>${escapeHtml(p.note)}</em>` : ''}</div>` : ''}
              <div class="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <div class="text-[10px] font-bold text-[#6A6D70] mb-0.5">STANDAR</div>
                  ${p.stdPhoto ? `<img src="${escapeAttr(p.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(p.stdPhoto)}','Standar ${escapeAttr(p.name)}')" class="w-full h-20 object-cover rounded border cursor-zoom-in" />` : '<div class="h-20 bg-slate-100 rounded flex items-center justify-center text-[10px]">-</div>'}
                </div>
                <div>
                  <div class="text-[10px] font-bold text-[#E9730C] mb-0.5">BEFORE</div>
                  ${p.fotoBefore ? `<img src="${escapeAttr(p.fotoBefore)}" onclick="viewPhotoLightbox('${escapeAttr(p.fotoBefore)}','Before ${escapeAttr(p.name)}')" class="w-full h-20 object-cover rounded border cursor-zoom-in" />` : '<div class="h-20 bg-slate-100 rounded flex items-center justify-center text-[10px]">Kosong</div>'}
                </div>
                <div>
                  <div class="text-[10px] font-bold text-[#107E3E] mb-0.5">AFTER</div>
                  ${p.fotoAfter ? `<img src="${escapeAttr(p.fotoAfter)}" onclick="viewPhotoLightbox('${escapeAttr(p.fotoAfter)}','After ${escapeAttr(p.name)}')" class="w-full h-20 object-cover rounded border border-[#107E3E] cursor-zoom-in" />` : '<div class="h-20 bg-slate-100 rounded flex items-center justify-center text-[10px]">Kosong</div>'}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amVerifyTicket = async function (id, approve) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    if (approve) {
      t.status = 'CLOSED';
      t.verifiedAt = new Date().toISOString();
      t.verifiedBy = state.currentUser.idUser;
      await pushAmTicket(t);
      pushNotif(`[AM CLOSED] ${t.machineName} diverifikasi OK oleh ${t.verifiedBy}.`, { targetUser: t.executorName, targetGroup: t.grup });
      showToast(`Tiket AM ${t.machineName} CLOSED!`);
    } else {
      const reason = prompt('Catatan revisi untuk eksekutor:');
      if (!reason) return;
      t.status = 'IN_PROGRESS';
      t.helpNote = `Revisi Staff (${state.currentUser.idUser}): ${reason}`;
      await pushAmTicket(t);
      pushNotif(`[REVISI AM] ${t.machineName} dikembalikan ke ${t.executorName}: ${reason}`, { targetUser: t.executorName });
      showToast('Tiket dikembalikan untuk dilengkapi.', 'info');
    }
    renderAll();
  };

  // =========================================================================
  // 7. MENU KHUSUS ADMIN: SETTING NOZZLE, MASTER STANDAR, ACTION & SYNC GSHEET
  // =========================================================================
  window.amOpenMachineConfigModal = function (idx = -1) {
    const m = idx >= 0
      ? state.amConfig.machines[idx]
      : { code: '', alias: [], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true };
    const enSet = new Set(m.enabledNozzles || makeNozArr(m.activeNozzles || 0));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Setting Nozzle & Siklus Mesin — ' + escapeHtml(m.code) : 'Tambah Mesin AM Baru'}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveMachineConfig(event, ${idx})" class="p-4 space-y-3.5 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div><label class="font-semibold block mb-1">Nama / Kode Mesin *</label><input id="amCfgCode" required value="${escapeAttr(m.code)}" placeholder="AR60PM2 18" class="sap-input px-3 py-2" /></div>
          <div><label class="font-semibold block mb-1">Alias di File Planning (koma)</label><input id="amCfgAlias" value="${escapeAttr((m.alias || []).join(', '))}" placeholder="APK 18, LIRTM007" class="sap-input px-3 py-2" /></div>
        </div>

        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2">
          <div class="font-bold text-[#354A5F] uppercase text-[11px]">Siklus Jadwal Otomatis</div>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgShiftly" type="checkbox" ${m.oringShiftly ? 'checked' : ''} class="w-4 h-4 accent-[#E9730C]" /> <span><strong>O-Ring Nozzle Shiftly</strong> (Saat mesin aktif di Shift 1/2/3)</span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgWeekly" type="checkbox" ${m.oringWeeklyMo ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" /> <span><strong>Rolling Mingguan MO (1 Minggu 1x)</strong></span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgTeflon" type="checkbox" ${m.teflon2Weekly ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> <span><strong>Ganti Teflon Rutin 2 Minggu Sekali</strong></span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgBasic" type="checkbox" ${m.basicInspection ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" /> <span>Ikut <strong>Pengecekan Mesin (Basic Condition)</strong></span></label>
        </div>

        <div class="bg-[#EBF4FD]/60 border border-[#B3D7FF] rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-bold text-brand uppercase text-[11px]">Pilih Nomor Nozzle yang Aktif (Wajib Foto Before/After)</span>
            <span id="amNozCountLabel" class="px-2 py-0.5 rounded bg-[#0A6ED1] text-white font-bold text-[10px]">${enSet.size} Nozzle Aktif</span>
          </div>
          <div class="grid grid-cols-5 gap-1.5">
            ${Array.from({ length: 20 }, (_, i) => i + 1).map(n => `
              <label class="flex items-center gap-1 bg-white border rounded px-2 py-1 cursor-pointer text-[11px] font-semibold">
                <input type="checkbox" class="am-cfg-noz-cb w-3.5 h-3.5 accent-[#0A6ED1]" value="${n}" ${enSet.has(n) ? 'checked' : ''}
                  onchange="document.getElementById('amNozCountLabel').textContent = document.querySelectorAll('.am-cfg-noz-cb:checked').length + ' Nozzle Aktif'" />
                <span>#${n}</span>
              </label>
            `).join('')}
          </div>
          <div class="text-[10px] text-[#556B82]">Contoh: Jika dicentang 8 nozzle, maka tiket MO wajib mengupload 8 pasang foto Before &amp; After sesuai nomor nozzle yang aktif.</div>
        </div>

        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Mesin</button>
          ${idx >= 0 ? `<button type="button" onclick="amDeleteMachineConfig(${idx})" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSaveMachineConfig = async function (e, idx) {
    e.preventDefault();
    const enabledNozzles = [...document.querySelectorAll('.am-cfg-noz-cb:checked')].map(el => Number(el.value)).sort((a, b) => a - b);
    const code = document.getElementById('amCfgCode').value.trim();
    const alias = document.getElementById('amCfgAlias').value.split(',').map(x => x.trim()).filter(Boolean);
    const rec = {
      code,
      alias: alias.length ? alias : [code],
      oringShiftly: document.getElementById('amCfgShiftly').checked,
      oringWeeklyMo: document.getElementById('amCfgWeekly').checked,
      teflon2Weekly: document.getElementById('amCfgTeflon').checked,
      basicInspection: document.getElementById('amCfgBasic').checked,
      enabledNozzles,
      activeNozzles: enabledNozzles.length
    };
    if (idx >= 0) state.amConfig.machines[idx] = rec;
    else state.amConfig.machines.push(rec);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast(`Konfigurasi ${code} (${enabledNozzles.length} nozzle aktif) disimpan!`);
  };

  window.amDeleteMachineConfig = async function (idx) {
    const m = state.amConfig.machines[idx];
    if (!m || !confirm(`Hapus mesin ${m.code}?`)) return;
    state.amConfig.machines.splice(idx, 1);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
  };

  let _tempStdPhoto = '';
  window.amOpenActivityModal = function (actId = '') {
    const existing = state.amConfig.activityTypes.find(a => a.id === actId);
    const a = existing || { id: '', label: '', mode: 'POINTS', defaultTargetRole: 'OP_MO', requirePartInput: false, stdCondition: '', stdPhoto: '' };
    _tempStdPhoto = a.stdPhoto || '';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${existing ? 'Edit Jenis Kegiatan AM' : 'Tambah Jenis Kegiatan AM Baru'}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveActivityType(event, '${escapeAttr(actId)}')" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Kode Unik *</label><input id="amActId" required ${existing ? 'readonly' : ''} value="${escapeAttr(a.id)}" placeholder="CEK_LUBRIKASI" class="sap-input px-2.5 py-2 uppercase font-mono" /></div>
          <div><label class="font-semibold block mb-1">Target Role *</label><select id="amActRole" class="sap-input px-2.5 py-2"><option value="MO" ${a.defaultTargetRole === 'MO' ? 'selected' : ''}>MO</option><option value="OP" ${a.defaultTargetRole === 'OP' ? 'selected' : ''}>Operator (OP)</option><option value="OP_MO" ${a.defaultTargetRole === 'OP_MO' ? 'selected' : ''}>OP atau MO</option></select></div>
        </div>
        <div><label class="font-semibold block mb-1">Nama Kegiatan AM *</label><input id="amActLabel" required value="${escapeAttr(a.label)}" placeholder="Contoh: Pengecekan Pelumasan Mingguan" class="sap-input px-3 py-2" /></div>
        <div>
          <label class="font-semibold block mb-1">Mode Daftar Dokumentasi Wajib *</label>
          <select id="amActMode" class="sap-input px-2.5 py-2 font-semibold">
            <option value="POINTS" ${a.mode === 'POINTS' ? 'selected' : ''}>Berdasarkan Daftar Bagian / Poin Standar (Bisa tambah/edit poin di bawah)</option>
            <option value="NOZZLE" ${a.mode === 'NOZZLE' ? 'selected' : ''}>Otomatis Mengikuti Nomor Nozzle Aktif Mesin (Misal 8 Nozzle = 8 Foto B/A)</option>
          </select>
        </div>
        <div><label class="font-semibold block mb-1">Kondisi Standar Umum *</label><textarea id="amActStdCond" required rows="2" class="sap-input p-2.5" placeholder="Jelaskan standar kondisi OK...">${escapeHtml(a.stdCondition || '')}</textarea></div>
        <div class="space-y-1.5">
          <label class="font-semibold block">Foto Standar Acuan (Upload Foto Asli atau URL)</label>
          <input type="file" accept="image/*" onchange="amOnUploadStdImg(event)" class="text-[11px]" />
          <input id="amActStdUrl" type="url" value="${(a.stdPhoto || '').startsWith('data:') ? '' : escapeAttr(a.stdPhoto || '')}" placeholder="Atau tempel URL gambar https://..." class="sap-input px-2.5 py-1.5" />
          <img id="amStdImgPrev" src="${escapeAttr(_tempStdPhoto)}" class="${_tempStdPhoto ? '' : 'hidden'} h-24 w-full object-cover rounded border" />
        </div>
        <label class="flex items-center gap-2 font-semibold cursor-pointer"><input id="amActReqPart" type="checkbox" ${a.requirePartInput ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> Wajib isi pemakaian Sparepart saat selesai</label>
        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Jenis Kegiatan</button>
          ${existing && state.amConfig.activityTypes.length > 1 ? `<button type="button" onclick="amDeleteActivityType('${escapeAttr(actId)}')" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amDeleteActivityType = async function (actId) {
    if (!confirm(`Hapus jenis kegiatan [${actId}]?`)) return;
    state.amConfig.activityTypes = state.amConfig.activityTypes.filter(a => a.id !== actId);
    amUi.selectedActId = state.amConfig.activityTypes[0]?.id || '';
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast('Jenis kegiatan dihapus.', 'info');
  };

  window.amOnUploadStdImg = async function (e) {
    const f = e.target.files[0];
    if (!f) return;
    _tempStdPhoto = await compressImage(f, 480);
    const prev = document.getElementById('amStdImgPrev');
    if (prev) { prev.src = _tempStdPhoto; prev.classList.remove('hidden'); }
  };

  window.amSaveActivityType = async function (e, origId) {
    e.preventDefault();
    const id = (origId || document.getElementById('amActId').value).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const lbl = document.getElementById('amActLabel').value.trim();
    const urlVal = document.getElementById('amActStdUrl').value.trim();
    const photo = urlVal || _tempStdPhoto || makeStdSvg(lbl || id, 'Standar AM');
    const idx = state.amConfig.activityTypes.findIndex(x => x.id === id);
    const prevPts = idx >= 0 ? (state.amConfig.activityTypes[idx].points || []) : [];

    const rec = {
      id,
      label: lbl,
      mode: document.getElementById('amActMode').value,
      defaultTargetRole: document.getElementById('amActRole').value,
      requireBeforeAfter: true,
      requirePartInput: document.getElementById('amActReqPart').checked,
      stdCondition: document.getElementById('amActStdCond').value.trim(),
      stdPhoto: photo,
      points: prevPts
    };
    if (idx >= 0) state.amConfig.activityTypes[idx] = rec;
    else state.amConfig.activityTypes.push(rec);

    amUi.selectedActId = id;
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast(`Kegiatan "${lbl}" berhasil disimpan!`);
  };

  window.amOpenPointStdModal = function (actId, ptIdx = -1) {
    const act = state.amConfig.activityTypes.find(a => a.id === actId);
    if (!act) return;
    const pt = ptIdx >= 0 ? act.points[ptIdx] : { name: '', stdCond: '', stdPhoto: '', machineFilter: '' };
    _tempStdPhoto = pt.stdPhoto || '';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${ptIdx >= 0 ? 'Edit Poin Standar' : 'Tambah Poin Bagian Wajib Cek'} — ${escapeHtml(act.label)}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSavePointStd(event, '${escapeAttr(actId)}', ${ptIdx})" class="p-4 space-y-3 text-xs">
        <div>
          <label class="font-semibold block mb-1">Nama Bagian / Poin Pemeriksaan *</label>
          <input id="amPtName" required value="${escapeAttr(pt.name)}" placeholder="Contoh: 1. Unit Clamp & Valve Tangki" class="sap-input px-3 py-2" />
        </div>
        <div>
          <label class="font-semibold block mb-1">Kondisi Standar (Kriteria OK) *</label>
          <textarea id="amPtStd" required rows="2" placeholder="Contoh: Clamp terpasang kencang, kering, tidak ada tetesan produk..." class="sap-input p-2.5">${escapeHtml(pt.stdCond || '')}</textarea>
        </div>
        <div>
          <label class="font-semibold block mb-1">Khusus Mesin Tertentu (Kosongkan jika berlaku untuk Semua Mesin)</label>
          <input id="amPtMachFilter" value="${escapeAttr(pt.machineFilter || '')}" placeholder="Kosongkan = Semua Mesin, atau ketik misal: XIANFEI" class="sap-input px-3 py-2" />
        </div>
        <div class="space-y-1.5">
          <label class="font-semibold block">Foto Standar Poin Ini (Ditampilkan ke Teknisi saat Mengecek)</label>
          <input type="file" accept="image/*" onchange="amOnUploadStdImg(event)" class="text-[11px]" />
          <input id="amPtPhotoUrl" type="url" value="${(pt.stdPhoto || '').startsWith('data:') ? '' : escapeAttr(pt.stdPhoto || '')}" placeholder="Atau tempel URL foto standar https://..." class="sap-input px-2.5 py-1.5" />
          <img id="amStdImgPrev" src="${escapeAttr(_tempStdPhoto)}" class="${_tempStdPhoto ? '' : 'hidden'} h-28 w-full object-cover rounded border" />
        </div>
        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Poin Standar</button>
          ${ptIdx >= 0 ? `<button type="button" onclick="amDeletePointStd('${escapeAttr(actId)}', ${ptIdx})" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSavePointStd = async function (e, actId, ptIdx) {
    e.preventDefault();
    const act = state.amConfig.activityTypes.find(a => a.id === actId);
    if (!act) return;
    if (!Array.isArray(act.points)) act.points = [];
    const name = document.getElementById('amPtName').value.trim();
    const urlVal = document.getElementById('amPtPhotoUrl').value.trim();
    const rec = {
      name,
      stdCond: document.getElementById('amPtStd').value.trim(),
      machineFilter: document.getElementById('amPtMachFilter').value.trim(),
      stdPhoto: urlVal || _tempStdPhoto || makeStdSvg(name, 'Kondisi Standar OK', '#107E3E', '#14532D')
    };
    if (ptIdx >= 0) act.points[ptIdx] = rec;
    else act.points.push(rec);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast('Poin pemeriksaan standar disimpan!');
  };

  window.amDeletePointStd = async function (actId, ptIdx) {
    const act = state.amConfig.activityTypes.find(a => a.id === actId);
    if (!act || !confirm('Hapus poin pemeriksaan ini?')) return;
    act.points.splice(ptIdx, 1);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
  };

  window.amSaveGeneralParams = async function (e) {
    e.preventDefault();
    state.amConfig.okLabel = document.getElementById('amCfgOkLbl').value.trim() || 'OK';
    state.amConfig.ngLabel = document.getElementById('amCfgNgLbl').value.trim() || 'TIDAK OK';
    state.amConfig.actionOptions = document.getElementById('amCfgActionsTxt').value
      .split(/\r?\n/)
      .map(x => x.trim())
      .filter(Boolean);
    state.amConfig.ticketParams = {
      mandatoryPhotoPerPoint: document.getElementById('amCfgMustPhoto').checked,
      mandatoryNoteOnNg: document.getElementById('amCfgMustNgNote').checked,
      autoCreateAbnOnNg: document.getElementById('amCfgAutoAbn').checked
    };
    await saveAmConfig();
    showToast('Parameter Action & Aturan Tiket AM disimpan ke semua perangkat!');
  };

  function parseCsvLineAm(line) {
    const out = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        out.push(cur.trim()); cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  window.amDownloadStdTemplateCsv = function (which) {
    let csv = '', fname = '';
    if (which === 'std') {
      const rows = ['KODE_KEGIATAN,NAMA_KEGIATAN,MODE,TARGET_ROLE,NAMA_POIN_BAGIAN,KONDISI_STANDAR,URL_FOTO_STANDAR,FILTER_MESIN'];
      state.amConfig.activityTypes.forEach(a => {
        if (a.mode === 'NOZZLE' || !(a.points || []).length) {
          const url = (a.stdPhoto || '').startsWith('data:') ? '' : (a.stdPhoto || '');
          rows.push(`"${a.id}","${a.label}","${a.mode}","${a.defaultTargetRole}","AUTO_NOZZLE","${(a.stdCondition || '').replace(/"/g, '""')}","${url}",""`);
        } else {
          a.points.forEach(p => {
            const url = (p.stdPhoto || '').startsWith('data:') ? '' : (p.stdPhoto || '');
            rows.push(`"${a.id}","${a.label}","POINTS","${a.defaultTargetRole}","${p.name.replace(/"/g, '""')}","${(p.stdCond || '').replace(/"/g, '""')}","${url}","${p.machineFilter || ''}"`);
          });
        }
      });
      csv = rows.join('\n');
      fname = 'GSHEET_MASTER_STANDAR_AM.csv';
    } else {
      const rows = ['KODE_MESIN,ALIAS_PLANNING,NOZZLE_AKTIF_LIST,ORING_SHIFTLY,ROLLING_MINGGUAN,TEFLON_2MINGGUAN,BASIC_CONDITION'];
      state.amConfig.machines.forEach(m => {
        rows.push(`"${m.code}","${(m.alias || []).join(';')}","${(m.enabledNozzles || []).join(';')}","${m.oringShiftly ? 'YA' : 'TIDAK'}","${m.oringWeeklyMo ? 'YA' : 'TIDAK'}","${m.teflon2Weekly ? 'YA' : 'TIDAK'}","${m.basicInspection ? 'YA' : 'TIDAK'}"`);
      });
      csv = rows.join('\n');
      fname = 'GSHEET_MASTER_MESIN_NOZZLE_AM.csv';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = fname;
    a.click();
  };

  window.amSyncFromGSheet = async function (which) {
    const url = document.getElementById(which === 'std' ? 'amGsStdUrl' : 'amGsMachUrl')?.value.trim();
    if (!url) return showToast('Tempel URL Publish CSV Google Sheet terlebih dahulu!', 'error');
    showToast('Menarik data parameter AM dari Google Sheet...', 'info');
    try {
      const txt = await (await fetch(url)).text();
      const lines = txt.split(/\r?\n/).filter(l => l.trim());
      if (which === 'std') {
        const mapAct = new Map();
        lines.forEach((l, idx) => {
          if (idx === 0 && /KODE_KEGIATAN/i.test(l)) return;
          const c = parseCsvLineAm(l);
          if (c.length < 6 || !c[0]) return;
          const id = c[0].toUpperCase();
          if (!mapAct.has(id)) {
            mapAct.set(id, {
              id,
              label: c[1] || id,
              mode: (c[2] || 'POINTS').toUpperCase() === 'NOZZLE' ? 'NOZZLE' : 'POINTS',
              defaultTargetRole: (c[3] || 'OP_MO').toUpperCase(),
              requireBeforeAfter: true,
              requirePartInput: /ORING|TEFLON|PART/i.test(id),
              stdCondition: c[5] || 'Sesuai standar.',
              stdPhoto: c[6] || makeStdSvg(c[1] || id, 'Standar AM'),
              points: []
            });
          }
          const entry = mapAct.get(id);
          if (entry.mode === 'POINTS' && c[4] && c[4] !== 'AUTO_NOZZLE') {
            entry.points.push({
              name: c[4],
              stdCond: c[5] || entry.stdCondition,
              stdPhoto: c[6] || makeStdSvg(c[4], 'Kondisi Standar OK'),
              machineFilter: c[7] || ''
            });
          }
        });
        if (!mapAct.size) throw new Error('Format CSV Standar AM tidak sesuai / kosong.');
        state.amConfig.activityTypes = [...mapAct.values()];
        state.amConfig.gsheetStdCsvUrl = url;
      } else {
        const machs = [];
        lines.forEach((l, idx) => {
          if (idx === 0 && /KODE_MESIN/i.test(l)) return;
          const c = parseCsvLineAm(l);
          if (c.length < 3 || !c[0]) return;
          const nozArr = String(c[2] || '').includes(';')
            ? c[2].split(';').map(Number).filter(Boolean)
            : makeNozArr(Number(c[2]) || 0);
          machs.push({
            code: c[0],
            alias: (c[1] || c[0]).split(';').map(x => x.trim()).filter(Boolean),
            enabledNozzles: nozArr,
            activeNozzles: nozArr.length,
            oringShiftly: /^YA|TRUE|1$/i.test(c[3] || ''),
            oringWeeklyMo: /^YA|TRUE|1$/i.test(c[4] || ''),
            teflon2Weekly: /^YA|TRUE|1$/i.test(c[5] || ''),
            basicInspection: !/^TIDAK|FALSE|0$/i.test(c[6] || 'YA')
          });
        });
        if (!machs.length) throw new Error('Format CSV Mesin AM kosong / salah.');
        state.amConfig.machines = machs;
        state.amConfig.gsheetMachCsvUrl = url;
      }
      await saveAmConfig();
      renderCurrentView();
      showToast('Sinkronisasi Google Sheet AM berhasil & tersimpan!');
    } catch (err) {
      showToast('Gagal sync GSheet: ' + (err.message || err), 'error');
    }
  };

  // =========================================================================
  // 8. RENDER UI SELURUH MENU AM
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
      (role !== 'OPERATOR' ? (role === 'ADMIN' || t.grup === myGrup) : isUserExecutorOfTicket(u, t))
    ).length;

    const moCnt = state.amTickets.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      (t.executorRole === 'MO' || (t.assistExecutors || []).includes(myName)) &&
      (role !== 'MO' ? (role === 'ADMIN' || t.grup === myGrup) : isUserExecutorOfTicket(u, t))
    ).length;

    let personalTotal = 0;
    if (role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER') personalTotal = staffCnt;
    else if (role === 'MO') personalTotal = moCnt;
    else personalTotal = opCnt;

    return { total: personalTotal, staff: staffCnt, op: opCnt, mo: moCnt };
  }

  function renderAmTicketCard(t, actionButtonsHtml) {
    ensureTicketPointsReady(t);
    const pts = t.pointResults || [];
    const doneCnt = countCompletedPoints(pts);
    const okCnt = pts.filter(p => p.status === 'OK').length;
    const ngCnt = pts.filter(p => p.status === 'NG').length;

    return `
      <div class="sap-card rounded-xl overflow-hidden flex flex-col ${t.helpRequested ? 'border-2 border-[#BB0000]' : ''}">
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
            <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold text-[10px] shrink-0">
              ${doneCnt}/${pts.length} Poin Foto
            </span>
          </div>
          <p class="text-[#556B82] leading-snug">${escapeHtml(t.detail)}</p>

          ${t.executorName ? `
            <div class="text-[11px] bg-[#F3F5F7] px-2.5 py-1.5 rounded-lg space-y-0.5">
              <div>Eksekutor Utama: <strong class="text-brand">${escapeHtml(t.executorName)}</strong> (${escapeHtml(t.executorRole)})</div>
              ${(t.assistExecutors || []).length ? `<div class="text-[#5D36FF] font-bold">+ MO Bantuan: ${escapeHtml(t.assistExecutors.join(', '))}</div>` : ''}
            </div>
          ` : t.suggestedMo ? `
            <div class="text-[11px] bg-[#F2EEFF] text-[#5D36FF] px-2.5 py-1.5 rounded-lg font-semibold">
              🔄 Jadwal Rolling MO: <strong>${escapeHtml(t.suggestedMo)}</strong>
            </div>
          ` : ''}

          ${t.helpRequested ? `
            <div class="text-[11px] bg-[#FDECEC] border border-[#F5B7B7] text-[#BB0000] px-2.5 py-2 rounded-lg font-bold">
              🆘 Minta Tambah MO Bantuan: ${escapeHtml(t.helpNote)}
            </div>
          ` : t.helpNote ? `
            <div class="text-[11px] bg-[#FEF3E8] text-[#E9730C] px-2.5 py-1.5 rounded-lg font-semibold">
              📝 ${escapeHtml(t.helpNote)}
            </div>
          ` : ''}

          ${doneCnt > 0 ? `
            <div class="bg-[#EAF8F0] border border-[#BAE8CD] rounded-lg p-2.5 space-y-1.5 text-[11px]">
              <div class="flex items-center justify-between">
                <span>Hasil Cek: <strong class="text-[#107E3E]">${okCnt} OK</strong> ${ngCnt ? `• <strong class="text-[#BB0000]">${ngCnt} TIDAK OK</strong>` : ''}</span>
                <button type="button" onclick="amOpenDetailPointsModal('${t.id}')" class="text-brand font-bold underline">Lihat ${pts.length * 2} Foto</button>
              </div>
              ${t.sparepartUsed ? `<div><strong>Part:</strong> ${escapeHtml(t.sparepartUsed)}</div>` : ''}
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
    const isAdmOrStaff = role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER';
    const cards = [
      { id: 'am_admin', label: 'Input Schedule & Nozzle', desc: 'Upload Planning Excel/PDF & Nomor Nozzle Aktif', icon: 'calendar', tint: 'bg-[#EBF4FD] text-[#0A6ED1]', badge: 0, show: isAdmOrStaff },
      { id: 'am_standards', label: 'Master Standar & Parameter', desc: 'Setting Poin Cek, Foto Std, Action & GSheet', icon: 'gear', tint: 'bg-[#F2EEFF] text-[#5D36FF]', badge: 0, show: isAdmOrStaff },
      { id: 'am_staff', label: 'Wadah Tiket Staff', desc: 'Assign OP/MO, +Tambah MO Bantuan & Verif', icon: 'users', tint: 'bg-[#FEF3E8] text-[#E9730C]', badge: cnt.staff, show: true },
      { id: 'am_op', label: 'Wadah AM Operator', desc: 'Pengecekan Mesin & Persiapan Shift', icon: 'check', tint: 'bg-[#EAF8F0] text-[#107E3E]', badge: cnt.op, show: role !== 'MO' },
      { id: 'am_mo', label: 'Wadah AM Maintenance (MO)', desc: 'Dokumentasi Before/After Nozzle & Teflon', icon: 'wrench', tint: 'bg-[#E8F7FA] text-[#007799]', badge: cnt.mo, show: role !== 'OPERATOR' },
      { id: 'am_history', label: 'History & Laporan AM', desc: 'Arsip Lengkap Foto Poin & Export CSV', icon: 'history', tint: 'bg-[#ECEFF3] text-[#354A5F]', badge: 0, show: true }
    ];

    const shift = getActiveShiftInfo();
    const wk = getWeekIndex(amUi.planDate);

    return `
      <div class="space-y-4">
        <div class="sap-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs text-[#556B82]">
            Shift Aktif: <strong class="text-brand">${escapeHtml(shift.label)} (Grup ${escapeHtml(shift.activeGroup)})</strong> •
            Minggu Ke-${wk + 1}: <strong class="text-[#5D36FF]">${wk % 2 === 1 ? 'Siklus Teflon 2-Mingguan + Rolling MO' : 'Siklus Rolling MO Mingguan'}</strong>
          </div>
          ${isAdmOrStaff ? `<button type="button" onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tiket AM Manual</button>` : ''}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          ${cards.filter(c => c.show).map(c => `
            <button type="button" onclick="navigateTo('${c.id}')" class="relative sap-card rounded-xl p-3.5 text-left flex flex-col gap-2.5 active:scale-95 transition hover:border-[#0A6ED1]">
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

  function viewAmStandardsAdmin() {
    const curAct = state.amConfig.activityTypes.find(a => a.id === amUi.selectedActId) || state.amConfig.activityTypes[0];
    const tp = state.amConfig.ticketParams || {};

    return `
      <div class="sap-card rounded-xl overflow-hidden">
        <div class="flex border-b bg-[#F5F6F7] p-1 gap-1 overflow-x-auto">
          <button type="button" onclick="amSelectStdTab('activities')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'activities' ? 'bg-white text-brand shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">1. Standar Kegiatan, Poin &amp; Foto Std</button>
          <button type="button" onclick="amSelectStdTab('params')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'params' ? 'bg-white text-[#5D36FF] shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">2. Setting Action, Label OK/NG &amp; Aturan Tiket</button>
          <button type="button" onclick="amSelectStdTab('gsheet')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'gsheet' ? 'bg-white text-[#107E3E] shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">3. Sync Google Sheet AM</button>
        </div>

        ${amUi.stdTab === 'activities' ? `
          <div class="p-4 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1.5">
                ${state.amConfig.activityTypes.map(a => `
                  <button type="button" onclick="amSelectActivity('${escapeAttr(a.id)}')"
                    class="px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition ${curAct.id === a.id ? 'bg-[#354A5F] text-white border-[#354A5F] shadow-sm' : 'bg-white text-[#354A5F] hover:border-[#0A6ED1]'}">
                    ${escapeHtml(a.label)} (${a.mode === 'NOZZLE' ? 'Auto-Nozzle' : (a.points?.length || 0) + ' Poin'})
                  </button>
                `).join('')}
              </div>
              <button type="button" onclick="amOpenActivityModal('')" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Jenis Kegiatan Baru</button>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-3.5 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
              <div class="flex gap-3 items-center min-w-0">
                ${curAct.stdPhoto ? `<img src="${escapeAttr(curAct.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(curAct.stdPhoto)}','${escapeAttr(curAct.label)}')" class="w-24 h-16 object-cover rounded-lg border shrink-0 cursor-zoom-in bg-white" />` : ''}
                <div class="min-w-0 space-y-0.5 text-xs">
                  <div class="font-extrabold text-sm text-[#22262A]">${escapeHtml(curAct.label)} <span class="text-[11px] font-mono text-brand">[${escapeHtml(curAct.id)}]</span></div>
                  <div class="text-[11px] text-[#556B82]"><strong>Kondisi Standar:</strong> ${escapeHtml(curAct.stdCondition)}</div>
                  <div class="text-[11px] text-[#6A6D70]">Mode Dokumentasi: <strong>${curAct.mode === 'NOZZLE' ? 'Mengikuti Nomor Nozzle Aktif Tiap Mesin (Misal 8 Nozzle = Wajib 8 Pasang Foto Before/After)' : `Daftar Poin Bagian (${(curAct.points || []).length} Bagian = Wajib ${(curAct.points || []).length} Pasang Foto Before/After)`}</strong></div>
                </div>
              </div>
              <div class="flex flex-wrap gap-2 shrink-0">
                <button type="button" onclick="amOpenActivityModal('${escapeAttr(curAct.id)}')" class="px-3 py-1.5 rounded-lg border border-[#0A6ED1] text-brand bg-white text-xs font-bold">Edit Kegiatan &amp; Foto Std</button>
                ${curAct.mode === 'POINTS' ? `<button type="button" onclick="amOpenPointStdModal('${escapeAttr(curAct.id)}', -1)" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold">+ Tambah Poin Bagian</button>` : ''}
              </div>
            </div>

            ${curAct.mode === 'NOZZLE' ? `
              <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-4 text-xs text-[#22262A] space-y-2">
                <div class="font-bold text-brand">ℹ Mode Auto-Nozzle Aktif untuk "${escapeHtml(curAct.label)}"</div>
                <p>Pada mode ini, sistem otomatis membuat daftar poin wajib Foto Before &amp; After sesuai nomor <strong>Nozzle Aktif</strong> tiap mesin (contoh: mesin 8 Nozzle = otomatis 8 kartu foto Before/After; mesin 12 Nozzle = 12 kartu foto Before/After) menggunakan Kondisi Standar &amp; Foto Standar di atas.</p>
                <div class="pt-1 flex flex-wrap gap-2">
                  <button type="button" onclick="amOpenActivityModal('${escapeAttr(curAct.id)}')" class="px-3 py-1.5 rounded-lg btn-brand font-bold">Ubah Foto Standar / Ubah ke Mode Poin Bagian Manual</button>
                  <button type="button" onclick="navigateTo('am_admin')" class="px-3 py-1.5 rounded-lg bg-white border border-[#0A6ED1] text-brand font-bold">Atur Nomor Nozzle per Mesin</button>
                </div>
              </div>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${(curAct.points || []).map((pt, idx) => `
                  <div class="border rounded-xl p-3 bg-white flex gap-3 items-start justify-between">
                    <div class="flex gap-3 items-start min-w-0">
                      <img src="${escapeAttr(pt.stdPhoto || curAct.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(pt.stdPhoto || curAct.stdPhoto)}','${escapeAttr(pt.name)}')" class="w-20 h-16 object-cover rounded-lg border shrink-0 cursor-zoom-in bg-slate-50" />
                      <div class="min-w-0 space-y-0.5 text-xs">
                        <div class="font-bold text-[#22262A]">${escapeHtml(pt.name)}</div>
                        <div class="text-[11px] text-[#556B82] leading-snug">${escapeHtml(pt.stdCond)}</div>
                        ${pt.machineFilter ? `<span class="inline-block px-2 py-0.5 rounded bg-[#FEF3E8] text-[#E9730C] font-bold text-[10px]">Khusus: ${escapeHtml(pt.machineFilter)}</span>` : `<span class="inline-block text-[10px] text-[#107E3E] font-semibold">Berlaku Semua Mesin</span>`}
                      </div>
                    </div>
                    <button type="button" onclick="amOpenPointStdModal('${escapeAttr(curAct.id)}', ${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand text-[11px] font-bold shrink-0">Edit</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        ` : amUi.stdTab === 'params' ? `
          <form onsubmit="amSaveGeneralParams(event)" class="p-4 space-y-4 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] border rounded-xl p-3.5">
              <div>
                <label class="font-bold block mb-1">Teks Tombol Kondisi Sesuai Standar (OK)</label>
                <input id="amCfgOkLbl" required value="${escapeAttr(state.amConfig.okLabel)}" class="sap-input px-3 py-2 font-semibold text-[#107E3E]" />
              </div>
              <div>
                <label class="font-bold block mb-1">Teks Tombol Kondisi Tidak Standar (TIDAK OK)</label>
                <input id="amCfgNgLbl" required value="${escapeAttr(state.amConfig.ngLabel)}" class="sap-input px-3 py-2 font-semibold text-[#BB0000]" />
              </div>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-2">
              <label class="font-bold block text-[#354A5F] uppercase">Daftar Pilihan Action / Tindakan Standar (1 Baris = 1 Pilihan Dropdown)</label>
              <textarea id="amCfgActionsTxt" rows="6" class="sap-input p-2.5 font-mono text-xs">${escapeHtml((state.amConfig.actionOptions || []).join('\n'))}</textarea>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-2.5">
              <div class="font-bold text-[#354A5F] uppercase">Aturan Validasi Tiket &amp; Dokumentasi</div>
              <label class="flex items-center gap-2 cursor-pointer font-semibold"><input id="amCfgMustPhoto" type="checkbox" ${tp.mandatoryPhotoPerPoint !== false ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" /> <span>Wajib Foto Before &amp; Foto After di SETIAP Poin / Nozzle (Tidak bisa Lapor Selesai jika kurang 1 foto pun)</span></label>
              <label class="flex items-center gap-2 cursor-pointer font-semibold"><input id="amCfgMustNgNote" type="checkbox" ${tp.mandatoryNoteOnNg !== false ? 'checked' : ''} class="w-4 h-4 accent-[#E9730C]" /> <span>Wajib pilih Action &amp; isi Catatan jika teknisi memilih tombol TIDAK OK</span></label>
              <label class="flex items-center gap-2 cursor-pointer font-semibold"><input id="amCfgAutoAbn" type="checkbox" ${tp.autoCreateAbnOnNg ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> <span>Otomatis terbitkan tiket Abnormality baru jika ada poin AM yang berstatus TIDAK OK</span></label>
            </div>

            <button type="submit" class="px-5 py-2.5 btn-brand rounded-lg font-bold">Simpan Semua Parameter &amp; Sinkronkan</button>
          </form>
        ` : `
          <div class="p-4 space-y-4 text-xs">
            <div class="bg-[#EAF8F0] border border-[#BAE8CD] rounded-xl p-3.5 text-[#22262A]">
              <strong>Fleksibel 2 Cara:</strong> Admin bisa mengedit parameter langsung di tab aplikasi ini, ATAU mengelolanya lewat <strong>Google Sheet</strong> (File → Share → Publish to web → CSV) lalu tempel link-nya di bawah.
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-2.5">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div class="font-bold text-[#107E3E] uppercase">A. Google Sheet Master Kegiatan, Poin Cek &amp; URL Foto Standar</div>
                  <div class="text-[11px] text-[#6A6D70]">Kolom: <code>KODE_KEGIATAN, NAMA_KEGIATAN, MODE, TARGET_ROLE, NAMA_POIN_BAGIAN, KONDISI_STANDAR, URL_FOTO_STANDAR, FILTER_MESIN</code></div>
                </div>
                <button type="button" onclick="amDownloadStdTemplateCsv('std')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ Download Template CSV</button>
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="amGsStdUrl" type="url" value="${escapeAttr(state.amConfig.gsheetStdCsvUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" class="sap-input px-3 py-2 flex-1" />
                <button type="button" onclick="amSyncFromGSheet('std')" class="px-4 py-2 bg-[#107E3E] text-white rounded-lg font-bold shrink-0">↻ Sync Standar dari GSheet</button>
              </div>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-2.5">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div class="font-bold text-brand uppercase">B. Google Sheet Master Mesin, Nomor Nozzle Aktif &amp; Siklus AM</div>
                  <div class="text-[11px] text-[#6A6D70]">Kolom: <code>KODE_MESIN, ALIAS_PLANNING, NOZZLE_AKTIF_LIST (1;2;3...), ORING_SHIFTLY, ROLLING_MINGGUAN, TEFLON_2MINGGUAN, BASIC_CONDITION</code></div>
                </div>
                <button type="button" onclick="amDownloadStdTemplateCsv('mach')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ Download Template CSV</button>
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="amGsMachUrl" type="url" value="${escapeAttr(state.amConfig.gsheetMachCsvUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" class="sap-input px-3 py-2 flex-1" />
                <button type="button" onclick="amSyncFromGSheet('mach')" class="px-4 py-2 btn-brand rounded-lg font-bold shrink-0">↻ Sync Mesin &amp; Nozzle GSheet</button>
              </div>
            </div>
          </div>
        `}
      </div>
    `;
  }

  function viewAmAdminSchedule() {
    const pv = amUi.parsedPreview;
    return `
      <div class="space-y-4">
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-xs uppercase text-[#354A5F]">1. Upload File Planning Produksi (Excel .xlsx / PDF) &amp; Generator Rutin</h3>
              <p class="text-[11px] text-[#6A6D70]">Otomatis menerjemahkan Planning Liquid 2 menjadi tiket berstandar poin dokumentasi Before/After.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="navigateTo('am_standards')" class="px-3 py-1.5 rounded-lg bg-[#5D36FF] text-white text-[11px] font-bold">⚙ Master Standar &amp; Foto Std</button>
              <button type="button" onclick="amDownloadExcelTemplate()" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white text-[11px] font-bold">⬇ Template CSV</button>
              <button type="button" onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-[11px] font-bold">+ Input Manual</button>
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
                <input id="amPlanDateInput" type="date" value="${amUi.planDate}" onchange="window.amUi.planDate=this.value" class="sap-input px-2.5 py-1.5 text-xs" />
              </div>
              <button type="button" onclick="amQuickGenerateRoutine('ROLLING_MINGGUAN')" class="w-full py-2 rounded-lg bg-[#5D36FF] text-white font-bold text-[11px]">🔄 Generate Rolling MO Mingguan</button>
              <button type="button" onclick="amQuickGenerateRoutine('BASIC_CONDITION')" class="w-full py-2 rounded-lg bg-[#107E3E] text-white font-bold text-[11px]">✓ Generate Basic Condition Semua Mesin</button>
            </div>
          </div>

          ${pv ? `
            <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3.5 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-xs font-bold text-[#E9730C]">Preview: ${escapeHtml(pv.sourceFileName)} (${pv.tickets.length} Tiket)</div>
                  <div class="text-[11px] text-[#556B82]">Tanggal: <strong>${escapeHtml(pv.planDate)}</strong> ${pv.keteranganNotes.length ? `• Keterangan: <em>"${escapeHtml(pv.keteranganNotes.join('; '))}"</em>` : ''}</div>
                </div>
                <div class="flex gap-2">
                  <button type="button" onclick="window.amUi.parsedPreview=null; renderCurrentView();" class="px-3 py-1.5 rounded-lg bg-white border text-xs font-bold">Batal</button>
                  <button type="button" onclick="amPublishDraftTickets()" class="px-4 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold shadow">✓ Terbitkan Semua ke Wadah Staff</button>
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
                    <button type="button" onclick="amRemoveDraftItem(${idx})" class="px-2 py-1 rounded text-[#BB0000] font-bold">✕</button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-xs uppercase text-[#354A5F]">2. Pengaturan Fleksibel Nomor Nozzle Aktif (1–20) &amp; Siklus AM per Mesin</h3>
              <p class="text-[11px] text-[#6A6D70]">Jumlah nozzle aktif menentukan berapa foto Before &amp; After yang wajib diambil MO pada mesin tersebut.</p>
            </div>
            <div class="flex items-center gap-2">
              <div class="text-[11px] flex items-center gap-1 bg-[#F8FAFC] border rounded-lg px-2.5 py-1">
                <span>Patokan Senin Minggu-1:</span>
                <input type="date" value="${state.amConfig.anchorMonday}" onchange="state.amConfig.anchorMonday=this.value; window.saveAmConfig(); showToast('Patokan minggu disimpan!');" class="border rounded px-1.5 py-0.5 text-[11px] font-bold" />
              </div>
              <button type="button" onclick="amOpenMachineConfigModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Mesin AM</button>
            </div>
          </div>

          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                <tr>
                  <th class="p-2.5">Mesin</th>
                  <th class="p-2.5 text-center">Wajib Foto Nozzle</th>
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
                    <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded-full bg-[#EBF4FD] text-brand font-bold text-[11px]">${m.activeNozzles || 0} Nozzle (${(m.activeNozzles || 0) * 2} Foto)</span></td>
                    <td class="p-2.5 text-center">${m.oringShiftly ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${m.oringWeeklyMo ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${m.teflon2Weekly ? '✅' : '—'}</td>
                    <td class="p-2.5 text-right">
                      <button type="button" onclick="amOpenMachineConfigModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Setting Nozzle</button>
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

    const list = state.amTickets.filter(t => t.status !== 'CLOSED' && (curFilter === 'ALL' || t.grup === curFilter));
    const needHelp = list.filter(t => t.helpRequested && (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS'));
    const needVerify = list.filter(t => t.status === 'WAITING_VERIFY');
    const needAssign = list.filter(t => t.status === 'UNASSIGNED');
    const inProg = list.filter(t => !t.helpRequested && (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS'));

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1.5 overflow-x-auto pb-1">
            ${['ALL', 'A', 'B', 'C', 'NS'].map(g => `
              <button type="button" onclick="amSetFilterGrup('${g}')" class="px-3 py-1.5 rounded-full text-xs font-bold border ${curFilter === g ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">${g === 'ALL' ? 'Semua Grup' : 'Grup ' + g}</button>
            `).join('')}
          </div>
          ${(getNormalizedRole(u) !== 'OPERATOR' && getNormalizedRole(u) !== 'MO') ? `<button type="button" onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tiket Manual</button>` : ''}
        </div>

        ${needHelp.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-[#BB0000]">🆘 Permintaan Bantuan Aktif — Tambah Personil MO (${needHelp.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needHelp.map(t => {
                const ok = canStaffManageAm(t.grup) || getNormalizedRole(u) === 'MO';
                return renderAmTicketCard(t, ok
                  ? `<button type="button" onclick="amOpenAddHelperModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#5D36FF] text-white text-xs font-bold shadow">+ Tambah MO Bantuan</button>
                     ${canStaffManageAm(t.grup) ? `<button type="button" onclick="amOpenAssignModal('${t.id}')" class="px-2.5 py-2 rounded-lg border text-[11px] font-bold text-[#6A6D70]" title="Ganti Eksekutor Utama">Ubah Utama</button>` : ''}`
                  : `<span class="text-[11px] text-[#BB0000] font-semibold">Menunggu penambahan MO Bantuan</span>`
                );
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${needVerify.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-[#107E3E]">✔ Menunggu Verifikasi Dokumentasi Staff (${needVerify.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needVerify.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, `
                  <button type="button" onclick="amOpenDetailPointsModal('${t.id}')" class="px-3 py-2 rounded-lg border border-[#0A6ED1] text-brand bg-white text-xs font-bold">Cek Foto</button>
                  ${ok ? `
                    <button type="button" onclick="amVerifyTicket('${t.id}', false)" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] text-xs font-bold">Revisi</button>
                    <button type="button" onclick="amVerifyTicket('${t.id}', true)" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">Close</button>
                  ` : ''}
                `);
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
                  ? `<button type="button" onclick="amOpenAssignModal('${t.id}')" class="w-full py-2 rounded-lg btn-brand text-xs font-bold">Pilih &amp; Assign OP/MO Grup ${escapeHtml(t.grup)}</button>`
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
                  ? `<button type="button" onclick="amOpenAddHelperModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#F2EEFF] border border-[#5D36FF] text-[#5D36FF] text-xs font-bold">+ Tambah MO</button>
                     <button type="button" onclick="amOpenAssignModal('${t.id}')" class="px-3 py-2 rounded-lg border border-[#BFC6CE] text-[#556B82] bg-white text-[11px] font-bold">Ubah Utama</button>`
                  : `<span class="text-[11px] text-[#6A6D70]">Dikerjakan ${escapeHtml(t.executorName)}</span>`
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
      const isMyAssist = (t.assistExecutors || []).includes(u.idUser);
      if (t.executorRole !== roleTarget && !(roleTarget === 'MO' && isMyAssist)) return false;
      if (myRole === roleTarget) return isUserExecutorOfTicket(u, t);
      if (myRole === 'STAFF') return t.grup === u.grup;
      return true;
    });

    if (!list.length) {
      return `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada tiket AM aktif pada wadah ini.</div>`;
    }

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map(t => {
          const canExec = isUserExecutorOfTicket(u, t);
          const ptsLen = (t.pointResults || []).length;
          const btns = !canExec
            ? `<span class="text-[11px] text-[#6A6D70]">Ditugaskan ke ${escapeHtml(t.executorName)}</span>`
            : `
              ${t.status === 'ASSIGNED'
                ? `<button type="button" onclick="amStartWork('${t.id}')" class="flex-1 py-2 rounded-lg btn-brand text-xs font-bold">▶ Kerjakan (${ptsLen} Poin)</button>`
                : `<button type="button" onclick="amOpenExecuteModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">📷 Isi ${ptsLen} Poin Foto &amp; Selesai</button>`}
              <button type="button" onclick="amOpenAddHelperModal('${t.id}')" class="px-2.5 py-2 rounded-lg border border-[#5D36FF] text-[#5D36FF] bg-[#F2EEFF] text-xs font-bold" title="Tambah Rekan MO">+ MO</button>
              <button type="button" onclick="amRequestHelp('${t.id}')" class="px-2.5 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] bg-white text-xs font-bold">SOS</button>
            `;
          return renderAmTicketCard(t, btns);
        }).join('')}
      </div>
    `;
  }

  window.amExportCsv = function () {
    const h = ['ID', 'Tanggal_Plan', 'Shift', 'Grup', 'Mesin', 'Jenis_AM', 'Eksekutor_Utama', 'MO_Bantuan', 'Status', 'Total_Poin', 'Poin_OK', 'Poin_TIDAK_OK', 'Detail_Temuan', 'Part_Diganti', 'Verifikator'];
    const rows = state.amTickets.map(t => {
      const pts = t.pointResults || [];
      const okCnt = pts.filter(p => p.status === 'OK').length;
      const ngCnt = pts.filter(p => p.status === 'NG').length;
      const ngSummary = pts.filter(p => p.status === 'NG').map(p => `${p.name}:${p.actionTaken || ''} ${p.note || ''}`).join(' | ');
      return [
        t.id, t.planDate, t.shiftCode, t.grup, `"${t.machineName}"`, `"${t.typeLabel}"`,
        `"${t.executorName || ''}"`, `"${(t.assistExecutors || []).join('; ')}"`, t.status,
        pts.length, okCnt, ngCnt,
        `"${ngSummary.replace(/"/g, '""')}"`,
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
      !q || `${t.machineName} ${t.typeLabel} ${t.executorName} ${(t.assistExecutors || []).join(' ')} ${t.grup} ${t.planDate}`.toLowerCase().includes(q)
    );
    return `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <input type="text" value="${escapeAttr(amUi.search)}" oninput="window.amUi.search=this.value; renderCurrentView();" placeholder="Cari mesin, MO, tanggal, grup..." class="sap-input px-3 py-2 text-xs max-w-xs" />
          <button type="button" onclick="amExportCsv()" class="px-3.5 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold flex items-center gap-1.5">${svgIcon('dl', 'w-3.5 h-3.5')} Export CSV AM</button>
        </div>
        ${rows.length === 0 ? `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada riwayat tiket AM.</div>` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${rows.map(t => renderAmTicketCard(t, `
              <button type="button" onclick="amOpenDetailPointsModal('${t.id}')" class="px-3 py-1.5 rounded-lg border border-[#0A6ED1] text-brand text-xs font-bold">Lihat Semua Foto Poin</button>
              <span class="text-[11px] text-[#6A6D70] self-center ml-auto">${t.verifiedBy ? `✓ ${escapeHtml(t.verifiedBy)}` : t.id}</span>
            `)).join('')}
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // 9. HOOK KE NAVIGASI UTAMA LUMAINT
  // =========================================================================
  const _origOpenMain = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'am') { navigateTo('am_menu'); return; }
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
    if (state.currentView === 'am_admin' || state.currentView === 'am_standards' || amExecDraft !== null) return true;
    return _origIsEditingAm();
  };

  const _origChromeAm = renderChrome;
  renderChrome = function () {
    _origChromeAm();
    if (!state.currentUser) return;
    const amTitles = {
      am_menu: ['Autonomous Maintenance (AM)', 'Standar Poin, Dokumentasi Before/After & Rolling MO'],
      am_admin: ['Input Schedule & Nomor Nozzle', 'Autonomous Maintenance'],
      am_standards: ['Master Standar, Action & GSheet AM', 'Pengaturan Admin AM'],
      am_staff: ['Wadah Tiket Staff (Assign & +Tambah MO)', 'Autonomous Maintenance'],
      am_op: ['Wadah AM Operator', 'Autonomous Maintenance'],
      am_mo: ['Wadah AM Maintenance (MO)', 'Autonomous Maintenance'],
      am_history: ['History & Dokumentasi AM', 'Autonomous Maintenance']
    };
    if (amTitles[state.currentView]) {
      const [t, sub] = amTitles[state.currentView];
      const back = getBackTarget(state.currentView);
      document.getElementById('topBarLeft').innerHTML = `
        <button type="button" onclick="navigateTo('${back}')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('back', 'w-4 h-4')}</button>
        <button type="button" onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('home', 'w-4 h-4')}</button>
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
      else if (v === 'am_standards') el.innerHTML = viewAmStandardsAdmin();
      else if (v === 'am_staff') el.innerHTML = viewAmStaffBucket();
      else if (v === 'am_op') el.innerHTML = viewAmExecutorBucket('OPERATOR');
      else if (v === 'am_mo') el.innerHTML = viewAmExecutorBucket('MO');
      else if (v === 'am_history') el.innerHTML = viewAmHistory();
      return;
    }
    _origRenderViewAm();

    if (state.currentUser && v === 'home') {
      document.querySelectorAll('#appContainer button').forEach(btn => {
        if ((btn.getAttribute('onclick') || '').includes("'am'")) {
          btn.classList.remove('opacity-80');
          const sub = btn.querySelector('.text-\\[10px\\]');
          if (sub) sub.textContent = 'Standar, Nozzle & Foto B/A';
        }
      });
    }
  };

  setTimeout(() => {
    setupAmRealtime();
    pullAmTickets();
    renderAll();
  }, 400);
})();