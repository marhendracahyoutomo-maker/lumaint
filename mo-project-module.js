// Build: 2026-12-27a MO PROJECT Full Integrated Module
// =========================================================================
// LUMAINT — MODUL MO PROJECT TERPADU (JO PROJECT, AM RECURRING, HISTORY, TV)
// File: mo-project-module.js
// Pemasangan di index.html: tambahkan 1 baris sebelum </body>:
//   <script src="mo-project-module.js?v=261227a"></script>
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

  const MP_SUBMENUS_META = [
    { id: 'mp_menu', label: 'Dashboard', desc: 'KPI, grafik & ringkasan MO Project', icon: 'chart', tint: 'bg-[#F2EEFF] text-[#5D36FF]' },
    { id: 'mp_jo', label: 'JO Project', desc: 'Input, review, penugasan & eksekusi JO', icon: 'file', tint: 'bg-[#EBF4FD] text-[#0A6ED1]' },
    { id: 'mp_am', label: 'MO Project AM', desc: 'Jadwal otomatis, checklist & recurring AM', icon: 'calendar', tint: 'bg-[#FEF3E8] text-[#E9730C]' },
    { id: 'mp_history', label: 'History', desc: 'Arsip lengkap JO & AM + Export CSV', icon: 'history', tint: 'bg-[#EAF8F0] text-[#107E3E]' },
    { id: 'mp_tv', label: 'Display TV', desc: 'Monitoring real-time TV Produksi', icon: 'tv', tint: 'bg-[#ECEFF3] text-[#354A5F]' }
  ];

  const MP_ACTIONS_META = [
    { id: 'mp_act_create_jo', label: 'Buat Input Notifikasi JO Project' },
    { id: 'mp_act_review_jo', label: 'Review, Approve, Assign PIC & Verifikasi (Staff/Admin)' },
    { id: 'mp_act_exec_mo', label: 'Eksekusi JO/AM, Checklist & Lapor Selesai (MO)' },
    { id: 'mp_act_order_part', label: 'Tombol ORDER Sparepart dari Tiket JO/AM' },
    { id: 'mp_act_manage_am', label: 'Kelola Master AM, Generate & Rotasi Jadwal (Staff/Admin)' },
    { id: 'mp_act_export', label: 'Export CSV History MO Project' },
    { id: 'mp_act_tv', label: 'Akses Display TV MO Project' }
  ];

  const DEFAULT_MP_PERMS = {
    OPERATOR: {
      mpMenus: ['mp_menu', 'mp_jo', 'mp_history', 'mp_tv'],
      mpActions: ['mp_act_create_jo', 'mp_act_tv']
    },
    MO: {
      mpMenus: ['mp_menu', 'mp_jo', 'mp_am', 'mp_history', 'mp_tv'],
      mpActions: ['mp_act_create_jo', 'mp_act_exec_mo', 'mp_act_order_part', 'mp_act_tv']
    },
    STAFF: {
      mpMenus: ['mp_menu', 'mp_jo', 'mp_am', 'mp_history', 'mp_tv'],
      mpActions: ['mp_act_create_jo', 'mp_act_review_jo', 'mp_act_order_part', 'mp_act_manage_am', 'mp_act_export', 'mp_act_tv']
    },
    PLANNER: {
      mpMenus: ['mp_menu', 'mp_jo', 'mp_am', 'mp_history', 'mp_tv'],
      mpActions: ['mp_act_create_jo', 'mp_act_review_jo', 'mp_act_manage_am', 'mp_act_export', 'mp_act_tv']
    },
    ADMIN: {
      mpMenus: ['mp_menu', 'mp_jo', 'mp_am', 'mp_history', 'mp_tv'],
      mpActions: ['mp_act_create_jo', 'mp_act_review_jo', 'mp_act_exec_mo', 'mp_act_order_part', 'mp_act_manage_am', 'mp_act_export', 'mp_act_tv']
    }
  };

  const JO_STATUSES = [
    'Open', 'Waiting Review', 'Approved', 'Assigned', 'On Progress', 'Pending', 'Completed', 'Verified', 'Closed'
  ];

  const JO_CATEGORIES = ['Perbaikan Mekanik', 'Perbaikan Elektrik / PLC', 'Modifikasi Mesin', 'Fabrikasi / Las', 'Overhaul', 'Improvement / Kaizen', 'Safety / K3'];
  const JO_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

  // =========================================================================
  // 1. DEFAULT DATA & SEEDING (TERHUBUNG KE state.machines)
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
        partsOrdered: [],
        inspectionRef: '',
        auditLogs: [
          { time: new Date(now - 3600000 * 3).toISOString(), user: 'Amik tri suprianto', action: 'Buat JO Project (Open)' },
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
      ...(safeGet(MP_KEYS.CONFIG, {}) || {})
    },
    ui: {
      joTab: 'list', // list | create
      joFilterStatus: 'ALL',
      joSearch: '',
      amTab: 'tickets', // tickets | masters | rotation
      amSearch: '',
      amFilterStatus: 'ALL',
      histSearch: '',
      histType: 'ALL', // ALL | JO | AM
      histStatus: 'ALL',
      histMonth: '',
      histMachine: 'ALL',
      chartPeriod: 'daily' // daily | weekly | monthly
    }
  };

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
        if (row.key === 'mp_jo_tickets' && Array.isArray(row.data)) MP.joTickets = row.data;
        else if (row.key === 'mp_am_masters' && Array.isArray(row.data) && row.data.length) MP.amMasters = row.data;
        else if (row.key === 'mp_am_tickets' && Array.isArray(row.data)) MP.amTickets = row.data;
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
      if (key === 'mp_jo_tickets' && Array.isArray(val)) { MP.joTickets = val; mpSaveLocal(); return; }
      if (key === 'mp_am_masters' && Array.isArray(val)) { MP.amMasters = val; mpSaveLocal(); return; }
      if (key === 'mp_am_tickets' && Array.isArray(val)) { MP.amTickets = val; mpSaveLocal(); return; }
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
    MP_ROLES.forEach(r => {
      if (!state.perms[r]) state.perms[r] = { main: [], abn: [], ewoMenus: [], ewoActions: [] };
      const def = DEFAULT_MP_PERMS[r] || DEFAULT_MP_PERMS.OPERATOR;
      if (!Array.isArray(state.perms[r].mpMenus)) { state.perms[r].mpMenus = [...def.mpMenus]; changed = true; }
      if (!Array.isArray(state.perms[r].mpActions)) { state.perms[r].mpActions = [...def.mpActions]; changed = true; }
    });
    if (changed && typeof KEYS !== 'undefined') safeSet(KEYS.PERMS, state.perms);
  }
  ensureMpPerms();

  window.canMpMenu = function (id, u = state.currentUser) {
    ensureMpPerms();
    return (state.perms[getNormalizedRole(u)]?.mpMenus || []).includes(id);
  };
  window.canMpAction = function (id, u = state.currentUser) {
    ensureMpPerms();
    return (state.perms[getNormalizedRole(u)]?.mpActions || []).includes(id);
  };

  function getMoProjectUsers() {
    return (state.users || []).filter(u => {
      const r = String(u.role || '').toUpperCase();
      return r === 'MO' || r === 'STAFF' || r === 'ADMIN';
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

  function getMachineInspectionRefs(machineName) {
    const key = String(machineName || '').trim().toLowerCase();
    if (!key) return [];
    const abns = (state.abnTickets || []).filter(t =>
      String(t.bagianMesin || '').toLowerCase().includes(key) ||
      String(t.jenisMesin || '').toLowerCase().includes(key)
    ).slice(0, 5);
    return abns;
  }

  // =========================================================================
  // 3. AUTOMATIC RECURRING TICKET ENGINE (AM BULANAN ANTI-DUPLIKASI)
  // =========================================================================
  function getPeriodKey(isoDateStr) {
    const s = String(isoDateStr || fmtIsoDate(new Date()));
    return s.slice(0, 7); // YYYY-MM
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

      // Anti-duplikasi untuk mesin & periode yang sama
      const exists = (MP.amTickets || []).some(
        t => t.masterId === m.id && t.periodKey === periodKey && t.status !== 'Closed'
      ) || (MP.amTickets || []).some(
        t => t.masterId === m.id && t.periodKey === periodKey
      );
      if (exists) return;

      const id = nextAmTicketId(periodKey);
      const ticket = {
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
        checklistItems: (m.checklist || []).map(lbl => ({ label: lbl, done: false, note: '' })),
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
        partsOrdered: [],
        auditLogs: [{ time: new Date().toISOString(), user: 'System Auto-AM', action: `Generate otomatis jadwal AM (${due})` }]
      };
      MP.amTickets.unshift(ticket);
      createdCount++;
    });

    if (createdCount > 0) {
      mpSyncToCloud('mp_am_tickets', MP.amTickets);
      if (!silent) showToast(`Berhasil generate ${createdCount} tiket AM otomatis!`);
    } else if (!silent) {
      showToast('Semua jadwal AM yang jatuh tempo sudah memiliki tiket (tidak ada duplikat).', 'info');
    }
    return createdCount;
  }

  window.mpRunAutoGenerateAm = function (forceAllMonth = false) {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Hanya Staff/Admin yang berhak generate jadwal AM.', 'error');
    generateDueAmTickets(forceAllMonth, false);
    renderCurrentView();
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
    let dayOffset = 0;
    let slotUsed = 0;

    activeMasters.forEach(m => {
      let target = new Date(start.getFullYear(), start.getMonth(), start.getDate() + dayOffset);
      while (target.getDay() === 0) { // skip Minggu
        dayOffset++;
        target = new Date(start.getFullYear(), start.getMonth(), start.getDate() + dayOffset);
      }
      m.nextDueDate = fmtIsoDate(target);
      slotUsed++;
      if (slotUsed >= cap) {
        slotUsed = 0;
        dayOffset++;
      }
    });

    mpSyncToCloud('mp_am_masters', MP.amMasters);
    mpSyncToCloud('mp_config', MP.config);
    renderCurrentView();
    showToast(`Rotasi jadwal ${activeMasters.length} mesin selesai (kapasitas ${cap} mesin/hari, skip Minggu)!`);
  };

  // =========================================================================
  // 4. INTEGRASI ORDER SPAREPART (TERHUBUNG KE window.SP)
  // =========================================================================
  window.mpOpenOrderPartModal = function (ticketType, ticketId) {
    if (!canMpAction('mp_act_order_part')) return showToast('Akses ORDER Sparepart dikunci untuk role Anda.', 'error');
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
          Terintegrasi dengan <strong>Master Sparepart LUMAINT</strong> (${spList.length} MID aktif). Permintaan otomatis masuk ke History Sparepart &amp; antrean approval Atasan.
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
          <div>
            <label class="block font-bold mb-1">Jumlah (Qty) *</label>
            <input id="mpOrderQty" type="number" min="1" max="999" value="1" required class="sap-input px-2.5 py-2 text-xs font-bold" />
          </div>
          <div>
            <label class="block font-bold mb-1">Atasan Approver (STAFF/ADMIN) *</label>
            <select id="mpOrderApprover" required class="sap-input px-2 py-2 text-xs font-semibold">
              ${(state.users || []).filter(u => ['STAFF', 'ADMIN'].includes(getNormalizedRole(u))).map(u => `<option value="${escapeAttr(u.idUser)}">${escapeHtml(u.idUser)} (${getNormalizedRole(u)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block font-bold mb-1">Catatan Kebutuhan *</label>
          <input id="mpOrderNote" required type="text" value="Kebutuhan ${ticketType === 'AM' ? 'AM' : 'JO'} ${escapeAttr(ticket.id)} mesin ${escapeAttr(ticket.machineName)}" class="sap-input px-2.5 py-2 text-xs" />
        </div>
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
    const ticket = ticketType === 'AM'
      ? MP.amTickets.find(t => t.id === ticketId)
      : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;

    const reqNo = 'REQ-MP-' + String(Date.now()).slice(-5);
    const orderEntry = {
      reqNo,
      mid: spItem.mid,
      partName: spItem.partName,
      qty,
      approver,
      status: 'Menunggu Approval Atasan',
      orderedAt: new Date().toISOString(),
      orderedBy: state.currentUser?.idUser || '-'
    };

    if (!Array.isArray(ticket.partsOrdered)) ticket.partsOrdered = [];
    ticket.partsOrdered.push(orderEntry);
    addAuditLog(ticket, `Order Sparepart [${spItem.mid}] ${spItem.partName} (x${qty}) -> ${approver}`);

    // Teruskan ke History Modul Sparepart jika tersedia
    if (window.SP && Array.isArray(window.SP.history)) {
      const u = state.currentUser || {};
      const supUser = (state.users || []).find(x => x.idUser === approver);
      window.SP.history.unshift({
        reqNo,
        createdAt: new Date().toISOString(),
        requesterName: u.idUser || '-',
        requesterId: String(u.password || ''),
        requesterRole: u.role || getNormalizedRole(u),
        requesterGrup: u.grup || 'NS',
        items: [{ mid: spItem.mid, partName: spItem.partName, description: spItem.description || '-', machine: ticket.machineName, qty }],
        totalQty: qty,
        reason: `[${ticket.id}] ${note}`,
        supervisorId: approver,
        supervisorName: approver,
        supervisorWa: supUser?.phone || '',
        status: 'Menunggu Approval Atasan',
        waStatus: 'PENDING',
        waNote: `Order dari MO Project ${ticket.id}`,
        updatedAt: new Date().toISOString()
      });
      safeSet('lumaint_sp_history_v1', window.SP.history);
      if (typeof pushToCloud === 'function') pushToCloud('set_config', { key: 'sp_history', value: window.SP.history });
    }

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    if (typeof pushNotif === 'function') {
      pushNotif(`[ORDER PART ${ticket.id}] ${state.currentUser.idUser} mengajukan ${spItem.partName} (x${qty}).`, { targetUser: approver });
    }
    closeActionModal();
    renderCurrentView();
    showToast(`Order ${spItem.partName} (x${qty}) terkirim ke ${approver}!`);
  };

  // =========================================================================
  // 5. AKSI JO PROJECT (INPUT, REVIEW, ASSIGN, UPDATE STATUS, LAPORAN, VERIFIKASI)
  // =========================================================================
  let mpJoPhotoBefore = '';
  let mpModalPhotoAfter = '';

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

    const u = state.currentUser;
    const id = nextJoId();
    const ticket = {
      id,
      type: 'JO',
      createdAt: new Date().toISOString(),
      machineName,
      area: area || 'PRODUKSI',
      category,
      priority,
      description,
      fotoBefore: mpJoPhotoBefore || (typeof makeImg === 'function' ? makeImg(machineName, '#354A5F', '#4D6782') : ''),
      reporterName: u.idUser,
      status: 'Waiting Review',
      picName: '',
      teamMembers: [],
      estMinutes: 120,
      startedAt: '',
      completedAt: '',
      verifiedAt: '',
      verifiedBy: '',
      reportNote: '',
      fotoAfter: '',
      partsOrdered: [],
      auditLogs: [{ time: new Date().toISOString(), user: u.idUser, action: 'Pengajuan JO Project baru (Waiting Review)' }]
    };

    MP.joTickets.unshift(ticket);
    mpJoPhotoBefore = '';
    MP.ui.joTab = 'list';
    await mpSyncToCloud('mp_jo_tickets', MP.joTickets);
    if (typeof pushNotif === 'function') {
      pushNotif(`[JO PROJECT BARU ${id}] ${machineName} diajukan oleh ${u.idUser} menunggu review Admin/Staff Project.`, { targetGroup: 'NS' });
    }
    renderCurrentView();
    showToast(`Tiket ${id} berhasil dibuat!`);
  };

  window.mpOpenAssignModal = function (ticketType, ticketId) {
    if (!canMpAction('mp_act_review_jo') && !isAdminNS()) return showToast('Khusus Staff/Admin Project.', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    const mos = getMoProjectUsers();

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Review &amp; Assign PIC — ${escapeHtml(ticket.id)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="mpConfirmAssign(event, '${ticketType}', '${escapeAttr(ticketId)}')" class="p-4 space-y-3 text-xs">
        <div>
          <label class="block font-bold mb-1">Status Tiket</label>
          <select id="mpAsStatus" class="sap-input px-2.5 py-2 text-xs font-bold">
            ${(ticketType === 'JO' ? ['Approved', 'Assigned', 'Pending'] : ['Assigned', 'Pending']).map(st => `<option value="${st}" ${st === 'Assigned' ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block font-bold mb-1">PIC Utama (MO Project) *</label>
          <select id="mpAsPic" required class="sap-input px-2.5 py-2 text-xs font-semibold">
            <option value="">-- Pilih PIC --</option>
            ${mos.map(m => `<option value="${escapeAttr(m.idUser)}" ${ticket.picName === m.idUser ? 'selected' : ''}>${escapeHtml(m.idUser)} (${escapeHtml(m.role)} • ${escapeHtml(m.grup)})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block font-bold mb-1">Estimasi Durasi (Menit)</label>
          <input id="mpAsEst" type="number" min="10" max="2400" value="${Number(ticket.estMinutes) || 90}" class="sap-input px-2.5 py-2 text-xs" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-lg btn-brand font-bold text-xs">Simpan Penugasan</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpConfirmAssign = async function (e, ticketType, ticketId) {
    e.preventDefault();
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    const pic = document.getElementById('mpAsPic').value;
    const st = document.getElementById('mpAsStatus').value;
    const est = parseInt(document.getElementById('mpAsEst').value || '90', 10);

    ticket.picName = pic;
    ticket.status = st;
    ticket.estMinutes = est;
    addAuditLog(ticket, `Status -> ${st}, PIC: ${pic}`);

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    if (typeof pushNotif === 'function') {
      pushNotif(`[TUGAS MO PROJECT ${ticket.id}] ${ticket.machineName} ditugaskan ke ${pic}.`, { targetUser: pic });
    }
    closeActionModal();
    renderCurrentView();
    showToast(`${ticket.id} ditugaskan ke ${pic}!`);
  };

  window.mpChangeStatus = async function (ticketType, ticketId, newStatus) {
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    ticket.status = newStatus;
    if (newStatus === 'On Progress' && !ticket.startedAt) {
      ticket.startedAt = new Date().toISOString();
      if (!ticket.picName) ticket.picName = state.currentUser?.idUser || '';
    }
    addAuditLog(ticket, `Status diubah menjadi ${newStatus}`);
    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    renderCurrentView();
    showToast(`${ticket.id} -> ${newStatus}`);
  };

  window.mpOpenCompleteModal = function (ticketType, ticketId) {
    if (!canMpAction('mp_act_exec_mo') && !isAdminNS()) return showToast('Khusus MO / Admin.', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;
    mpModalPhotoAfter = ticket.fotoAfter || '';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 bg-[#107E3E] text-white flex justify-between items-center text-xs font-bold">
        <span>Lapor Selesai — ${escapeHtml(ticket.id)} (${escapeHtml(ticket.machineName)})</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="mpConfirmComplete(event, '${ticketType}', '${escapeAttr(ticketId)}')" class="p-4 space-y-3 text-xs">
        <div>
          <label class="block font-bold mb-1">Laporan Hasil Pekerjaan *</label>
          <textarea id="mpCompNote" required rows="3" placeholder="Jelaskan hasil pekerjaan, kondisi akhir mesin, dan catatan penting..." class="sap-input p-2.5 text-xs">${escapeHtml(ticket.reportNote || '')}</textarea>
        </div>
        <div>
          <div class="flex justify-between mb-1">
            <label class="font-bold">Foto Kondisi Akhir (After) *</label>
            <button type="button" onclick="mpSampleAfter()" class="text-[11px] text-[#107E3E] font-bold">Foto Contoh</button>
          </div>
          <input type="file" accept="image/*" capture="environment" onchange="mpUploadModalAfter(event)" class="text-xs" />
          <img id="mpPrevAfter" src="${escapeAttr(mpModalPhotoAfter)}" class="${mpModalPhotoAfter ? '' : 'hidden'} mt-2 w-full h-28 object-cover rounded-lg border" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-lg bg-[#107E3E] text-white font-bold text-xs">Simpan Laporan (Completed)</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpUploadModalAfter = async function (e) {
    const f = e.target.files[0]; if (!f) return;
    mpModalPhotoAfter = await compressImage(f);
    const img = document.getElementById('mpPrevAfter');
    if (img) { img.src = mpModalPhotoAfter; img.classList.remove('hidden'); }
  };
  window.mpSampleAfter = function () {
    mpModalPhotoAfter = typeof makeImg === 'function' ? makeImg('After Selesai', '#107E3E', '#18A052') : '';
    const img = document.getElementById('mpPrevAfter');
    if (img) { img.src = mpModalPhotoAfter; img.classList.remove('hidden'); }
  };

  window.mpConfirmComplete = async function (e, ticketType, ticketId) {
    e.preventDefault();
    if (!mpModalPhotoAfter) return showToast('Foto After wajib diunggah!', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;

    ticket.reportNote = document.getElementById('mpCompNote').value.trim();
    ticket.fotoAfter = mpModalPhotoAfter;
    ticket.completedAt = new Date().toISOString();
    ticket.status = 'Completed';
    addAuditLog(ticket, `Laporan selesai oleh ${state.currentUser?.idUser || 'MO'}`);

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    if (typeof pushNotif === 'function') {
      pushNotif(`[COMPLETED ${ticket.id}] ${ticket.machineName} selesai dikerjakan, menunggu verifikasi Staff Project.`, { targetGroup: 'NS' });
    }
    closeActionModal();
    renderCurrentView();
    showToast(`${ticket.id} dilaporkan selesai (Menunggu Verifikasi)!`);
  };

  window.mpVerifyAndClose = async function (ticketType, ticketId) {
    if (!canMpAction('mp_act_review_jo') && !isAdminNS()) return showToast('Hanya Staff/Admin Project yang berhak verifikasi.', 'error');
    const ticket = ticketType === 'AM' ? MP.amTickets.find(t => t.id === ticketId) : MP.joTickets.find(t => t.id === ticketId);
    if (!ticket) return;

    const nowIso = new Date().toISOString();
    ticket.verifiedAt = nowIso;
    ticket.verifiedBy = state.currentUser?.idUser || 'Admin';
    ticket.status = 'Closed';
    addAuditLog(ticket, `Diverifikasi & ditutup oleh ${ticket.verifiedBy} (Verified -> Closed)`);

    // AUTOMATIC RECURRING SCHEDULE UNTUK AM
    let nextSchedMsg = '';
    if (ticketType === 'AM') {
      const master = (MP.amMasters || []).find(m => m.id === ticket.masterId);
      if (master) {
        const baseDate = fmtIsoDate(new Date());
        const nextDue = addDaysToIso(baseDate, master.intervalDays || 30);
        master.lastCompletedAt = nowIso;
        master.nextDueDate = nextDue;
        await mpSyncToCloud('mp_am_masters', MP.amMasters);
        nextSchedMsg = ` Jadwal AM berikutnya otomatis dijadwalkan: ${nextDue}.`;
      }
    }

    await mpSyncToCloud(ticketType === 'AM' ? 'mp_am_tickets' : 'mp_jo_tickets', ticketType === 'AM' ? MP.amTickets : MP.joTickets);
    renderCurrentView();
    showToast(`${ticket.id} Verified & Closed!${nextSchedMsg}`);
  };

  window.mpToggleAmChecklist = async function (ticketId, idx, checked) {
    const t = MP.amTickets.find(x => x.id === ticketId);
    if (!t || !t.checklistItems || !t.checklistItems[idx]) return;
    t.checklistItems[idx].done = !!checked;
    await mpSyncToCloud('mp_am_tickets', MP.amTickets);
  };

  // =========================================================================
  // 6. CRUD MASTER AM MESIN + IMPORT / EXPORT CSV (70 MESIN)
  // =========================================================================
  window.mpOpenAmMasterModal = function (idx = -1) {
    if (!canMpAction('mp_act_manage_am') && !isAdminNS()) return showToast('Khusus Staff/Admin.', 'error');
    const m = idx >= 0 ? MP.amMasters[idx] : {
      id: 'AMM-' + String(MP.amMasters.length + 1).padStart(3, '0'),
      code: '', machineName: '', area: 'PRODUKSI', intervalDays: 30,
      nextDueDate: fmtIsoDate(new Date()), estMinutes: 90, priority: 'Medium',
      basicCondition: '', cleanStandard: '', inspectStandard: '', componentCheck: '', partsList: '',
      checklist: ['Membersihkan area mesin', 'Memeriksa kebocoran', 'Memeriksa baut & sambungan', 'Memastikan Basic Condition'],
      active: true
    };

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Edit Master AM — ' + escapeHtml(m.machineName) : '+ Tambah Master AM Mesin'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="mpSaveAmMaster(event, ${idx})" class="p-4 space-y-2.5 text-xs">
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
        <div><label class="font-bold block mb-1">Checklist AM (1 baris = 1 item)</label><textarea id="mmChecklist" rows="4" class="sap-input p-2 text-xs">${escapeHtml((m.checklist || []).join('\n'))}</textarea></div>
        <div class="flex gap-2 pt-1">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Master AM</button>
          ${idx >= 0 ? `<button type="button" onclick="mpDeleteAmMaster(${idx})" class="px-3 py-2.5 border border-[#BB0000] text-[#BB0000] rounded-lg font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.mpSaveAmMaster = async function (e, idx) {
    e.preventDefault();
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
      checklist: document.getElementById('mmChecklist').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean),
      lastCompletedAt: idx >= 0 ? (MP.amMasters[idx].lastCompletedAt || '') : '',
      active: true
    };
    if (idx >= 0) MP.amMasters[idx] = rec;
    else MP.amMasters.unshift(rec);
    await mpSyncToCloud('mp_am_masters', MP.amMasters);
    closeActionModal();
    renderCurrentView();
    showToast(`Master AM ${rec.machineName} disimpan!`);
  };

  window.mpDeleteAmMaster = async function (idx) {
    if (!confirm('Hapus master AM mesin ini?')) return;
    MP.amMasters.splice(idx, 1);
    await mpSyncToCloud('mp_am_masters', MP.amMasters);
    closeActionModal();
    renderCurrentView();
    showToast('Master AM dihapus.', 'info');
  };

  window.mpExportHistoryCsv = function () {
    if (!canMpAction('mp_act_export') && !isAdminNS()) return showToast('Akses export dikunci.', 'error');
    const all = getAllCombinedHistory();
    const hdr = ['TIPE', 'NO_TIKET', 'MESIN', 'AREA', 'PELAPOR', 'PIC', 'TGL_BUAT', 'MULAI', 'SELESAI', 'DURASI_MNT', 'STATUS', 'VERIFIKATOR', 'PART_DIPAKAI', 'LAPORAN'];
    const rows = all.map(r => [
      r.type, r.id, `"${(r.machineName || '').replace(/"/g, '""')}"`, `"${(r.area || '').replace(/"/g, '""')}"`,
      `"${(r.reporterName || 'System AM').replace(/"/g, '""')}"`, `"${(r.picName || '-').replace(/"/g, '""')}"`,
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
  // 7. SHELL NAVIGASI & VIEWS (DASHBOARD, JO, AM, HISTORY, TV)
  // =========================================================================
  function wrapMpShell(activeView, innerHtml) {
    const menus = MP_SUBMENUS_META.filter(m => canMpMenu(m.id));
    return `
      <div class="space-y-3 pb-10">
        <div class="sap-card rounded-xl px-2.5 py-2 flex items-center justify-between gap-2">
          <div class="flex items-center gap-1 overflow-x-auto flex-1">
            ${menus.map(m => `
              <button type="button" onclick="navigateTo('${m.id}')"
                class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition shrink-0 ${activeView === m.id ? 'sap-shell text-white shadow-sm' : 'text-[#354A5F] hover:bg-[#F3F5F7]'}">
                ${svgIcon(m.icon, 'w-3.5 h-3.5')}
                <span>${escapeHtml(m.label)}</span>
              </button>
            `).join('')}
          </div>
          <button type="button" onclick="mpLoadFromSupabase(false)" title="Sync Cloud" class="px-2.5 py-1.5 rounded-lg bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD] text-[11px] font-bold shrink-0">↻ Sync</button>
        </div>
        <div>${innerHtml}</div>
      </div>
    `;
  }

  function viewMpDashboard() {
    const todayIso = fmtIsoDate(new Date());
    const curYm = todayIso.slice(0, 7);
    const jos = MP.joTickets || [];
    const ams = MP.amTickets || [];
    const amThisMonth = ams.filter(t => t.periodKey === curYm);
    const amDone = amThisMonth.filter(t => t.status === 'Closed' || t.status === 'Verified').length;
    const amPending = amThisMonth.length - amDone;
    const amLate = (MP.amMasters || []).filter(m => m.active && m.nextDueDate && m.nextDueDate < todayIso).length;

    const joOpen = jos.filter(t => ['Open', 'Waiting Review', 'Approved', 'Assigned'].includes(t.status)).length;
    const allOnProg = [...jos, ...ams].filter(t => t.status === 'On Progress').length;
    const allCompleted = [...jos, ...ams].filter(t => ['Completed', 'Verified', 'Closed'].includes(t.status)).length;

    // Produktivitas per PIC
    const picStats = {};
    [...jos, ...ams].forEach(t => {
      const pic = t.picName || 'Belum Ditugaskan';
      if (!picStats[pic]) picStats[pic] = { total: 0, done: 0 };
      picStats[pic].total++;
      if (['Completed', 'Verified', 'Closed'].includes(t.status)) picStats[pic].done++;
    });
    const picRank = Object.entries(picStats).sort((a, b) => b[1].done - a[1].done).slice(0, 6);

    // Pemakaian Sparepart
    const partsUsed = [];
    [...jos, ...ams].forEach(t => (t.partsOrdered || []).forEach(p => partsUsed.push({ ...p, ticketId: t.id, machine: t.machineName })));

    return wrapMpShell('mp_menu', `
      <div class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">Total JO Masuk</div><div class="text-2xl font-extrabold text-brand tabular-nums mt-0.5">${jos.length}</div><div class="text-[10px] text-[#E9730C]">Open/Antrean: ${joOpen}</div></div>
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">On Progress (JO+AM)</div><div class="text-2xl font-extrabold text-[#5D36FF] tabular-nums mt-0.5">${allOnProg}</div><div class="text-[10px] text-[#107E3E]">Selesai: ${allCompleted}</div></div>
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">AM Bulan Ini (${curYm})</div><div class="text-2xl font-extrabold text-[#107E3E] tabular-nums mt-0.5">${amDone}/${amThisMonth.length}</div><div class="text-[10px] text-[#6A6D70]">Belum selesai: ${amPending}</div></div>
          <div class="sap-card rounded-xl p-3"><div class="text-[10.5px] text-[#6A6D70] font-semibold">Mesin Terlambat AM</div><div class="text-2xl font-extrabold ${amLate > 0 ? 'text-[#BB0000]' : 'text-[#107E3E]'} tabular-nums mt-0.5">${amLate}</div><div class="text-[10px] text-[#6A6D70]">Total Master: ${MP.amMasters.length} mesin</div></div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="sap-card rounded-xl p-4 space-y-2.5">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold uppercase text-[#354A5F]">Produktivitas Tim MO Project</h3>
              <span class="text-[10px] text-[#6A6D70]">Selesai / Total</span>
            </div>
            ${picRank.length === 0 ? `<div class="text-xs text-[#6A6D70]">Belum ada data pekerjaan.</div>` : picRank.map(([name, st]) => {
              const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
              return `
                <div class="space-y-1">
                  <div class="flex justify-between text-xs"><span class="font-semibold truncate">${escapeHtml(name)}</span><span class="tabular-nums font-bold text-brand">${st.done}/${st.total} (${pct}%)</span></div>
                  <div class="h-2 bg-[#ECEEF0] rounded-full overflow-hidden"><div class="h-full btn-brand rounded-full" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="sap-card rounded-xl p-4 space-y-2.5">
            <h3 class="text-xs font-bold uppercase text-[#354A5F]">Order Sparepart dari MO Project (${partsUsed.length})</h3>
            ${partsUsed.length === 0 ? `<div class="text-xs text-[#6A6D70] py-4 text-center">Belum ada order sparepart dari tiket JO/AM.</div>` : `
              <div class="divide-y max-h-48 overflow-y-auto text-xs">
                ${partsUsed.slice(0, 8).map(p => `
                  <div class="py-1.5 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-bold truncate"><span class="font-mono text-brand">${escapeHtml(p.mid)}</span> ${escapeHtml(p.partName)}</div>
                      <div class="text-[10px] text-[#6A6D70]">${escapeHtml(p.ticketId)} • ${escapeHtml(p.machine)}</div>
                    </div>
                    <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold shrink-0">x${p.qty}</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `);
  }

  function viewMpJo() {
    const tab = MP.ui.joTab || 'list';
    const machineNames = [...new Set((state.machines || []).map(m => m.nama))].sort();
    const list = (MP.joTickets || []).filter(t => {
      if (MP.ui.joFilterStatus !== 'ALL' && t.status !== MP.ui.joFilterStatus) return false;
      const q = (MP.ui.joSearch || '').toLowerCase().trim();
      if (!q) return true;
      return `${t.id} ${t.machineName} ${t.area} ${t.description} ${t.picName} ${t.reporterName}`.toLowerCase().includes(q);
    });

    return wrapMpShell('mp_jo', `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1.5">
            <button type="button" onclick="MP.ui.joTab='list'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'list' ? 'btn-brand' : 'bg-white border text-[#354A5F]'}">Daftar Tiket JO (${MP.joTickets.length})</button>
            ${canMpAction('mp_act_create_jo') ? `<button type="button" onclick="MP.ui.joTab='create'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'create' ? 'bg-[#107E3E] text-white' : 'bg-white border text-[#107E3E]'}">+ Input Notifikasi JO</button>` : ''}
          </div>
        </div>

        ${tab === 'create' ? `
          <div class="max-w-xl mx-auto sap-card rounded-xl p-4">
            <form onsubmit="mpSubmitJoForm(event)" class="space-y-3 text-xs">
              <div class="font-bold text-sm text-[#354A5F] border-b pb-2">Form Pengajuan Job Order (JO Project)</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label class="block font-semibold mb-1">Nama Mesin *</label>
                  <input id="mpJoMachine" list="mpMachineList" required placeholder="Pilih atau ketik nama mesin" class="sap-input px-2.5 py-2" />
                  <datalist id="mpMachineList">${machineNames.map(m => `<option value="${escapeAttr(m)}">`).join('')}</datalist>
                </div>
                <div>
                  <label class="block font-semibold mb-1">Area / Line Produksi *</label>
                  <input id="mpJoArea" required placeholder="Contoh: BOTOL / LINE 5" class="sap-input px-2.5 py-2" />
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div><label class="block font-semibold mb-1">Kategori Pekerjaan *</label><select id="mpJoCat" class="sap-input px-2.5 py-2">${JO_CATEGORIES.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('')}</select></div>
                <div><label class="block font-semibold mb-1">Prioritas *</label><select id="mpJoPrio" class="sap-input px-2.5 py-2">${JO_PRIORITIES.map(p => `<option value="${p}" ${p === 'Medium' ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
              </div>
              <div><label class="block font-semibold mb-1">Deskripsi Masalah / Kebutuhan *</label><textarea id="mpJoDesc" required rows="3" placeholder="Jelaskan pekerjaan yang dibutuhkan..." class="sap-input p-2.5"></textarea></div>
              <div>
                <div class="flex justify-between mb-1"><label class="font-semibold">Foto Kondisi Aktual (Before)</label><button type="button" onclick="mpSampleJoBefore()" class="text-[11px] text-brand font-bold">Foto Contoh</button></div>
                <input type="file" accept="image/*" capture="environment" onchange="mpUploadJoBefore(event)" class="text-xs" />
                <img id="mpJoPrevBefore" class="hidden mt-2 w-full h-28 object-cover rounded-lg border" />
              </div>
              <button type="submit" class="w-full py-2.5 rounded-xl btn-brand font-bold text-xs uppercase shadow">Kirim Pengajuan JO Project</button>
            </form>
          </div>
        ` : `
          <div class="sap-card rounded-xl p-3 flex flex-col sm:flex-row gap-2">
            <input type="search" value="${escapeAttr(MP.ui.joSearch)}" oninput="MP.ui.joSearch=this.value; renderCurrentView();" placeholder="Cari nomor JO, mesin, pelapor, PIC..." class="sap-input px-3 py-1.5 text-xs flex-1" />
            <select onchange="MP.ui.joFilterStatus=this.value; renderCurrentView();" class="sap-input px-2.5 py-1.5 text-xs sm:w-44 font-semibold">
              <option value="ALL">Semua Status</option>
              ${JO_STATUSES.map(st => `<option value="${st}" ${MP.ui.joFilterStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${list.length === 0 ? `<div class="col-span-full sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Tidak ada tiket JO Project.</div>` : list.map(t => {
              const canReview = canMpAction('mp_act_review_jo') || isAdminNS();
              const canExec = canMpAction('mp_act_exec_mo') || isAdminNS();
              const canOrder = canMpAction('mp_act_order_part');
              return `
                <div class="sap-card rounded-xl overflow-hidden flex flex-col">
                  <div class="px-3 py-2 bg-[#F8FAFC] border-b flex items-center justify-between gap-1.5">
                    <div class="flex items-center gap-1.5"><span class="font-mono font-bold text-[11px] text-brand">${escapeHtml(t.id)}</span>${mpPriorityBadge(t.priority)}</div>
                    ${mpStatusBadge(t.status)}
                  </div>
                  <div class="p-3 flex gap-3 items-start flex-1">
                    ${t.fotoBefore ? `<img src="${escapeAttr(t.fotoBefore)}" onclick="viewPhotoLightbox(this.src, '${escapeAttr(t.id)} - ${escapeAttr(t.machineName)}')" class="w-16 h-16 rounded-lg object-cover border shrink-0 cursor-zoom-in" />` : ''}
                    <div class="min-w-0 flex-1 space-y-0.5 text-xs">
                      <div class="font-bold text-sm truncate">${escapeHtml(t.machineName)}</div>
                      <div class="text-[11px] text-[#6A6D70]">${escapeHtml(t.area)} • ${escapeHtml(t.category)}</div>
                      <div class="text-[11px] text-[#6A6D70]">Pelapor: <strong>${escapeHtml(t.reporterName)}</strong></div>
                      <div class="text-[11px] text-brand font-semibold">PIC: ${escapeHtml(t.picName || 'Belum ditentukan')}</div>
                      ${t.status === 'On Progress' && t.startedAt ? `<div class="text-[11px] font-mono font-bold text-[#BB0000]" data-timer-start="${t.startedAt}">${fmtDurationLive(t.startedAt)}</div>` : ''}
                    </div>
                  </div>
                  <div class="px-3 pb-2.5 text-xs space-y-1.5">
                    <div>${escapeHtml(t.description)}</div>
                    ${(t.partsOrdered || []).length ? `<div class="text-[10.5px] bg-[#EBF4FD] text-brand px-2 py-1 rounded">📦 Order Part: ${t.partsOrdered.map(p => `${escapeHtml(p.partName)} (x${p.qty})`).join(', ')}</div>` : ''}
                    ${t.reportNote ? `<div class="text-[10.5px] bg-[#EAF8F0] text-[#107E3E] px-2 py-1 rounded">✓ ${escapeHtml(t.reportNote)}</div>` : ''}
                  </div>
                  <div class="px-3 py-2 bg-[#F8FAFC] border-t flex flex-wrap gap-1.5">
                    ${canReview && ['Open', 'Waiting Review', 'Approved', 'Pending'].includes(t.status) ? `<button type="button" onclick="mpOpenAssignModal('JO', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg btn-brand text-[11px] font-bold">Review / Assign</button>` : ''}
                    ${canExec && ['Assigned', 'Pending'].includes(t.status) ? `<button type="button" onclick="mpChangeStatus('JO', '${escapeAttr(t.id)}', 'On Progress')" class="flex-1 py-1.5 rounded-lg bg-[#5D36FF] text-white text-[11px] font-bold">Mulai Kerja</button>` : ''}
                    ${canExec && t.status === 'On Progress' ? `<button type="button" onclick="mpOpenCompleteModal('JO', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold">Selesai</button>` : ''}
                    ${canOrder && ['Assigned', 'On Progress', 'Pending'].includes(t.status) ? `<button type="button" onclick="mpOpenOrderPartModal('JO', '${escapeAttr(t.id)}')" class="px-2.5 py-1.5 rounded-lg border border-[#0A6ED1] text-brand text-[11px] font-bold">ORDER</button>` : ''}
                    ${canReview && t.status === 'Completed' ? `<button type="button" onclick="mpVerifyAndClose('JO', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold">Verifikasi &amp; Close</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `);
  }

  function viewMpAm() {
    const tab = MP.ui.amTab || 'tickets';
    const canManage = canMpAction('mp_act_manage_am') || isAdminNS();
    const canExec = canMpAction('mp_act_exec_mo') || isAdminNS();
    const canReview = canMpAction('mp_act_review_jo') || isAdminNS();
    const canOrder = canMpAction('mp_act_order_part');

    const tickets = (MP.amTickets || []).filter(t => {
      if (MP.ui.amFilterStatus !== 'ALL' && t.status !== MP.ui.amFilterStatus) return false;
      const q = (MP.ui.amSearch || '').toLowerCase().trim();
      return !q || `${t.id} ${t.machineName} ${t.area} ${t.picName}`.toLowerCase().includes(q);
    });

    return wrapMpShell('mp_am', `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1.5 overflow-x-auto">
            <button type="button" onclick="MP.ui.amTab='tickets'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'tickets' ? 'btn-brand' : 'bg-white border text-[#354A5F]'}">Tiket AM Aktif (${MP.amTickets.length})</button>
            <button type="button" onclick="MP.ui.amTab='masters'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'masters' ? 'btn-brand' : 'bg-white border text-[#354A5F]'}">Master AM Mesin (${MP.amMasters.length})</button>
            ${canManage ? `<button type="button" onclick="MP.ui.amTab='rotation'; renderCurrentView();" class="px-3 py-1.5 rounded-lg text-xs font-bold ${tab === 'rotation' ? 'bg-[#5D36FF] text-white' : 'bg-white border text-[#5D36FF]'}">Rotasi &amp; Auto-Generate</button>` : ''}
          </div>
          ${canManage ? `<button type="button" onclick="mpRunAutoGenerateAm(true)" class="px-3 py-1.5 rounded-lg bg-[#E9730C] text-white text-xs font-bold">⚡ Generate Tiket AM Bulan Ini</button>` : ''}
        </div>

        ${tab === 'rotation' ? `
          <div class="sap-card rounded-xl p-4 space-y-3 text-xs max-w-xl">
            <div class="font-bold text-sm text-[#354A5F]">Pengaturan Rotasi Jadwal AM Bulanan</div>
            <p class="text-[#6A6D70]">Membagi jadwal pelaksanaan AM seluruh mesin aktif secara merata berdasarkan prioritas dan riwayat terakhir, otomatis melewati hari Minggu agar tidak ada mesin yang terlewat.</p>
            <div class="flex items-end gap-2">
              <div class="flex-1">
                <label class="block font-bold mb-1">Kapasitas Tim MO Project (Mesin / Hari)</label>
                <input id="mpCapInput" type="number" min="1" max="20" value="${MP.config.teamDailyCapacity || 3}" class="sap-input px-3 py-2 font-bold" />
              </div>
              <button type="button" onclick="mpRunScheduleRotation()" class="px-4 py-2 rounded-lg bg-[#5D36FF] text-white font-bold">Acak &amp; Bagi Jadwal</button>
            </div>
          </div>
        ` : tab === 'masters' ? `
          <div class="sap-card rounded-xl p-3 space-y-2.5 text-xs">
            <div class="flex justify-between items-center gap-2">
              <div class="font-bold text-[#354A5F]">Master Standar AM Mesin (${MP.amMasters.length} Mesin)</div>
              ${canManage ? `<button type="button" onclick="mpOpenAmMasterModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand font-bold text-xs">+ Tambah Mesin AM</button>` : ''}
            </div>
            <div class="overflow-x-auto border rounded-lg">
              <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-[#F5F6F7] border-b text-[10.5px] uppercase text-[#556B82]">
                  <tr><th class="p-2">Mesin &amp; Kode</th><th class="p-2">Area</th><th class="p-2">Interval</th><th class="p-2">Jadwal Berikutnya</th><th class="p-2">Checklist</th><th class="p-2 text-right">Aksi</th></tr>
                </thead>
                <tbody class="divide-y">
                  ${MP.amMasters.map((m, idx) => `
                    <tr class="hover:bg-[#F8FAFC]">
                      <td class="p-2"><div class="font-bold">${escapeHtml(m.machineName)}</div><div class="text-[10px] font-mono text-[#6A6D70]">${escapeHtml(m.code)}</div></td>
                      <td class="p-2">${escapeHtml(m.area)}</td>
                      <td class="p-2">${m.intervalDays} hari (${m.estMinutes}m)</td>
                      <td class="p-2 font-bold ${m.nextDueDate < fmtIsoDate(new Date()) ? 'text-[#BB0000]' : 'text-[#107E3E]'}">${escapeHtml(m.nextDueDate)}</td>
                      <td class="p-2">${(m.checklist || []).length} item</td>
                      <td class="p-2 text-right">${canManage ? `<button type="button" onclick="mpOpenAmMasterModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Edit</button>` : '-'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <div class="sap-card rounded-xl p-3 flex flex-col sm:flex-row gap-2">
            <input type="search" value="${escapeAttr(MP.ui.amSearch)}" oninput="MP.ui.amSearch=this.value; renderCurrentView();" placeholder="Cari tiket AM, mesin, PIC..." class="sap-input px-3 py-1.5 text-xs flex-1" />
            <select onchange="MP.ui.amFilterStatus=this.value; renderCurrentView();" class="sap-input px-2.5 py-1.5 text-xs sm:w-44 font-semibold">
              <option value="ALL">Semua Status</option>
              ${['Open', 'Assigned', 'On Progress', 'Pending', 'Completed', 'Closed'].map(st => `<option value="${st}" ${MP.ui.amFilterStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${tickets.length === 0 ? `<div class="col-span-full sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada tiket AM. Klik <strong>Generate Tiket AM Bulan Ini</strong> untuk membuat tiket otomatis.</div>` : tickets.map(t => {
              const doneCnt = (t.checklistItems || []).filter(c => c.done).length;
              const totCnt = (t.checklistItems || []).length;
              const abnRefs = getMachineInspectionRefs(t.machineName);
              return `
                <div class="sap-card rounded-xl overflow-hidden flex flex-col">
                  <div class="px-3 py-2 bg-[#FEF3E8]/70 border-b flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5"><span class="font-mono font-bold text-[11px] text-[#E9730C]">${escapeHtml(t.id)}</span>${mpPriorityBadge(t.priority)}</div>
                    ${mpStatusBadge(t.status)}
                  </div>
                  <div class="p-3 space-y-2 text-xs flex-1">
                    <div class="flex justify-between items-start gap-2">
                      <div>
                        <div class="font-bold text-sm">${escapeHtml(t.machineName)} <span class="text-[11px] font-normal text-[#6A6D70]">(${escapeHtml(t.area)})</span></div>
                        <div class="text-[11px] text-[#6A6D70]">Jadwal: <strong>${escapeHtml(t.scheduledDate)}</strong> • Est: ${t.estMinutes} mnt • PIC: <strong class="text-brand">${escapeHtml(t.picName || 'Belum ditentukan')}</strong></div>
                      </div>
                      ${t.status === 'On Progress' && t.startedAt ? `<span class="font-mono font-bold text-[#BB0000] bg-[#FDECEC] px-2 py-0.5 rounded" data-timer-start="${t.startedAt}">${fmtDurationLive(t.startedAt)}</span>` : ''}
                    </div>
                    <div class="bg-[#F8FAFC] border rounded-lg p-2 text-[11px]">
                      <strong>Basic Condition:</strong> ${escapeHtml(t.basicCondition)}
                    </div>
                    <details class="border rounded-lg p-2 bg-white" ${t.status === 'On Progress' ? 'open' : ''}>
                      <summary class="cursor-pointer font-bold text-[11px] text-[#354A5F]">Checklist Standar AM (${doneCnt}/${totCnt})</summary>
                      <div class="mt-2 space-y-1.5">
                        ${(t.checklistItems || []).map((c, idx) => `
                          <label class="flex items-start gap-2 text-[11px] cursor-pointer">
                            <input type="checkbox" ${c.done ? 'checked' : ''} ${t.status === 'Closed' ? 'disabled' : ''} onchange="mpToggleAmChecklist('${escapeAttr(t.id)}', ${idx}, this.checked)" class="mt-0.5 accent-[#107E3E]" />
                            <span class="${c.done ? 'line-through text-[#6A6D70]' : ''}">${escapeHtml(c.label)}</span>
                          </label>
                        `).join('')}
                      </div>
                    </details>
                    ${abnRefs.length ? `<details class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-lg px-2 py-1.5 text-[10.5px]"><summary class="cursor-pointer font-bold text-[#E9730C]">🔎 Referensi Inspeksi / Abnormality (${abnRefs.length})</summary><div class="mt-1 space-y-1">${abnRefs.map(a => `<div><strong>${escapeHtml(a.id)}</strong> (${escapeHtml(a.status)}): ${escapeHtml(a.deskripsi)}</div>`).join('')}</div></details>` : ''}
                    ${(t.partsOrdered || []).length ? `<div class="text-[10.5px] bg-[#EBF4FD] text-brand px-2 py-1 rounded">📦 Order Part: ${t.partsOrdered.map(p => `${escapeHtml(p.partName)} (x${p.qty})`).join(', ')}</div>` : ''}
                  </div>
                  <div class="px-3 py-2 bg-[#F8FAFC] border-t flex flex-wrap gap-1.5">
                    ${canReview && ['Open', 'Pending'].includes(t.status) ? `<button type="button" onclick="mpOpenAssignModal('AM', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg btn-brand text-[11px] font-bold">Assign PIC</button>` : ''}
                    ${canExec && ['Open', 'Assigned', 'Pending'].includes(t.status) ? `<button type="button" onclick="mpChangeStatus('AM', '${escapeAttr(t.id)}', 'On Progress')" class="flex-1 py-1.5 rounded-lg bg-[#5D36FF] text-white text-[11px] font-bold">Mulai AM</button>` : ''}
                    ${canExec && t.status === 'On Progress' ? `<button type="button" onclick="mpOpenCompleteModal('AM', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold">Selesai AM</button>` : ''}
                    ${canOrder && t.status !== 'Closed' ? `<button type="button" onclick="mpOpenOrderPartModal('AM', '${escapeAttr(t.id)}')" class="px-2.5 py-1.5 rounded-lg border border-[#0A6ED1] text-brand text-[11px] font-bold">ORDER</button>` : ''}
                    ${canReview && t.status === 'Completed' ? `<button type="button" onclick="mpVerifyAndClose('AM', '${escapeAttr(t.id)}')" class="flex-1 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold">Verifikasi &amp; Recurring</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `);
  }

  function getAllCombinedHistory() {
    const jos = (MP.joTickets || []).map(t => ({ ...t, type: 'JO' }));
    const ams = (MP.amTickets || []).map(t => ({ ...t, type: 'AM' }));
    return [...jos, ...ams].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  function viewMpHistory() {
    const all = getAllCombinedHistory().filter(r => {
      if (MP.ui.histType !== 'ALL' && r.type !== MP.ui.histType) return false;
      if (MP.ui.histStatus !== 'ALL' && r.status !== MP.ui.histStatus) return false;
      if (MP.ui.histMonth && !String(r.createdAt || '').startsWith(MP.ui.histMonth)) return false;
      const q = (MP.ui.histSearch || '').toLowerCase().trim();
      return !q || `${r.id} ${r.machineName} ${r.area} ${r.picName} ${r.reporterName} ${r.description} ${r.reportNote}`.toLowerCase().includes(q);
    });

    return wrapMpShell('mp_history', `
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
              ${all.length === 0 ? `<tr><td colspan="6" class="p-6 text-center text-[#6A6D70]">Tidak ada data histori.</td></tr>` : all.map(r => `
                <tr class="hover:bg-[#F8FAFC]">
                  <td class="p-2.5 whitespace-nowrap"><div class="font-mono font-bold text-brand">${escapeHtml(r.id)}</div><div class="text-[10px] text-[#6A6D70]">${r.type} • ${fmtDate(r.createdAt)}</div></td>
                  <td class="p-2.5"><div class="font-bold">${escapeHtml(r.machineName)}</div><div class="text-[10px] text-[#6A6D70]">${escapeHtml(r.area)}</div></td>
                  <td class="p-2.5"><div>PIC: <strong>${escapeHtml(r.picName || '-')}</strong></div><div class="text-[10px] text-[#6A6D70]">Verif: ${escapeHtml(r.verifiedBy || '-')}</div></td>
                  <td class="p-2.5 tabular-nums">${(r.startedAt && r.completedAt) ? (diffMinutes(r.startedAt, r.completedAt) + ' mnt') : '-'}</td>
                  <td class="p-2.5">${(r.partsOrdered || []).length ? (r.partsOrdered.length + ' item') : '-'}</td>
                  <td class="p-2.5">${mpStatusBadge(r.status)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `);
  }

  function viewMpTvDisplay() {
    const activeJobs = [...(MP.joTickets || []).map(x => ({ ...x, type: 'JO Project' })), ...(MP.amTickets || []).map(x => ({ ...x, type: 'MO Project AM' }))]
      .filter(t => t.status === 'On Progress' || t.status === 'Assigned');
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
          ${activeJobs.length === 0 ? `
            <div class="bg-[#111C33] border border-emerald-500/40 rounded-2xl p-12 text-center text-emerald-400 text-lg font-extrabold">
              ✓ TIDAK ADA PEKERJAAN MO PROJECT YANG SEDANG BERLANGSUNG SAAT INI
            </div>
          ` : `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              ${activeJobs.map(t => `
                <div class="bg-[#111C33] border-2 ${t.status === 'On Progress' ? 'border-blue-500' : 'border-purple-500/70'} rounded-2xl p-4 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${t.type === 'JO Project' ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'}">${escapeHtml(t.type)}</span>
                    <span class="font-mono text-xl font-extrabold text-amber-300 tabular-nums" data-timer-start="${t.startedAt || t.createdAt}">${fmtDurationLive(t.startedAt || t.createdAt)}</span>
                  </div>
                  <div>
                    <div class="text-lg font-extrabold text-white">${escapeHtml(t.machineName)}</div>
                    <div class="text-xs text-slate-400 font-mono">${escapeHtml(t.id)} • Area: ${escapeHtml(t.area || '-')}</div>
                  </div>
                  <div class="text-xs text-slate-200 line-clamp-2">${escapeHtml(t.description || t.basicCondition || '-')}</div>
                  <div class="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
                    <span>PIC: <strong class="text-blue-300">${escapeHtml(t.picName || 'Tim MO Project')}</strong></span>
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
  // 8. MATRIKS RBAC MO PROJECT DI ADMIN PANEL & HOOK NAVIGASI UTAMA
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

  // Anti-404 Hook: tangani langsung semua rute mp_* agar tidak diblokir oleh menu-seo-404.js
  const _origNavMp = navigateTo;
  navigateTo = function (view, extra = null) {
    const v = String(view || '').trim();
    if (v.startsWith('mp_')) {
      if (!state.currentUser) { state.currentView = 'login'; renderAll(); return; }
      if (MP_SUBMENUS_META.some(m => m.id === v) && !canMpMenu(v)) {
        return showToast('Akses sub-menu MO Project ini tidak diaktifkan untuk role Anda.', 'error');
      }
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
    const activeJo = (MP.joTickets || []).filter(t => t.status !== 'Closed').length;
    const activeAm = (MP.amTickets || []).filter(t => t.status !== 'Closed').length;
    b.mo_project = activeJo + activeAm;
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
      mp_menu: ['MO PROJECT', 'Dashboard, JO Project, AM & TV Monitoring'],
      mp_jo: ['JO PROJECT', 'Job Order & Penugasan Tim Project'],
      mp_am: ['MO PROJECT AM', 'Autonomous Maintenance & Auto-Recurring'],
      mp_history: ['HISTORY MO PROJECT', 'Arsip Pekerjaan JO & AM'],
      mp_tv: ['DISPLAY MO PROJECT', 'TV Monitoring']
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
      if (v === 'mp_menu') el.innerHTML = viewMpDashboard();
      else if (v === 'mp_jo') el.innerHTML = viewMpJo();
      else if (v === 'mp_am') el.innerHTML = viewMpAm();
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
