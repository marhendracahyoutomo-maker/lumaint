// =========================================================================
// LUMAINT — MODUL SPAREPART STD PT JEPANG (TERISOLASI & TERINTEGRASI PENUH)
// File: sparepart-module.js
// Fitur:
// 1. AI Sparepart (Bilingual ID/EN, 100% Grounded pada Master Google Sheets, Anti-Halusinasi)
// 2. Pencarian & Permintaan Sparepart (Keranjang Multi-Part, Qty, Alasan, Ringkasan, Konfirmasi)
// 3. History Permintaan Sparepart (User: milik sendiri, Atasan: bawahan langsung, Admin: semua)
// 4. Notifikasi WhatsApp Otomatis ke Atasan via Backend GAS (Tanpa Ekspos API Key di Frontend + Retry)
// 5. Master Data Sparepart, Deteksi Duplikat MID, Mapping Atasan & Matriks Hak Akses Role
// =========================================================================
(function () {
  if (typeof state === 'undefined') return;

  const SP_KEYS = {
    MASTER: 'lumaint_sp_master_v1',
    HISTORY: 'lumaint_sp_history_v1',
    CONFIG: 'lumaint_sp_config_v1',
    SUPERVISORS: 'lumaint_sp_supervisors_v1',
    CART: 'lumaint_sp_cart_v1',
    CHAT: 'lumaint_sp_chat_v1'
  };

  const SP_ROLES = ['OPERATOR', 'MO', 'STAFF', 'PLANNER', 'ADMIN'];

  const SP_SUBMENUS_META = [
    { id: 'sp_ai', label: 'AI Sparepart', desc: 'Asisten pencarian MID & sparepart standar perusahaan', icon: 'bot', tint: 'bg-[#E8F7FA] text-[#007799]' },
    { id: 'sp_catalog', label: 'Pencarian & Permintaan', desc: 'Cari MID, pilih part & ajukan Permintaan Sparepart', icon: 'pkg', tint: 'bg-[#EBF4FD] text-[#0A6ED1]' },
    { id: 'sp_history', label: 'History Permintaan', desc: 'Riwayat permintaan & status notifikasi WA Atasan', icon: 'history', tint: 'bg-[#EAF8F0] text-[#107E3E]' },
    { id: 'sp_admin', label: 'Master & Konfigurasi', desc: 'GSheet, Master MID, Mapping Atasan & Webhook WA', icon: 'gear', tint: 'bg-[#FEF3E8] text-[#E9730C]', adminOnly: true }
  ];

  const SP_ACTIONS_META = [
    { id: 'sp_act_ai', label: 'Menggunakan "AI Sparepart"' },
    { id: 'sp_act_request', label: 'Tombol "Pilih Part & Ajukan Permintaan Sparepart"' },
    { id: 'sp_act_approve_status', label: 'Ubah Status Tindak Lanjut Permintaan (Atasan / Admin)' },
    { id: 'sp_act_retry_wa', label: 'Tombol "Kirim Ulang Notifikasi WhatsApp"' },
    { id: 'sp_act_export', label: 'Tombol "Export CSV History Permintaan"' },
    { id: 'sp_act_manage_master', label: 'Kelola Master Sparepart, GSheet & Mapping Atasan (Admin)' }
  ];

  const DEFAULT_SP_PERMS = {
    OPERATOR: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request']
    },
    MO: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request']
    },
    STAFF: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request', 'sp_act_approve_status', 'sp_act_retry_wa', 'sp_act_export']
    },
    PLANNER: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request', 'sp_act_approve_status', 'sp_act_export']
    },
    ADMIN: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history', 'sp_admin'],
      spActions: ['sp_act_ai', 'sp_act_request', 'sp_act_approve_status', 'sp_act_retry_wa', 'sp_act_export', 'sp_act_manage_master']
    }
  };

  function makeSpPlaceholderSvg(mid, name) {
    const safeMid = String(mid || 'STD-MID').replace(/[<>&"']/g, '').slice(0, 18);
    const safeName = String(name || 'Sparepart Standar').replace(/[<>&"']/g, '').slice(0, 28);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240"><defs><linearGradient id="spg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#354A5F"/><stop offset="100%" stop-color="#1E293B"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#spg)"/><rect x="14" y="14" width="332" height="212" rx="12" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2" stroke-dasharray="6,4"/><text x="50%" y="42%" fill="#93C5FD" font-family="monospace" font-size="18" font-weight="bold" text-anchor="middle">MID: ${safeMid}</text><text x="50%" y="58%" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">${safeName}</text><text x="50%" y="74%" fill="#94A3B8" font-family="sans-serif" font-size="11" text-anchor="middle">SPAREPART STD PT JEPANG</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }
  window.spFallbackImg = function (imgEl, mid, name) {
    if (!imgEl || imgEl.dataset.fallbackApplied === '1') return;
    imgEl.dataset.fallbackApplied = '1';
    imgEl.src = makeSpPlaceholderSvg(mid, name);
  };

  // Sample awal berstandar katalog nyata (otomatis tergantikan begitu Admin Sync GSheet baru)
  const DEFAULT_MASTER_PARTS = [
    { mid: '18041027', partName: '19030015 Mim Rotary Valve Hsg APL-4S 6Ln', description: 'Untuk housing rotary 6 line', machine: 'APL4S 31 6L', photoUrl: '', status: 'AKTIF' },
    { mid: '18041028', partName: '19030016 Mim Rotary Valve Hsg APL-4S 8Ln', description: 'Untuk housing rotary 8 line', machine: 'APL4S 21 8L; APL4S 22 8L; APL4S 23 8L; APL4S 25 8L', photoUrl: '', status: 'AKTIF' },
    { mid: '18041029', partName: '19030017 Mim Rotary Valve Hsg APL-4S 12L', description: 'Untuk housing rotary APLS 12 line', machine: 'APL4S 12L', photoUrl: '', status: 'AKTIF' },
    { mid: '18031281', partName: 'Valve Shaft 50x80mm Brs', description: 'Untuk rotary APK filling', machine: 'APK 18; APK 23; AR60PM2 18; AR60P 23', photoUrl: '', status: 'AKTIF' },
    { mid: '18040824', partName: '19016019 Mim Part As Rotary Apls 12 Line', description: 'Untuk as rotary APLS 12 line sok teflon', machine: 'APL4S 12L', photoUrl: '', status: 'AKTIF' },
    { mid: '18014733', partName: 'Nut M16 2mm Ss Pass R', description: 'Untuk mur pompa APL4S 20mm', machine: 'APL4S 21 8L; APL4S 25 8L', photoUrl: '', status: 'AKTIF' },
    { mid: '18013259', partName: 'Lock Nut 5mm', description: 'Untuk penjepit mesin APK', machine: 'APK 18; APK 23', photoUrl: '', status: 'AKTIF' },
    { mid: '18003458', partName: 'Pan Bolt M5 0.8mm 10mm Ss304 Cr Ftr', description: 'Baut standar Carton Sealer 3M', machine: '3M; CARTON SEALER', photoUrl: '', status: 'AKTIF' }
  ];

  const DEFAULT_SP_CONFIG = {
    masterCsvUrl: '',
    supervisorCsvUrl: '',
    gasBackendUrl: '', // URL Web App Google Apps Script (/exec) untuk simpan GSheet History & kirim WA otomatis
    lastMasterSync: '',
    duplicateMids: [],
    machineAliases: {
      'IN LIST': ['INLIST', 'IN-LIST', 'LINE INLIST'],
      '3M': ['CARTON SEALER', '3M SEALER', 'MESIN 3M'],
      'PACKING': ['SUNPACK', 'CARTON SEALER', '3M', 'POUCH'],
      'APK': ['AR60PM2 18', 'AR60P 23', 'APK 18', 'APK 23', 'ARP60'],
      'APL4S': ['APLS', 'APL-4S', 'APL4S 21 8L', 'APL4S 22 8L', 'APL4S 23 8L', 'APL4S 24 8L', 'APL4S 25 8L', 'APL4S 27 8L', 'APL4S 29 8L', 'APL4S 02 8L', 'APL4S 31 6L']
    }
  };

  function buildDefaultSupervisorMap() {
    // Otomatis memetakan user ke Staff grup masing-masing jika belum diatur Admin
    const map = {};
    const users = state.users || [];
    const staffsByGrup = {};
    const adminUser = users.find(u => isAdminNS(u)) || { idUser: 'Marhendra cahyo utomo', phone: '6282123260115' };
    users.forEach(u => {
      if ((u.role || '').toUpperCase() === 'STAFF') {
        staffsByGrup[(u.grup || '').toUpperCase()] = u;
      }
    });
    users.forEach(u => {
      const g = (u.grup || '').toUpperCase();
      const role = getNormalizedRole(u);
      if (role === 'ADMIN') {
        map[u.idUser] = { supervisorId: adminUser.idUser, supervisorName: adminUser.idUser, supervisorWa: adminUser.phone || '' };
      } else if (role === 'STAFF' || role === 'PLANNER') {
        map[u.idUser] = { supervisorId: adminUser.idUser, supervisorName: adminUser.idUser, supervisorWa: adminUser.phone || '' };
      } else {
        const stf = staffsByGrup[g] || adminUser;
        map[u.idUser] = { supervisorId: stf.idUser, supervisorName: stf.idUser, supervisorWa: stf.phone || adminUser.phone || '' };
      }
    });
    return map;
  }

  function normalizePartRow(raw) {
    const mid = String(raw.mid ?? raw.MID ?? '').trim();
    const partName = String(raw.partName ?? raw.PART_NAME ?? raw.DESCRIPTION ?? '').trim();
    const desc = String(raw.description ?? raw.DESCRIPTION_DETAIL ?? raw.KEGUNAAN ?? raw.DESCRIPTION ?? '').trim();
    const machine = String(raw.machine ?? raw.MACHINE ?? '').trim() || (desc ? extractMachineHintFromText(partName + ' ' + desc) : 'UMUM');
    const photoUrl = String(raw.photoUrl ?? raw.PHOTO_URL ?? raw.IMAGE ?? '').trim();
    const rawSt = String(raw.status ?? raw.STATUS ?? 'AKTIF').trim().toUpperCase();
    const isInactive = ['TIDAK AKTIF', 'NONAKTIF', 'INACTIVE', 'FALSE', '0', 'NO', 'OFF'].includes(rawSt);
    return {
      mid,
      partName: partName || mid,
      description: desc || '-',
      machine: machine || 'UMUM',
      photoUrl,
      status: isInactive ? 'TIDAK AKTIF' : 'AKTIF'
    };
  }

  function extractMachineHintFromText(txt) {
    const up = String(txt || '').toUpperCase();
    if (/APL-?4S\s*6L|6\s*LINE/i.test(up)) return 'APL-4S 6L';
    if (/APL-?4S\s*8L|8\s*LINE/i.test(up)) return 'APL-4S 8L';
    if (/APL-?4S\s*12L|APLS\s*12/i.test(up)) return 'APL-4S 12L';
    if (/APL-?4S|APLS/i.test(up)) return 'APL-4S';
    if (/\bAPK\b|AR60/i.test(up)) return 'APK';
    if (/CARTON\s*SEALER|\b3M\b/i.test(up)) return '3M / CARTON SEALER';
    if (/IN\s*LIST|INLIST/i.test(up)) return 'IN LIST';
    if (/SUNPACK/i.test(up)) return 'SUNPACK';
    if (/XIANFEI/i.test(up)) return 'XIANFEI';
    if (/HUITUO/i.test(up)) return 'HUITUO';
    if (/MIXER/i.test(up)) return 'MIXER';
    return 'UMUM';
  }

  function detectDuplicateMids(partsList) {
    const seen = new Map();
    const dups = new Set();
    (partsList || []).forEach(p => {
      const k = String(p.mid || '').toUpperCase().trim();
      if (!k) return;
      if (seen.has(k)) dups.add(p.mid);
      else seen.set(k, true);
    });
    return [...dups];
  }

  window.SP = {
    master: (safeGet(SP_KEYS.MASTER, DEFAULT_MASTER_PARTS) || []).map(normalizePartRow),
    history: safeGet(SP_KEYS.HISTORY, []),
    config: { ...DEFAULT_SP_CONFIG, ...(safeGet(SP_KEYS.CONFIG, {}) || {}) },
    supervisors: { ...buildDefaultSupervisorMap(), ...(safeGet(SP_KEYS.SUPERVISORS, {}) || {}) },
    cart: safeGet(SP_KEYS.CART, []), // [{mid, partName, description, machine, photoUrl, qty}]
    chat: safeGet(SP_KEYS.CHAT, [
      {
        role: 'ai',
        time: new Date().toISOString(),
        text: 'Halo! Saya AI Sparepart STD PT Jepang. Tanyakan kode MID, nama sparepart, atau daftar sparepart standar mesin (dalam Bahasa Indonesia atau Inggris).',
        cards: []
      }
    ]),
    ui: {
      searchQuery: '',
      machineFilter: 'ALL',
      viewMode: 'CARD', // CARD | TABLE
      requestReason: '',
      showSummaryModal: false,
      submitting: false,
      retryingReqNo: '',
      historySearch: '',
      historyWaFilter: 'ALL',
      adminSubTab: 'gsheet', // gsheet | master | supervisors
      masterSearch: '',
      lastContextMachine: ''
    },
    rtChannel: null
  };
  SP.config.duplicateMids = detectDuplicateMids(SP.master);

  // =========================================================================
  // 1. INTEGRASI RBAC (ATURAN MENU & ROLE) & SINKRONISASI SUPABASE
  // =========================================================================
  function ensureSpPerms() {
    if (!state.perms) return;
    let changed = false;
    SP_ROLES.forEach(r => {
      if (!state.perms[r]) state.perms[r] = { main: [], abn: [], ewoMenus: [], ewoActions: [] };
      const def = DEFAULT_SP_PERMS[r] || DEFAULT_SP_PERMS.OPERATOR;
      if (!Array.isArray(state.perms[r].spMenus)) {
        state.perms[r].spMenus = [...def.spMenus];
        changed = true;
      }
      if (!Array.isArray(state.perms[r].spActions)) {
        state.perms[r].spActions = [...def.spActions];
        changed = true;
      }
    });
    // Pastikan OPERATOR juga punya akses ke tile utama 'sparepart' jika belum disetel manual
    if (state.perms.OPERATOR && Array.isArray(state.perms.OPERATOR.main) && !state.perms.OPERATOR.main.includes('sparepart') && !safeGet('lumaint_sp_perm_migrated', false)) {
      state.perms.OPERATOR.main.push('sparepart');
      safeSet('lumaint_sp_perm_migrated', true);
      changed = true;
    }
    if (changed && typeof KEYS !== 'undefined') {
      safeSet(KEYS.PERMS, state.perms);
    }
  }
  ensureSpPerms();

  window.canSpMenu = function (id, u = state.currentUser) {
    ensureSpPerms();
    if (id === 'sp_admin') return isAdminNS(u);
    const r = getNormalizedRole(u);
    return (state.perms[r]?.spMenus || []).includes(id);
  };

  window.canSpAction = function (id, u = state.currentUser) {
    ensureSpPerms();
    if (id === 'sp_act_manage_master') return isAdminNS(u);
    const r = getNormalizedRole(u);
    return (state.perms[r]?.spActions || []).includes(id);
  };

  function spSaveLocal() {
    SP.config.duplicateMids = detectDuplicateMids(SP.master);
    safeSet(SP_KEYS.MASTER, SP.master);
    safeSet(SP_KEYS.HISTORY, SP.history);
    safeSet(SP_KEYS.CONFIG, SP.config);
    safeSet(SP_KEYS.SUPERVISORS, SP.supervisors);
    safeSet(SP_KEYS.CART, SP.cart);
    safeSet(SP_KEYS.CHAT, SP.chat.slice(-30));
  }

  async function spSyncToSupabase(keyName, dataVal) {
    spSaveLocal();
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: keyName, value: dataVal });
    } else if (typeof sbClient !== 'undefined' && sbClient) {
      try {
        await sbClient.from('app_config').upsert({ key: keyName, updated_at: new Date().toISOString(), data: dataVal });
      } catch (err) {
        console.warn('Supabase Sparepart sync warning:', err);
      }
    }
  }

  async function spLoadFromSupabase(silent = true) {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const { data, error } = await sbClient
        .from('app_config')
        .select('key, data')
        .in('key', ['sp_master', 'sp_history', 'sp_config', 'sp_supervisors']);
      if (error || !data) return;
      data.forEach(row => {
        if (row.key === 'sp_master' && Array.isArray(row.data) && row.data.length) {
          SP.master = row.data.map(normalizePartRow);
        } else if (row.key === 'sp_history' && Array.isArray(row.data)) {
          // Merge by reqNo so local unsynced requests are never lost
          const map = new Map();
          row.data.forEach(r => { if (r && r.reqNo) map.set(r.reqNo, r); });
          SP.history.forEach(loc => { if (loc && loc.reqNo && !map.has(loc.reqNo)) map.set(loc.reqNo, loc); });
          SP.history = [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        } else if (row.key === 'sp_config' && row.data && typeof row.data === 'object') {
          SP.config = { ...DEFAULT_SP_CONFIG, ...row.data };
        } else if (row.key === 'sp_supervisors' && row.data && typeof row.data === 'object') {
          SP.supervisors = { ...buildDefaultSupervisorMap(), ...row.data };
        }
      });
      spSaveLocal();
      if (!silent) showToast('Data Sparepart STD berhasil disinkronkan!');
      if (String(state.currentView || '').startsWith('sp_') && !isUserEditingForm()) {
        renderCurrentView();
      }
    } catch (err) {
      if (!silent) showToast('Gagal memuat data Sparepart dari server.', 'error');
    }
  }
  window.spLoadFromSupabase = spLoadFromSupabase;

  if (typeof applyConfigEntry === 'function') {
    const _origApplySp = applyConfigEntry;
    applyConfigEntry = function (key, val) {
      if (key === 'sp_master' && Array.isArray(val)) { SP.master = val.map(normalizePartRow); spSaveLocal(); return; }
      if (key === 'sp_history' && Array.isArray(val)) {
        const map = new Map();
        val.forEach(r => { if (r && r.reqNo) map.set(r.reqNo, r); });
        SP.history.forEach(loc => { if (loc && loc.reqNo && !map.has(loc.reqNo)) map.set(loc.reqNo, loc); });
        SP.history = [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        spSaveLocal();
        return;
      }
      if (key === 'sp_config' && val && typeof val === 'object') { SP.config = { ...DEFAULT_SP_CONFIG, ...val }; spSaveLocal(); return; }
      if (key === 'sp_supervisors' && val && typeof val === 'object') { SP.supervisors = { ...buildDefaultSupervisorMap(), ...val }; spSaveLocal(); return; }
      _origApplySp(key, val);
    };
  }

  // =========================================================================
  // 2. FILTER DATA AKTIF & MESIN AI SPAREPART (100% GROUNDED, ANTI-HALUSINASI)
  // =========================================================================
  function getActiveParts() {
    // Hanya sparepart dengan status AKTIF yang ditampilkan ke user & AI
    return (SP.master || []).filter(p => p.mid && p.status === 'AKTIF');
  }

  const STOPWORDS_ID_EN = new Set([
    'apa', 'saja', 'berapa', 'carikan', 'cari', 'tolong', 'tampilkan', 'lihat', 'daftar', 'list',
    'sparepart', 'spare', 'part', 'parts', 'standar', 'standard', 'std', 'pt', 'jepang',
    'untuk', 'pada', 'di', 'ke', 'dari', 'yang', 'ini', 'itu', 'tersebut', 'nya', 'ada',
    'kode', 'code', 'nomor', 'number', 'no', 'mid', 'mesin', 'machine', 'mc', 'line',
    'what', 'is', 'are', 'the', 'for', 'of', 'in', 'on', 'show', 'find', 'me', 'all', 'please', 'can', 'you'
  ]);

  const PART_SYNONYMS = {
    'baut': ['bolt', 'screw', 'pan bolt', 'soc bolt', 'flat bolt'],
    'bolt': ['baut', 'pan bolt', 'soc bolt', 'flat bolt'],
    'mur': ['nut', 'lock nut', 'acorn'],
    'nut': ['mur', 'lock nut'],
    'ring': ['washer', 'ring plat', 'ring per'],
    'laher': ['bearing', 'klaher'],
    'bearing': ['laher', 'ball bearing', 'pillow block'],
    'sil': ['seal', 'oring', 'o-ring', 'mechanical seal', 'gasket'],
    'seal': ['oring', 'o-ring', 'gasket', 'packing'],
    'oring': ['o-ring', 'seal'],
    'klep': ['valve', 'rotary valve'],
    'valve': ['klep', 'rotary'],
    'as': ['shaft', 'as rotary'],
    'shaft': ['as', 'rotary'],
    'sensor': ['photoelectric', 'proximity', 'fiber', 'sensor']
  };

  function normalizeToken(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9./-]+/g, ' ').trim();
  }

  function expandMachineHints(rawQuery) {
    const qUp = String(rawQuery || '').toUpperCase();
    const hints = [];

    // Konteks percakapan sebelumnya ("pada mesin tersebut" / "that machine")
    if (/TERSEBUT|ITU|TADI|THAT\s+MACHINE|THIS\s+MACHINE/i.test(qUp) && SP.ui.lastContextMachine) {
      hints.push(SP.ui.lastContextMachine);
    }

    // Pola "mesin 25" / "machine 25" / "mc 21"
    const numMatch = qUp.match(/\b(?:MESIN|MACHINE|MC)\s*#?\s*(\d{1,3})\b/);
    if (numMatch) {
      hints.push(numMatch[1]);
    }

    // Cek kamus alias mesin Admin & master mesin aplikasi
    const aliasCfg = SP.config.machineAliases || {};
    Object.entries(aliasCfg).forEach(([canon, arr]) => {
      const allTerms = [canon, ...(arr || [])];
      if (allTerms.some(t => t && qUp.includes(t.toUpperCase()))) {
        hints.push(canon, ...(arr || []));
      }
    });

    // Cek nama mesin unik yang ada langsung di database sparepart aktif
    const activeMachines = new Set();
    getActiveParts().forEach(p => {
      String(p.machine || '').split(/[;,/]+/).map(x => x.trim()).filter(Boolean).forEach(m => activeMachines.add(m));
    });
    activeMachines.forEach(m => {
      const mUp = m.toUpperCase();
      if (mUp !== 'UMUM' && mUp.length >= 2 && qUp.includes(mUp)) {
        hints.push(m);
      }
    });

    return [...new Set(hints.map(h => h.toUpperCase().trim()).filter(Boolean))];
  }

  // Mesin Pencari Ketat AI Sparepart: HANYA mengembalikan item nyata dari getActiveParts()
  function runGroundedAiSearch(question) {
    const active = getActiveParts();
    const raw = String(question || '').trim();
    if (!raw || !active.length) {
      return { found: false, items: [], detectedMachine: '', summary: '' };
    }

    const qNorm = normalizeToken(raw);
    const rawTokens = qNorm.split(/\s+/).filter(Boolean);

    // 1. Cek apakah user mengetik kode MID spesifik (angka >= 5 digit atau kode persis)
    const exactMidHit = active.filter(p => {
      const pMid = String(p.mid).toLowerCase();
      return rawTokens.includes(pMid) || qNorm === pMid;
    });
    if (exactMidHit.length > 0) {
      SP.ui.lastContextMachine = exactMidHit[0].machine || SP.ui.lastContextMachine;
      return {
        found: true,
        items: exactMidHit,
        detectedMachine: exactMidHit[0].machine,
        summary: `Ditemukan ${exactMidHit.length} sparepart standar untuk kode MID tersebut:`
      };
    }

    // 2. Deteksi mesin & kata kunci komponen
    const machineHints = expandMachineHints(raw);
    const contentTokens = rawTokens.filter(t => !STOPWORDS_ID_EN.has(t));

    // Hapus token yang sudah merupakan nama mesin murni agar kita tahu apakah user bertanya "semua part di mesin X" atau "part Y di mesin X"
    const machineTokenParts = new Set(
      machineHints.flatMap(h => normalizeToken(h).split(/\s+/)).filter(Boolean)
    );
    const partSpecificTokens = contentTokens.filter(t => !machineTokenParts.has(t));

    // Perluas sinonim kata kunci part (misal: bearing -> laher, mur -> nut)
    const expandedPartGroups = partSpecificTokens.map(tok => {
      const syns = PART_SYNONYMS[tok] || [];
      return [tok, ...syns.map(s => s.toLowerCase())];
    });

    const scored = [];
    active.forEach(p => {
      const hayMachine = ` ${normalizeToken(p.machine)} `;
      const hayName = ` ${normalizeToken(p.partName)} `;
      const hayDesc = ` ${normalizeToken(p.description)} `;
      const hayMid = ` ${String(p.mid).toLowerCase()} `;
      const hayFull = `${hayMid} ${hayName} ${hayDesc} ${hayMachine}`;

      let score = 0;

      // Jika pertanyaan menyebut mesin spesifik, WAJIB cocok pada mesin atau deskripsi mesinnya
      if (machineHints.length > 0) {
        const machMatched = machineHints.some(mh => {
          const mhNorm = normalizeToken(mh);
          if (!mhNorm) return false;
          // Jika angka saja (misal "25"), pastikan muncul sebagai nomor mesin utuh
          if (/^\d+$/.test(mhNorm)) {
            const re = new RegExp(`\\b${mhNorm}\\b`);
            return re.test(hayMachine) || re.test(hayName) || re.test(hayDesc);
          }
          return hayMachine.includes(mhNorm) || hayName.includes(mhNorm) || hayDesc.includes(mhNorm);
        });
        if (!machMatched) return; // Gugur jika bukan untuk mesin yang ditanyakan
        score += 15;
      }

      // Jika ada kata kunci nama komponen/spesifikasi, semua grup kata kunci penting harus terpenuhi
      if (expandedPartGroups.length > 0) {
        let matchedGroups = 0;
        expandedPartGroups.forEach(grp => {
          const hit = grp.some(term => hayFull.includes(term));
          if (hit) {
            matchedGroups++;
            if (grp.some(term => hayName.includes(term))) score += 10;
            else if (grp.some(term => hayMid.includes(term))) score += 12;
            else score += 5;
          }
        });
        if (matchedGroups === 0) return;
        // Jika user menyebut lebih dari 1 spesifikasi (misal "nut m16"), utamakan yang cocok semua
        if (expandedPartGroups.length >= 2 && matchedGroups < expandedPartGroups.length) {
          score -= 6;
          if (score <= 0) return;
        }
      }

      // Jika tidak ada machineHints dan tidak ada partSpecificTokens (misal user hanya ketik "sparepart apa saja?")
      if (machineHints.length === 0 && expandedPartGroups.length === 0) {
        // Cek apakah ada raw token yang cocok langsung
        const fallbackHit = rawTokens.filter(t => t.length >= 2 && !STOPWORDS_ID_EN.has(t)).some(t => hayFull.includes(t));
        if (!fallbackHit) return;
        score += 3;
      }

      if (score > 0) {
        scored.push({ part: p, score });
      }
    });

    scored.sort((a, b) => b.score - a.score || a.part.partName.localeCompare(b.part.partName));
    const results = scored.slice(0, 24).map(s => s.part);

    if (!results.length) {
      return { found: false, items: [], detectedMachine: '', summary: '' };
    }

    if (machineHints.length > 0) {
      SP.ui.lastContextMachine = machineHints[0];
    } else if (results[0].machine && results[0].machine.toUpperCase() !== 'UMUM') {
      SP.ui.lastContextMachine = results[0].machine.split(/[;,]/)[0].trim();
    }

    const isEn = /\b(what|which|find|show|part|parts|machine|code|for)\b/i.test(raw) && !/\b(apa|berapa|carikan|mesin|untuk)\b/i.test(raw);
    const summary = isEn
      ? `Found ${scored.length} standardized sparepart(s) in the Sparepart STD PT Jepang database${scored.length > 24 ? ' (showing top 24)' : ''}:`
      : `Ditemukan ${scored.length} sparepart standar dalam database Sparepart STD PT Jepang${scored.length > 24 ? ' (menampilkan 24 teratas)' : ''}:`;

    return { found: true, items: results, detectedMachine: SP.ui.lastContextMachine, summary };
  }

  window.spAskAi = function (e, presetText = '') {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!canSpAction('sp_act_ai')) return showToast('Akses AI Sparepart dikunci untuk role Anda.', 'error');
    const inp = document.getElementById('spAiInput');
    const question = (presetText || inp?.value || '').trim();
    if (!question) return;
    if (inp && !presetText) inp.value = '';

    SP.chat.push({ role: 'user', time: new Date().toISOString(), text: question, cards: [] });

    const res = runGroundedAiSearch(question);
    if (!res.found) {
      // PESAN WAJIB SESUAI SPESIFIKASI POIN 1
      SP.chat.push({
        role: 'ai',
        time: new Date().toISOString(),
        notFound: true,
        text: 'Sparepart tidak ditemukan dalam database Sparepart STD PT Jepang.',
        cards: []
      });
    } else {
      SP.chat.push({
        role: 'ai',
        time: new Date().toISOString(),
        text: res.summary,
        cards: res.items.map(it => it.mid) // Simpan hanya referensi MID agar selalu sinkron dengan Master aktif
      });
    }

    spSaveLocal();
    renderCurrentView();
    setTimeout(() => {
      const box = document.getElementById('spChatScrollBox');
      if (box) box.scrollTop = box.scrollHeight;
    }, 60);
  };

  window.spClearChat = function () {
    SP.chat = [{
      role: 'ai',
      time: new Date().toISOString(),
      text: 'Riwayat percakapan dibersihkan. Silakan tanyakan kode MID, nama sparepart, atau sparepart standar mesin.',
      cards: []
    }];
    SP.ui.lastContextMachine = '';
    spSaveLocal();
    renderCurrentView();
  };

  // Dari kartu AI Sparepart -> pengguna dapat mengklik tombol untuk memilih ke form Permintaan (bukan keputusan otomatis AI)
  window.spPickFromAiToRequest = function (mid) {
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci untuk role Anda.', 'error');
    spAddToCart(mid);
    navigateTo('sp_catalog');
  };

  // =========================================================================
  // 3. KERANJANG, PENOMORAN OTOMATIS, SIMPAN GSHEET & WHATSAPP ATASAN
  // =========================================================================
  window.spAddToCart = function (mid) {
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci untuk role Anda.', 'error');
    const part = getActiveParts().find(p => String(p.mid) === String(mid));
    if (!part) return showToast('Sparepart tidak ditemukan atau tidak aktif.', 'error');
    const existing = SP.cart.find(c => String(c.mid) === String(mid));
    if (existing) {
      existing.qty = Math.min(9999, (Number(existing.qty) || 1) + 1);
    } else {
      SP.cart.push({
        mid: part.mid,
        partName: part.partName,
        description: part.description,
        machine: part.machine,
        photoUrl: part.photoUrl,
        qty: 1
      });
    }
    spSaveLocal();
    renderCurrentView();
    showToast(`[MID ${part.mid}] ditambahkan ke daftar pilihan Permintaan Sparepart.`);
  };

  window.spUpdateCartQty = function (mid, val) {
    const item = SP.cart.find(c => String(c.mid) === String(mid));
    if (!item) return;
    const n = parseInt(val, 10);
    if (isNaN(n) || n <= 0) {
      SP.cart = SP.cart.filter(c => String(c.mid) !== String(mid));
    } else {
      item.qty = Math.min(9999, n);
    }
    spSaveLocal();
    renderCurrentView();
  };

  window.spRemoveFromCart = function (mid) {
    SP.cart = SP.cart.filter(c => String(c.mid) !== String(mid));
    spSaveLocal();
    renderCurrentView();
  };

  function getSupervisorForUser(u = state.currentUser) {
    if (!u) return { supervisorName: '-', supervisorId: '', supervisorWa: '' };
    const mapped = SP.supervisors[u.idUser];
    if (mapped && mapped.supervisorName) {
      // Ambil nomor WA dari mapping, atau fallback ke phone user atasan di state.users
      let wa = String(mapped.supervisorWa || '').replace(/[^0-9]/g, '');
      if (!wa) {
        const supUsr = (state.users || []).find(x => x.idUser === mapped.supervisorName);
        if (supUsr && supUsr.phone) wa = String(supUsr.phone).replace(/[^0-9]/g, '');
      }
      if (wa.startsWith('08')) wa = '62' + wa.slice(1);
      return {
        supervisorId: mapped.supervisorId || mapped.supervisorName,
        supervisorName: mapped.supervisorName,
        supervisorWa: wa
      };
    }
    // Fallback berdasarkan Staff Grup pemohon
    const g = (u.grup || '').toUpperCase();
    const stf = (state.users || []).find(x => (x.role || '').toUpperCase() === 'STAFF' && (x.grup || '').toUpperCase() === g)
      || (state.users || []).find(x => isAdminNS(x));
    let wa = String(stf?.phone || '').replace(/[^0-9]/g, '');
    if (wa.startsWith('08')) wa = '62' + wa.slice(1);
    return {
      supervisorId: stf?.idUser || 'Admin',
      supervisorName: stf?.idUser || 'Admin',
      supervisorWa: wa
    };
  }

  function generateNextReqNo() {
    let maxNum = 0;
    (SP.history || []).forEach(r => {
      const m = String(r.reqNo || '').match(/^REQ-(\d+)$/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return 'REQ-' + String(maxNum + 1).padStart(5, '0');
  }

  function formatWaMessageText(reqRecord) {
    const dtFormatted = new Date(reqRecord.createdAt).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const detailLines = (reqRecord.items || []).map(it =>
      `- MID: ${it.mid}\n  Nama Part: ${it.partName}\n  Jumlah: ${it.qty}`
    ).join('\n');

    return (
      `NOTIFIKASI PERMINTAAN SPAREPART – LUMAINT\n` +
      `Nomor Permintaan: ${reqRecord.reqNo}\n` +
      `Nama Pemohon: ${reqRecord.requesterName} (${reqRecord.requesterRole} • Grup ${reqRecord.requesterGrup})\n` +
      `Tanggal: ${dtFormatted}\n` +
      `Detail Sparepart:\n${detailLines}\n` +
      `Alasan Permintaan:\n${reqRecord.reason}\n` +
      `Mohon dilakukan pengecekan dan tindak lanjut melalui aplikasi LUMAINT.`
    );
  }

  window.spOpenConfirmSummary = function (e) {
    if (e) e.preventDefault();
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci.', 'error');
    if (!SP.cart.length) return showToast('Pilih minimal 1 sparepart terlebih dahulu!', 'error');
    const reasonEl = document.getElementById('spReqReasonInput');
    if (reasonEl) SP.ui.requestReason = reasonEl.value.trim();
    if (!SP.ui.requestReason) {
      reasonEl?.focus();
      return showToast('Wajib mengisi alasan atau keperluan permintaan sparepart!', 'error');
    }

    const u = state.currentUser;
    const sup = getSupervisorForUser(u);
    const totalQty = SP.cart.reduce((acc, it) => acc + (Number(it.qty) || 1), 0);

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Ringkasan &amp; Konfirmasi Permintaan Sparepart</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <div class="p-4 space-y-3.5 text-xs">
        <div class="bg-[#F3F5F7] border border-[#DDE2E7] rounded-xl p-3 space-y-1">
          <div class="flex justify-between"><span>Pemohon:</span><strong>${escapeHtml(u.idUser)} (NIK: ${escapeHtml(u.password)})</strong></div>
          <div class="flex justify-between"><span>Jabatan / Grup:</span><strong>${escapeHtml(u.role)} • Grup ${escapeHtml(u.grup)}</strong></div>
          <div class="flex justify-between"><span>Atasan Langsung:</span><strong class="text-brand">${escapeHtml(sup.supervisorName)} ${sup.supervisorWa ? `(WA: +${escapeHtml(sup.supervisorWa)})` : '(No. WA belum diatur)'}</strong></div>
        </div>

        <div class="border rounded-xl overflow-hidden">
          <div class="bg-[#F5F6F7] px-3 py-2 font-bold text-[11px] uppercase text-[#354A5F] border-b">
            Daftar Sparepart Diminta (${SP.cart.length} Item • Total Qty: ${totalQty})
          </div>
          <div class="divide-y max-h-52 overflow-y-auto">
            ${SP.cart.map(it => `
              <div class="p-2.5 flex items-center justify-between gap-2 bg-white">
                <div class="min-w-0">
                  <div class="font-mono font-bold text-brand text-[11px]">MID: ${escapeHtml(it.mid)}</div>
                  <div class="font-bold text-[#22262A] truncate">${escapeHtml(it.partName)}</div>
                  <div class="text-[11px] text-[#6A6D70] truncate">${escapeHtml(it.description)} • Mesin: ${escapeHtml(it.machine)}</div>
                </div>
                <span class="px-2.5 py-1 rounded-lg bg-[#EBF4FD] text-brand font-extrabold tabular-nums shrink-0">x${it.qty}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3">
          <div class="text-[10px] font-bold uppercase text-[#E9730C]">Alasan / Keperluan Permintaan:</div>
          <div class="text-[#22262A] font-medium mt-0.5">${escapeHtml(SP.ui.requestReason)}</div>
        </div>

        <div class="flex gap-2 pt-1">
          <button type="button" onclick="closeActionModal()" class="px-4 py-2.5 rounded-xl border border-[#BFC6CE] font-bold text-[#354A5F]">Kembali</button>
          <button id="spBtnFinalConfirm" type="button" onclick="spExecuteSubmitRequest()" class="flex-1 py-2.5 rounded-xl bg-[#107E3E] hover:bg-[#0D6832] text-white font-bold shadow flex items-center justify-center gap-2">
            <span>✓ Konfirmasi Permintaan Sparepart</span>
          </button>
        </div>
      </div>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  // Kirim ke Backend Google Apps Script (Simpan ke Sheet HISTORY_PERMINTAAN + Trigger WA Gateway Server-Side)
  async function invokeBackendSaveAndWa(reqRecord, actionMode = 'submit_request') {
    const gasUrl = (SP.config.gasBackendUrl || '').trim();
    const waMessage = formatWaMessageText(reqRecord);

    // Opsi A: Lewat Google Apps Script Web App (/exec) -> menyimpan ke Google Sheets + kirim WA tanpa ekspos API key
    if (gasUrl && /^https:\/\/script\.google\.com\/macros\/s\//i.test(gasUrl)) {
      const resp = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: actionMode, // 'submit_request' | 'retry_wa'
          request: reqRecord,
          waMessage
        })
      });
      const json = await resp.json();
      return {
        sheetSaved: Boolean(json.sheetSaved),
        waSent: Boolean(json.waSent),
        assignedReqNo: json.reqNo || reqRecord.reqNo,
        waError: json.waError || (json.waSent ? '' : 'Gagal mengirim WA dari server GAS')
      };
    }

    // Opsi B: Lewat Supabase Edge Function 'sparepart-notify' jika dikonfigurasi di Supabase
    if (typeof sbClient !== 'undefined' && sbClient && SP.config.useSupabaseEdgeWa) {
      const { data, error } = await sbClient.functions.invoke('sparepart-notify', {
        body: { action: actionMode, request: reqRecord, waMessage }
      });
      if (error) throw error;
      return {
        sheetSaved: Boolean(data?.sheetSaved),
        waSent: Boolean(data?.waSent),
        assignedReqNo: data?.reqNo || reqRecord.reqNo,
        waError: data?.waError || ''
      };
    }

    // Jika URL Backend GAS belum diisi Admin: Simpan ke Supabase LUMAINT berhasil, status WA ditandai GAGAL agar bisa di-retry setelah GAS dipasang
    return {
      sheetSaved: false,
      waSent: false,
      assignedReqNo: reqRecord.reqNo,
      waError: gasUrl ? 'URL Backend GAS tidak valid' : 'Endpoint Backend GSheet & WhatsApp belum dikonfigurasi oleh Admin'
    };
  }

  // PROSES TRANSAKSI UTAMA (ANTI DOUBLE-SUBMIT, SIMPAN DULU BARU KIRIM WA)
  window.spExecuteSubmitRequest = async function () {
    if (SP.ui.submitting) return; // Cegah klik ganda!
    if (!SP.cart.length || !SP.ui.requestReason) return;

    SP.ui.submitting = true;
    const btn = document.getElementById('spBtnFinalConfirm');
    if (btn) {
      btn.disabled = true;
      btn.classList.add('opacity-60', 'cursor-not-allowed');
      btn.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>Menyimpan &amp; Mengirim WA...</span>`;
    }

    try {
      // Tarik history terbaru dari Supabase dulu agar nomor urut REQ-00001 tidak bentrok antar perangkat
      await spLoadFromSupabase(true);

      const u = state.currentUser;
      const sup = getSupervisorForUser(u);
      const reqNo = generateNextReqNo();
      const nowIso = new Date().toISOString();

      const reqRecord = {
        reqNo,
        createdAt: nowIso,
        requesterName: u.idUser,
        requesterId: String(u.password || u.idUser),
        requesterRole: u.role || getNormalizedRole(u),
        requesterGrup: u.grup || '-',
        items: JSON.parse(JSON.stringify(SP.cart)),
        totalQty: SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0),
        reason: SP.ui.requestReason,
        supervisorId: sup.supervisorId,
        supervisorName: sup.supervisorName,
        supervisorWa: sup.supervisorWa,
        status: 'Menunggu Tindak Lanjut Atasan',
        sheetSaved: false,
        waStatus: 'PROSES', // TERKIRIM | GAGAL | PROSES
        waNote: '',
        updatedAt: nowIso
      };

      // LANGKAH 1: Pastikan tersimpan lebih dulu di History aplikasi LUMAINT & Supabase
      SP.history.unshift(reqRecord);
      await spSyncToSupabase('sp_history', SP.history);

      // Kirim notifikasi internal lonceng LUMAINT ke Atasan Langsung
      if (typeof pushNotif === 'function') {
        pushNotif(
          `[PERMINTAAN SPAREPART ${reqRecord.reqNo}] ${u.idUser} mengajukan ${reqRecord.items.length} item part (${reqRecord.reason}).`,
          { targetUser: sup.supervisorName, targetGroup: u.grup }
        );
      }

      // LANGKAH 2: Simpan ke Google Sheets History & Kirim WhatsApp Otomatis lewat Backend Server
      try {
        if (!sup.supervisorWa) {
          reqRecord.waStatus = 'GAGAL';
          reqRecord.waNote = 'Nomor WhatsApp atasan langsung belum diatur oleh Admin.';
        } else {
          const backendRes = await invokeBackendSaveAndWa(reqRecord, 'submit_request');
          reqRecord.sheetSaved = backendRes.sheetSaved;
          reqRecord.waStatus = backendRes.waSent ? 'TERKIRIM' : 'GAGAL';
          reqRecord.waNote = backendRes.waSent
            ? `Terkirim otomatis ke ${sup.supervisorName} (+${sup.supervisorWa})`
            : (backendRes.waError || 'Gagal mengirim notifikasi WhatsApp.');
        }
      } catch (waErr) {
        reqRecord.waStatus = 'GAGAL';
        reqRecord.waNote = 'Gagal koneksi server WA/GSheet: ' + (waErr.message || waErr);
      }

      reqRecord.updatedAt = new Date().toISOString();
      await spSyncToSupabase('sp_history', SP.history);

      // Bersihkan keranjang setelah permintaan tersimpan
      SP.cart = [];
      SP.ui.requestReason = '';
      spSaveLocal();
      closeActionModal();
      navigateTo('sp_history');

      if (reqRecord.waStatus === 'TERKIRIM') {
        showToast(`Permintaan ${reqRecord.reqNo} berhasil disimpan & WA terkirim ke ${sup.supervisorName}!`);
      } else {
        showToast(`Permintaan ${reqRecord.reqNo} tersimpan di History, namun notifikasi WA gagal dikirim (dapat dikirim ulang).`, 'info');
      }
    } catch (err) {
      showToast('Gagal menyimpan permintaan: ' + (err.message || err), 'error');
    } finally {
      SP.ui.submitting = false;
    }
  };

  // MEKANISME KIRIM ULANG WA TANPA MEMBUAT PERMINTAAN DUPLIKAT
  window.spRetryWhatsApp = async function (reqNo) {
    if (!canSpAction('sp_act_retry_wa') && !isAdminNS()) {
      return showToast('Pengiriman ulang WA hanya dapat dilakukan oleh Admin / Atasan berwenang.', 'error');
    }
    if (SP.ui.retryingReqNo) return;
    const rec = SP.history.find(r => r.reqNo === reqNo);
    if (!rec) return;

    // Segarkan data nomor WA atasan terbaru jika Admin baru saja memperbaruinya
    const reqUser = (state.users || []).find(u => u.idUser === rec.requesterName) || { idUser: rec.requesterName, grup: rec.requesterGrup };
    const freshSup = getSupervisorForUser(reqUser);
    if (freshSup.supervisorWa) {
      rec.supervisorName = freshSup.supervisorName;
      rec.supervisorWa = freshSup.supervisorWa;
    }

    if (!rec.supervisorWa) {
      return showToast(`Nomor WA untuk atasan (${rec.supervisorName}) masih kosong. Atur dulu di tab Mapping Atasan!`, 'error');
    }

    SP.ui.retryingReqNo = reqNo;
    renderCurrentView();
    showToast(`Mengirim ulang notifikasi WhatsApp untuk ${reqNo}...`, 'info');

    try {
      const res = await invokeBackendSaveAndWa(rec, 'retry_wa');
      if (res.sheetSaved) rec.sheetSaved = true;
      rec.waStatus = res.waSent ? 'TERKIRIM' : 'GAGAL';
      rec.waNote = res.waSent
        ? `Terkirim ulang (${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}) ke +${rec.supervisorWa}`
        : (res.waError || 'Pengiriman ulang WA gagal');
      rec.updatedAt = new Date().toISOString();
      await spSyncToSupabase('sp_history', SP.history);

      if (rec.waStatus === 'TERKIRIM') showToast(`Notifikasi WA ${reqNo} berhasil dikirim ulang!`);
      else showToast(`WA ${reqNo} masih gagal: ${rec.waNote}`, 'error');
    } catch (err) {
      rec.waStatus = 'GAGAL';
      rec.waNote = 'Retry gagal: ' + (err.message || err);
      await spSyncToSupabase('sp_history', SP.history);
      showToast(rec.waNote, 'error');
    } finally {
      SP.ui.retryingReqNo = '';
      renderCurrentView();
    }
  };

  // Tindak lanjut status permintaan oleh Atasan Langsung atau Admin
  window.spUpdateRequestStatus = async function (reqNo, newStatus) {
    const rec = SP.history.find(r => r.reqNo === reqNo);
    if (!rec) return;
    const u = state.currentUser;
    const isDirectSup = u && (rec.supervisorName === u.idUser || rec.supervisorId === u.idUser);
    if (!isAdminNS(u) && !(isDirectSup && canSpAction('sp_act_approve_status'))) {
      return showToast('Hanya Atasan Langsung pemohon atau Admin yang berhak mengubah status tindak lanjut.', 'error');
    }
    rec.status = newStatus;
    rec.updatedAt = new Date().toISOString();
    rec.updatedBy = u.idUser;
    await spSyncToSupabase('sp_history', SP.history);

    if (typeof pushNotif === 'function') {
      pushNotif(`[STATUS SPAREPART ${rec.reqNo}] Diperbarui oleh ${u.idUser} menjadi: ${newStatus}`, { targetUser: rec.requesterName });
    }
    if (SP.config.gasBackendUrl) {
      invokeBackendSaveAndWa(rec, 'update_status').catch(() => {});
    }
    renderCurrentView();
    showToast(`Status ${reqNo} diperbarui menjadi "${newStatus}".`);
  };

  // =========================================================================
  // 4. HAK AKSES HISTORY (USER: SENDIRI, ATASAN: BAWAHANNYA, ADMIN: SEMUA)
  // =========================================================================
  function isUserSupervisorOfSomeone(u = state.currentUser) {
    if (!u) return false;
    return Object.values(SP.supervisors || {}).some(s => s && (s.supervisorName === u.idUser || s.supervisorId === u.idUser));
  }

  function getVisibleHistoryForCurrentUser() {
    const u = state.currentUser;
    if (!u) return [];
    if (isAdminNS(u)) return SP.history;

    const myName = (u.idUser || '').trim().toLowerCase();
    const myNik = String(u.password || '').trim();

    // Cek daftar bawahan langsung yang atasan langsungnya adalah user ini
    const mySubordinates = new Set();
    Object.entries(SP.supervisors || {}).forEach(([empName, supObj]) => {
      if (supObj && String(supObj.supervisorName || '').trim().toLowerCase() === myName) {
        mySubordinates.add(empName.trim().toLowerCase());
      }
    });

    return (SP.history || []).filter(r => {
      const isMine = String(r.requesterName || '').trim().toLowerCase() === myName || String(r.requesterId || '') === myNik;
      const isMySub = String(r.supervisorName || '').trim().toLowerCase() === myName || mySubordinates.has(String(r.requesterName || '').trim().toLowerCase());
      return isMine || isMySub;
    });
  }

  // =========================================================================
  // 5. ADMIN: SYNC GOOGLE SHEETS MASTER, TEMPLATE CSV & MAPPING ATASAN
  // =========================================================================
  function parseCsvRowSp(line) {
    const out = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseCsvTextFull(csvText) {
    const lines = String(csvText || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    return lines.map(parseCsvRowSp);
  }

  // Konversi link Google Sheets biasa (/edit#gid=0) menjadi link export CSV otomatis jika Admin menempel link edit
  function normalizeGSheetCsvUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    const m = u.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (m && !/output=csv|format=csv/i.test(u)) {
      const gidMatch = u.match(/gid=(\d+)/);
      const gid = gidMatch ? gidMatch[1] : '0';
      return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
    }
    return u;
  }

  window.spSyncMasterFromGSheet = async function (silent = false) {
    if (!silent && !isAdminNS()) return showToast('Hanya Admin yang dapat mengubah/sinkronisasi konfigurasi Google Sheets.', 'error');
    const inp = document.getElementById('spCfgMasterUrl');
    const rawUrl = inp ? inp.value.trim() : (SP.config.masterCsvUrl || '').trim();
    if (!rawUrl) {
      if (!silent) showToast('Masukkan URL Google Sheets (Publish CSV / Link Sheet) terlebih dahulu!', 'error');
      return;
    }
    const fetchUrl = normalizeGSheetCsvUrl(rawUrl);
    if (!silent) showToast('Menarik Master Data Sparepart dari Google Sheets...', 'info');

    try {
      const resp = await fetch(fetchUrl + (fetchUrl.includes('?') ? '&' : '?') + '_t=' + Date.now());
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ' (Pastikan Google Sheet sudah di-Publish to Web / Anyone with link)');
      const rows = parseCsvTextFull(await resp.text());
      if (rows.length < 2) throw new Error('Data Google Sheets kosong.');

      const hdr = rows[0].map(h => String(h || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_').replace(/^_+|_+$/g, ''));
      const findCol = (...candidates) => hdr.findIndex(h => candidates.includes(h));

      const idxMid = findCol('MID', 'KODE_MID', 'MATERIAL_ID', 'PART_CODE');
      const idxName = findCol('PART_NAME', 'NAMA_PART', 'NAMA_SPAREPART');
      const idxDesc = findCol('DESCRIPTION', 'DESKRIPSI', 'SPESIFIKASI');
      const idxKegunaan = findCol('KEGUNAAN', 'FUNGSI', 'REMARK', 'CATATAN');
      const idxMach = findCol('MACHINE', 'MESIN', 'NAMA_MESIN', 'KODE_MESIN');
      const idxPhoto = findCol('PHOTO_URL', 'IMAGE', 'FOTO', 'GAMBAR', 'URL_FOTO');
      const idxStatus = findCol('STATUS', 'AKTIF');

      if (idxMid < 0) {
        throw new Error('Kolom MID tidak ditemukan! Pastikan baris pertama memiliki header: MID, PART_NAME, DESCRIPTION, MACHINE, PHOTO_URL, STATUS.');
      }

      const parsedParts = [];
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const midVal = String(r[idxMid] || '').trim();
        if (!midVal) continue;

        // Mendukung penuh skema baru (MID, PART_NAME, DESCRIPTION, MACHINE, PHOTO_URL, STATUS)
        // sekaligus kompatibel dengan sheet lama (IMAGE, MID, DESCRIPTION, KEGUNAAN)
        const pName = idxName >= 0 ? r[idxName] : (idxDesc >= 0 ? r[idxDesc] : midVal);
        const pDesc = (idxName >= 0 && idxDesc >= 0)
          ? r[idxDesc]
          : (idxKegunaan >= 0 ? r[idxKegunaan] : (idxDesc >= 0 ? r[idxDesc] : '-'));
        const pMach = idxMach >= 0 && String(r[idxMach] || '').trim()
          ? r[idxMach]
          : extractMachineHintFromText(`${pName} ${pDesc}`);
        const pPhoto = idxPhoto >= 0 ? r[idxPhoto] : '';
        const pStatus = idxStatus >= 0 && String(r[idxStatus] || '').trim() ? r[idxStatus] : 'AKTIF';

        parsedParts.push(normalizePartRow({
          mid: midVal,
          partName: pName,
          description: pDesc,
          machine: pMach,
          photoUrl: pPhoto,
          status: pStatus
        }));
      }

      if (!parsedParts.length) throw new Error('Tidak ada baris sparepart valid yang terbaca.');

      const dups = detectDuplicateMids(parsedParts);
      SP.master = parsedParts;
      SP.config.masterCsvUrl = rawUrl;
      SP.config.lastMasterSync = new Date().toISOString();
      SP.config.duplicateMids = dups;

      await spSyncToSupabase('sp_master', SP.master);
      await spSyncToSupabase('sp_config', SP.config);

      if (!silent) {
        renderCurrentView();
        if (dups.length > 0) {
          showToast(`PERINGATAN ADMIN: Ditemukan ${dups.length} kode MID duplikat (${dups.slice(0, 4).join(', ')})!`, 'error');
        } else {
          showToast(`Berhasil sinkron ${parsedParts.length} sparepart dari Google Sheets!`);
        }
      }
    } catch (err) {
      if (!silent) showToast('Gagal sync GSheet Master: ' + (err.message || err), 'error');
    }
  };

  window.spSaveBackendConfig = async function (e) {
    e.preventDefault();
    if (!isAdminNS()) return showToast('Khusus Admin.', 'error');
    SP.config.masterCsvUrl = document.getElementById('spCfgMasterUrl')?.value.trim() || '';
    SP.config.gasBackendUrl = document.getElementById('spCfgGasUrl')?.value.trim() || '';
    await spSyncToSupabase('sp_config', SP.config);
    renderCurrentView();
    showToast('Konfigurasi Google Sheets & Endpoint Backend WA disimpan!');
  };

  window.spDownloadGSheetTemplate = function (which) {
    let csv = '', fname = '';
    if (which === 'master') {
      const header = 'MID,PART_NAME,DESCRIPTION,MACHINE,PHOTO_URL,STATUS';
      const rows = SP.master.map(p =>
        `"${String(p.mid).replace(/"/g, '""')}","${String(p.partName).replace(/"/g, '""')}","${String(p.description).replace(/"/g, '""')}","${String(p.machine).replace(/"/g, '""')}","${String(p.photoUrl).replace(/"/g, '""')}","${p.status}"`
      );
      csv = [header, ...rows].join('\n');
      fname = 'TEMPLATE_GSHEET_MASTER_SPAREPART_STD.csv';
    } else if (which === 'history') {
      csv = 'REQ_NO,TANGGAL_WAKTU,NAMA_PEMOHON,ID_PEMOHON,JABATAN_GRUP,KODE_MID,NAMA_DAN_DESKRIPSI_PART,JUMLAH_PERMINTAAN,ALASAN_PERMINTAAN,NAMA_ATASAN_LANGSUNG,STATUS_PERMINTAAN,STATUS_NOTIFIKASI_WA';
      fname = 'TEMPLATE_GSHEET_HISTORY_PERMINTAAN.csv';
    } else if (which === 'supervisors') {
      const header = 'ID_USER,NIK,ROLE,GRUP,NAMA_ATASAN_LANGSUNG,NO_WA_ATASAN';
      const rows = (state.users || []).map(u => {
        const sup = getSupervisorForUser(u);
        return `"${u.idUser}","${u.password}","${u.role}","${u.grup}","${sup.supervisorName}","${sup.supervisorWa}"`;
      });
      csv = [header, ...rows].join('\n');
      fname = 'TEMPLATE_GSHEET_MAPPING_ATASAN.csv';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = fname;
    a.click();
  };

  window.spOpenPartModal = function (idx = -1) {
    if (!isAdminNS()) return showToast('Hanya Admin yang berwenang mengubah Master Sparepart.', 'error');
    const p = idx >= 0 ? SP.master[idx] : { mid: '', partName: '', description: '', machine: '', photoUrl: '', status: 'AKTIF' };
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Edit Master Sparepart — MID ' + escapeHtml(p.mid) : '+ Tambah Master Sparepart Standar'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="spSavePartModal(event, ${idx})" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Kode MID *</label><input id="spFmMid" required value="${escapeAttr(p.mid)}" placeholder="18041027" class="sap-input px-3 py-2 font-mono font-bold" /></div>
          <div><label class="font-bold block mb-1">Status *</label><select id="spFmStatus" class="sap-input px-2.5 py-2 font-bold"><option value="AKTIF" ${p.status === 'AKTIF' ? 'selected' : ''}>AKTIF</option><option value="TIDAK AKTIF" ${p.status !== 'AKTIF' ? 'selected' : ''}>TIDAK AKTIF</option></select></div>
        </div>
        <div><label class="font-bold block mb-1">Nama Sparepart (PART_NAME) *</label><input id="spFmName" required value="${escapeAttr(p.partName)}" placeholder="Mim Rotary Valve Hsg APL-4S 8Ln" class="sap-input px-3 py-2" /></div>
        <div><label class="font-bold block mb-1">Deskripsi / Kegunaan (DESCRIPTION) *</label><textarea id="spFmDesc" required rows="2" class="sap-input p-2.5">${escapeHtml(p.description)}</textarea></div>
        <div><label class="font-bold block mb-1">Nama / Kode Mesin Terkait (MACHINE) *</label><input id="spFmMach" required value="${escapeAttr(p.machine)}" placeholder="Contoh: IN LIST, 3M, APL4S 25 8L, UMUM" class="sap-input px-3 py-2" /></div>
        <div><label class="font-bold block mb-1">Link Foto Sparepart (PHOTO_URL)</label><input id="spFmPhoto" type="url" value="${escapeAttr(p.photoUrl)}" placeholder="https://..." class="sap-input px-3 py-2 font-mono text-[11px]" /></div>
        <div class="flex gap-2 pt-1">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Data Master</button>
          ${idx >= 0 ? `<button type="button" onclick="spDeleteMasterPart(${idx})" class="px-3.5 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.spSavePartModal = async function (e, idx) {
    e.preventDefault();
    if (!isAdminNS()) return;
    const rec = normalizePartRow({
      mid: document.getElementById('spFmMid').value.trim(),
      partName: document.getElementById('spFmName').value.trim(),
      description: document.getElementById('spFmDesc').value.trim(),
      machine: document.getElementById('spFmMach').value.trim(),
      photoUrl: document.getElementById('spFmPhoto').value.trim(),
      status: document.getElementById('spFmStatus').value
    });
    const dupCheck = SP.master.findIndex((x, i) => i !== idx && String(x.mid).toUpperCase() === rec.mid.toUpperCase());
    if (dupCheck >= 0) {
      if (!confirm(`PERINGATAN: Kode MID "${rec.mid}" sudah digunakan oleh "${SP.master[dupCheck].partName}". Tetap simpan?`)) return;
    }
    if (idx >= 0) SP.master[idx] = rec;
    else SP.master.unshift(rec);

    await spSyncToSupabase('sp_master', SP.master);
    closeActionModal();
    renderCurrentView();
    showToast(`Master sparepart MID ${rec.mid} disimpan!`);
  };

  window.spDeleteMasterPart = async function (idx) {
    if (!isAdminNS()) return;
    const p = SP.master[idx];
    if (!p || !confirm(`Hapus MID ${p.mid} (${p.partName}) dari Master Data?`)) return;
    SP.master.splice(idx, 1);
    await spSyncToSupabase('sp_master', SP.master);
    closeActionModal();
    renderCurrentView();
    showToast(`MID ${p.mid} dihapus.`, 'info');
  };

  window.spSaveSupervisorsAll = async function () {
    if (!isAdminNS()) return showToast('Khusus Admin.', 'error');
    const nextMap = { ...SP.supervisors };
    document.querySelectorAll('[data-sp-user-row]').forEach(row => {
      const uid = row.getAttribute('data-sp-user-row');
      const supName = row.querySelector('.sp-sup-name')?.value || '';
      let supWa = (row.querySelector('.sp-sup-wa')?.value || '').replace(/[^0-9]/g, '');
      if (supWa.startsWith('08')) supWa = '62' + supWa.slice(1);
      nextMap[uid] = { supervisorId: supName, supervisorName: supName, supervisorWa: supWa };
    });
    SP.supervisors = nextMap;
    await spSyncToSupabase('sp_supervisors', SP.supervisors);
    showToast('Hubungan Pemohon -> Atasan Langsung & Nomor WhatsApp berhasil disimpan!');
    renderCurrentView();
  };

  window.spAutoFillSupervisorWa = function (rowIdx, selectedSupName) {
    const usr = (state.users || []).find(u => u.idUser === selectedSupName);
    const waInp = document.getElementById(`spSupWa_${rowIdx}`);
    if (waInp && usr && usr.phone) {
      let clean = String(usr.phone).replace(/[^0-9]/g, '');
      if (clean.startsWith('08')) clean = '62' + clean.slice(1);
      waInp.value = clean;
    }
  };

  window.spExportHistoryCsv = function () {
    if (!canSpAction('sp_act_export') && !isAdminNS()) return showToast('Akses export dikunci.', 'error');
    const list = getVisibleHistoryForCurrentUser();
    const hdr = [
      'NOMOR_PERMINTAAN', 'TANGGAL_WAKTU', 'NAMA_PEMOHON', 'ID_PEMOHON', 'JABATAN_GRUP',
      'KODE_MID', 'NAMA_DAN_DESKRIPSI_SPAREPART', 'JUMLAH_PERMINTAAN', 'ALASAN_PERMINTAAN',
      'NAMA_ATASAN_LANGSUNG', 'STATUS_PERMINTAAN', 'STATUS_NOTIFIKASI_WA'
    ];
    const rows = [];
    list.forEach(r => {
      (r.items || []).forEach(it => {
        rows.push([
          r.reqNo,
          r.createdAt,
          `"${String(r.requesterName || '').replace(/"/g, '""')}"`,
          `"${String(r.requesterId || '').replace(/"/g, '""')}"`,
          `"${String(r.requesterRole || '')} - Grup ${String(r.requesterGrup || '')}"`,
          `"${String(it.mid || '').replace(/"/g, '""')}"`,
          `"${String((it.partName || '') + ' (' + (it.description || '') + ')').replace(/"/g, '""')}"`,
          it.qty,
          `"${String(r.reason || '').replace(/"/g, '""')}"`,
          `"${String(r.supervisorName || '').replace(/"/g, '""')}"`,
          `"${String(r.status || '').replace(/"/g, '""')}"`,
          `"${String(r.waStatus || '').replace(/"/g, '""')}"`
        ].join(','));
      });
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[hdr.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `HISTORY_PERMINTAAN_SPAREPART_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  // =========================================================================
  // 6. KOMPONEN UI & LAYOUT MENU SPAREPART STD PT JEPANG
  // =========================================================================
  function getSpNavMenus() {
    return SP_SUBMENUS_META.filter(m => canSpMenu(m.id));
  }

  function wrapSparepartShell(activeView, innerHtml) {
    const menus = getSpNavMenus();
    const cartCount = SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0);
    const dupWarn = isAdminNS() && (SP.config.duplicateMids || []).length > 0;

    return `
      <div class="space-y-3.5">
        <!-- Top Navigation Bar Modul Sparepart STD PT Jepang -->
        <div class="sap-card rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
            ${menus.map(m => {
              const isAct = activeView === m.id;
              const customLbl = state.menuCms?.subMenus?.[m.id]?.label || m.label;
              const showCartPill = m.id === 'sp_catalog' && cartCount > 0;
              return `
                <button type="button" onclick="navigateTo('${m.id}')"
                  class="px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition shrink-0 ${isAct ? 'sap-shell text-white shadow-sm' : 'text-[#354A5F] hover:bg-[#F3F5F7]'}">
                  ${svgIcon(m.icon, 'w-4 h-4 shrink-0')}
                  <span>${escapeHtml(customLbl)}</span>
                  ${showCartPill ? `<span class="px-1.5 py-0.5 rounded-full bg-[#E9730C] text-white text-[10px] font-extrabold tabular-nums">${cartCount}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>
          <div class="flex items-center gap-2 shrink-0 px-1">
            <span class="hidden sm:inline text-[11px] text-[#6A6D70]">Database Aktif: <strong class="text-brand tabular-nums">${getActiveParts().length} MID</strong></span>
            ${SP.config.masterCsvUrl ? `<button type="button" onclick="spSyncMasterFromGSheet(false)" title="Perbarui dari Google Sheets" class="px-2.5 py-1.5 rounded-lg bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD] text-[11px] font-bold">↻ Sync GSheet</button>` : ''}
          </div>
        </div>

        ${dupWarn ? `
          <div class="bg-[#FDECEC] border border-[#F5B7B7] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#BB0000]">
            <div><strong>⚠ Peringatan Duplikat Kode MID (Admin):</strong> Ditemukan kode MID ganda pada Master Data: <code class="font-mono font-bold">${escapeHtml(SP.config.duplicateMids.join(', '))}</code>. Harap rapikan di Google Sheets Master.</div>
            <button type="button" onclick="SP.ui.adminSubTab='master'; navigateTo('sp_admin');" class="px-2.5 py-1 rounded bg-[#BB0000] text-white text-[11px] font-bold shrink-0">Cek Master</button>
          </div>
        ` : ''}

        ${innerHtml}
      </div>
    `;
  }

  function renderPartPhotoHtml(part, cls = 'w-full h-36') {
    const src = part.photoUrl ? part.photoUrl : makeSpPlaceholderSvg(part.mid, part.partName);
    return `
      <img src="${escapeAttr(src)}"
        alt="MID ${escapeAttr(part.mid)}"
        loading="lazy"
        onerror="spFallbackImg(this, '${escapeAttr(part.mid)}', '${escapeAttr(part.partName)}')"
        onclick="viewPhotoLightbox(this.src, 'MID ${escapeAttr(part.mid)} — ${escapeAttr(part.partName)}')"
        class="${cls} object-cover rounded-lg border border-[#DDE2E7] bg-[#F8FAFC] cursor-zoom-in shrink-0" />
    `;
  }

  // Halaman Launcher Sparepart (sp_menu)
  function viewSpLauncher() {
    const menus = getSpNavMenus();
    const myHist = getVisibleHistoryForCurrentUser();
    const failedWa = myHist.filter(r => r.waStatus === 'GAGAL').length;

    return wrapSparepartShell('sp_menu', `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="sap-card rounded-xl p-3.5">
          <div class="text-[11px] text-[#6A6D70] font-semibold">Sparepart Standar Aktif</div>
          <div class="text-2xl font-extrabold text-brand tabular-nums mt-0.5">${getActiveParts().length}</div>
        </div>
        <div class="sap-card rounded-xl p-3.5">
          <div class="text-[11px] text-[#6A6D70] font-semibold">Part Dipilih Saat Ini</div>
          <div class="text-2xl font-extrabold text-[#E9730C] tabular-nums mt-0.5">${SP.cart.length}</div>
        </div>
        <div class="sap-card rounded-xl p-3.5">
          <div class="text-[11px] text-[#6A6D70] font-semibold">Riwayat Permintaan</div>
          <div class="text-2xl font-extrabold text-[#107E3E] tabular-nums mt-0.5">${myHist.length}</div>
        </div>
        <div class="sap-card rounded-xl p-3.5">
          <div class="text-[11px] text-[#6A6D70] font-semibold">Notifikasi WA Perlu Retry</div>
          <div class="text-2xl font-extrabold ${failedWa > 0 ? 'text-[#BB0000]' : 'text-[#354A5F]'} tabular-nums mt-0.5">${failedWa}</div>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        ${menus.map(m => {
          const lbl = state.menuCms?.subMenus?.[m.id]?.label || m.label;
          const dsc = state.menuCms?.subMenus?.[m.id]?.desc || m.desc;
          return `
            <button type="button" onclick="navigateTo('${m.id}')" class="sap-card rounded-xl p-4 text-left flex flex-col gap-2.5 hover:border-[#0A6ED1] active:scale-[0.98] transition">
              <div class="w-11 h-11 rounded-xl ${m.tint} flex items-center justify-center">${svgIcon(m.icon, 'w-5 h-5')}</div>
              <div>
                <div class="font-bold text-xs text-[#22262A]">${escapeHtml(lbl)}</div>
                <div class="text-[11px] text-[#6A6D70] leading-snug mt-0.5">${escapeHtml(dsc)}</div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `);
  }

  // SUB-MENU 1: AI SPAREPART (CHATBOT + KARTU SPAREPART GROUNDED)
  function viewSpAiAssistant() {
    const activeMap = new Map(getActiveParts().map(p => [String(p.mid), p]));
    const samplePrompts = [
      'Sparepart mesin In List apa saja?',
      'Sparepart standar mesin 3M apa saja?',
      'Carikan kode MID untuk rotary valve APL-4S',
      'What are the standard parts for APK?'
    ];

    return wrapSparepartShell('sp_ai', `
      <div class="sap-card rounded-xl overflow-hidden flex flex-col" style="min-height: 540px;">
        <div class="px-4 py-3 bg-[#F8FAFC] border-b flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-[#E8F7FA] text-[#007799] flex items-center justify-center">${svgIcon('bot', 'w-5 h-5')}</div>
            <div>
              <div class="font-bold text-xs text-[#22262A]">AI Sparepart — Asisten Standar PT Jepang</div>
              <div class="text-[11px] text-[#6A6D70]">Hanya membaca database resmi (${getActiveParts().length} MID aktif) • Mendukung Bahasa Indonesia &amp; English</div>
            </div>
          </div>
          <button type="button" onclick="spClearChat()" class="px-2.5 py-1 rounded-lg border bg-white text-[11px] font-semibold text-[#6A6D70] hover:text-[#BB0000]">Bersihkan Chat</button>
        </div>

        <!-- Contoh Pertanyaan Cepat -->
        <div class="px-4 py-2 bg-[#F3F5F7] border-b flex items-center gap-1.5 overflow-x-auto">
          <span class="text-[10px] font-bold uppercase text-[#556B82] shrink-0">Contoh Tanya:</span>
          ${samplePrompts.map(q => `
            <button type="button" onclick="spAskAi(null, '${escapeAttr(q)}')"
              class="px-2.5 py-1 rounded-full bg-white border border-[#DDE2E7] hover:border-[#0A6ED1] text-[11px] font-medium text-[#354A5F] whitespace-nowrap shrink-0">
              ${escapeHtml(q)}
            </button>
          `).join('')}
        </div>

        <!-- Area Percakapan & Kartu Hasil AI -->
        <div id="spChatScrollBox" class="flex-1 p-4 space-y-3.5 overflow-y-auto max-h-[58vh] bg-[#FAFBFC]">
          ${SP.chat.map(msg => {
            if (msg.role === 'user') {
              return `
                <div class="flex justify-end">
                  <div class="max-w-md btn-brand text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs shadow-sm">
                    <div>${escapeHtml(msg.text)}</div>
                  </div>
                </div>
              `;
            }
            const resolvedCards = (msg.cards || []).map(mid => activeMap.get(String(mid))).filter(Boolean);
            return `
              <div class="flex justify-start">
                <div class="max-w-4xl w-full space-y-2.5">
                  <div class="inline-block rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs border ${msg.notFound ? 'bg-[#FEF3E8] border-[#FAD4B4] text-[#B45309] font-bold' : 'bg-white border-[#DDE2E7] text-[#22262A] shadow-sm'}">
                    ${escapeHtml(msg.text)}
                  </div>
                  ${resolvedCards.length ? `
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      ${resolvedCards.map(p => `
                        <div class="sap-card rounded-xl p-2.5 flex flex-col justify-between gap-2 bg-white">
                          <div class="space-y-2">
                            ${renderPartPhotoHtml(p, 'w-full h-32')}
                            <div>
                              <div class="flex items-center justify-between gap-1">
                                <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-mono font-extrabold text-[11px]">MID: ${escapeHtml(p.mid)}</span>
                                <span class="px-2 py-0.5 rounded bg-[#F3F5F7] text-[#354A5F] font-bold text-[10px] truncate max-w-[130px]">${escapeHtml(p.machine)}</span>
                              </div>
                              <div class="font-bold text-xs text-[#22262A] mt-1.5 leading-snug">${escapeHtml(p.partName)}</div>
                              <div class="text-[11px] text-[#6A6D70] leading-snug mt-0.5">${escapeHtml(p.description)}</div>
                            </div>
                          </div>
                          ${canSpAction('sp_act_request') ? `
                            <button type="button" onclick="spPickFromAiToRequest('${escapeAttr(p.mid)}')"
                              class="w-full py-1.5 rounded-lg border border-[#0A6ED1] text-brand hover:bg-[#EBF4FD] text-[11px] font-bold transition">
                              + Pilih ke Form Permintaan
                            </button>
                          ` : ''}
                        </div>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Input Pertanyaan AI -->
        <form onsubmit="spAskAi(event)" class="p-3 bg-white border-t flex gap-2">
          <input id="spAiInput" type="text" autocomplete="off"
            placeholder="Tanyakan MID, nama part, atau mesin (contoh: Carikan kode MID untuk sensor mesin 25)..."
            class="sap-input px-3.5 py-2.5 text-xs flex-1" />
          <button type="submit" class="px-4 py-2.5 rounded-xl btn-brand text-xs font-bold shrink-0 shadow">Tanya AI</button>
        </form>
      </div>
    `);
  }

  // SUB-MENU 2: PENCARIAN & PERMINTAAN SPAREPART MANDIRI
  function viewSpCatalogAndRequest() {
    const active = getActiveParts();
    const q = (SP.ui.searchQuery || '').toLowerCase().trim();
    const mFilter = SP.ui.machineFilter || 'ALL';

    const machineOptions = ['ALL', ...new Set(
      active.flatMap(p => String(p.machine || 'UMUM').split(/[;,]+/).map(s => s.trim()).filter(Boolean))
    )];

    const filtered = active.filter(p => {
      if (mFilter !== 'ALL') {
        const pMachs = String(p.machine || '').split(/[;,]+/).map(s => s.trim().toUpperCase());
        if (!pMachs.includes(mFilter.toUpperCase())) return false;
      }
      if (!q) return true;
      const hay = `${p.mid} ${p.partName} ${p.description} ${p.machine}`.toLowerCase();
      return q.split(/\s+/).every(tok => hay.includes(tok));
    });

    const sup = getSupervisorForUser(state.currentUser);
    const inCartMap = new Map(SP.cart.map(c => [String(c.mid), c.qty]));

    return wrapSparepartShell('sp_catalog', `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <!-- Kolom Kiri: Pencarian & Katalog Sparepart -->
        <div class="lg:col-span-8 space-y-3">
          <div class="sap-card rounded-xl p-3.5 space-y-3">
            <div class="flex flex-col sm:flex-row gap-2">
              <input type="text" value="${escapeAttr(SP.ui.searchQuery)}"
                oninput="SP.ui.searchQuery=this.value; renderCurrentView();"
                placeholder="Cari Kode MID, Nama Sparepart, Deskripsi, atau Nama/Kode Mesin..."
                class="sap-input px-3.5 py-2 text-xs flex-1" />
              <select onchange="SP.ui.machineFilter=this.value; renderCurrentView();" class="sap-input px-2.5 py-2 text-xs font-semibold sm:w-44">
                ${machineOptions.map(m => `<option value="${escapeAttr(m)}" ${mFilter === m ? 'selected' : ''}>${m === 'ALL' ? 'Semua Mesin (' + active.length + ')' : escapeHtml(m)}</option>`).join('')}
              </select>
              <div class="flex border rounded-lg overflow-hidden shrink-0">
                <button type="button" onclick="SP.ui.viewMode='CARD'; renderCurrentView();" class="px-2.5 py-1.5 text-[11px] font-bold ${SP.ui.viewMode === 'CARD' ? 'bg-[#354A5F] text-white' : 'bg-white text-[#6A6D70]'}">Kartu</button>
                <button type="button" onclick="SP.ui.viewMode='TABLE'; renderCurrentView();" class="px-2.5 py-1.5 text-[11px] font-bold ${SP.ui.viewMode === 'TABLE' ? 'bg-[#354A5F] text-white' : 'bg-white text-[#6A6D70]'}">Tabel</button>
              </div>
            </div>
            <div class="text-[11px] text-[#6A6D70]">Menampilkan <strong>${filtered.length}</strong> dari ${active.length} sparepart aktif standar perusahaan.</div>
          </div>

          ${filtered.length === 0 ? `
            <div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70] font-semibold">
              Sparepart tidak ditemukan dalam database Sparepart STD PT Jepang.
            </div>
          ` : SP.ui.viewMode === 'CARD' ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${filtered.slice(0, 60).map(p => {
                const pickedQty = inCartMap.get(String(p.mid)) || 0;
                return `
                  <div class="sap-card rounded-xl p-3 flex flex-col justify-between gap-2.5 ${pickedQty > 0 ? 'border-2 border-[#0A6ED1]' : ''}">
                    <div class="flex gap-3 items-start">
                      ${renderPartPhotoHtml(p, 'w-24 h-24')}
                      <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1 flex-wrap">
                          <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-mono font-extrabold text-[11px]">MID: ${escapeHtml(p.mid)}</span>
                          ${pickedQty > 0 ? `<span class="px-2 py-0.5 rounded-full bg-[#107E3E] text-white text-[10px] font-bold">Dipilih: ${pickedQty}</span>` : ''}
                        </div>
                        <div class="font-bold text-xs text-[#22262A] leading-snug">${escapeHtml(p.partName)}</div>
                        <div class="text-[11px] text-[#6A6D70] leading-snug line-clamp-2">${escapeHtml(p.description)}</div>
                        <div class="text-[10px] font-bold text-[#354A5F] bg-[#F3F5F7] inline-block px-2 py-0.5 rounded">Mesin: ${escapeHtml(p.machine)}</div>
                      </div>
                    </div>
                    ${canSpAction('sp_act_request') ? `
                      <button type="button" onclick="spAddToCart('${escapeAttr(p.mid)}')"
                        class="w-full py-2 rounded-lg ${pickedQty > 0 ? 'bg-[#EBF4FD] text-brand border border-[#0A6ED1]' : 'btn-brand'} text-xs font-bold active:scale-95 transition">
                        ${pickedQty > 0 ? '+ Tambah Jumlah Pilihan' : '+ Pilih Part'}
                      </button>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="sap-card rounded-xl overflow-hidden">
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs border-collapse">
                  <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                    <tr><th class="p-2.5">Foto</th><th class="p-2.5">Kode MID</th><th class="p-2.5">Nama &amp; Deskripsi</th><th class="p-2.5">Mesin</th><th class="p-2.5 text-right">Aksi</th></tr>
                  </thead>
                  <tbody class="divide-y">
                    ${filtered.slice(0, 100).map(p => {
                      const pickedQty = inCartMap.get(String(p.mid)) || 0;
                      return `
                        <tr class="hover:bg-[#F8FAFC]">
                          <td class="p-2">${renderPartPhotoHtml(p, 'w-12 h-12')}</td>
                          <td class="p-2.5 font-mono font-bold text-brand whitespace-nowrap">${escapeHtml(p.mid)}</td>
                          <td class="p-2.5"><div class="font-bold text-[#22262A]">${escapeHtml(p.partName)}</div><div class="text-[11px] text-[#6A6D70]">${escapeHtml(p.description)}</div></td>
                          <td class="p-2.5 text-[11px] font-semibold">${escapeHtml(p.machine)}</td>
                          <td class="p-2.5 text-right whitespace-nowrap">
                            ${canSpAction('sp_act_request') ? `
                              <button type="button" onclick="spAddToCart('${escapeAttr(p.mid)}')" class="px-3 py-1.5 rounded-lg ${pickedQty > 0 ? 'bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]' : 'btn-brand'} text-[11px] font-bold">
                                ${pickedQty > 0 ? `Dipilih (${pickedQty}) +` : 'Pilih Part'}
                              </button>
                            ` : '-'}
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `}
        </div>

        <!-- Kolom Kanan: Form Permintaan Sparepart -->
        <div class="lg:col-span-4 sap-card rounded-xl overflow-hidden lg:sticky lg:top-20">
          <div class="px-4 py-3 sap-shell text-white flex items-center justify-between">
            <span class="font-bold text-xs">Form Permintaan Sparepart</span>
            <span class="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold tabular-nums">${SP.cart.length} Item</span>
          </div>
          <form onsubmit="spOpenConfirmSummary(event)" class="p-4 space-y-3 text-xs">
            <div class="bg-[#F8FAFC] border rounded-lg p-2.5 text-[11px] space-y-0.5">
              <div>Pemohon: <strong>${escapeHtml(state.currentUser.idUser)}</strong> (${escapeHtml(state.currentUser.grup)})</div>
              <div>Atasan Tujuan WA: <strong class="text-brand">${escapeHtml(sup.supervisorName)}</strong></div>
            </div>

            ${SP.cart.length === 0 ? `
              <div class="border-2 border-dashed border-[#DDE2E7] rounded-xl p-6 text-center text-[#6A6D70] text-[11px]">
                Belum ada sparepart yang dipilih. Klik tombol <strong>Pilih Part</strong> pada daftar sparepart.
              </div>
            ` : `
              <div class="divide-y border rounded-xl max-h-64 overflow-y-auto bg-white">
                ${SP.cart.map(it => `
                  <div class="p-2.5 flex items-center justify-between gap-2">
                    <div class="min-w-0 flex-1">
                      <div class="font-mono font-bold text-brand text-[10px]">MID: ${escapeHtml(it.mid)}</div>
                      <div class="font-bold text-[#22262A] truncate text-[11px]">${escapeHtml(it.partName)}</div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <input type="number" min="1" max="9999" value="${it.qty}"
                        onchange="spUpdateCartQty('${escapeAttr(it.mid)}', this.value)"
                        class="sap-input w-16 px-2 py-1 text-center font-bold tabular-nums text-xs" />
                      <button type="button" onclick="spRemoveFromCart('${escapeAttr(it.mid)}')" class="text-[#BB0000] font-bold px-1.5 py-1 hover:bg-[#FDECEC] rounded">✕</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}

            <div>
              <label class="block font-bold text-[#354A5F] mb-1">Alasan / Keperluan Permintaan Sparepart *</label>
              <textarea id="spReqReasonInput" required rows="3"
                oninput="SP.ui.requestReason=this.value"
                placeholder="Contoh: Penggantian rotary valve aus pada mesin APL4S 21 8L untuk jadwal maintenance..."
                class="sap-input p-2.5 text-xs">${escapeHtml(SP.ui.requestReason)}</textarea>
            </div>

            <button type="submit" ${SP.cart.length === 0 ? 'disabled' : ''}
              class="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wide shadow ${SP.cart.length === 0 ? 'bg-slate-200 text-slate-500 cursor-not-allowed' : 'bg-[#107E3E] hover:bg-[#0D6832] text-white'}">
              Lihat Ringkasan &amp; Ajukan Permintaan
            </button>
          </form>
        </div>
      </div>
    `);
  }

  // SUB-MENU 3: HISTORY PERMINTAAN SPAREPART
  function spWaBadgeHtml(waSt) {
    if (waSt === 'TERKIRIM') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]">WA Terkirim</span>`;
    if (waSt === 'GAGAL') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FDECEC] text-[#BB0000] border border-[#F5B7B7]">WA Gagal</span>`;
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3E8] text-[#E9730C] border border-[#FAD4B4]">${escapeHtml(waSt || 'Pending')}</span>`;
  }

  function spReqStatusBadgeHtml(st) {
    const up = String(st || '').toUpperCase();
    if (up.includes('DISETUJUI') || up.includes('SELESAI')) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]">${escapeHtml(st)}</span>`;
    if (up.includes('DITOLAK')) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FDECEC] text-[#BB0000] border border-[#F5B7B7]">${escapeHtml(st)}</span>`;
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EBF4FD] text-brand border border-[#B3D7FF]">${escapeHtml(st || 'Menunggu Tindak Lanjut')}</span>`;
  }

  window.spOpenRequestDetailModal = function (reqNo) {
    const r = getVisibleHistoryForCurrentUser().find(x => x.reqNo === reqNo);
    if (!r) return;
    const u = state.currentUser;
    const canFollowUp = isAdminNS(u) || ((r.supervisorName === u.idUser || r.supervisorId === u.idUser) && canSpAction('sp_act_approve_status'));
    const canRetry = r.waStatus === 'GAGAL' && (isAdminNS(u) || canSpAction('sp_act_retry_wa'));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Detail Permintaan Sparepart — ${escapeHtml(r.reqNo)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <div class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2 bg-[#F8FAFC] border rounded-xl p-3">
          <div><span class="text-[10px] text-[#6A6D70] block">Nomor Permintaan</span><strong class="font-mono text-brand">${escapeHtml(r.reqNo)}</strong></div>
          <div><span class="text-[10px] text-[#6A6D70] block">Tanggal &amp; Waktu</span><strong>${fmtDate(r.createdAt)}</strong></div>
          <div><span class="text-[10px] text-[#6A6D70] block">Nama Pemohon</span><strong>${escapeHtml(r.requesterName)}</strong></div>
          <div><span class="text-[10px] text-[#6A6D70] block">ID &amp; Jabatan/Grup</span><strong>${escapeHtml(r.requesterId)} • ${escapeHtml(r.requesterRole)} (${escapeHtml(r.requesterGrup)})</strong></div>
          <div><span class="text-[10px] text-[#6A6D70] block">Atasan Langsung</span><strong>${escapeHtml(r.supervisorName)}</strong></div>
          <div><span class="text-[10px] text-[#6A6D70] block">Status Notifikasi WA</span>${spWaBadgeHtml(r.waStatus)}</div>
        </div>

        ${r.waNote ? `<div class="text-[11px] px-3 py-2 rounded-lg ${r.waStatus === 'GAGAL' ? 'bg-[#FDECEC] text-[#BB0000]' : 'bg-[#EAF8F0] text-[#107E3E]'}"><strong>Log WhatsApp:</strong> ${escapeHtml(r.waNote)}</div>` : ''}

        <div class="border rounded-xl overflow-hidden">
          <div class="bg-[#F5F6F7] px-3 py-2 font-bold text-[11px] border-b">Item Sparepart (${(r.items || []).length} Jenis • Total Qty: ${r.totalQty || 0})</div>
          <div class="divide-y max-h-56 overflow-y-auto">
            ${(r.items || []).map(it => `
              <div class="p-2.5 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-mono font-bold text-brand text-[11px]">MID: ${escapeHtml(it.mid)}</div>
                  <div class="font-bold text-[#22262A]">${escapeHtml(it.partName)}</div>
                  <div class="text-[11px] text-[#6A6D70]">${escapeHtml(it.description)} • Mesin: ${escapeHtml(it.machine || '-')}</div>
                </div>
                <span class="px-2.5 py-1 rounded bg-[#EBF4FD] text-brand font-extrabold tabular-nums">Qty: ${it.qty}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3">
          <div class="text-[10px] font-bold uppercase text-[#E9730C]">Alasan Permintaan:</div>
          <div class="mt-0.5 text-[#22262A]">${escapeHtml(r.reason)}</div>
        </div>

        ${canFollowUp ? `
          <div class="border-t pt-3 space-y-1.5">
            <div class="text-[11px] font-bold text-[#354A5F]">Tindak Lanjut Atasan / Admin:</div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="spUpdateRequestStatus('${escapeAttr(r.reqNo)}', 'Disetujui Atasan'); closeActionModal();" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white font-bold">✓ Setujui</button>
              <button type="button" onclick="spUpdateRequestStatus('${escapeAttr(r.reqNo)}', 'Sedang Diproses Gudang'); closeActionModal();" class="flex-1 py-2 rounded-lg btn-brand font-bold">Diproses</button>
              <button type="button" onclick="spUpdateRequestStatus('${escapeAttr(r.reqNo)}', 'Ditolak / Revisi'); closeActionModal();" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Tolak</button>
            </div>
          </div>
        ` : ''}

        ${canRetry ? `
          <button type="button" onclick="closeActionModal(); spRetryWhatsApp('${escapeAttr(r.reqNo)}');" class="w-full py-2.5 rounded-xl bg-[#E9730C] text-white font-bold">
            ↻ Kirim Ulang Notifikasi WhatsApp (Tanpa Duplikat Nomor)
          </button>
        ` : ''}
      </div>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  function viewSpHistory() {
    const visible = getVisibleHistoryForCurrentUser();
    const q = (SP.ui.historySearch || '').toLowerCase().trim();
    const wf = SP.ui.historyWaFilter || 'ALL';

    const rows = visible.filter(r => {
      if (wf !== 'ALL' && r.waStatus !== wf) return false;
      if (!q) return true;
      const itemStr = (r.items || []).map(i => `${i.mid} ${i.partName} ${i.description}`).join(' ');
      return `${r.reqNo} ${r.requesterName} ${r.requesterId} ${r.supervisorName} ${r.reason} ${itemStr}`.toLowerCase().includes(q);
    });

    const isSup = isUserSupervisorOfSomeone(state.currentUser);
    const scopeLabel = isAdminNS()
      ? 'Menampilkan seluruh riwayat permintaan (Mode Admin)'
      : isSup
        ? 'Menampilkan riwayat permintaan Anda & bawahan langsung Anda (Mode Atasan)'
        : 'Menampilkan riwayat permintaan milik Anda';

    return wrapSparepartShell('sp_history', `
      <div class="sap-card rounded-xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
          <div>
            <h2 class="font-bold text-sm text-[#354A5F]">History Permintaan Sparepart (${rows.length})</h2>
            <p class="text-[11px] text-[#6A6D70]">${escapeHtml(scopeLabel)}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            ${(canSpAction('sp_act_export') || isAdminNS()) ? `
              <button type="button" onclick="spExportHistoryCsv()" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold flex items-center gap-1.5">
                ${svgIcon('dl', 'w-3.5 h-3.5')} <span>Export CSV</span>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="flex flex-col sm:flex-row gap-2">
          <input type="text" value="${escapeAttr(SP.ui.historySearch)}"
            oninput="SP.ui.historySearch=this.value; renderCurrentView();"
            placeholder="Cari No. Permintaan (REQ-...), MID, Nama Part, atau Pemohon..."
            class="sap-input px-3 py-2 text-xs flex-1" />
          <div class="flex gap-1">
            ${[['ALL', 'Semua WA'], ['TERKIRIM', 'WA Terkirim'], ['GAGAL', 'WA Gagal']].map(([k, lbl]) => `
              <button type="button" onclick="SP.ui.historyWaFilter='${k}'; renderCurrentView();"
                class="px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap ${wf === k ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">
                ${lbl}
              </button>
            `).join('')}
          </div>
        </div>

        ${rows.length === 0 ? `
          <div class="p-8 text-center text-xs text-[#6A6D70]">Belum ada riwayat Permintaan Sparepart.</div>
        ` : `
          <div class="space-y-2.5">
            ${rows.map(r => {
              const canRetry = r.waStatus === 'GAGAL' && (isAdminNS() || canSpAction('sp_act_retry_wa'));
              const isRetrying = SP.ui.retryingReqNo === r.reqNo;
              return `
                <div class="border rounded-xl p-3.5 bg-white hover:bg-[#FAFBFC] space-y-2 text-xs">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-mono font-extrabold text-sm text-brand">${escapeHtml(r.reqNo)}</span>
                      <span class="text-[11px] text-[#6A6D70]">• ${fmtDate(r.createdAt)}</span>
                      ${spReqStatusBadgeHtml(r.status)}
                      ${spWaBadgeHtml(r.waStatus)}
                    </div>
                    <div class="flex items-center gap-1.5">
                      ${canRetry ? `
                        <button type="button" ${isRetrying ? 'disabled' : ''} onclick="spRetryWhatsApp('${escapeAttr(r.reqNo)}')"
                          class="px-2.5 py-1 rounded-lg bg-[#FEF3E8] border border-[#E9730C] text-[#E9730C] font-bold text-[11px]">
                          ${isRetrying ? 'Mengirim...' : '↻ Kirim Ulang WA'}
                        </button>
                      ` : ''}
                      <button type="button" onclick="spOpenRequestDetailModal('${escapeAttr(r.reqNo)}')"
                        class="px-3 py-1 rounded-lg border border-[#0A6ED1] text-brand font-bold text-[11px]">
                        Detail
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-[#F8FAFC] rounded-lg p-2.5">
                    <div><span class="text-[#6A6D70]">Pemohon:</span> <strong>${escapeHtml(r.requesterName)}</strong> (${escapeHtml(r.requesterRole)} • Grup ${escapeHtml(r.requesterGrup)})</div>
                    <div><span class="text-[#6A6D70]">Atasan Langsung:</span> <strong>${escapeHtml(r.supervisorName)}</strong></div>
                    <div><span class="text-[#6A6D70]">Total Permintaan:</span> <strong>${(r.items || []).length} Jenis Part (${r.totalQty || 0} pcs)</strong></div>
                  </div>

                  <div class="flex flex-wrap gap-1.5">
                    ${(r.items || []).map(it => `
                      <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-[#22262A] text-[11px]">
                        <strong class="font-mono text-brand">${escapeHtml(it.mid)}</strong> — ${escapeHtml(it.partName)} <strong>(x${it.qty})</strong>
                      </span>
                    `).join('')}
                  </div>
                  <div class="text-[11px] text-[#556B82]"><strong>Alasan:</strong> ${escapeHtml(r.reason)}</div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `);
  }

  // SUB-MENU 4: PANEL ADMIN SPAREPART (GSHEET, MASTER DATA & MAPPING ATASAN)
  function viewSpAdminConfig() {
    if (!isAdminNS()) {
      return wrapSparepartShell('sp_admin', `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin.</div>`);
    }
    const tab = SP.ui.adminSubTab || 'gsheet';
    const mq = (SP.ui.masterSearch || '').toLowerCase().trim();
    const filteredMaster = SP.master
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => !mq || `${p.mid} ${p.partName} ${p.description} ${p.machine} ${p.status}`.toLowerCase().includes(mq));

    const supervisorCandidates = (state.users || []).filter(u => ['STAFF', 'PLANNER', 'ADMIN'].includes(getNormalizedRole(u)));

    return wrapSparepartShell('sp_admin', `
      <div class="sap-card rounded-xl overflow-hidden">
        <div class="flex border-b bg-[#F5F6F7] p-1 gap-1 overflow-x-auto">
          <button type="button" onclick="SP.ui.adminSubTab='gsheet'; renderCurrentView();" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'gsheet' ? 'bg-white text-brand shadow-sm' : 'text-[#6A6D70]'}">1. Integrasi Google Sheets &amp; Backend WA</button>
          <button type="button" onclick="SP.ui.adminSubTab='master'; renderCurrentView();" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'master' ? 'bg-white text-[#107E3E] shadow-sm' : 'text-[#6A6D70]'}">2. Master Data Sparepart (${SP.master.length})</button>
          <button type="button" onclick="SP.ui.adminSubTab='supervisors'; renderCurrentView();" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'supervisors' ? 'bg-white text-[#5D36FF] shadow-sm' : 'text-[#6A6D70]'}">3. Mapping Atasan Langsung &amp; No. WA</button>
        </div>

        ${tab === 'gsheet' ? `
          <form onsubmit="spSaveBackendConfig(event)" class="p-4 space-y-4 text-xs">
            <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-3.5 space-y-2">
              <div class="font-bold text-brand">Turunkan Struktur Google Sheets Baru (3 Tab Terintegrasi)</div>
              <p class="text-[11px] text-[#22262A]">Unduh template CSV di bawah ini untuk membuat Spreadsheet baru yang rapi, atau pasang file <code>sparepart-gas-backend.gs</code> pada menu <strong>Extensions → Apps Script</strong> di Google Sheets baru Anda agar pembuatan tab dan pengiriman WhatsApp berjalan otomatis tanpa mengekspos API Key di kode frontend.</p>
              <div class="flex flex-wrap gap-2 pt-1">
                <button type="button" onclick="spDownloadGSheetTemplate('master')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ 1. CSV MASTER_SPAREPART</button>
                <button type="button" onclick="spDownloadGSheetTemplate('history')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ 2. CSV HISTORY_PERMINTAAN</button>
                <button type="button" onclick="spDownloadGSheetTemplate('supervisors')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ 3. CSV MAPPING_ATASAN</button>
              </div>
            </div>

            <div class="space-y-3 bg-[#F8FAFC] border rounded-xl p-4">
              <div>
                <label class="font-bold block mb-1">URL Google Sheets Master Sparepart (Link Sheet / Publish CSV) *</label>
                <div class="text-[11px] text-[#6A6D70] mb-1">Kolom wajib: <code>MID, PART_NAME, DESCRIPTION, MACHINE, PHOTO_URL, STATUS</code> (juga mendukung format katalog <code>IMAGE, MID, DESCRIPTION, KEGUNAAN</code>).</div>
                <div class="flex flex-col sm:flex-row gap-2">
                  <input id="spCfgMasterUrl" type="url" value="${escapeAttr(SP.config.masterCsvUrl || '')}"
                    placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                    class="sap-input px-3 py-2 flex-1 font-mono text-[11px]" />
                  <button type="button" onclick="spSyncMasterFromGSheet(false)" class="px-4 py-2 rounded-lg bg-[#107E3E] text-white font-bold shrink-0">↻ Tarik &amp; Sync Master</button>
                </div>
                ${SP.config.lastMasterSync ? `<div class="text-[10px] text-[#107E3E] mt-1 font-semibold">Terakhir disinkronkan: ${fmtDate(SP.config.lastMasterSync)}</div>` : ''}
              </div>

              <div class="border-t pt-3">
                <label class="font-bold block mb-1">URL Endpoint Backend Google Apps Script (Simpan History GSheet + Kirim WA Otomatis)</label>
                <div class="text-[11px] text-[#6A6D70] mb-1">Token WhatsApp Gateway disimpan aman di dalam <strong>Script Properties</strong> Google Apps Script (tidak pernah diekspos di browser/frontend).</div>
                <input id="spCfgGasUrl" type="url" value="${escapeAttr(SP.config.gasBackendUrl || '')}"
                  placeholder="https://script.google.com/macros/s/XXXX/exec"
                  class="sap-input px-3 py-2 font-mono text-[11px]" />
              </div>

              <button type="submit" class="px-5 py-2.5 rounded-xl btn-brand font-bold">Simpan Konfigurasi Integrasi</button>
            </div>
          </form>
        ` : tab === 'master' ? `
          <div class="p-4 space-y-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <input type="text" value="${escapeAttr(SP.ui.masterSearch)}"
                oninput="SP.ui.masterSearch=this.value; renderCurrentView();"
                placeholder="Cari MID, Nama Part, Mesin, Status..."
                class="sap-input px-3 py-2 text-xs max-w-xs" />
              <div class="flex gap-2">
                <button type="button" onclick="spOpenPartModal(-1)" class="px-3.5 py-2 rounded-lg btn-brand font-bold">+ Tambah Sparepart</button>
              </div>
            </div>
            <div class="overflow-x-auto border rounded-xl max-h-[60vh] overflow-y-auto">
              <table class="w-full text-left border-collapse">
                <thead class="bg-[#F5F6F7] border-b sticky top-0 text-[11px] uppercase text-[#556B82]">
                  <tr><th class="p-2.5">Foto</th><th class="p-2.5">MID</th><th class="p-2.5">Nama Part &amp; Deskripsi</th><th class="p-2.5">Mesin</th><th class="p-2.5">Status</th><th class="p-2.5 text-right">Aksi</th></tr>
                </thead>
                <tbody class="divide-y">
                  ${filteredMaster.slice(0, 150).map(({ p, idx }) => {
                    const isDup = (SP.config.duplicateMids || []).includes(p.mid);
                    return `
                      <tr class="hover:bg-[#F8FAFC] ${isDup ? 'bg-[#FDECEC]/50' : ''}">
                        <td class="p-2">${renderPartPhotoHtml(p, 'w-11 h-11')}</td>
                        <td class="p-2.5 font-mono font-bold text-brand whitespace-nowrap">${escapeHtml(p.mid)} ${isDup ? '<span class="text-[#BB0000]" title="MID Duplikat">⚠</span>' : ''}</td>
                        <td class="p-2.5"><div class="font-bold">${escapeHtml(p.partName)}</div><div class="text-[11px] text-[#6A6D70]">${escapeHtml(p.description)}</div></td>
                        <td class="p-2.5 font-semibold">${escapeHtml(p.machine)}</td>
                        <td class="p-2.5"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'AKTIF' ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-slate-200 text-slate-600'}">${escapeHtml(p.status)}</span></td>
                        <td class="p-2.5 text-right"><button type="button" onclick="spOpenPartModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Edit</button></td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <div class="p-4 space-y-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="font-bold text-[#354A5F]">Pengaturan Hubungan Pemohon → Atasan Langsung &amp; Nomor WhatsApp Atasan</div>
                <div class="text-[11px] text-[#6A6D70]">Format nomor WA gunakan kode negara tanpa tanda + (contoh: <code>628123456789</code>).</div>
              </div>
              <button type="button" onclick="spSaveSupervisorsAll()" class="px-4 py-2 rounded-xl btn-brand font-bold shadow">Simpan Semua Mapping Atasan</button>
            </div>
            <div class="overflow-x-auto border rounded-xl max-h-[60vh] overflow-y-auto">
              <table class="w-full text-left border-collapse">
                <thead class="bg-[#F5F6F7] border-b sticky top-0 text-[11px] uppercase text-[#556B82]">
                  <tr><th class="p-2.5">Nama Pengguna (ID User)</th><th class="p-2.5">Role / Grup</th><th class="p-2.5">Atasan Langsung</th><th class="p-2.5">Nomor WhatsApp Atasan (628...)</th></tr>
                </thead>
                <tbody class="divide-y">
                  ${(state.users || []).map((u, idx) => {
                    const cur = getSupervisorForUser(u);
                    return `
                      <tr data-sp-user-row="${escapeAttr(u.idUser)}" class="hover:bg-[#F8FAFC]">
                        <td class="p-2.5"><div class="font-bold">${escapeHtml(u.idUser)}</div><div class="text-[10px] text-[#6A6D70] font-mono">NIK: ${escapeHtml(u.password)}</div></td>
                        <td class="p-2.5"><span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold text-[10px]">${escapeHtml(u.role)} • ${escapeHtml(u.grup)}</span></td>
                        <td class="p-2">
                          <select onchange="spAutoFillSupervisorWa(${idx}, this.value)" class="sp-sup-name sap-input px-2.5 py-1.5 text-xs font-semibold">
                            ${supervisorCandidates.map(s => `<option value="${escapeAttr(s.idUser)}" ${cur.supervisorName === s.idUser ? 'selected' : ''}>${escapeHtml(s.idUser)} (${escapeHtml(s.role)} ${escapeHtml(s.grup)})</option>`).join('')}
                            ${!supervisorCandidates.some(s => s.idUser === cur.supervisorName) && cur.supervisorName ? `<option value="${escapeAttr(cur.supervisorName)}" selected>${escapeHtml(cur.supervisorName)}</option>` : ''}
                          </select>
                        </td>
                        <td class="p-2">
                          <input id="spSupWa_${idx}" type="text" value="${escapeAttr(cur.supervisorWa || '')}" placeholder="62812..." class="sp-sup-wa sap-input px-2.5 py-1.5 text-xs font-mono" />
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `}
      </div>
    `);
  }

  // =========================================================================
  // 7. TABEL HAK AKSES ROLE SPAREPART DI ADMIN PANEL (ATURAN MENU & ROLE)
  // =========================================================================
  function renderSpRbacMatrixHtml() {
    ensureSpPerms();
    return `
      <div id="spRbacTablesBox" class="space-y-4">
        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#EBF4FD] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Sub-Menu Sparepart STD PT Jepang</th>
                ${SP_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${SP_SUBMENUS_META.map(x => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(state.menuCms?.subMenus?.[x.id]?.label || x.label)} ${x.adminOnly ? '<span class="text-[10px] text-[#BB0000]">(Khusus Admin)</span>' : ''}</td>
                  ${SP_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox"
                        ${x.adminOnly ? (r === 'ADMIN' ? 'checked disabled' : 'disabled') : ((state.perms[r]?.spMenus || []).includes(x.id) ? 'checked' : '')}
                        onchange="togglePerm('${r}','spMenus','${x.id}',this.checked)"
                        class="w-4 h-4 accent-[#0A6ED1]" />
                    </td>
                  `).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#E8F7FA] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Tombol &amp; Hak Aksi Sparepart</th>
                ${SP_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${SP_ACTIONS_META.map(a => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(a.label)}</td>
                  ${SP_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox"
                        ${a.id === 'sp_act_manage_master' ? (r === 'ADMIN' ? 'checked disabled' : 'disabled') : ((state.perms[r]?.spActions || []).includes(a.id) ? 'checked' : '')}
                        onchange="togglePerm('${r}','spActions','${a.id}',this.checked)"
                        class="w-4 h-4 accent-[#007799]" />
                    </td>
                  `).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (typeof window.resetPermsDefault === 'function') {
    const _origResetSp = window.resetPermsDefault;
    window.resetPermsDefault = function () {
      _origResetSp();
      SP_ROLES.forEach(r => {
        if (state.perms[r] && DEFAULT_SP_PERMS[r]) {
          state.perms[r].spMenus = [...DEFAULT_SP_PERMS[r].spMenus];
          state.perms[r].spActions = [...DEFAULT_SP_PERMS[r].spActions];
        }
      });
      safeSet(KEYS.PERMS, state.perms);
      if (typeof pushToCloud === 'function') pushToCloud('set_config', { key: 'perms', value: state.perms });
      renderCurrentView();
    };
  }

  // =========================================================================
  // 8. HOOK NAVIGASI UTAMA, HEADER, BADGE & FORM EDITING LOCK
  // =========================================================================
  const _origOpenMainSp = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'sparepart') {
      spLoadFromSupabase(true);
      navigateTo('sp_menu');
      return;
    }
    _origOpenMainSp(modId, label);
  };

  const _origGetBackSp = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'sp_menu') return 'home';
    if (String(v || '').startsWith('sp_')) return 'sp_menu';
    return _origGetBackSp(v);
  };

  const _origNavSp = navigateTo;
  navigateTo = function (view, extra = null) {
    const v = String(view || '').trim();
    if (state.currentUser && SP_SUBMENUS_META.some(m => m.id === v) && !canSpMenu(v)) {
      return showToast('Akses sub-menu Sparepart ini tidak diaktifkan untuk role Anda.', 'error');
    }
    return _origNavSp(view, extra);
  };

  const _origIsEditingSp = isUserEditingForm;
  isUserEditingForm = function () {
    const v = state.currentView || '';
    if (v === 'sp_ai' || v === 'sp_catalog' || v === 'sp_admin') return true;
    return _origIsEditingSp();
  };

  const _origBadgesSp = getAllBadges;
  getAllBadges = function () {
    const b = _origBadgesSp();
    const u = state.currentUser;
    if (!u) return b;
    // Badge merah personal pada tile SPAREPART:
    // - Untuk Atasan: jumlah permintaan bawahan langsung yang masih "Menunggu Tindak Lanjut Atasan"
    // - Untuk Admin: jumlah permintaan yang WA-nya GAGAL + yang menunggu tindak lanjut Admin
    const myName = (u.idUser || '').trim().toLowerCase();
    const pendingForMeAsSup = (SP.history || []).filter(r =>
      String(r.supervisorName || '').trim().toLowerCase() === myName &&
      String(r.status || '').toUpperCase().includes('MENUNGGU')
    ).length;
    const failedWaForAdmin = isAdminNS(u) ? (SP.history || []).filter(r => r.waStatus === 'GAGAL').length : 0;
    b.sparepart = pendingForMeAsSup + failedWaForAdmin;
    return b;
  };

  const _origChromeSp = renderChrome;
  renderChrome = function () {
    _origChromeSp();
    if (!state.currentUser) return;
    const spTitles = {
      sp_menu: ['Sparepart STD PT Jepang', 'AI Sparepart, Katalog Standar MID & Permintaan Part'],
      sp_ai: ['AI Sparepart — STD PT Jepang', 'Asisten Pencarian MID & Sparepart Mesin'],
      sp_catalog: ['Pencarian & Permintaan Sparepart', 'Sparepart STD PT Jepang'],
      sp_history: ['History Permintaan Sparepart', 'Riwayat & Status Notifikasi WhatsApp'],
      sp_admin: ['Master & Konfigurasi Sparepart', 'Admin Sparepart STD PT Jepang']
    };
    if (spTitles[state.currentView]) {
      const [t, sub] = spTitles[state.currentView];
      const back = getBackTarget(state.currentView);
      document.getElementById('topBarLeft').innerHTML = `
        <button type="button" onclick="navigateTo('${back}')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('back', 'w-4 h-4')}</button>
        <button type="button" onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('home', 'w-4 h-4')}</button>
        <div class="min-w-0 leading-tight pl-1"><div class="font-bold text-sm truncate">${escapeHtml(t)}</div><div class="text-[10px] text-slate-300 truncate">${escapeHtml(sub)}</div></div>
      `;
      if (typeof applyBrandLogoToDom === 'function') applyBrandLogoToDom();
    }
  };

  const _origRenderSp = renderCurrentView;
  renderCurrentView = function () {
    const v = state.currentView || '';
    const el = document.getElementById('appContainer');
    if (state.currentUser && v.startsWith('sp_') && el) {
      if (v === 'sp_menu') el.innerHTML = viewSpLauncher();
      else if (v === 'sp_ai') el.innerHTML = viewSpAiAssistant();
      else if (v === 'sp_catalog') el.innerHTML = viewSpCatalogAndRequest();
      else if (v === 'sp_history') el.innerHTML = viewSpHistory();
      else if (v === 'sp_admin') el.innerHTML = viewSpAdminConfig();
      return;
    }
    _origRenderSp();

    // Sisipkan tabel RBAC Sparepart di halaman Admin -> Aturan Menu & Role
    if (state.currentUser && v === 'admin_panel' && state.adminTab === 'rules' && isAdminNS()) {
      const container = document.getElementById('appContainer');
      if (container && !document.getElementById('spRbacTablesBox')) {
        const resetBtn = container.querySelector('button[onclick*="resetPermsDefault"]');
        if (resetBtn) resetBtn.insertAdjacentHTML('beforebegin', renderSpRbacMatrixHtml());
      }
    }
  };

  // Sinkronisasi awal dari Supabase & Google Sheets Master (bila URL sudah diatur Admin)
  setTimeout(async () => {
    await spLoadFromSupabase(true);
    if (SP.config.masterCsvUrl) {
      spSyncMasterFromGSheet(true);
    }
  }, 950);
})();
