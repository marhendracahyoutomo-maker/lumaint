// Build: 2026-12-27b MO PROJECT — EWO-Style Tile Launcher + Wadah Admin & Wadah MO
// =========================================================================
// LUMAINT — MODUL MO PROJECT TERPADU (JO PROJECT, AM RECURRING, HISTORY, TV)
// File: mo-project-module.js
// =========================================================================
(function () {
  if (typeof state === 'undefined') return;

  const MP_KEYS = {
    JO: 'lumaint_mp_jo_v1',
    AM_MASTERS: 'lumaint_mp_am_masters_v1',
    AM_TICKETS: 'lumaint_mp_am_tickets_v1',
    CONFIG: 'lumaint_mp_config_v1'
  };

  const MP_ROLES = ['OPERATOR', 'MO', 'STAFF', 'PLANNER', 'ADMIN'];

  // Struktur Sub-Menu ala EWO & AM (Grid Kartu Rapi + Wadah Admin + Wadah MO)
  const MP_SUBMENUS_META = [
    { id: 'mp_jo_input', label: 'Input Notifikasi JO', desc: 'Ajukan Job Order Project baru', icon: 'file', tint: 'bg-[#FDECEC] text-[#BB0000]' },
    { id: 'mp_admin_queue', label: 'Wadah Tiket Admin', desc: 'Antrean review, assign PIC & verifikasi', icon: 'inbox', tint: 'bg-[#EBF4FD] text-[#0A6ED1]' },
    { id: 'mp_mo_wo', label: 'Wadah Work Order MO', desc: 'Tugas JO & AM saya, checklist & selesai', icon: 'wrench', tint: 'bg-[#F2EEFF] text-[#5D36FF]' },
    { id: 'mp_am_master', label: 'Jadwal & Master AM', desc: 'Master mesin, auto-generate & rotasi', icon: 'calendar', tint: 'bg-[#FEF3E8] text-[#E9730C]' },
    { id: 'mp_dashboard', label: 'Dashboard & KPI', desc: 'Progres JO/AM, terlambat & tim MO', icon: 'chart', tint: 'bg-[#E8F7FA] text-[#007799]' },
    { id: 'mp_history', label: 'History MO Project', desc: 'Arsip lengkap JO & AM + Export CSV', icon: 'history', tint: 'bg-[#EAF8F0] text-[#107E3E]' }
  ];

  const MP_ACTIONS_META = [
    { id: 'mp_act_create_jo', label: 'Buat Input Notifikasi JO Project' },
    { id: 'mp_act_review_jo', label: 'Review, Approve, Assign PIC & Verifikasi (Admin/Staff)' },
    { id: 'mp_act_exec_mo', label: 'Eksekusi JO/AM, Checklist & Lapor Selesai (MO)' },
    { id: 'mp_act_order_part', label: 'Tombol ORDER Sparepart dari Tiket JO/AM' },
    { id: 'mp_act_manage_am', label: 'Kelola Master AM, Generate & Rotasi Jadwal (Admin/Staff)' },
    { id: 'mp_act_export', label: 'Export CSV History MO Project' },
    { id: 'mp_act_tv', label: 'Akses Display TV MO Project' }
  ];

  const DEFAULT_MP_PERMS = {
    OPERATOR: {
      mpMenus: ['mp_jo_input', 'mp_dashboard', 'mp_history'],
      mpActions: ['mp_act_create_jo', 'mp_act_tv']
    },
    MO: {
      mpMenus: ['mp_jo_input', 'mp_mo_wo', 'mp_dashboard', 'mp_history'],
      mpActions: ['mp_act_create_jo', 'mp_act_exec_mo', 'mp_act_order_part', 'mp_act_tv']
    },
    STAFF: {
      mpMenus: ['mp_jo_input', 'mp_admin_queue', 'mp_mo_wo', 'mp_am_master', 'mp_dashboard', 'mp_history'],
      mpActions: ['mp_act_create_jo', 'mp_act_review_jo', 'mp_act_order_part', 'mp_act_manage_am', 'mp_act_export', 'mp_act_tv']
    },
    PLANNER: {
      mpMenus: ['mp_jo_input', 'mp_admin_queue', 'mp_am_master', 'mp_dashboard', 'mp_history'],
      mpActions: ['mp_act_create_jo', 'mp_act_review_jo', 'mp_act_manage_am', 'mp_act_export', 'mp_act_tv']
    },
    ADMIN: {
      mpMenus: ['mp_jo_input', 'mp_admin_queue', 'mp_mo_wo', 'mp_am_master', 'mp_dashboard', 'mp_history'],
      mpActions: ['mp_act_create_jo', 'mp_act_review_jo', 'mp_act_exec_mo', 'mp_act_order_part', 'mp_act_manage_am', 'mp_act_export', 'mp_act_tv']
    }
  };

  const JO_STATUSES = [
    'Open', 'Waiting Review', 'Approved', 'Assigned', 'On Progress', 'Pending', 'Completed', 'Verified', 'Closed'
  ];
  const JO_CATEGORIES = ['Perbaikan Mekanik', 'Perbaikan Elektrik / PLC', 'Modifikasi Mesin', 'Fabrikasi / Las', 'Overhaul', 'Improvement / Kaizen', 'Safety / K3'];
  const JO_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

  // =========================================================================
  // 1. DEFAULT DATA & STATE (KOMPATIBEL 100% DENGAN VERSI SEBELUMNYA)
  // =========================================================================
  function buildDefaultAmMasters() {
    const uniq = new Map();
    (state.machines || []).forEach((m, idx) => {
      const name = String(m.nama || '').trim();
      if (!name || uniq.has(name)) return;
      const dayOfMonth = (idx % 25) + 1;
      const now = new Date();
      const nextDate = new Date(now.getFullYear(), now.getMonth(), dayOfMonth);
      uniq.set(name, {
        id: 'AMM-' + String(idx + 1).padStart(3, '0'),
        code: m.atmoId || ('MC-' + String(idx + 1).padStart(3, '0')),
        machineName: name,
        area: m.jenis || 'PRODUKSI',
        intervalDays: 30,
        nextDueDate: fmtIsoDate(nextDate),
        estMinutes: 90,
        priority: idx % 3 === 0 ? 'High' : 'Medium',
        basicCondition: 'Mesin bersih, bebas bocor, baut kencang, tekanan angin & pelumasan sesuai standar.',
        cleanStandard: 'Bersihkan area frame, conveyor, nozzle/seal, dan panel dari debu serta sisa produk.',
        inspectStandard: 'Cek getaran motor, suhu bearing, kebocoran angin/oli, dan fungsi sensor/safety.',
        componentCheck: 'Nozzle, Seal/O-ring, Bearing, Belt/Rantai, Valve Pneumatik, Baut Pengunci.',
        partsList: 'O-Ring Viton, Seal Kit, Baut SS M6/M8, Grease Food Grade',
        checklist: [
          'Membersihkan seluruh area mesin & cover pelindung',
          'Memeriksa kondisi komponen utama & keausan mekanik',
          'Memeriksa kebocoran (angin, oli, produk, atau air)',
          'Memeriksa kekencangan baut, mur, dan sambungan rangka',
          'Memeriksa kondisi nozzle, seal, O-ring, dan sensor',
          'Melakukan pelumasan & penggantian part aus jika diperlukan',
          'Memastikan Basic Condition & safety guard terpasang normal'
        ],
        lastCompletedAt: '',
        active: true
      });
    });
    return [...uniq.values()];
  }

  function buildInitialJoTickets() {
    const now = Date.now();
    return [
      {
        id: 'JOP-2026-0001',
        type: 'JO',
        createdAt: new Date(now - 3600000 * 3).toISOString(),
        machineName: 'XIANFEI 5',
        area: 'BOTOL',
        category: 'Perbaikan Mekanik',
        priority: 'High',
        description: 'Modifikasi bracket sensor botol & penguatan dudukan conveyor infeed agar tidak goyang.',
        fotoBefore: typeof makeImg === 'function' ? makeImg('JO: XIANFEI 5', '#354A5F', '#0A6ED1') : '',
        reporterName: 'Amik tri suprianto',
        status: 'On Progress',
        picName: 'Joko Syaifurrohmansyah',
        teamMembers: ['Muhammad yanuar riyansyah'],
        estMinutes: 120,
        startedAt: new Date(now - 3600000 * 1.5).toISOString(),
        completedAt: '',
        verifiedAt: '',
        verifiedBy: '',
        reportNote: '',
        fotoAfter: '',
        workPhotos: [],
        partsOrdered: [],
        auditLogs: [
          { time: new Date(now - 3600000 * 3).toISOString(), user: 'Amik tri suprianto', action: 'Buat JO Project (Waiting Review)' },
          { time: new Date(now - 3600000 * 2).toISOString(), user: 'Marhendra cahyo utomo', action: 'Approve & Assign ke Joko Syaifurrohmansyah' },
          { time: new Date(now - 3600000 * 1.5).toISOString(), user: 'Joko Syaifurrohmansyah', action: 'Mulai pengerjaan (On Progress)' }
        ]
      }
    ];
  }

  window.MP = {
    joTickets: safeGet(MP_KEYS.JO, null) || buildInitialJoTickets(),
    amMasters: safeGet(MP_KEYS.AM_MASTERS, null) || buildDefaultAmMasters(),
    amTickets: safeGet(MP_KEYS.AM_TICKETS, []),
    config: {
      teamDailyCapacity: 3,
      autoGenerateOnLoad: true,
      amMasterCsvUrl: '',
      amGasUrl: '',
      amLastSync: '',
      ...(safeGet(MP_KEYS.CONFIG, {}) || {})
    },
    ui: {
      adminTab: 'review',    // review | verify | all
      adminTypeFilter: 'ALL', // ALL | JO | AM
      adminSearch: '',
      adminLimit: 30,
      moTab: 'active',       // active | done
      moTypeFilter: 'ALL',   // ALL | JO | AM
      moSearch: '',
      amSubTab: 'masters',   // masters | rotation
      amMasterSearch: '',
      amMasterLimit: 40,
      histSearch: '',
      histType: 'ALL',
      histStatus: 'ALL',
      histMonth: ''
    }
  };

  function normalizeAmChecklistItem(it) {
    if (typeof it === 'string') {
      return { label: it.trim(), std: '', photoUrl: '' };
    }
    if (!it || typeof it !== 'object') {
      return { label: '', std: '', photoUrl: '' };
    }
    return {
      label: String(it.label ?? it.item ?? '').trim(),
      std: String(it.std ?? it.standard ?? '').trim(),
      photoUrl: String(it.photoUrl ?? it.photo ?? '').trim()
    };
  }

  function normalizeAmMaster(m) {
    const cl = Array.isArray(m.checklist)
      ? m.checklist.map(normalizeAmChecklistItem).filter(x => x.label)
      : [];
    return { ...m, checklist: cl };
  }

  function normalizePhotoEntries(arr, fallbackSingleUrl = '', fallbackBy = 'MO', fallbackAt = '') {
    const out = [];
    if (Array.isArray(arr)) {
      arr.forEach(p => {
        if (typeof p === 'string' && p.trim()) {
          out.push({ url: p.trim(), by: fallbackBy, at: fallbackAt });
        } else if (p && typeof p === 'object' && String(p.url || '').trim()) {
          out.push({
            url: String(p.url).trim(),
            by: String(p.by || fallbackBy),
            at: String(p.at || fallbackAt)
          });
        }
      });
    }
    if (!out.length && fallbackSingleUrl && String(fallbackSingleUrl).trim()) {
      out.push({ url: String(fallbackSingleUrl).trim(), by: fallbackBy, at: fallbackAt });
    }
    return out;
  }

  function normalizeAmTicket(t) {
    if (!t || typeof t !== 'object') return t;
    const items = Array.isArray(t.checklistItems)
      ? t.checklistItems.map(c => {
          const photos = normalizePhotoEntries(c.actualPhotos, c.actualPhoto, t.picName || 'MO', t.completedAt || t.createdAt || '');
          return {
            label: String(c.label || '').trim(),
            std: String(c.std || '').trim(),
            photoUrl: String(c.photoUrl || '').trim(),
            done: !!c.done,
            note: String(c.note || ''),
            actualPhoto: photos.length ? photos[photos.length - 1].url : '',
            actualPhotos: photos
          };
        })
      : [];
    const workPhotos = normalizePhotoEntries(t.workPhotos, t.fotoAfter, t.completedBy || t.picName || 'MO', t.completedAt || '');
    return {
      ...t,
      teamMembers: Array.isArray(t.teamMembers) ? t.teamMembers.filter(Boolean) : [],
      checklistItems: items,
      workPhotos
    };
  }

  function normalizeJoTicket(t) {
    if (!t || typeof t !== 'object') return t;
    const workPhotos = normalizePhotoEntries(t.workPhotos, t.fotoAfter, t.completedBy || t.picName || 'MO', t.completedAt || '');
    return {
      ...t,
      teamMembers: Array.isArray(t.teamMembers) ? t.teamMembers.filter(Boolean) : [],
      workPhotos
    };
  }

  function getTicketAssignedPics(t) {
    if (!t) return [];
    const seen = new Set();
    const out = [];
    const pushName = n => {
      const s = String(n || '').trim();
      if (!s) return;
      const k = s.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(s); }
    };
    pushName(t.picName);
    if (Array.isArray(t.teamMembers)) t.teamMembers.forEach(pushName);
    return out;
  }

  function isUserAssignedToTicket(t, u = state.currentUser) {
    if (!u || !u.idUser) return false;
    const me = String(u.idUser).trim().toLowerCase();
    return getTicketAssignedPics(t).some(n => n.toLowerCase() === me);
  }

  function formatTicketPicsLabel(t) {
    const pics = getTicketAssignedPics(t);
    return pics.length ? pics.join(', ') : 'Belum ditentukan';
  }

  MP.joTickets = (MP.joTickets || []).map(normalizeJoTicket);
  MP.amMasters = (MP.amMasters || []).map(normalizeAmMaster);
  MP.amTickets = (MP.amTickets || []).map(normalizeAmTicket);

  function mpSaveLocal() {
    safeSet(MP_KEYS.JO, MP.joTickets);
    safeSet(MP_KEYS.AM_MASTERS, MP.amMasters);
    safeSet(MP_KEYS.AM_TICKETS, MP.amTickets);
    safeSet(MP_KEYS.CONFIG, MP.config);
  }

  async function mpSyncToCloud(keyName, val) {
    mpSaveLocal();
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: keyName, value: val });
    } else if (typeof sbClient !== 'undefined' && sbClient) {
      try {
        await sbClient.from('app_config').upsert({ key: keyName, updated_at: new Date().toISOString(), data: val });
      } catch (err) {
        console.warn('MP Supabase sync warning:', err);
      }
    }
  }

  async function mpLoadFromSupabase(silent = true) {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const { data, error } = await sbClient
        .from('app_config')
        .select('key, data')
        .in('key', ['mp_jo_tickets', 'mp_am_masters', 'mp_am_tickets', 'mp_config']);
      if (error || !data) return;
      data.forEach(row => {
        if (row.key === 'mp_jo_tickets' && Array.isArray(row.data)) MP.joTickets = row.data.map(normalizeJoTicket);
        else if (row.key === 'mp_am_masters' && Array.isArray(row.data) && row.data.length) MP.amMasters = row.data.map(normalizeAmMaster);
        else if (row.key === 'mp_am_tickets' && Array.isArray(row.data)) MP.amTickets = row.data.map(normalizeAmTicket);
        else if (row.key === 'mp_config' && row.data && typeof row.data === 'object') MP.config = { ...MP.config, ...row.data };
      });
      mpSaveLocal();
      if (!silent) showToast('Data MO Project berhasil disinkronkan!');
      if (String(state.currentView || '').startsWith('mp_') && !isUserEditingForm()) renderCurrentView();
    } catch (err) {
      if (!silent) showToast('Gagal memuat data MO Project.', 'error');
    }
  }
  window.mpLoadFromSupabase = mpLoadFromSupabase;

  if (typeof applyConfigEntry === 'function') {
    const _origApplyMp = applyConfigEntry;
    applyConfigEntry = function (key, val) {
      if (key === 'mp_jo_tickets' && Array.isArray(val)) { MP.joTickets = val.map(normalizeJoTicket); mpSaveLocal(); return; }
      if (key === 'mp_am_masters' && Array.isArray(val)) { MP.amMasters = val.map(normalizeAmMaster); mpSaveLocal(); return; }
      if (key === 'mp_am_tickets' && Array.isArray(val)) { MP.amTickets = val.map(normalizeAmTicket); mpSaveLocal(); return; }
      if (key === 'mp_config' && val && typeof val === 'object') { MP.config = { ...MP.config, ...val }; mpSaveLocal(); return; }
      _origApplyMp(key, val);
      if (key === 'perms') ensureMpPerms();
    };
  }

  // =========================================================================
  // 2. RBAC & HELPERS
  // =========================================================================
  function ensureMpPerms() {
    if (!state.perms) return;
    let changed = false;
    const validIds = new Set(MP_SUBMENUS_META.map(m => m.id));
    MP_ROLES.forEach(r => {
      if (!state.perms[r]) state.perms[r] = { main: [], abn: [], ewoMenus: [], ewoActions: [] };
      const def = DEFAULT_MP_PERMS[r] || DEFAULT_MP_PERMS.OPERATOR;
      const curMenus = state.perms[r].mpMenus;
      if (!Array.isArray(curMenus) || !curMenus.some(id => validIds.has(id))) {
        state.perms[r].mpMenus = [...def.mpMenus];
        changed = true;
      }
      if (!Array.isArray(state.perms[r].mpActions)) {
        state.perms[r].mpActions = [...def.mpActions];
        changed = true;
      }
    });
    if (changed && typeof KEYS !== 'undefined') safeSet(KEYS.PERMS, state.perms);
  }
  ensureMpPerms();

  window.canMpMenu = function (id, u = state.currentUser) {
    ensureMpPerms();
    if (id === 'mp_menu') return true;
    if (id === 'mp_tv') return canMpAction('mp_act_tv', u);
    return (state.perms[getNormalizedRole(u)]?.mpMenus || []).includes(id);
  };
  window.canMpAction = function (id, u = state.currentUser) {
    ensureMpPerms();
    return (state.perms[getNormalizedRole(u)]?.mpActions || []).includes(id);
  };

  function getMoProjectUsers() {
    return (state.users || [])
      .filter(u => {
        const rawRole = String(u.role || '').toUpperCase().trim();
        const normRole = typeof getNormalizedRole === 'function' ? getNormalizedRole(u) : rawRole;
        return rawRole === 'MO' || normRole === 'MO';
      })
      .sort((a, b) => {
        const aNs = String(a.grup || '').toUpperCase().trim() === 'NS' ? 0 : 1;
        const bNs = String(b.grup || '').toUpperCase().trim() === 'NS' ? 0 : 1;
        if (aNs !== bNs) return aNs - bNs;
        return String(a.idUser || '').localeCompare(String(b.idUser || ''));
      });
  }

  function addAuditLog(ticket, actionText) {
    if (!Array.isArray(ticket.auditLogs)) ticket.auditLogs = [];
    ticket.auditLogs.push({
      time: new Date().toISOString(),
      user: state.currentUser?.idUser || 'System',
      action: actionText
    });
  }

  function mpStatusBadge(st) {
    const map = {
      'Open': 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]',
      'Waiting Review': 'bg-[#FEF3E8] text-[#B45309] border-[#FAD4B4]',
      'Approved': 'bg-[#EBF4FD] text-[#0A6ED1] border-[#B3D7FF]',
      'Assigned': 'bg-[#F2EEFF] text-[#5D36FF] border-[#D5C9FF]',
      'On Progress': 'bg-[#0A6ED1] text-white border-[#0A6ED1]',
      'Pending': 'bg-[#FDECEC] text-[#BB0000] border-[#F5B7B7]',
      'Completed': 'bg-[#E8F7FA] text-[#007799] border-[#BAE6FD]',
      'Verified': 'bg-[#EAF8F0] text-[#107E3E] border-[#BAE8CD]',
      'Closed': 'bg-[#107E3E] text-white border-[#107E3E]'
    };
    const cls = map[st] || 'bg-slate-100 text-slate-700 border-slate-200';
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${cls}">${escapeHtml(st)}</span>`;
  }

  function mpPriorityBadge(pr) {
    const m = {
      Critical: 'bg-[#BB0000] text-white',
      High: 'bg-[#FDECEC] text-[#BB0000] border border-[#F5B7B7]',
      Medium: 'bg-[#FEF3E8] text-[#E9730C] border border-[#FAD4B4]',
      Low: 'bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]'
    };
    return `<span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold ${m[pr] || m.Medium}">${escapeHtml(pr || 'Medium')}</span>`;
  }

  function mpTypeBadge(tp) {
    return tp === 'AM'
      ? `<span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#FEF3E8] text-[#E9730C] border border-[#FAD4B4]">AM</span>`
      : `<span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#EBF4FD] text-[#0A6ED1] border border-[#B3D7FF]">JO</span>`;
  }

  function getMachineInspectionRefs(machineName) {
    const key = String(machineName || '').trim().toLowerCase();
    if (!key) return [];
    return (state.abnTickets || []).filter(t =>
      String(t.bagianMesin || '').toLowerCase().includes(key) ||
      String(t.jenisMesin || '').toLowerCase().includes(key)
    ).slice(0, 5);
  }

  function getAllCombinedTickets() {
    const jos = (MP.joTickets || []).map(t => ({ ...t, type: 'JO' }));
    const ams = (MP.amTickets || []).map(t => ({ ...t, type: 'AM' }));
    return [...jos, ...ams].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  function getMpSubBadges() {
    const u = state.currentUser;
    const role = getNormalizedRole(u);
    const all = getAllCombinedTickets();

    // Wadah Admin: tiket butuh review/assign (Open, Waiting Review, Approved, Pending) + butuh verifikasi (Completed)
    const adminQueue = all.filter(t => ['Open', 'Waiting Review', 'Approved', 'Pending', 'Completed'].includes(t.status)).length;

    // Wadah MO: tiket Assigned / On Progress / Pending (milik sendiri jika role MO, atau semua jika Admin/Staff)
    const moWo = all.filter(t => {
      const inWo = ['Assigned', 'On Progress', 'Pending'].includes(t.status);
      if (!inWo) return false;
      if (role === 'MO') return isUserAssignedToTicket(t, u);
      return true;
    }).length;

    const todayIso = fmtIsoDate(new Date());
    const lateAm = (MP.amMasters || []).filter(m => m.active && m.nextDueDate && m.nextDueDate < todayIso).length;

    return {
      mp_jo_input: 0,
      mp_admin_queue: adminQueue,
      mp_mo_wo: moWo,
      mp_am_master: lateAm,
      mp_dashboard: all.filter(t => t.status === 'On Progress').length,
      mp_history: 0
    };
  }

  // =========================================================================
  // 3. AUTOMATIC RECURRING TICKET ENGINE (AM BULANAN ANTI-DUPLIKASI)
  // =========================================================================
  function getPeriodKey(isoDateStr) {
    return String(isoDateStr || fmtIsoDate(new Date())).slice(0, 7);
  }

  function addDaysToIso(isoDateStr, days) {
    const d = new Date((isoDateStr || fmtIsoDate(new Date())) + 'T00:00:00');
    d.setDate(d.getDate() + (Number(days) || 30));
    return fmtIsoDate(d);
  }

  function nextAmTicketId(periodYm) {
    const ymClean = String(periodYm || fmtIsoDate(new Date()).slice(0, 7)).replace('-', '');
    const nums = (MP.amTickets || [])
      .filter(t => String(t.id || '').startsWith('AMP-' + ymClean + '-'))
      .map(t => parseInt(String(t.id).split('-')[2] || '0', 10))
      .filter(n => !isNaN(n));
    return `AMP-${ymClean}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  }

  function generateDueAmTickets(forceAllThisMonth = false, silent = true) {
    const todayIso = fmtIsoDate(new Date());
    const currentYm = todayIso.slice(0, 7);
    let createdCount = 0;

    (MP.amMasters || []).forEach(m => {
      if (!m.active) return;
      const due = m.nextDueDate || todayIso;
      const periodKey = getPeriodKey(due);
      const isDue = forceAllThisMonth ? (periodKey <= currentYm) : (due <= todayIso);
      if (!isDue) return;

      const exists = (MP.amTickets || []).some(t => t.masterId === m.id && t.periodKey === periodKey);
      if (exists) return;

      const id = nextAmTicketId(periodKey);
      MP.amTickets.unshift({
        id,
        type: 'AM',
        masterId: m.id,
        machineCode: m.code,
        machineName: m.machineName,
        area: m.area,
        periodKey,
        scheduledDate: due,
        intervalDays: Number(m.intervalDays) || 30,
        estMinutes: Number(m.estMinutes) || 90,
        priority: m.priority || 'Medium',
        basicCondition: m.basicCondition || '-',
        cleanStandard: m.cleanStandard || '-',
        inspectStandard: m.inspectStandard || '-',
        componentCheck: m.componentCheck || '-',
        partsList: m.partsList || '-',
        checklistItems: (m.checklist || []).map(rawIt => {
          const it = normalizeAmChecklistItem(rawIt);
          return { label: it.label, std: it.std, photoUrl: it.photoUrl, done: false, note: '', actualPhoto: '', actualPhotos: [] };
        }),
        status: 'Open',
        picName: '',
        teamMembers: [],
        createdAt: new Date().toISOString(),
        startedAt: '',
        completedAt: '',
        verifiedAt: '',
        verifiedBy: '',
        reportNote: '',
        fotoBefore: '',
        fotoAfter: '',
        workPhotos: [],
        partsOrdered: [],
        auditLogs: [{ time: new Date().toISOString(), user: 'System Auto-AM', action: `Generate otomatis jadwal AM (${due})` }]
      });
      createdCount++;
    });

    if (createdCount > 0) {
      mpSyncToCloud('mp_am_tickets', MP.amTickets);
      if (!silent) showToast(`Berhasil generate ${createdCount} tiket AM otomatis!`);
    } else if (!silent) {
      showToast('Semua jadwal AM jatuh tempo sudah memiliki tiket (anti-duplikat).', 'info');
    }
    return createdCount;
  }

  window.mpRunAutoGenerateAm = function (forceAllMonth = false) {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Hanya Staff/Admin yang berhak generate jadwal AM.', 'error');
    generateDueAmTickets(forceAllMonth, false);
    renderAll();
  };

  window.mpRunScheduleRotation = function () {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Hanya Staff/Admin yang berhak mengatur rotasi jadwal.', 'error');
    const cap = Math.max(1, Number(document.getElementById('mpCapInput')?.value || MP.config.teamDailyCapacity || 3));
    MP.config.teamDailyCapacity = cap;

    const activeMasters = (MP.amMasters || []).filter(m => m.active);
    const prioWeight = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    activeMasters.sort((a, b) => {
      const pa = prioWeight[a.priority] ?? 2;
      const pb = prioWeight[b.priority] ?? 2;
      if (pa !== pb) return pa - pb;
      return String(a.lastCompletedAt || '').localeCompare(String(b.lastCompletedAt || ''));
    });

    const start = new Date();
    start.setDate(start.getDate() + 1);
    let dayOffset = 0, slotUsed = 0;

    activeMasters.forEach(m => {
      let target = new Date(start.getFullYear(), start.getMonth(), start.getDate() + dayOffset);
      while (target.getDay() === 0) {
        dayOffset++;
        target = new Date(start.getFullYear(), start.getMonth(), start.getDate() + dayOffset);
      }
      m.nextDueDate = fmtIsoDate(target);
      slotUsed++;
      if (slotUsed >= cap) { slotUsed = 0; dayOffset++; }
    });

    mpSyncToCloud('mp_am_masters', MP.amMasters);
    mpSyncToCloud('mp_config', MP.config);
    renderAll();
    showToast(`Rotasi jadwal ${activeMasters.length} mesin selesai (${cap} mesin/hari, skip Minggu)!`);
  };

  // =========================================================================
  // 4. INTEGRASI ORDER SPAREPART (TERHUBUNG KE window.SP)
  // =========================================================================
  window.mpOpenOrderPartModal = function (ticketType, ticketId) {
    if (!canMpAction('mp_act_order_part')) return showToast('Akses ORDER Sparepart dikunci.', 'error');
    const spList = (window.SP && Array.isArray(window.SP.master))
      ? window.SP.master.filter(p => p.mid && p.status === 'AKTIF')
      : [];
    const ticket = ticketType === 'AM'
      ? MP.amTickets.find(t => t.id === ticketId)
      : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">ORDER Sparepart — ${escapeHtml(ticket.id)} (${escapeHtml(ticket.machineName)})</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="mpConfirmOrderPart(event, '${ticketType}', '${escapeAttr(ticketId)}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-lg p-2.5 text-[11px] text-[#354A5F]">
          Terhubung ke <strong>Master Sparepart LUMAINT</strong> (${spList.length} MID aktif). Order otomatis masuk ke History Sparepart &amp; notifikasi Atasan.
        </div>
        <div>
          <label class="block font-bold mb-1">Cari / Pilih Sparepart *</label>
          <input id="mpOrderSearch" type="search" oninput="mpFilterOrderOptions(this.value)" placeholder="Ketik MID atau nama part..." class="sap-input px-2.5 py-1.5 mb-1.5 text-xs" />
          <select id="mpOrderPartSelect" required class="sap-input px-2.5 py-2 text-xs font-semibold">
            <option value="">-- Pilih Sparepart --</option>
            ${spList.slice(0, 150).map(p => `<option value="${escapeAttr(p.mid)}">[${escapeHtml(p.mid)}] ${escapeHtml(p.partName)} — ${escapeHtml(p.machine)}</option>`).join('')}
          </select>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="block font-bold mb-1">Jumlah (Qty) *</label><input id="mpOrderQty" type="number" min="1" max="999" value="1" required class="sap-input px-2.5 py-2 text-xs font-bold" /></div>
          <div>
            <label class="block font-bold mb-1">Atasan Approver (STAFF/ADMIN) *</label>
            <select id="mpOrderApprover" required class="sap-input px-2 py-2 text-xs font-semibold">
              ${(state.users || []).filter(u => ['STAFF', 'ADMIN'].includes(getNormalizedRole(u))).map(u => `<option value="${escapeAttr(u.idUser)}">${escapeHtml(u.idUser)} (${getNormalizedRole(u)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div><label class="block font-bold mb-1">Catatan Kebutuhan *</label><input id="mpOrderNote" required type="text" value="Kebutuhan ${ticketType} ${escapeAttr(ticket.id)} mesin ${escapeAttr(ticket.machineName)}" class="sap-input px-2.5 py-2 text-xs" /></div>
        <button type="submit" class="w-full py-2.5 rounded-lg bg-[#107E3E] text-white font-bold text-xs">Kirim Order Sparepart</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpFilterOrderOptions = function (q) {
    const sel = document.getElementById('mpOrderPartSelect');
    if (!sel || !window.SP || !Array.isArray(window.SP.master)) return;
    const ql = String(q || '').toLowerCase().trim();
    const list = window.SP.master.filter(p => p.mid && p.status === 'AKTIF' && (!ql || `${p.mid} ${p.partName} ${p.machine}`.toLowerCase().includes(ql)));
    sel.innerHTML = `<option value="">-- Pilih Sparepart (${list.length}) --</option>` +
      list.slice(0, 150).map(p => `<option value="${escapeAttr(p.mid)}">[${escapeHtml(p.mid)}] ${escapeHtml(p.partName)} — ${escapeHtml(p.machine)}</option>`).join('');
  };

  window.mpConfirmOrderPart = async function (e, ticketType, ticketId) {
    e.preventDefault();
    const mid = document.getElementById('mpOrderPartSelect')?.value;
    const qty = Math.max(1, parseInt(document.getElementById('mpOrderQty')?.value || '1', 10));
    const approver = document.getElementById('mpOrderApprover')?.value || 'Admin';
    const note = document.getElementById('mpOrderNote')?.value.trim() || '';
    if (!mid) return showToast('Pilih sparepart terlebih dahulu!', 'error');

    const spItem = (window.SP?.master || []).find(p => String(p.mid) === String(mid)) || { mid, partName: mid, description: '-', machine: '-' };
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;

    const reqNo = 'REQ-MP-' + String(Date.now()).slice(-5);
    if (!Array.isArray(ticket.partsOrdered)) ticket.partsOrdered = [];
    ticket.partsOrdered.push({ reqNo, mid: spItem.mid, partName: spItem.partName, qty, approver, status: 'Menunggu Approval Atasan', orderedAt: new Date().toISOString(), orderedBy: state.currentUser?.idUser || '-' });
    addAuditLog(ticket, `Order Sparepart [${spItem.mid}] ${spItem.partName} (x${qty}) -> ${approver}`);

    if (window.SP && Array.isArray(window.SP.history)) {
      const u = state.currentUser || {};
      const supUser = (state.users || []).find(x => x.idUser === approver);
      window.SP.history.unshift({
        reqNo, createdAt: new Date().toISOString(),
        requesterName: u.idUser || '-', requesterId: String(u.password || ''), requesterRole: u.role || getNormalizedRole(u), requesterGrup: u.grup || 'NS',
        items: [{ mid: spItem.mid, partName: spItem.partName, description: spItem.description || '-', machine: ticket.machineName, qty }],
        totalQty: qty, reason: `[${ticket.id}] ${note}`,
        supervisorId: approver, supervisorName: approver, supervisorWa: supUser?.phone || '',
        status: 'Menunggu Approval Atasan', waStatus: 'PENDING', waNote: `Order dari MO Project ${ticket.id}`, updatedAt: new Date().toISOString()
      });
      safeSet('lumaint_sp_history_v1', window.SP.history);
      if (typeof pushToCloud === 'function') pushToCloud('set_config', { key: 'sp_history', value: window.SP.history });
    }

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    if (typeof pushNotif === 'function') pushNotif(`[ORDER PART ${ticket.id}] ${state.currentUser.idUser} mengajukan ${spItem.partName} (x${qty}).`, { targetUser: approver });
    closeActionModal();
    renderAll();
    showToast(`Order ${spItem.partName} (x${qty}) terkirim ke ${approver}!`);
  };

  // =========================================================================
  // 5. AKSI WORKFLOW JO & AM (INPUT, ASSIGN, MULAI, PENDING, SELESAI, VERIFIKASI)
  // =========================================================================
  let mpJoPhotoBefore = '', mpModalPhotoAfter = '';

  window.mpUploadJoBefore = async function (e) {
    const f = e.target.files[0]; if (!f) return;
    mpJoPhotoBefore = await compressImage(f);
    const img = document.getElementById('mpJoPrevBefore');
    if (img) { img.src = mpJoPhotoBefore; img.classList.remove('hidden'); }
  };
  window.mpSampleJoBefore = function () {
    mpJoPhotoBefore = typeof makeImg === 'function' ? makeImg('JO Before', '#354A5F', '#0A6ED1') : '';
    const img = document.getElementById('mpJoPrevBefore');
    if (img) { img.src = mpJoPhotoBefore; img.classList.remove('hidden'); }
  };

  function nextJoId() {
    const yr = new Date().getFullYear();
    const nums = (MP.joTickets || []).map(t => parseInt(String(t.id || '').split('-')[2] || '0', 10)).filter(n => !isNaN(n));
    return `JOP-${yr}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
  }

  window.mpSubmitJoForm = async function (e) {
    e.preventDefault();
    if (!canMpAction('mp_act_create_jo')) return showToast('Akses buat JO dikunci.', 'error');
    const machineName = document.getElementById('mpJoMachine').value.trim();
    const area = document.getElementById('mpJoArea').value.trim();
    const category = document.getElementById('mpJoCat').value;
    const priority = document.getElementById('mpJoPrio').value;
    const description = document.getElementById('mpJoDesc').value.trim();
    if (!machineName || !description) return showToast('Lengkapi mesin & deskripsi pekerjaan!', 'error');

    const u = state.currentUser, id = nextJoId();
    MP.joTickets.unshift({
      id, type: 'JO', createdAt: new Date().toISOString(),
      machineName, area: area || 'PRODUKSI', category, priority, description,
      fotoBefore: mpJoPhotoBefore || (typeof makeImg === 'function' ? makeImg(machineName, '#354A5F', '#4D6782') : ''),
      reporterName: u.idUser, status: 'Waiting Review', picName: '', teamMembers: [], estMinutes: 120,
      startedAt: '', completedAt: '', verifiedAt: '', verifiedBy: '', reportNote: '', fotoAfter: '', workPhotos: [], partsOrdered: [],
      auditLogs: [{ time: new Date().toISOString(), user: u.idUser, action: 'Pengajuan JO Project baru (Waiting Review)' }]
    });
    mpJoPhotoBefore = '';
    await mpSyncToCloud('mp_jo_tickets', MP.joTickets);
    if (typeof pushNotif === 'function') pushNotif(`[JO PROJECT BARU ${id}] ${machineName} diajukan ${u.idUser} masuk Wadah Tiket Admin.`, { targetGroup: 'NS' });
    showToast(`Tiket ${id} berhasil dikirim ke Wadah Tiket Admin!`);
    navigateTo('mp_menu');
  };

  window.mpUpdateAssignCount = function () {
    const cnt = document.querySelectorAll('.mp-as-pic-cb:checked').length;
    const el = document.getElementById('mpAssignSelectedCnt');
    if (el) el.textContent = `${cnt} MO dipilih`;
  };

  window.mpOpenAssignModal = function (ticketType, ticketId) {
    if (!canMpAction('mp_act_review_jo') && !isAdminNS()) return showToast('Khusus Admin/Staff Project.', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    const mos = getMoProjectUsers();
    const assignedSet = new Set(getTicketAssignedPics(ticket).map(n => n.toLowerCase()));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Assign Tim MO (Bisa &gt;1 MO) — ${escapeHtml(ticket.id)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="mpConfirmAssign(event, '${ticketType}', '${escapeAttr(ticketId)}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#F8FAFC] border rounded-lg p-2.5 text-[11px]">
          <strong>${escapeHtml(ticket.machineName)}</strong> (${escapeHtml(ticket.area || '-')})<br/>
          <span class="text-[#6A6D70]">${escapeHtml(ticket.description || ticket.basicCondition || '-')}</span>
        </div>
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label class="font-bold text-[#354A5F]">Pilih PIC / Tim MO Project (1 tiket terhubung) *</label>
            <span id="mpAssignSelectedCnt" class="px-2 py-0.5 rounded-full bg-[#EBF4FD] text-brand font-bold text-[10px]">${assignedSet.size} MO dipilih</span>
          </div>
          <div class="text-[10.5px] text-[#6A6D70]">Centang 1, 2, atau lebih MO. Semua MO yang dipilih mendapat 1 tiket yang sama: foto &amp; checklist saling update, dan bila 1 MO menyelesaikan tiket maka tiket otomatis selesai/hilang dari antrean aktif semua MO.</div>
          <div class="border rounded-lg divide-y max-h-48 overflow-y-auto bg-white">
            ${mos.map(m => {
              const isChk = assignedSet.has(String(m.idUser || '').toLowerCase());
              return `
                <label class="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#F8FAFC] cursor-pointer">
                  <div class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" value="${escapeAttr(m.idUser)}" ${isChk ? 'checked' : ''} onchange="mpUpdateAssignCount()" class="mp-as-pic-cb w-4 h-4 accent-[#0A6ED1] shrink-0" />
                    <span class="font-semibold text-[#22262A] truncate">${escapeHtml(m.idUser)}</span>
                  </div>
                  <span class="px-1.5 py-0.5 rounded bg-[#F3F5F7] text-[#556B82] font-bold text-[9.5px] shrink-0">${escapeHtml(m.role)} • ${escapeHtml(m.grup)}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-bold mb-1">Status</label>
            <select id="mpAsStatus" class="sap-input px-2.5 py-2 text-xs font-bold">
              <option value="Assigned" selected>Assigned (Kirim ke Wadah MO)</option>
              <option value="Pending">Pending (Tahan)</option>
            </select>
          </div>
          <div>
            <label class="block font-bold mb-1">Estimasi (Menit)</label>
            <input id="mpAsEst" type="number" min="10" max="2400" value="${Number(ticket.estMinutes) || 90}" class="sap-input px-2.5 py-2 text-xs" />
          </div>
        </div>
        <button type="submit" class="w-full py-2.5 rounded-lg btn-brand font-bold text-xs">Kirim ke Wadah Work Order MO</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpConfirmAssign = async function (e, ticketType, ticketId) {
    e.preventDefault();
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    const selectedPics = [...document.querySelectorAll('.mp-as-pic-cb:checked')].map(cb => cb.value).filter(Boolean);
    if (!selectedPics.length) return showToast('Pilih minimal 1 PIC MO Project!', 'error');

    const st = document.getElementById('mpAsStatus').value;
    const est = parseInt(document.getElementById('mpAsEst').value || '90', 10);

    ticket.picName = selectedPics[0];
    ticket.teamMembers = selectedPics.slice(1);
    ticket.status = st;
    ticket.estMinutes = est;
    addAuditLog(ticket, `Assign Tim MO (${selectedPics.length} orang): ${selectedPics.join(', ')} (${st})`);

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    if (typeof pushNotif === 'function') {
      selectedPics.forEach(pic => {
        pushNotif(`[WO MO PROJECT ${ticket.id}] ${ticket.machineName} ditugaskan ke Tim: ${selectedPics.join(', ')}.`, { targetUser: pic });
      });
    }
    closeActionModal();
    renderAll();
    showToast(`${ticket.id} dikirim ke ${selectedPics.length} MO (${selectedPics.join(', ')})!`);
  };

  window.mpChangeStatus = async function (ticketType, ticketId, newStatus) {
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    ticket.status = newStatus;
    if (newStatus === 'On Progress' && !ticket.startedAt) {
      ticket.startedAt = new Date().toISOString();
      if (!ticket.picName) ticket.picName = state.currentUser?.idUser || '';
    }
    addAuditLog(ticket, `Status -> ${newStatus}`);
    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    renderAll();
    showToast(`${ticket.id} -> ${newStatus}`);
  };

  let mpModalWorkPhotos = [];

  function renderMpModalPhotosHtml() {
    if (!mpModalWorkPhotos.length) {
      return `<div class="text-[11px] text-[#6A6D70] border border-dashed rounded-lg p-3 text-center">Belum ada foto. Unggah minimal 1 foto (bisa tambah beberapa foto dari tim MO).</div>`;
    }
    return `
      <div class="grid grid-cols-3 gap-2">
        ${mpModalWorkPhotos.map((p, i) => `
          <div class="relative border rounded-lg overflow-hidden bg-white">
            <img src="${escapeAttr(p.url)}" onclick="viewPhotoLightbox(this.src, 'Foto #${i + 1} oleh ${escapeAttr(p.by)}')" class="w-full h-20 object-cover cursor-zoom-in" />
            <div class="px-1.5 py-0.5 text-[9.5px] font-semibold text-[#354A5F] truncate bg-[#F8FAFC]">${escapeHtml(p.by || 'MO')}</div>
            <button type="button" onclick="mpRemoveModalPhoto(${i})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white text-[10px] font-bold flex items-center justify-center">✕</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  window.mpRemoveModalPhoto = function (idx) {
    mpModalWorkPhotos.splice(idx, 1);
    const box = document.getElementById('mpModalPhotosGrid');
    if (box) box.innerHTML = renderMpModalPhotosHtml();
  };

  window.mpOpenCompleteModal = function (ticketType, ticketId) {
    if (!canMpAction('mp_act_exec_mo') && !isAdminNS()) return showToast('Khusus MO / Admin.', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    mpModalWorkPhotos = normalizePhotoEntries(ticket.workPhotos, ticket.fotoAfter, ticket.completedBy || ticket.picName || 'MO', ticket.completedAt || '').map(p => ({ ...p }));
    const pics = getTicketAssignedPics(ticket);

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 bg-[#107E3E] text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">Lapor Selesai — ${escapeHtml(ticket.id)} (${escapeHtml(ticket.machineName)})</span>
        <button type="button" onclick="closeActionModal()" class="px-2 shrink-0">✕</button>
      </div>
      <form onsubmit="mpConfirmComplete(event, '${ticketType}', '${escapeAttr(ticketId)}')" class="p-4 space-y-3 text-xs max-h-[82vh] overflow-y-auto">
        ${pics.length > 1 ? `
          <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-lg px-3 py-2 text-[11px] text-[#B45309]">
            <strong>Tim MO (${pics.length} orang):</strong> ${escapeHtml(pics.join(', '))}.<br/>
            Jika Anda menekan <strong>Selesai</strong>, tiket ini otomatis selesai &amp; hilang dari Tugas Aktif seluruh MO di tim.
          </div>
        ` : ''}
        <div><label class="block font-bold mb-1">Laporan Hasil Pekerjaan *</label><textarea id="mpCompNote" required rows="3" placeholder="Jelaskan hasil perbaikan / AM & kondisi akhir mesin..." class="sap-input p-2.5 text-xs">${escapeHtml(ticket.reportNote || '')}</textarea></div>
        <div class="space-y-1.5">
          <div class="flex justify-between items-center">
            <label class="font-bold">Foto Dokumentasi / After Bersama *</label>
            <button type="button" onclick="mpSampleAfter()" class="text-[11px] text-[#107E3E] font-bold">+ Foto Contoh</button>
          </div>
          <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EBF4FD] border border-[#B3D7FF] text-brand font-bold text-[11px] cursor-pointer">
            <span>📷 + Tambah Foto After</span>
            <input type="file" accept="image/*" capture="environment" onchange="mpUploadModalAfter(event)" class="hidden" />
          </label>
          <div id="mpModalPhotosGrid" class="pt-1">${renderMpModalPhotosHtml()}</div>
        </div>
        <button type="submit" class="w-full py-2.5 rounded-lg bg-[#107E3E] text-white font-bold text-xs">Selesaikan Tiket &amp; Kirim ke Verifikasi Admin</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpUploadModalAfter = async function (e) {
    const f = e.target.files[0]; if (!f) return;
    const dataUrl = await compressImage(f);
    mpModalWorkPhotos.push({ url: dataUrl, by: state.currentUser?.idUser || 'MO', at: new Date().toISOString() });
    const box = document.getElementById('mpModalPhotosGrid');
    if (box) box.innerHTML = renderMpModalPhotosHtml();
    e.target.value = '';
  };
  window.mpSampleAfter = function () {
    const dataUrl = typeof makeImg === 'function' ? makeImg('After Selesai', '#107E3E', '#18A052') : '';
    mpModalWorkPhotos.push({ url: dataUrl, by: state.currentUser?.idUser || 'MO', at: new Date().toISOString() });
    const box = document.getElementById('mpModalPhotosGrid');
    if (box) box.innerHTML = renderMpModalPhotosHtml();
  };

  window.mpUploadTicketWorkPhoto = async function (ticketType, ticketId, event) {
    const f = event?.target?.files?.[0];
    if (!f) return;
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    try {
      const dataUrl = await compressImage(f);
      if (!Array.isArray(ticket.workPhotos)) ticket.workPhotos = [];
      const uploader = state.currentUser?.idUser || 'MO';
      ticket.workPhotos.push({ url: dataUrl, by: uploader, at: new Date().toISOString() });
      ticket.fotoAfter = dataUrl;
      addAuditLog(ticket, `${uploader} menambahkan foto dokumentasi (${ticket.workPhotos.length} foto)`);
      await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
      renderCurrentView();
      showToast(`Foto ditambahkan oleh ${uploader} & otomatis tersinkron ke tim MO!`);
    } catch (err) {
      showToast('Gagal upload foto: ' + (err.message || err), 'error');
    } finally {
      if (event.target) event.target.value = '';
    }
  };

  window.mpConfirmComplete = async function (e, ticketType, ticketId) {
    e.preventDefault();
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    const hasChecklistPhotos = ticketType === 'AM' && (ticket.checklistItems || []).some(c => (c.actualPhotos || []).length > 0 || c.actualPhoto);
    if (!mpModalWorkPhotos.length && !hasChecklistPhotos) {
      return showToast('Unggah minimal 1 foto After / dokumentasi terlebih dahulu!', 'error');
    }
    const me = state.currentUser?.idUser || 'MO';
    ticket.reportNote = document.getElementById('mpCompNote').value.trim();
    ticket.workPhotos = mpModalWorkPhotos.map(p => ({ ...p }));
    ticket.fotoAfter = mpModalWorkPhotos.length ? mpModalWorkPhotos[mpModalWorkPhotos.length - 1].url : (ticket.fotoAfter || '');
    ticket.completedAt = new Date().toISOString();
    ticket.completedBy = me;
    ticket.status = 'Completed';
    addAuditLog(ticket, `Diselesaikan oleh ${me} (selesai untuk seluruh tim MO)`);

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    if (typeof pushNotif === 'function') {
      pushNotif(`[VERIFIKASI ${ticket.id}] ${ticket.machineName} diselesaikan oleh ${me}, menunggu verifikasi Admin.`, { targetGroup: 'NS' });
      getTicketAssignedPics(ticket).forEach(pic => {
        if (pic !== me) pushNotif(`[SELESAI ${ticket.id}] ${ticket.machineName} sudah diselesaikan oleh ${me}.`, { targetUser: pic });
      });
    }
    closeActionModal();
    renderAll();
    showToast(`${ticket.id} selesai & otomatis keluar dari Tugas Aktif seluruh tim MO!`);
  };

  window.mpVerifyAndClose = async function (ticketType, ticketId) {
    if (!canMpAction('mp_act_review_jo') && !isAdminNS()) return showToast('Khusus Admin/Staff Project.', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;

    const nowIso = new Date().toISOString();
    ticket.verifiedAt = nowIso;
    ticket.verifiedBy = state.currentUser?.idUser || 'Admin';
    ticket.status = 'Closed';
    addAuditLog(ticket, `Diverifikasi & Closed oleh ${ticket.verifiedBy}`);

    let nextSchedMsg = '';
    if (ticketType === 'AM') {
      const master = (MP.amMasters || []).find(m => m.id === ticket.masterId);
      if (master) {
        const nextDue = addDaysToIso(fmtIsoDate(new Date()), master.intervalDays || 30);
        master.lastCompletedAt = nowIso;
        master.nextDueDate = nextDue;
        await mpSyncToCloud('mp_am_masters', MP.amMasters);
        nextSchedMsg = ` Jadwal AM berikutnya: ${nextDue}.`;
      }
    }
    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    renderAll();
    showToast(`${ticket.id} Verified & Closed!${nextSchedMsg}`);
  };

  window.mpToggleAmChecklist = async function (ticketId, idx, checked) {
    const t = MP.amTickets.find(x => x.id === ticketId);
    if (!t || !t.checklistItems || !t.checklistItems[idx]) return;
    t.checklistItems[idx].done = !!checked;
    await mpSyncToCloud('mp_am_tickets', MP.amTickets);
  };

  window.mpUploadAmCheckPhoto = async function (ticketId, idx, event) {
    const f = event?.target?.files?.[0];
    if (!f) return;
    const t = MP.amTickets.find(x => x.id === ticketId);
    if (!t || !t.checklistItems || !t.checklistItems[idx]) return;
    try {
      const dataUrl = await compressImage(f);
      const item = t.checklistItems[idx];
      if (!Array.isArray(item.actualPhotos)) {
        item.actualPhotos = normalizePhotoEntries(null, item.actualPhoto, t.picName || 'MO', t.createdAt || '');
      }
      const uploader = state.currentUser?.idUser || 'MO';
      item.actualPhotos.push({ url: dataUrl, by: uploader, at: new Date().toISOString() });
      item.actualPhoto = dataUrl;
      item.done = true;
      addAuditLog(t, `${uploader} tambah foto checklist "${item.label}" (${item.actualPhotos.length} foto)`);
      await mpSyncToCloud('mp_am_tickets', MP.amTickets);
      renderCurrentView();
      showToast(`Foto checklist ditambahkan oleh ${uploader} & tersinkron ke tim MO!`);
    } catch (err) {
      showToast('Gagal memproses foto: ' + (err.message || err), 'error');
    } finally {
      if (event.target) event.target.value = '';
    }
  };

  window.mpUpdateAmCheckNote = async function (ticketId, idx, val) {
    const t = MP.amTickets.find(x => x.id === ticketId);
    if (!t || !t.checklistItems || !t.checklistItems[idx]) return;
    t.checklistItems[idx].note = String(val || '').trim();
    await mpSyncToCloud('mp_am_tickets', MP.amTickets);
  };

  // =========================================================================
  // 6. CRUD MASTER AM (CHECKLIST + FOTO) & SYNC GSHEET / CSV / PUSH UPDATE
  // =========================================================================
  let mpEditingChecklist = [];

  function renderMpChecklistEditorHtml() {
    if (!mpEditingChecklist.length) {
      return `<div class="p-3 text-center text-[11px] text-[#6A6D70] border border-dashed rounded-lg">Belum ada item checklist. Klik <strong>+ Tambah Item Checklist</strong> di bawah.</div>`;
    }
    return mpEditingChecklist.map((it, i) => `
      <div class="border rounded-lg p-2 bg-[#F8FAFC] space-y-1.5">
        <div class="flex items-start gap-2">
          <div class="w-12 h-12 rounded-md border bg-white flex items-center justify-center overflow-hidden shrink-0">
            ${it.photoUrl
              ? `<img src="${escapeAttr(it.photoUrl)}" onclick="viewPhotoLightbox(this.src, 'Standar Checklist #${i + 1}')" class="w-full h-full object-cover cursor-zoom-in" />`
              : `<span class="text-[9px] text-[#94A3B8] text-center px-1 leading-tight">No Foto</span>`}
          </div>
          <div class="flex-1 min-w-0 space-y-1">
            <div class="flex items-center gap-1">
              <span class="text-[10px] font-bold text-brand shrink-0">#${i + 1}</span>
              <input type="text" value="${escapeAttr(it.label)}" oninput="mpEditClField(${i}, 'label', this.value)" placeholder="Nama item pengecekan *" class="sap-input px-2 py-1 text-[11px] font-semibold flex-1" />
              <button type="button" onclick="mpRemoveClRow(${i})" title="Hapus item" class="px-1.5 py-1 rounded text-[#BB0000] hover:bg-[#FDECEC] font-bold text-xs shrink-0">✕</button>
            </div>
            <input type="text" value="${escapeAttr(it.std)}" oninput="mpEditClField(${i}, 'std', this.value)" placeholder="Standar / kriteria OK (opsional, mis: Bersih & tidak bocor)" class="sap-input px-2 py-1 text-[10.5px] w-full" />
            <div class="flex items-center gap-1">
              <input type="url" value="${escapeAttr(it.photoUrl)}" onchange="mpEditClField(${i}, 'photoUrl', this.value, true)" placeholder="URL Foto Standar (GSheet / Link) atau upload ->" class="sap-input px-2 py-1 text-[10px] font-mono flex-1 min-w-0" />
              <label class="px-2 py-1 rounded bg-[#EBF4FD] border border-[#B3D7FF] text-brand font-bold text-[10px] cursor-pointer shrink-0 whitespace-nowrap">
                📷 Foto
                <input type="file" accept="image/*" capture="environment" onchange="mpUploadClMasterPhoto(${i}, event)" class="hidden" />
              </label>
            </div>
          </div>
        </div>
      </div>
    `).join('');
  }

  window.mpEditClField = function (i, field, val, rerender = false) {
    if (!mpEditingChecklist[i]) return;
    mpEditingChecklist[i][field] = String(val || '');
    if (rerender) {
      const box = document.getElementById('mpChecklistEditorList');
      if (box) box.innerHTML = renderMpChecklistEditorHtml();
    }
  };

  window.mpAddClRow = function () {
    mpEditingChecklist.push({ label: '', std: '', photoUrl: '' });
    const box = document.getElementById('mpChecklistEditorList');
    if (box) {
      box.innerHTML = renderMpChecklistEditorHtml();
      box.scrollTop = box.scrollHeight;
    }
  };

  window.mpRemoveClRow = function (i) {
    mpEditingChecklist.splice(i, 1);
    const box = document.getElementById('mpChecklistEditorList');
    if (box) box.innerHTML = renderMpChecklistEditorHtml();
  };

  window.mpUploadClMasterPhoto = async function (i, event) {
    const f = event?.target?.files?.[0];
    if (!f || !mpEditingChecklist[i]) return;
    try {
      const dataUrl = await compressImage(f);
      mpEditingChecklist[i].photoUrl = dataUrl;
      const box = document.getElementById('mpChecklistEditorList');
      if (box) box.innerHTML = renderMpChecklistEditorHtml();
    } catch (err) {
      showToast('Gagal upload foto checklist.', 'error');
    } finally {
      if (event.target) event.target.value = '';
    }
  };

  window.mpOpenAmMasterModal = function (idx = -1) {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Khusus Staff/Admin.', 'error');
    const m = idx >= 0 ? normalizeAmMaster(MP.amMasters[idx]) : {
      id: 'AMM-' + String(MP.amMasters.length + 1).padStart(3, '0'),
      code: '', machineName: '', area: 'PRODUKSI', intervalDays: 30,
      nextDueDate: fmtIsoDate(new Date()), estMinutes: 90, priority: 'Medium',
      basicCondition: '', partsList: '',
      checklist: [
        { label: 'Membersihkan area mesin', std: 'Bebas debu & sisa produk', photoUrl: '' },
        { label: 'Memeriksa kebocoran', std: 'Tidak ada rembesan oli/angin', photoUrl: '' },
        { label: 'Memeriksa baut & sambungan', std: 'Semua baut kencang & lengkap', photoUrl: '' }
      ],
      active: true
    };
    mpEditingChecklist = (m.checklist || []).map(x => ({ ...normalizeAmChecklistItem(x) }));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">${idx >= 0 ? 'Edit Master AM — ' + escapeHtml(m.machineName) : '+ Tambah Master AM Mesin'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2 shrink-0">✕</button>
      </div>
      <form onsubmit="mpSaveAmMaster(event, ${idx})" class="p-4 space-y-2.5 text-xs max-h-[82vh] overflow-y-auto">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Nama Mesin *</label><input id="mmName" required value="${escapeAttr(m.machineName)}" class="sap-input px-2.5 py-1.5" /></div>
          <div><label class="font-bold block mb-1">Kode Mesin</label><input id="mmCode" value="${escapeAttr(m.code)}" class="sap-input px-2.5 py-1.5 font-mono" /></div>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div><label class="font-bold block mb-1">Area / Line</label><input id="mmArea" value="${escapeAttr(m.area)}" class="sap-input px-2 py-1.5" /></div>
          <div><label class="font-bold block mb-1">Interval (Hari)</label><input id="mmInt" type="number" min="7" value="${m.intervalDays || 30}" class="sap-input px-2 py-1.5" /></div>
          <div><label class="font-bold block mb-1">Jadwal Berikutnya</label><input id="mmDue" type="date" value="${escapeAttr(m.nextDueDate)}" class="sap-input px-2 py-1.5" /></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Estimasi (Menit)</label><input id="mmEst" type="number" min="15" value="${m.estMinutes || 90}" class="sap-input px-2 py-1.5" /></div>
          <div><label class="font-bold block mb-1">Prioritas</label><select id="mmPrio" class="sap-input px-2 py-1.5">${JO_PRIORITIES.map(p => `<option value="${p}" ${m.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        </div>
        <div><label class="font-bold block mb-1">Standar Basic Condition</label><input id="mmBasic" value="${escapeAttr(m.basicCondition)}" class="sap-input px-2.5 py-1.5" /></div>
        <div><label class="font-bold block mb-1">Daftar Part Standar</label><input id="mmParts" value="${escapeAttr(m.partsList)}" class="sap-input px-2.5 py-1.5" /></div>

        <div class="border-t pt-2 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label class="font-bold text-[#354A5F]">Detail List &amp; Foto Standar Checklist AM</label>
            <button type="button" onclick="mpAddClRow()" class="px-2.5 py-1 rounded bg-[#EAF8F0] border border-[#BAE8CD] text-[#107E3E] font-bold text-[10.5px]">+ Tambah Item</button>
          </div>
          <div id="mpChecklistEditorList" class="space-y-2 max-h-60 overflow-y-auto pr-0.5">
            ${renderMpChecklistEditorHtml()}
          </div>
        </div>

        <div class="flex gap-2 pt-2 border-t">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Master &amp; Checklist</button>
          ${idx >= 0 ? `<button type="button" onclick="mpDeleteAmMaster(${idx})" class="px-3 py-2.5 border border-[#BB0000] text-[#BB0000] rounded-lg font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpSaveAmMaster = async function (e, idx) {
    e.preventDefault();
    const cleanChecklist = mpEditingChecklist
      .map(normalizeAmChecklistItem)
      .filter(it => it.label);
    const rec = {
      id: idx >= 0 ? MP.amMasters[idx].id : ('AMM-' + String(Date.now()).slice(-4)),
      machineName: document.getElementById('mmName').value.trim(),
      code: document.getElementById('mmCode').value.trim() || 'MC',
      area: document.getElementById('mmArea').value.trim() || 'PRODUKSI',
      intervalDays: parseInt(document.getElementById('mmInt').value || '30', 10),
      nextDueDate: document.getElementById('mmDue').value || fmtIsoDate(new Date()),
      estMinutes: parseInt(document.getElementById('mmEst').value || '90', 10),
      priority: document.getElementById('mmPrio').value,
      basicCondition: document.getElementById('mmBasic').value.trim(),
      cleanStandard: 'Sesuai standar kebersihan mesin',
      inspectStandard: 'Sesuai standar inspeksi rutin',
      componentCheck: 'Komponen utama & safety',
      partsList: document.getElementById('mmParts').value.trim(),
      checklist: cleanChecklist,
      lastCompletedAt: idx >= 0 ? (MP.amMasters[idx].lastCompletedAt || '') : '',
      active: true
    };
    if (idx >= 0) MP.amMasters[idx] = rec; else MP.amMasters.unshift(rec);

    // Sinkronkan juga ke tiket AM yang masih Open/Assigned untuk mesin ini agar checklist & foto barunya langsung tampil
    (MP.amTickets || []).forEach(t => {
      if (t.masterId === rec.id && ['Open', 'Assigned'].includes(t.status)) {
        const oldMap = new Map((t.checklistItems || []).map(c => [c.label, c]));
        t.checklistItems = rec.checklist.map(it => {
          const prev = oldMap.get(it.label);
          return {
            label: it.label,
            std: it.std,
            photoUrl: it.photoUrl,
            done: prev ? !!prev.done : false,
            note: prev ? (prev.note || '') : '',
            actualPhoto: prev ? (prev.actualPhoto || '') : ''
          };
        });
      }
    });

    await mpSyncToCloud('mp_am_masters', MP.amMasters);
    await mpSyncToCloud('mp_am_tickets', MP.amTickets);
    closeActionModal();
    renderAll();
    showToast(`Master AM ${rec.machineName} (${cleanChecklist.length} checklist) disimpan & tersinkron!`);
  };

  window.mpDeleteAmMaster = async function (idx) {
    if (!confirm('Hapus master AM mesin ini?')) return;
    MP.amMasters.splice(idx, 1);
    await mpSyncToCloud('mp_am_masters', MP.amMasters);
    closeActionModal();
    renderAll();
    showToast('Master AM dihapus.', 'info');
  };

  // --- SYNC GSHEET & CSV MASTER + CHECKLIST AM ---
  function mpParseCsvRow(line) {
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

  function mpParseCsvFull(txt) {
    return String(txt || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()).map(mpParseCsvRow);
  }

  function mpNormalizeGSheetCsvUrl(rawUrl) {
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

  function mpParseRowsToAmMasters(rows) {
    if (!Array.isArray(rows) || rows.length < 2) throw new Error('File/Sheet kosong atau kurang dari 2 baris.');
    const hdr = rows[0].map(h => String(h ?? '').toUpperCase().replace(/[^A-Z0-9_]/g, '_').replace(/^_+|_+$/g, ''));
    const findCol = (...cands) => hdr.findIndex(h => cands.includes(h));

    const idxMach = findCol('MACHINE_NAME', 'NAMA_MESIN', 'MESIN', 'MACHINE');
    const idxCode = findCol('MACHINE_CODE', 'KODE_MESIN', 'CODE');
    const idxArea = findCol('AREA', 'LINE', 'AREA_PRODUKSI');
    const idxInt = findCol('INTERVAL_DAYS', 'INTERVAL', 'HARI');
    const idxDue = findCol('NEXT_DUE_DATE', 'JADWAL', 'JADWAL_BERIKUTNYA', 'DUE_DATE');
    const idxEst = findCol('EST_MINUTES', 'ESTIMASI', 'DURASI');
    const idxPrio = findCol('PRIORITY', 'PRIORITAS');
    const idxBasic = findCol('BASIC_CONDITION', 'STANDAR_BASIC');
    const idxParts = findCol('PARTS_LIST', 'DAFTAR_PART', 'PART');
    const idxClItem = findCol('CHECKLIST_ITEM', 'CHECKLIST', 'ITEM_CHECKLIST', 'ITEM');
    const idxClStd = findCol('CHECKLIST_STD', 'STANDAR_CHECKLIST', 'KRITERIA', 'STD');
    const idxClPhoto = findCol('CHECKLIST_PHOTO_URL', 'PHOTO_URL', 'FOTO_CHECKLIST', 'FOTO', 'IMAGE');

    if (idxMach < 0) throw new Error('Kolom MACHINE_NAME / NAMA_MESIN tidak ditemukan pada baris header!');

    const existingByName = new Map((MP.amMasters || []).map(m => [String(m.machineName).toUpperCase().trim(), m]));
    const grouped = new Map();

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const mName = String(r[idxMach] ?? '').trim();
      if (!mName || mName.toUpperCase() === 'MACHINE_NAME') continue;
      const key = mName.toUpperCase();

      if (!grouped.has(key)) {
        const old = existingByName.get(key);
        grouped.set(key, {
          id: old?.id || ('AMM-' + String(grouped.size + 1).padStart(3, '0')),
          machineName: mName,
          code: (idxCode >= 0 && String(r[idxCode] || '').trim()) ? String(r[idxCode]).trim() : (old?.code || ('MC-' + String(grouped.size + 1).padStart(3, '0'))),
          area: (idxArea >= 0 && String(r[idxArea] || '').trim()) ? String(r[idxArea]).trim() : (old?.area || 'PRODUKSI'),
          intervalDays: (idxInt >= 0 && parseInt(r[idxInt], 10)) ? parseInt(r[idxInt], 10) : (old?.intervalDays || 30),
          nextDueDate: (idxDue >= 0 && String(r[idxDue] || '').trim()) ? String(r[idxDue]).trim() : (old?.nextDueDate || fmtIsoDate(new Date())),
          estMinutes: (idxEst >= 0 && parseInt(r[idxEst], 10)) ? parseInt(r[idxEst], 10) : (old?.estMinutes || 90),
          priority: (idxPrio >= 0 && String(r[idxPrio] || '').trim()) ? String(r[idxPrio]).trim() : (old?.priority || 'Medium'),
          basicCondition: (idxBasic >= 0 && String(r[idxBasic] || '').trim()) ? String(r[idxBasic]).trim() : (old?.basicCondition || '-'),
          cleanStandard: old?.cleanStandard || 'Sesuai standar kebersihan mesin',
          inspectStandard: old?.inspectStandard || 'Sesuai standar inspeksi rutin',
          componentCheck: old?.componentCheck || 'Komponen utama & safety',
          partsList: (idxParts >= 0 && String(r[idxParts] || '').trim()) ? String(r[idxParts]).trim() : (old?.partsList || '-'),
          checklist: [],
          lastCompletedAt: old?.lastCompletedAt || '',
          active: true
        });
      }

      const itemLabel = idxClItem >= 0 ? String(r[idxClItem] ?? '').trim() : '';
      if (itemLabel) {
        grouped.get(key).checklist.push({
          label: itemLabel,
          std: idxClStd >= 0 ? String(r[idxClStd] ?? '').trim() : '',
          photoUrl: idxClPhoto >= 0 ? String(r[idxClPhoto] ?? '').trim() : ''
        });
      }
    }

    const parsed = [...grouped.values()].map(normalizeAmMaster);
    if (!parsed.length) throw new Error('Tidak ada baris mesin AM valid yang terbaca.');
    return parsed;
  }

  window.mpDownloadAmMasterCsvTemplate = function () {
    const hdr = 'MACHINE_NAME,MACHINE_CODE,AREA,INTERVAL_DAYS,NEXT_DUE_DATE,EST_MINUTES,PRIORITY,BASIC_CONDITION,PARTS_LIST,CHECKLIST_ITEM,CHECKLIST_STD,CHECKLIST_PHOTO_URL';
    const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [];
    (MP.amMasters || []).forEach(m => {
      const items = (m.checklist && m.checklist.length) ? m.checklist.map(normalizeAmChecklistItem) : [{ label: 'Cek kondisi umum mesin', std: 'Normal & bersih', photoUrl: '' }];
      items.forEach(it => {
        rows.push([
          escCsv(m.machineName), escCsv(m.code), escCsv(m.area), m.intervalDays || 30, escCsv(m.nextDueDate || ''),
          m.estMinutes || 90, escCsv(m.priority || 'Medium'), escCsv(m.basicCondition || ''), escCsv(m.partsList || ''),
          escCsv(it.label), escCsv(it.std), escCsv(it.photoUrl)
        ].join(','));
      });
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[hdr, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `TEMPLATE_GSHEET_MASTER_CHECKLIST_AM_${fmtIsoDate(new Date())}.csv`;
    a.click();
  };

  window.mpUploadAmMasterCsv = function (event) {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Khusus Admin/Staff.', 'error');
    const f = event?.target?.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async function (ev) {
      try {
        const rows = mpParseCsvFull(String(ev.target?.result || ''));
        const parsed = mpParseRowsToAmMasters(rows);
        MP.amMasters = parsed;
        MP.config.amLastSync = new Date().toISOString();
        await mpSyncToCloud('mp_am_masters', MP.amMasters);
        await mpSyncToCloud('mp_config', MP.config);
        renderAll();
        const totalCl = parsed.reduce((acc, m) => acc + (m.checklist || []).length, 0);
        showToast(`Berhasil import ${parsed.length} mesin (${totalCl} item checklist) & sync ke Cloud!`);
      } catch (err) {
        showToast('Gagal baca CSV AM: ' + (err.message || err), 'error');
      } finally {
        if (event.target) event.target.value = '';
      }
    };
    reader.readAsText(f, 'UTF-8');
  };

  window.mpSyncAmFromGSheet = async function () {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Khusus Admin/Staff.', 'error');
    const rawUrl = (document.getElementById('mpAmCsvUrl')?.value || MP.config.amMasterCsvUrl || '').trim();
    const gasUrl = (document.getElementById('mpAmGasUrl')?.value || MP.config.amGasUrl || '').trim();
    if (!rawUrl && !gasUrl) return showToast('Isi URL Google Sheets (.csv) atau URL Web App Apps Script (/exec)!', 'error');

    showToast('Menarik Master & Checklist AM dari Google Sheets...', 'info');
    try {
      let rows = null;
      const isDirectGas = /^https:\/\/script\.google\.com\/macros\/s\//i.test(rawUrl);
      if (isDirectGas) {
        const sep = rawUrl.includes('?') ? '&' : '?';
        const r = await fetch(`${rawUrl}${sep}action=am_master_json&_t=${Date.now()}`);
        const j = await r.json();
        if (!j || !Array.isArray(j.rows)) throw new Error(j?.error || 'Respons GAS tidak berisi rows.');
        rows = j.rows;
      } else if (rawUrl) {
        const fetchUrl = mpNormalizeGSheetCsvUrl(rawUrl);
        const r = await fetch(fetchUrl + (fetchUrl.includes('?') ? '&' : '?') + '_t=' + Date.now());
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const txt = await r.text();
        if (/^\s*<!doctype html>|^\s*<html/i.test(txt)) {
          throw new Error('Link GSheet dibatasi login domain kantor. Gunakan "Publish to web (.csv)", URL Web App GAS (/exec), atau Upload CSV.');
        }
        rows = mpParseCsvFull(txt);
      } else if (gasUrl) {
        const sep = gasUrl.includes('?') ? '&' : '?';
        const r = await fetch(`${gasUrl}${sep}action=am_master_json&_t=${Date.now()}`);
        const j = await r.json();
        if (!j || !Array.isArray(j.rows)) throw new Error(j?.error || 'Respons GAS tidak berisi rows.');
        rows = j.rows;
      }

      const parsed = mpParseRowsToAmMasters(rows);
      MP.amMasters = parsed;
      MP.config.amMasterCsvUrl = rawUrl;
      MP.config.amGasUrl = gasUrl;
      MP.config.amLastSync = new Date().toISOString();
      await mpSyncToCloud('mp_am_masters', MP.amMasters);
      await mpSyncToCloud('mp_config', MP.config);
      renderAll();
      const totalCl = parsed.reduce((acc, m) => acc + (m.checklist || []).length, 0);
      showToast(`Sync GSheet sukses: ${parsed.length} mesin & ${totalCl} item checklist!`);
    } catch (err) {
      showToast('Gagal sync GSheet AM: ' + (err.message || err), 'error');
    }
  };

  window.mpSaveAmGSheetConfig = async function (e) {
    if (e) e.preventDefault();
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Khusus Admin/Staff.', 'error');
    MP.config.amMasterCsvUrl = (document.getElementById('mpAmCsvUrl')?.value || '').trim();
    MP.config.amGasUrl = (document.getElementById('mpAmGasUrl')?.value || '').trim();
    await mpSyncToCloud('mp_config', MP.config);
    renderCurrentView();
    showToast('Konfigurasi GSheet Master AM disimpan!');
  };

  window.mpPushAmMasterToGSheet = async function () {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Khusus Admin/Staff.', 'error');
    const gasUrl = (document.getElementById('mpAmGasUrl')?.value || MP.config.amGasUrl || '').trim();
    if (!gasUrl || !/^https:\/\/script\.google\.com\/macros\/s\//i.test(gasUrl)) {
      return showToast('Isi dulu URL Web App Google Apps Script (/exec) untuk Push Update ke GSheet!', 'error');
    }
    showToast('Mengirim update Master & Checklist AM dari LUMAINT ke GSheet...', 'info');
    try {
      const resp = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'sync_am_masters_push', masters: MP.amMasters })
      });
      const json = await resp.json();
      if (json && json.ok) {
        MP.config.amLastSync = new Date().toISOString();
        await mpSyncToCloud('mp_config', MP.config);
        renderCurrentView();
        showToast('Update Master & Checklist AM berhasil di-push ke Google Sheets!');
      } else {
        throw new Error(json?.error || 'Server GAS mengembalikan gagal.');
      }
    } catch (err) {
      showToast('Gagal push ke GSheet: ' + (err.message || err), 'error');
    }
  };

  window.mpExportHistoryCsv = function () {
    if (!canMpAction('mp_act_export') && !isAdminNS()) return showToast('Akses export dikunci.', 'error');
    const all = getAllCombinedTickets();
    const hdr = ['TIPE', 'NO_TIKET', 'MESIN', 'AREA', 'PELAPOR', 'PIC', 'TGL_BUAT', 'MULAI', 'SELESAI', 'DURASI_MNT', 'STATUS', 'VERIFIKATOR', 'PART_DIPAKAI', 'LAPORAN'];
    const rows = all.map(r => [
      r.type, r.id, `"${(r.machineName || '').replace(/"/g, '""')}"`, `"${(r.area || '').replace(/"/g, '""')}"`,
      `"${(r.reporterName || 'System AM').replace(/"/g, '""')}"`, `"${formatTicketPicsLabel(r).replace(/"/g, '""')}"`,
      r.createdAt || '', r.startedAt || '', r.completedAt || '',
      (r.startedAt && r.completedAt) ? (diffMinutes(r.startedAt, r.completedAt) || 0) : '',
      r.status, `"${(r.verifiedBy || '-').replace(/"/g, '""')}"`,
      `"${(r.partsOrdered || []).map(p => `${p.mid}:${p.partName}(x${p.qty})`).join('; ').replace(/"/g, '""')}"`,
      `"${(r.reportNote || r.description || '').replace(/"/g, '""')}"`
    ].join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[hdr.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `HISTORY_MO_PROJECT_${fmtIsoDate(new Date())}.csv`;
    a.click();
  };

  // =========================================================================
  // 7. VIEWS — POLA LAUNCHER EWO + WADAH ADMIN + WADAH MO
  // =========================================================================

  // 7.1 LAUNCHER UTAMA MO PROJECT (PERSIS GAYA EWO / AM: 1 BAR ATAS + GRID 6 KARTU)
  function viewMpLauncher() {
    const badges = getMpSubBadges();
    const allowed = MP_SUBMENUS_META.filter(m => canMpMenu(m.id));
    const onProgCnt = getAllCombinedTickets().filter(t => t.status === 'On Progress').length;
    return `
      <div class="space-y-4">
        <div class="sap-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs text-[#6A6D70]">
            MO Project Aktif: <strong class="text-brand">${onProgCnt} On Progress</strong> • Master AM: <strong>${MP.amMasters.length} Mesin</strong>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="mpLoadFromSupabase(false)" class="px-3 py-1.5 rounded-lg bg-white border border-[#0A6ED1] text-brand text-xs font-semibold">↻ Sync Cloud</button>
            ${(canMpAction('mp_act_manage_am') || isAdminNS()) ? `<button type="button" onclick="mpRunAutoGenerateAm(true)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-semibold">⚡ Generate AM</button>` : ''}
            ${canMpAction('mp_act_tv') ? `<button type="button" onclick="navigateTo('mp_tv')" class="px-3 py-1.5 rounded-lg sap-shell text-white text-xs font-semibold flex items-center gap-1">${svgIcon('tv', 'w-3.5 h-3.5')} Display TV</button>` : ''}
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          ${allowed.map(s => `
            <button type="button" onclick="navigateTo('${s.id}')" class="relative sap-card rounded-xl p-4 text-left flex flex-col gap-2.5 active:scale-95 transition hover:border-[#0A6ED1]">
              ${waBadgeHtml(badges[s.id] || 0)}
              <div class="w-10 h-10 rounded-lg ${s.tint} flex items-center justify-center">${svgIcon(s.icon, 'w-5 h-5')}</div>
              <div>
                <div class="text-xs font-bold text-[#22262A]">${escapeHtml(s.label)}</div>
                <div class="text-[11px] text-[#6A6D70] mt-0.5">${escapeHtml(s.desc)}</div>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  // 7.2 INPUT NOTIFIKASI JO PROJECT
  function viewMpJoInput() {
    const machineNames = [...new Set((state.machines || []).map(m => m.nama))].sort();
    const u = state.currentUser || {};
    return `
      <div class="max-w-lg mx-auto sap-card rounded-xl overflow-hidden">
        <form onsubmit="mpSubmitJoForm(event)" class="p-4 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2 bg-[#F3F5F7] p-2.5 rounded-lg">
            <div><span class="block text-[9px] text-[#6A6D70] font-bold">PELAPOR</span><strong class="truncate block">${escapeHtml(u.idUser)}</strong></div>
            <div><span class="block text-[9px] text-[#6A6D70] font-bold">GRUP / ROLE</span><strong>${escapeHtml(u.role)} • ${escapeHtml(u.grup)}</strong></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block font-semibold mb-1">Nama Mesin *</label>
              <input id="mpJoMachine" list="mpMachineList" required placeholder="Pilih atau ketik nama mesin" class="sap-input px-2.5 py-2" />
              <datalist id="mpMachineList">${machineNames.map(m => `<option value="${escapeAttr(m)}">`).join('')}</datalist>
            </div>
            <div><label class="block font-semibold mb-1">Area / Line Produksi *</label><input id="mpJoArea" required placeholder="Contoh: BOTOL / MIXING" class="sap-input px-2.5 py-2" /></div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div><label class="block font-semibold mb-1">Kategori Pekerjaan *</label><select id="mpJoCat" class="sap-input px-2.5 py-2">${JO_CATEGORIES.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('')}</select></div>
            <div><label class="block font-semibold mb-1">Prioritas *</label><select id="mpJoPrio" class="sap-input px-2.5 py-2">${JO_PRIORITIES.map(p => `<option value="${p}" ${p === 'Medium' ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
          </div>
          <div><label class="block font-semibold mb-1">Deskripsi Masalah / Kebutuhan *</label><textarea id="mpJoDesc" required rows="3" placeholder="Jelaskan pekerjaan project yang dibutuhkan..." class="sap-input p-2.5"></textarea></div>
          <div>
            <div class="flex justify-between mb-1"><label class="font-semibold">Foto Kondisi Aktual (Before)</label><button type="button" onclick="mpSampleJoBefore()" class="text-[11px] text-brand font-bold">Foto Contoh</button></div>
            <label class="border-2 border-dashed border-[#BFC6CE] rounded-xl p-3.5 flex flex-col items-center cursor-pointer bg-[#F8FAFC]">
              ${svgIcon('camera', 'w-5 h-5 text-brand mb-1')}
              <span class="text-xs text-[#6A6D70]">Ketuk untuk Ambil / Pilih Foto</span>
              <input type="file" accept="image/*" capture="environment" class="hidden" onchange="mpUploadJoBefore(event)" />
            </label>
            <img id="mpJoPrevBefore" class="hidden mt-2 w-full h-28 object-cover rounded-lg border" />
          </div>
          <button type="submit" class="w-full py-3 rounded-xl btn-brand font-bold text-xs uppercase shadow">Kirim ke Wadah Tiket Admin</button>
        </form>
      </div>
    `;
  }

  // 7.3 WADAH TIKET ADMIN / STAFF PROJECT (ANTREAN REVIEW, ASSIGN PIC & VERIFIKASI)
  function viewMpAdminQueue() {
    const canReview = canMpAction('mp_act_review_jo') || isAdminNS();
    const all = getAllCombinedTickets();
    const needReview = all.filter(t => ['Open', 'Waiting Review', 'Approved', 'Pending'].includes(t.status));
    const needVerify = all.filter(t => t.status === 'Completed');

    const tab = MP.ui.adminTab || 'review';
    let baseList = tab === 'review' ? needReview : tab === 'verify' ? needVerify : all.filter(t => t.status !== 'Closed');
    const q = (MP.ui.adminSearch || '').toLowerCase().trim();
    const filtered = baseList.filter(t => {
      if (MP.ui.adminTypeFilter !== 'ALL' && t.type !== MP.ui.adminTypeFilter) return false;
      return !q || `${t.id} ${t.machineName} ${t.area} ${formatTicketPicsLabel(t)} ${t.reporterName} ${t.description || ''}`.toLowerCase().includes(q);
    });

    return `
      <div class="space-y-3">
        <div class="rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${canReview ? 'bg-[#EAF8F0] border-[#BAE8CD] text-[#107E3E]' : 'bg-[#FEF3E8] border-[#FAD4B4] text-[#B45309]'}">
          ${canReview ? '✓ Wadah Tiket Admin / Staff Project: Review JO masuk, tugaskan PIC ke Wadah MO, dan verifikasi laporan selesai.' : '🔒 Mode Lihat: Hanya Admin / Staff Project yang dapat menugaskan PIC & verifikasi.'}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex bg-white border rounded-xl p-1 gap-1 overflow-x-auto">
            <button type="button" onclick="MP.ui.adminTab='review'; MP.ui.adminLimit=30; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'review' ? 'bg-[#354A5F] text-white' : 'text-[#6A6D70]'}">Antrean Assign (${needReview.length})</button>
            <button type="button" onclick="MP.ui.adminTab='verify'; MP.ui.adminLimit=30; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'verify' ? 'bg-[#107E3E] text-white' : 'text-[#6A6D70]'}">Butuh Verifikasi (${needVerify.length})</button>
            <button type="button" onclick="MP.ui.adminTab='all'; MP.ui.adminLimit=30; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'all' ? 'bg-[#0A6ED1] text-white' : 'text-[#6A6D70]'}">Semua Aktif (${all.filter(t => t.status !== 'Closed').length})</button>
          </div>
          <div class="flex gap-1.5">
            ${['ALL', 'JO', 'AM'].map(tp => `<button type="button" onclick="MP.ui.adminTypeFilter='${tp}'; renderCurrentView();" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border ${MP.ui.adminTypeFilter === tp ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">${tp === 'ALL' ? 'Semua' : tp}</button>`).join('')}
          </div>
        </div>

        <div class="sap-card rounded-xl p-2.5">
          <input type="search" value="${escapeAttr(MP.ui.adminSearch)}" oninput="MP.ui.adminSearch=this.value; renderCurrentView();" placeholder="Cari nomor tiket, mesin, area, PIC..." class="sap-input px-3 py-1.5 text-xs" />
        </div>

        ${filtered.length === 0 ? `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Wadah ini sedang kosong.</div>` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${filtered.slice(0, MP.ui.adminLimit || 30).map(t => renderMpTicketCard(t, 'ADMIN')).join('')}
          </div>
          ${filtered.length > (MP.ui.adminLimit || 30) ? `
            <div class="text-center pt-1">
              <button type="button" onclick="MP.ui.adminLimit=(MP.ui.adminLimit||30)+30; renderCurrentView();" class="px-4 py-2 rounded-lg btn-brand text-xs font-bold">Tampilkan 30 Tiket Lagi (${filtered.length - (MP.ui.adminLimit || 30)} tersisa)</button>
            </div>
          ` : ''}
        `}
      </div>
    `;
  }

  // 7.4 WADAH WORK ORDER MO (KHUSUS PEKERJAAN MO YANG DITUGASKAN)
  function viewMpMoWo() {
    const u = state.currentUser;
    const role = getNormalizedRole(u);
    const all = getAllCombinedTickets();
    const myTickets = all.filter(t => role === 'MO' ? isUserAssignedToTicket(t, u) : getTicketAssignedPics(t).length > 0);

    const activeList = myTickets.filter(t => ['Assigned', 'On Progress', 'Pending'].includes(t.status));
    const doneList = myTickets.filter(t => ['Completed', 'Verified', 'Closed'].includes(t.status));

    const tab = MP.ui.moTab || 'active';
    const q = (MP.ui.moSearch || '').toLowerCase().trim();
    const filtered = (tab === 'active' ? activeList : doneList).filter(t => {
      if (MP.ui.moTypeFilter !== 'ALL' && t.type !== MP.ui.moTypeFilter) return false;
      return !q || `${t.id} ${t.machineName} ${t.area} ${formatTicketPicsLabel(t)}`.toLowerCase().includes(q);
    });

    return `
      <div class="space-y-3">
        <div class="rounded-xl px-3.5 py-2.5 text-xs font-semibold border bg-[#F2EEFF] border-[#D5C9FF] text-[#5D36FF]">
          🔧 Wadah Work Order MO (${role === 'MO' ? escapeHtml(u.idUser) : 'Semua PIC MO'}): Jalankan tugas JO/AM, isi checklist Basic Condition, ORDER sparepart, lalu lapor selesai.
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex bg-white border rounded-xl p-1 gap-1">
            <button type="button" onclick="MP.ui.moTab='active'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'active' ? 'bg-[#5D36FF] text-white' : 'text-[#6A6D70]'}">Tugas Aktif (${activeList.length})</button>
            <button type="button" onclick="MP.ui.moTab='done'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'done' ? 'bg-[#107E3E] text-white' : 'text-[#6A6D70]'}">Selesai / Menunggu Verif (${doneList.length})</button>
          </div>
          <div class="flex gap-1.5">
            ${['ALL', 'JO', 'AM'].map(tp => `<button type="button" onclick="MP.ui.moTypeFilter='${tp}'; renderCurrentView();" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border ${MP.ui.moTypeFilter === tp ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">${tp === 'ALL' ? 'Semua' : tp}</button>`).join('')}
          </div>
        </div>

        <div class="sap-card rounded-xl p-2.5">
          <input type="search" value="${escapeAttr(MP.ui.moSearch)}" oninput="MP.ui.moSearch=this.value; renderCurrentView();" placeholder="Cari tiket, mesin, area..." class="sap-input px-3 py-1.5 text-xs" />
        </div>

        ${filtered.length === 0 ? `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Tidak ada Work Order MO di tab ini.</div>` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${filtered.map(t => renderMpTicketCard(t, 'MO')).join('')}
          </div>
        `}
      </div>
    `;
  }

  // Kartu Tiket Terpadu untuk Wadah Admin & Wadah MO
  function renderMpTicketCard(t, mode) {
    const canReview = canMpAction('mp_act_review_jo') || isAdminNS();
    const canExec = canMpAction('mp_act_exec_mo') || isAdminNS();
    const canOrder = canMpAction('mp_act_order_part');
    const isAm = t.type === 'AM';
    const doneCnt = isAm ? (t.checklistItems || []).filter(c => c.done).length : 0;
    const totCnt = isAm ? (t.checklistItems || []).length : 0;
    const abnRefs = isAm ? getMachineInspectionRefs(t.machineName) : [];

    return `
      <div class="sap-card rounded-xl overflow-hidden flex flex-col">
        <div class="px-3 py-2 bg-[#F8FAFC] border-b flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${mpTypeBadge(t.type)}
            <span class="font-mono font-bold text-[11px] text-[#354A5F]">${escapeHtml(t.id)}</span>
            ${mpPriorityBadge(t.priority)}
          </div>
          ${mpStatusBadge(t.status)}
        </div>

        <div class="p-3 space-y-2 text-xs flex-1">
          <div class="flex gap-2.5 items-start">
            ${t.fotoBefore ? `<img src="${escapeAttr(t.fotoBefore)}" onclick="viewPhotoLightbox(this.src, '${escapeAttr(t.id)} - ${escapeAttr(t.machineName)}')" class="w-14 h-14 rounded-lg object-cover border shrink-0 cursor-zoom-in" />` : ''}
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex justify-between items-start gap-1">
                <div class="font-bold text-sm truncate">${escapeHtml(t.machineName)}</div>
                ${t.status === 'On Progress' && t.startedAt ? `<span class="font-mono font-bold text-[11px] text-[#BB0000] bg-[#FDECEC] px-1.5 py-0.5 rounded shrink-0" data-timer-start="${t.startedAt}">${fmtDurationLive(t.startedAt)}</span>` : ''}
              </div>
              <div class="text-[11px] text-[#6A6D70] truncate">${escapeHtml(t.area || '-')} • ${isAm ? ('Jadwal: ' + escapeHtml(t.scheduledDate || '-')) : escapeHtml(t.category || 'JO Project')}</div>
              <div class="text-[11px] text-brand font-semibold leading-snug">PIC${getTicketAssignedPics(t).length > 1 ? ` Tim (${getTicketAssignedPics(t).length})` : ''}: ${escapeHtml(formatTicketPicsLabel(t))}</div>
            </div>
          </div>

          <div class="text-[11.5px] text-[#22262A]">${escapeHtml(isAm ? ('Basic Condition: ' + (t.basicCondition || '-')) : (t.description || '-'))}</div>

          ${isAm && totCnt > 0 ? `
            <details class="border rounded-lg p-2 bg-[#FAFBFC]" ${mode === 'MO' && t.status === 'On Progress' ? 'open' : ''}>
              <summary class="cursor-pointer font-bold text-[11px] text-[#354A5F]">Checklist Standar AM + Foto (${doneCnt}/${totCnt})</summary>
              <div class="mt-2 space-y-2">
                ${(t.checklistItems || []).map((c, idx) => `
                  <div class="border rounded-md p-2 bg-white space-y-1.5">
                    <div class="flex items-start gap-2">
                      <input type="checkbox" ${c.done ? 'checked' : ''} ${t.status === 'Closed' ? 'disabled' : ''} onchange="mpToggleAmChecklist('${escapeAttr(t.id)}', ${idx}, this.checked)" class="mt-0.5 accent-[#107E3E] shrink-0" />
                      <div class="min-w-0 flex-1 leading-tight">
                        <div class="text-[11px] font-semibold ${c.done ? 'line-through text-[#6A6D70]' : 'text-[#22262A]'}">${escapeHtml(c.label)}</div>
                        ${c.std ? `<div class="text-[10px] text-[#556B82] mt-0.5">Std: ${escapeHtml(c.std)}</div>` : ''}
                      </div>
                      ${t.status !== 'Closed' && (canExec || canReview) ? `
                        <label class="px-2 py-1 rounded bg-[#EBF4FD] border border-[#B3D7FF] text-brand font-bold text-[10px] cursor-pointer shrink-0 whitespace-nowrap">
                          📷 + Foto
                          <input type="file" accept="image/*" capture="environment" onchange="mpUploadAmCheckPhoto('${escapeAttr(t.id)}', ${idx}, event)" class="hidden" />
                        </label>
                      ` : ''}
                    </div>
                    ${(() => {
                      const actPhotos = normalizePhotoEntries(c.actualPhotos, c.actualPhoto, t.picName || 'MO', '');
                      if (!c.photoUrl && !actPhotos.length) return '';
                      return `
                        <div class="flex items-center gap-2 pl-5 overflow-x-auto pb-0.5">
                          ${c.photoUrl ? `
                            <div class="text-center shrink-0">
                              <img src="${escapeAttr(c.photoUrl)}" onclick="viewPhotoLightbox(this.src, 'Foto Standar: ${escapeAttr(c.label)}')" class="w-14 h-12 object-cover rounded border cursor-zoom-in" />
                              <div class="text-[9px] text-[#6A6D70]">Standar</div>
                            </div>
                          ` : ''}
                          ${actPhotos.map((ap, pi) => `
                            <div class="text-center shrink-0">
                              <img src="${escapeAttr(ap.url)}" onclick="viewPhotoLightbox(this.src, 'Foto Aktual #${pi + 1} (${escapeAttr(ap.by)}): ${escapeAttr(c.label)}')" class="w-14 h-12 object-cover rounded border border-[#107E3E] cursor-zoom-in" />
                              <div class="text-[9px] text-[#107E3E] font-bold max-w-[56px] truncate" title="${escapeAttr(ap.by)}">${escapeHtml((ap.by || 'MO').split(' ')[0])}</div>
                            </div>
                          `).join('')}
                        </div>
                      `;
                    })()}
                  </div>
                `).join('')}
              </div>
            </details>
          ` : ''}

          ${abnRefs.length ? `<details class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-lg px-2 py-1 text-[10.5px]"><summary class="cursor-pointer font-bold text-[#E9730C]">🔎 Inspeksi / Abnormality (${abnRefs.length})</summary><div class="mt-1 space-y-1">${abnRefs.map(a => `<div><strong>${escapeHtml(a.id)}</strong>: ${escapeHtml(a.deskripsi)}</div>`).join('')}</div></details>` : ''}
          ${(t.partsOrdered || []).length ? `<div class="text-[10.5px] bg-[#EBF4FD] text-brand px-2 py-1 rounded">📦 Order Part: ${t.partsOrdered.map(p => `${escapeHtml(p.partName)} (x${p.qty})`).join(', ')}</div>` : ''}
          ${(() => {
            const wPhotos = normalizePhotoEntries(t.workPhotos, t.fotoAfter, t.completedBy || t.picName || 'MO', '');
            if (!wPhotos.length) return '';
            return `
              <div class="bg-[#F8FAFC] border rounded-lg p-2 space-y-1">
                <div class="text-[10px] font-bold text-[#354A5F]">📷 Foto Dokumentasi Tim (${wPhotos.length})</div>
                <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  ${wPhotos.map((wp, wi) => `
                    <div class="text-center shrink-0">
                      <img src="${escapeAttr(wp.url)}" onclick="viewPhotoLightbox(this.src, '${escapeAttr(t.id)} Foto #${wi + 1} (${escapeAttr(wp.by)})')" class="w-12 h-11 object-cover rounded border border-[#107E3E] cursor-zoom-in" />
                      <div class="text-[9px] text-[#556B82] max-w-[48px] truncate" title="${escapeAttr(wp.by)}">${escapeHtml((wp.by || 'MO').split(' ')[0])}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            `;
          })()}
          ${t.reportNote ? `<div class="text-[10.5px] bg-[#EAF8F0] text-[#107E3E] px-2 py-1 rounded">✓ Laporan${t.completedBy ? ' (' + escapeHtml(t.completedBy) + ')' : ''}: ${escapeHtml(t.reportNote)}</div>` : ''}
        </div>

        <div class="px-3 py-2 bg-[#F8FAFC] border-t flex flex-wrap gap-1.5">
          ${mode === 'ADMIN' ? `
            ${canReview && ['Open', 'Waiting Review', 'Approved', 'Pending', 'Assigned', 'On Progress'].includes(t.status) ? `<button type="button" onclick="mpOpenAssignModal('${t.type}', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg btn-brand text-[11px] font-bold">${getTicketAssignedPics(t).length ? 'Edit Tim MO (' + getTicketAssignedPics(t).length + ')' : 'Assign ke MO'}</button>` : ''}
            ${canReview && t.status === 'Completed' ? `<button type="button" onclick="mpVerifyAndClose('${t.type}', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold">Verifikasi &amp; Close${isAm ? ' (Recurring)' : ''}</button>` : ''}
          ` : `
            ${canExec && ['Assigned', 'Pending'].includes(t.status) ? `<button type="button" onclick="mpChangeStatus('${t.type}', '${escapeAttr(t.id)}', 'On Progress')" class="flex-1 py-1.5 rounded-lg bg-[#5D36FF] text-white text-[11px] font-bold">Mulai Kerjakan</button>` : ''}
            ${canExec && t.status === 'On Progress' ? `<button type="button" onclick="mpOpenCompleteModal('${t.type}', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold">Lapor Selesai</button>` : ''}
            ${canExec && ['Assigned', 'On Progress', 'Pending'].includes(t.status) ? `<label class="px-2.5 py-1.5 rounded-lg bg-[#EAF8F0] border border-[#BAE8CD] text-[#107E3E] text-[11px] font-bold cursor-pointer">📷 +Foto<input type="file" accept="image/*" capture="environment" onchange="mpUploadTicketWorkPhoto('${t.type}', '${escapeAttr(t.id)}', event)" class="hidden" /></label>` : ''}
            ${canOrder && t.status !== 'Closed' ? `<button type="button" onclick="mpOpenOrderPartModal('${t.type}', '${escapeAttr(t.id)}')" class="px-2.5 py-1.5 rounded-lg border border-[#0A6ED1] text-brand text-[11px] font-bold">ORDER</button>` : ''}
          `}
        </div>
      </div>
    `;
  }

  // 7.5 JADWAL & MASTER AM MESIN (+ TAB SYNC GSHEET & CSV)
  function viewMpAmMasters() {
    const canManage = canMpAction('mp_act_manage_am') || isAdminNS();
    const tab = MP.ui.amSubTab || 'masters';
    const q = (MP.ui.amMasterSearch || '').toLowerCase().trim();
    const list = (MP.amMasters || []).map((m, idx) => ({ m: normalizeAmMaster(m), idx })).filter(({ m }) => !q || `${m.machineName} ${m.code} ${m.area}`.toLowerCase().includes(q));

    return `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex bg-white border rounded-xl p-1 gap-1 overflow-x-auto">
            <button type="button" onclick="MP.ui.amSubTab='masters'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'masters' ? 'bg-[#354A5F] text-white' : 'text-[#6A6D70]'}">Master AM Mesin (${MP.amMasters.length})</button>
            <button type="button" onclick="MP.ui.amSubTab='rotation'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'rotation' ? 'bg-[#5D36FF] text-white' : 'text-[#6A6D70]'}">Rotasi &amp; Auto-Generate</button>
            ${canManage ? `<button type="button" onclick="MP.ui.amSubTab='gsheet'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${tab === 'gsheet' ? 'bg-[#107E3E] text-white' : 'text-[#107E3E]'}">Sync GSheet &amp; CSV</button>` : ''}
          </div>
          ${canManage ? `
            <div class="flex gap-1.5">
              <button type="button" onclick="mpRunAutoGenerateAm(true)" class="px-3 py-1.5 rounded-lg bg-[#E9730C] text-white text-xs font-bold">⚡ Generate AM Bulan Ini</button>
              <button type="button" onclick="mpOpenAmMasterModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tambah Mesin</button>
            </div>
          ` : ''}
        </div>

        ${tab === 'rotation' ? `
          <div class="sap-card rounded-xl p-4 space-y-3 text-xs max-w-xl">
            <div class="font-bold text-sm text-[#354A5F]">Pengaturan Rotasi Jadwal AM Bulanan</div>
            <p class="text-[#6A6D70]">Membagi jadwal pelaksanaan AM seluruh mesin aktif secara merata berdasarkan prioritas dan riwayat terakhir, otomatis melewati hari Minggu.</p>
            <div class="flex items-end gap-2">
              <div class="flex-1"><label class="block font-bold mb-1">Kapasitas Tim MO Project (Mesin / Hari)</label><input id="mpCapInput" type="number" min="1" max="20" value="${MP.config.teamDailyCapacity || 3}" class="sap-input px-3 py-2 font-bold" /></div>
              <button type="button" onclick="mpRunScheduleRotation()" class="px-4 py-2 rounded-lg bg-[#5D36FF] text-white font-bold">Acak &amp; Bagi Jadwal</button>
            </div>
          </div>
        ` : tab === 'gsheet' ? `
          <form onsubmit="mpSaveAmGSheetConfig(event)" class="sap-card rounded-xl p-4 space-y-3.5 text-xs">
            <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-lg p-3 space-y-2">
              <div class="font-bold text-brand text-xs">Tarik Data Master &amp; Detail Checklist (+ Foto) dari Google Sheets / CSV</div>
              <div class="text-[11px] text-[#354A5F] leading-snug">
                Format 1 baris = 1 item checklist mesin (kolom: <code>MACHINE_NAME, MACHINE_CODE, AREA, INTERVAL_DAYS, NEXT_DUE_DATE, EST_MINUTES, PRIORITY, BASIC_CONDITION, PARTS_LIST, CHECKLIST_ITEM, CHECKLIST_STD, CHECKLIST_PHOTO_URL</code>). Baris dengan <code>MACHINE_NAME</code> yang sama otomatis digabung menjadi daftar checklist mesin tersebut.
              </div>
              <div class="flex flex-wrap gap-2 pt-0.5">
                <label class="px-3 py-1.5 rounded-lg bg-[#107E3E] hover:bg-[#0D6832] text-white font-bold text-[11px] cursor-pointer shadow-sm inline-flex items-center gap-1">
                  <span>📂 Upload File CSV (Sync Semua HP)</span>
                  <input type="file" accept=".csv,.txt" onchange="mpUploadAmMasterCsv(event)" class="hidden" />
                </label>
                <button type="button" onclick="mpDownloadAmMasterCsvTemplate()" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ Download Template CSV (${MP.amMasters.length} Mesin)</button>
              </div>
            </div>

            <div class="space-y-3 bg-[#F8FAFC] border rounded-lg p-3">
              <div>
                <label class="font-bold block mb-1 text-[11px]">URL Google Sheets Master &amp; Checklist AM (.csv atau Link Sheet)</label>
                <div class="flex flex-col sm:flex-row gap-1.5">
                  <input id="mpAmCsvUrl" type="url" value="${escapeAttr(MP.config.amMasterCsvUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/..." class="sap-input px-2.5 py-1.5 flex-1 font-mono text-[11px]" />
                  <button type="button" onclick="mpSyncAmFromGSheet()" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white font-bold text-[11px] shrink-0">↻ Tarik dari GSheet</button>
                </div>
                ${MP.config.amLastSync ? `<div class="text-[10px] text-[#107E3E] mt-1 font-semibold">Sinkron terakhir: ${fmtDate(MP.config.amLastSync)}</div>` : ''}
              </div>

              <div class="border-t pt-2.5">
                <label class="font-bold block mb-1 text-[11px]">URL Web App Google Apps Script (/exec) — Opsional untuk Push Update dari LUMAINT ke GSheet</label>
                <div class="flex flex-col sm:flex-row gap-1.5">
                  <input id="mpAmGasUrl" type="url" value="${escapeAttr(MP.config.amGasUrl || '')}" placeholder="https://script.google.com/macros/s/XXXX/exec" class="sap-input px-2.5 py-1.5 flex-1 font-mono text-[11px]" />
                  <button type="button" onclick="mpPushAmMasterToGSheet()" class="px-3 py-1.5 rounded-lg bg-[#5D36FF] text-white font-bold text-[11px] shrink-0">↑ Push Update ke GSheet</button>
                </div>
              </div>

              <button type="submit" class="px-4 py-2 rounded-lg btn-brand font-bold text-xs">Simpan Konfigurasi GSheet</button>
            </div>
          </form>
        ` : `
          <div class="sap-card rounded-xl p-3 space-y-2.5 text-xs">
            <input type="search" value="${escapeAttr(MP.ui.amMasterSearch)}" oninput="MP.ui.amMasterSearch=this.value; renderCurrentView();" placeholder="Cari mesin, kode, area..." class="sap-input px-3 py-1.5 text-xs max-w-sm" />
            <div class="overflow-x-auto border rounded-lg">
              <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-[#F5F6F7] border-b text-[10.5px] uppercase text-[#556B82]">
                  <tr><th class="p-2">Mesin &amp; Kode</th><th class="p-2">Area</th><th class="p-2">Interval</th><th class="p-2">Jadwal Berikutnya</th><th class="p-2">Checklist &amp; Foto</th><th class="p-2 text-right">Aksi</th></tr>
                </thead>
                <tbody class="divide-y">
                  ${list.slice(0, MP.ui.amMasterLimit || 40).map(({ m, idx }) => {
                    const photoCnt = (m.checklist || []).filter(c => c.photoUrl).length;
                    return `
                      <tr class="hover:bg-[#F8FAFC]">
                        <td class="p-2"><div class="font-bold">${escapeHtml(m.machineName)}</div><div class="text-[10px] font-mono text-[#6A6D70]">${escapeHtml(m.code)}</div></td>
                        <td class="p-2">${escapeHtml(m.area)}</td>
                        <td class="p-2">${m.intervalDays} hari (${m.estMinutes}m)</td>
                        <td class="p-2 font-bold ${m.nextDueDate < fmtIsoDate(new Date()) ? 'text-[#BB0000]' : 'text-[#107E3E]'}">${escapeHtml(m.nextDueDate)}</td>
                        <td class="p-2"><strong>${(m.checklist || []).length} item</strong> <span class="text-[10px] text-[#6A6D70]">(${photoCnt} foto)</span></td>
                        <td class="p-2 text-right">${canManage ? `<button type="button" onclick="mpOpenAmMasterModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Edit Detail</button>` : '-'}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
            ${list.length > (MP.ui.amMasterLimit || 40) ? `<div class="text-center"><button type="button" onclick="MP.ui.amMasterLimit=(MP.ui.amMasterLimit||40)+40; renderCurrentView();" class="px-4 py-1.5 rounded-lg btn-brand text-xs font-bold">Tampilkan Lebih Banyak (${list.length - (MP.ui.amMasterLimit || 40)} lagi)</button></div>` : ''}
          </div>
        `}
      </div>
    `;
  }

  // 7.6 DASHBOARD & KPI
  function viewMpDashboard() {
    const todayIso = fmtIsoDate(new Date()), curYm = todayIso.slice(0, 7);
    const jos = MP.joTickets || [], ams = MP.amTickets || [];
    const amThisMonth = ams.filter(t => t.periodKey === curYm);
    const amDone = amThisMonth.filter(t => t.status === 'Closed' || t.status === 'Verified').length;
    const amLate = (MP.amMasters || []).filter(m => m.active && m.nextDueDate && m.nextDueDate < todayIso).length;
    const joOpen = jos.filter(t => ['Open', 'Waiting Review', 'Approved', 'Assigned'].includes(t.status)).length;
    const allOnProg = [...jos, ...ams].filter(t => t.status === 'On Progress').length;
    const allCompleted = [...jos, ...ams].filter(t => ['Completed', 'Verified', 'Closed'].includes(t.status)).length;

    const picStats = {};
    [...jos, ...ams].forEach(t => {
      const pics = getTicketAssignedPics(t);
      const listPics = pics.length ? pics : ['Belum Ditugaskan'];
      listPics.forEach(pic => {
        if (!picStats[pic]) picStats[pic] = { total: 0, done: 0 };
        picStats[pic].total++;
        if (['Completed', 'Verified', 'Closed'].includes(t.status)) picStats[pic].done++;
      });
    });
    const picRank = Object.entries(picStats).sort((a, b) => b[1].done - a[1].done).slice(0, 6);
    const partsUsed = [];
    [...jos, ...ams].forEach(t => (t.partsOrdered || []).forEach(p => partsUsed.push({ ...p, ticketId: t.id, machine: t.machineName })));

    return `
      <div class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">Total JO Masuk</div><div class="text-2xl font-extrabold text-brand tabular-nums mt-0.5">${jos.length}</div><div class="text-[10px] text-[#E9730C]">Open/Antrean: ${joOpen}</div></div>
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">On Progress (JO+AM)</div><div class="text-2xl font-extrabold text-[#5D36FF] tabular-nums mt-0.5">${allOnProg}</div><div class="text-[10px] text-[#107E3E]">Selesai: ${allCompleted}</div></div>
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">AM Bulan Ini (${curYm})</div><div class="text-2xl font-extrabold text-[#107E3E] tabular-nums mt-0.5">${amDone}/${amThisMonth.length}</div><div class="text-[10px] text-[#6A6D70]">Belum selesai: ${amThisMonth.length - amDone}</div></div>
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">Mesin Terlambat AM</div><div class="text-2xl font-extrabold ${amLate > 0 ? 'text-[#BB0000]' : 'text-[#107E3E]'} tabular-nums mt-0.5">${amLate}</div><div class="text-[10px] text-[#6A6D70]">Total Master: ${MP.amMasters.length}</div></div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="sap-card rounded-xl p-4 space-y-2.5">
            <div class="flex items-center justify-between"><h3 class="text-xs font-bold uppercase text-[#354A5F]">Produktivitas Tim MO Project</h3><span class="text-[10px] text-[#6A6D70]">Selesai / Total</span></div>
            ${picRank.length === 0 ? `<div class="text-xs text-[#6A6D70]">Belum ada data.</div>` : picRank.map(([name, st]) => {
              const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
              return `<div class="space-y-1"><div class="flex justify-between text-xs"><span class="font-semibold truncate">${escapeHtml(name)}</span><span class="tabular-nums font-bold text-brand">${st.done}/${st.total} (${pct}%)</span></div><div class="h-2 bg-[#ECEEF0] rounded-full overflow-hidden"><div class="h-full btn-brand rounded-full" style="width:${pct}%"></div></div></div>`;
            }).join('')}
          </div>
          <div class="sap-card rounded-xl p-4 space-y-2.5">
            <h3 class="text-xs font-bold uppercase text-[#354A5F]">Order Sparepart MO Project (${partsUsed.length})</h3>
            ${partsUsed.length === 0 ? `<div class="text-xs text-[#6A6D70] py-4 text-center">Belum ada order sparepart.</div>` : `<div class="divide-y max-h-48 overflow-y-auto text-xs">${partsUsed.slice(0, 8).map(p => `<div class="py-1.5 flex items-center justify-between gap-2"><div class="min-w-0"><div class="font-bold truncate"><span class="font-mono text-brand">${escapeHtml(p.mid)}</span> ${escapeHtml(p.partName)}</div><div class="text-[10px] text-[#6A6D70]">${escapeHtml(p.ticketId)} • ${escapeHtml(p.machine)}</div></div><span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold shrink-0">x${p.qty}</span></div>`).join('')}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  // 7.7 HISTORY MO PROJECT
  function viewMpHistory() {
    const all = getAllCombinedTickets().filter(r => {
      if (MP.ui.histType !== 'ALL' && r.type !== MP.ui.histType) return false;
      if (MP.ui.histStatus !== 'ALL' && r.status !== MP.ui.histStatus) return false;
      if (MP.ui.histMonth && !String(r.createdAt || '').startsWith(MP.ui.histMonth)) return false;
      const q = (MP.ui.histSearch || '').toLowerCase().trim();
      return !q || `${r.id} ${r.machineName} ${r.area} ${formatTicketPicsLabel(r)} ${r.reporterName} ${r.description || ''} ${r.reportNote || ''}`.toLowerCase().includes(q);
    });
    return `
      <div class="sap-card rounded-xl p-3.5 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <div class="font-bold text-sm text-[#354A5F]">History MO Project (${all.length} Tiket)</div>
          ${(canMpAction('mp_act_export') || isAdminNS()) ? `<button type="button" onclick="mpExportHistoryCsv()" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white font-bold text-xs flex items-center gap-1">${svgIcon('dl', 'w-3.5 h-3.5')} Export CSV</button>` : ''}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input type="search" value="${escapeAttr(MP.ui.histSearch)}" oninput="MP.ui.histSearch=this.value; renderCurrentView();" placeholder="Cari tiket, mesin, PIC..." class="sap-input px-2.5 py-1.5 text-xs col-span-2 sm:col-span-1" />
          <select onchange="MP.ui.histType=this.value; renderCurrentView();" class="sap-input px-2 py-1.5 text-xs"><option value="ALL">Semua Jenis</option><option value="JO" ${MP.ui.histType==='JO'?'selected':''}>JO Project</option><option value="AM" ${MP.ui.histType==='AM'?'selected':''}>MO Project AM</option></select>
          <select onchange="MP.ui.histStatus=this.value; renderCurrentView();" class="sap-input px-2 py-1.5 text-xs"><option value="ALL">Semua Status</option>${JO_STATUSES.map(st => `<option value="${st}" ${MP.ui.histStatus===st?'selected':''}>${st}</option>`).join('')}</select>
          <input type="month" value="${escapeAttr(MP.ui.histMonth)}" onchange="MP.ui.histMonth=this.value; renderCurrentView();" class="sap-input px-2 py-1.5 text-xs" />
        </div>
        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#F5F6F7] border-b text-[10.5px] uppercase text-[#556B82]">
              <tr><th class="p-2.5">Tiket &amp; Jenis</th><th class="p-2.5">Mesin &amp; Area</th><th class="p-2.5">PIC &amp; Verifikator</th><th class="p-2.5">Durasi</th><th class="p-2.5">Part</th><th class="p-2.5">Status</th></tr>
            </thead>
            <tbody class="divide-y">
              ${all.length === 0 ? `<tr><td colspan="6" class="p-6 text-center text-[#6A6D70]">Tidak ada data histori.</td></tr>` : all.slice(0, 60).map(r => `
                <tr class="hover:bg-[#F8FAFC]">
                  <td class="p-2.5 whitespace-nowrap"><div class="font-mono font-bold text-brand">${escapeHtml(r.id)}</div><div class="text-[10px] text-[#6A6D70]">${r.type} • ${fmtDate(r.createdAt)}</div></td>
                  <td class="p-2.5"><div class="font-bold">${escapeHtml(r.machineName)}</div><div class="text-[10px] text-[#6A6D70]">${escapeHtml(r.area)}</div></td>
                  <td class="p-2.5"><div>PIC: <strong>${escapeHtml(formatTicketPicsLabel(r))}</strong></div><div class="text-[10px] text-[#6A6D70]">Verif: ${escapeHtml(r.verifiedBy || '-')}</div></td>
                  <td class="p-2.5 tabular-nums">${(r.startedAt && r.completedAt) ? (diffMinutes(r.startedAt, r.completedAt) + ' mnt') : '-'}</td>
                  <td class="p-2.5">${(r.partsOrdered || []).length ? (r.partsOrdered.length + ' item') : '-'}</td>
                  <td class="p-2.5">${mpStatusBadge(r.status)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // 7.8 DISPLAY TV MO PROJECT
  function viewMpTvDisplay() {
    const activeJobs = getAllCombinedTickets().filter(t => t.status === 'On Progress' || t.status === 'Assigned');
    const cms = state.themeCms || {};
    return `
      <div class="fixed inset-0 text-slate-100 z-50 flex flex-col overflow-hidden" style="background-color:${cms.tvBgColor || '#090F1D'}">
        <div class="bg-black/30 border-b border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#5D36FF] flex items-center justify-center font-extrabold text-base">MP</div>
            <div>
              <h1 class="text-base sm:text-xl font-extrabold text-white">LUMAINT • DISPLAY MO PROJECT (JO &amp; AM)</h1>
              <div class="text-xs text-slate-400">${escapeHtml(cms.companyName || 'PT. MANUFACTURING INDONESIA')} • Real-Time Activity Monitoring</div>
            </div>
          </div>
          <div class="flex items-center gap-4">
            <div class="text-right">
              <div class="text-xl sm:text-2xl font-mono font-extrabold text-amber-300 tabular-nums" data-live-clock>${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB</div>
              <div class="text-[11px] text-slate-400">${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
            </div>
            <button type="button" onclick="navigateTo('mp_menu')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 font-semibold">✕ Tutup</button>
          </div>
        </div>
        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          ${activeJobs.length === 0 ? `<div class="bg-[#111C33] border border-emerald-500/40 rounded-2xl p-12 text-center text-emerald-400 text-lg font-extrabold">✓ TIDAK ADA PEKERJAAN MO PROJECT YANG SEDANG BERLANGSUNG SAAT INI</div>` : `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              ${activeJobs.map(t => `
                <div class="bg-[#111C33] border-2 ${t.status === 'On Progress' ? 'border-blue-500' : 'border-purple-500/70'} rounded-2xl p-4 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${t.type === 'JO' ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'}">${t.type === 'JO' ? 'JO Project' : 'MO Project AM'}</span>
                    <span class="font-mono text-xl font-extrabold text-amber-300 tabular-nums" data-timer-start="${t.startedAt || t.createdAt}">${fmtDurationLive(t.startedAt || t.createdAt)}</span>
                  </div>
                  <div>
                    <div class="text-lg font-extrabold text-white">${escapeHtml(t.machineName)}</div>
                    <div class="text-xs text-slate-400 font-mono">${escapeHtml(t.id)} • Area: ${escapeHtml(t.area || '-')}</div>
                  </div>
                  <div class="text-xs text-slate-200 line-clamp-2">${escapeHtml(t.description || t.basicCondition || '-')}</div>
                  <div class="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
                    <span>PIC: <strong class="text-blue-300">${escapeHtml(getTicketAssignedPics(t).join(', ') || 'Tim MO Project')}</strong></span>
                    <span>Target: <strong>${t.estMinutes || 90} mnt</strong></span>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 8. MATRIKS RBAC & HOOK NAVIGASI ANTI-404
  // =========================================================================
  function renderMpRbacMatrixHtml() {
    ensureMpPerms();
    return `
      <div id="mpRbacTablesBox" class="space-y-4">
        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#F2EEFF] border-b font-bold text-[#354A5F]">
              <tr><th class="p-2.5">Sub-Menu MO Project</th>${MP_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}</tr>
            </thead>
            <tbody class="divide-y">
              ${MP_SUBMENUS_META.map(x => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(x.label)}</td>
                  ${MP_ROLES.map(r => `<td class="p-2 text-center"><input type="checkbox" ${(state.perms[r]?.mpMenus || []).includes(x.id) ? 'checked' : ''} onchange="togglePerm('${r}','mpMenus','${x.id}',this.checked)" class="w-4 h-4 accent-[#5D36FF]" /></td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#FEF3E8] border-b font-bold text-[#354A5F]">
              <tr><th class="p-2.5">Tombol &amp; Hak Aksi MO Project</th>${MP_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}</tr>
            </thead>
            <tbody class="divide-y">
              ${MP_ACTIONS_META.map(a => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(a.label)}</td>
                  ${MP_ROLES.map(r => `<td class="p-2 text-center"><input type="checkbox" ${(state.perms[r]?.mpActions || []).includes(a.id) ? 'checked' : ''} onchange="togglePerm('${r}','mpActions','${a.id}',this.checked)" class="w-4 h-4 accent-[#E9730C]" /></td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  const _origNavMp = navigateTo;
  navigateTo = function (view, extra = null) {
    const v = String(view || '').trim();
    if (v.startsWith('mp_')) {
      if (!state.currentUser) { state.currentView = 'login'; renderAll(); return; }
      if (!canMpMenu(v)) return showToast('Akses sub-menu MO Project ini tidak diaktifkan untuk role Anda.', 'error');
      if (typeof reconcileShiftHandovers === 'function') reconcileShiftHandovers(true);
      state.currentView = v;
      document.getElementById('notifPanel')?.classList.add('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderAll();
      return;
    }
    return _origNavMp(view, extra);
  };

  const _origOpenMainMp = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'mo_project') {
      if (MP.config.autoGenerateOnLoad) generateDueAmTickets(false, true);
      navigateTo('mp_menu');
      mpLoadFromSupabase(true);
      return;
    }
    _origOpenMainMp(modId, label);
  };

  const _origGetBackMp = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'mp_menu') return 'home';
    if (String(v || '').startsWith('mp_')) return 'mp_menu';
    return _origGetBackMp(v);
  };

  const _origBadgesMp = getAllBadges;
  getAllBadges = function () {
    const b = _origBadgesMp();
    const sub = getMpSubBadges();
    const role = getNormalizedRole(state.currentUser);
    b.mo_project = role === 'MO' ? sub.mp_mo_wo : (sub.mp_admin_queue + sub.mp_mo_wo);
    return b;
  };

  const _origChromeMp = renderChrome;
  renderChrome = function () {
    _origChromeMp();
    if (!state.currentUser) return;
    if (state.currentView === 'mp_tv') {
      document.getElementById('mainHeader')?.classList.add('hidden');
      return;
    }
    const mpTitles = {
      mp_menu: ['MO PROJECT', 'Job Order, Autonomous Maintenance & TV'],
      mp_jo_input: ['Input Notifikasi JO', 'MO PROJECT'],
      mp_admin_queue: ['Wadah Tiket Admin', 'Review, Assign PIC & Verifikasi'],
      mp_mo_wo: ['Wadah Work Order MO', 'Eksekusi JO & AM'],
      mp_am_master: ['Jadwal & Master AM', 'MO PROJECT'],
      mp_dashboard: ['Dashboard & KPI', 'MO PROJECT'],
      mp_history: ['History MO Project', 'Arsip JO & AM'],
      mp_tv: ['Display MO Project', 'TV Monitoring']
    };
    if (mpTitles[state.currentView]) {
      const [t, sub] = mpTitles[state.currentView];
      const back = getBackTarget(state.currentView);
      document.getElementById('topBarLeft').innerHTML = `
        <button type="button" onclick="navigateTo('${back}')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('back', 'w-4 h-4')}</button>
        <button type="button" onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('home', 'w-4 h-4')}</button>
        <div class="min-w-0 leading-tight pl-1"><div class="font-bold text-sm truncate">${escapeHtml(t)}</div><div class="text-[10px] text-slate-300 truncate">${escapeHtml(sub)}</div></div>
      `;
    }
  };

  const _origRenderMp = renderCurrentView;
  renderCurrentView = function () {
    const v = state.currentView || '';
    const el = document.getElementById('appContainer');
    if (state.currentUser && v.startsWith('mp_') && el) {
      if (v === 'mp_menu') el.innerHTML = viewMpLauncher();
      else if (v === 'mp_jo_input') el.innerHTML = viewMpJoInput();
      else if (v === 'mp_admin_queue') el.innerHTML = viewMpAdminQueue();
      else if (v === 'mp_mo_wo') el.innerHTML = viewMpMoWo();
      else if (v === 'mp_am_master') el.innerHTML = viewMpAmMasters();
      else if (v === 'mp_dashboard') el.innerHTML = viewMpDashboard();
      else if (v === 'mp_history') el.innerHTML = viewMpHistory();
      else if (v === 'mp_tv') el.innerHTML = viewMpTvDisplay();
      return;
    }
    _origRenderMp();

    if (state.currentUser && v === 'admin_panel' && state.adminTab === 'rules' && isAdminNS()) {
      const container = document.getElementById('appContainer');
      if (container && !document.getElementById('mpRbacTablesBox')) {
        const resetBtn = container.querySelector('button[onclick*="resetPermsDefault"]');
        if (resetBtn) resetBtn.insertAdjacentHTML('beforebegin', renderMpRbacMatrixHtml());
      }
    }
  };

  setTimeout(() => {
    mpLoadFromSupabase(true);
  }, 1100);
})();
