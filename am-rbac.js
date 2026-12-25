// =========================================================================
// LUMAINT — PENGATURAN ROLE SUB-MENU AM, AI PLANNING & TOMBOL AKSI AM
// File: am-rbac.js (Terintegrasi dengan Aturan Menu & Role + Supabase Sync)
// =========================================================================
(function () {
  if (typeof state === 'undefined') return;

  const AM_ROLES = ['OPERATOR', 'MO', 'STAFF', 'PLANNER', 'ADMIN'];

  // 1. Daftar Sub-Menu Utama AM (Muncul di kartu halaman AM & tabel Role)
  const AM_SUBMENUS_RBAC = [
    { id: 'aip_menu', label: 'AI Planning', desc: 'Input jadwal, validasi & generator tiket otomatis', icon: 'cpu', tint: 'bg-[#F2EEFF] text-[#5D36FF]' },
    { id: 'am_scheduled', label: 'Wadah Jadwal Admin', desc: 'Daftar Tiket Terjadwal & Edit Isi', icon: 'folder', tint: 'bg-[#F2EEFF] text-[#5D36FF]' },
    { id: 'am_admin', label: 'Input Schedule & Generator', desc: 'Upload Planning, AI Vision & Parameter', icon: 'file', tint: 'bg-[#EBF4FD] text-[#0A6ED1]' },
    { id: 'am_standards', label: 'Master Standar & GSheet AM', desc: 'Standar Kegiatan, Poin, Foto & GSheet', icon: 'gear', tint: 'bg-[#F3F5F7] text-[#354A5F]' },
    { id: 'am_staff', label: 'Wadah Tiket Staff (Hari Ini)', desc: 'Assign OP/MO, Ganti MO, +Bantuan & Verifikasi', icon: 'users', tint: 'bg-[#FEF3E8] text-[#E9730C]' },
    { id: 'am_op', label: 'Wadah AM Operator (Hari Ini)', desc: 'Tugas AM Operator Jam Kerja Hari Ini', icon: 'check', tint: 'bg-[#EAF8F0] text-[#107E3E]' },
    { id: 'am_mo', label: 'Wadah AM MO (Hari Ini)', desc: 'Tugas Dokumentasi Nozzle & Mesin Hari Ini', icon: 'wrench', tint: 'bg-[#E8F7FA] text-[#007799]' },
    { id: 'am_history', label: 'History & Laporan AM', desc: 'Arsip Lengkap Foto Poin & Export CSV', icon: 'history', tint: 'bg-[#F3F5F7] text-[#354A5F]' }
  ];

  // 2. Daftar Sub-Menu di dalam Modul AI Planning
  const AIP_SUBMENUS_RBAC = [
    { id: 'aip_input', label: 'AI Planning: Input Jadwal' },
    { id: 'aip_activities', label: 'AI Planning: Master Kegiatan AM' },
    { id: 'aip_params', label: 'AI Planning: Parameter & Checklist' },
    { id: 'aip_shift', label: 'AI Planning: Pengaturan Shift & Trigger' },
    { id: 'aip_rolling', label: 'AI Planning: Pengaturan Rolling MO' },
    { id: 'aip_generate', label: 'AI Planning: Generate Tiket Otomatis' },
    { id: 'aip_monitor', label: 'AI Planning: Monitoring & Approval' },
    { id: 'aip_gsheet', label: 'AI Planning: Integrasi Google Sheets' }
  ];

  // 3. Daftar Tombol Aksi AM (Mirip Tombol Aksi EWO)
  const AM_ACTIONS_RBAC = [
    { id: 'am_act_manual', label: 'Tombol "+ Tiket AM Manual / Buat Jadwal Baru"' },
    { id: 'am_act_generator', label: 'Akses "Upload Planning, Generator & Edit Master/Standar AM"' },
    { id: 'am_act_assign', label: 'Tombol & Dropdown "Assign / Ganti Eksekutor OP & MO"' },
    { id: 'am_act_helper', label: 'Tombol "+ Tambah MO Bantuan"' },
    { id: 'am_act_sos', label: 'Tombol "SOS / Minta Bantuan MO"' },
    { id: 'am_act_execute', label: 'Tombol "Kerjakan & Simpan Foto Poin (Eksekusi AM)"' },
    { id: 'am_act_verify', label: 'Tombol "Verifikasi Close / Revisi (Staff)"' },
    { id: 'am_act_edit', label: 'Tombol "Edit Penuh Isi / Tanggal / Mesin Tiket"' },
    { id: 'am_act_delete', label: 'Tombol "Hapus Tiket AM"' },
    { id: 'am_act_export', label: 'Tombol "Export CSV Laporan AM"' }
  ];

  const DEFAULT_AM_PERMS = {
    OPERATOR: {
      amMenus: ['am_staff', 'am_op', 'am_history'],
      aipMenus: ['aip_monitor'],
      amActions: ['am_act_execute', 'am_act_sos']
    },
    MO: {
      amMenus: ['am_staff', 'am_mo', 'am_history'],
      aipMenus: ['aip_monitor'],
      amActions: ['am_act_execute', 'am_act_helper', 'am_act_sos']
    },
    STAFF: {
      amMenus: ['aip_menu', 'am_scheduled', 'am_staff', 'am_op', 'am_mo', 'am_history'],
      aipMenus: ['aip_input', 'aip_rolling', 'aip_generate', 'aip_monitor'],
      amActions: ['am_act_manual', 'am_act_assign', 'am_act_helper', 'am_act_verify', 'am_act_export']
    },
    PLANNER: {
      amMenus: ['aip_menu', 'am_scheduled', 'am_admin', 'am_staff', 'am_op', 'am_mo', 'am_history'],
      aipMenus: ['aip_input', 'aip_rolling', 'aip_generate', 'aip_monitor'],
      amActions: ['am_act_manual', 'am_act_generator', 'am_act_assign', 'am_act_export']
    },
    ADMIN: {
      amMenus: AM_SUBMENUS_RBAC.map(m => m.id),
      aipMenus: AIP_SUBMENUS_RBAC.map(m => m.id),
      amActions: AM_ACTIONS_RBAC.map(a => a.id)
    }
  };

  function ensureAmPermsInitialized() {
    if (!state.perms) return;
    let changed = false;
    AM_ROLES.forEach(r => {
      if (!state.perms[r]) state.perms[r] = { main: [], abn: [], ewoMenus: [], ewoActions: [] };
      const def = DEFAULT_AM_PERMS[r] || DEFAULT_AM_PERMS.OPERATOR;
      if (!Array.isArray(state.perms[r].amMenus)) {
        state.perms[r].amMenus = [...def.amMenus];
        changed = true;
      }
      if (!Array.isArray(state.perms[r].aipMenus)) {
        state.perms[r].aipMenus = [...def.aipMenus];
        changed = true;
      }
      if (!Array.isArray(state.perms[r].amActions)) {
        state.perms[r].amActions = [...def.amActions];
        changed = true;
      }
    });
    if (changed && typeof KEYS !== 'undefined') {
      safeSet(KEYS.PERMS, state.perms);
    }
  }
  ensureAmPermsInitialized();

  // Helper global untuk cek izin AM
  window.canAmMenu = function (id, user = state.currentUser) {
    ensureAmPermsInitialized();
    const r = getNormalizedRole(user);
    return (state.perms[r]?.amMenus || []).includes(id);
  };

  window.canAipMenu = function (id, user = state.currentUser) {
    ensureAmPermsInitialized();
    const r = getNormalizedRole(user);
    return (state.perms[r]?.aipMenus || []).includes(id);
  };

  window.canAmAction = function (id, user = state.currentUser) {
    ensureAmPermsInitialized();
    const r = getNormalizedRole(user);
    return (state.perms[r]?.amActions || []).includes(id);
  };

  function getCustomAmSubLabel(id, fallbackLabel) {
    if (id === 'aip_menu') return state.menuCms?.pages?.aip_menu?.title || fallbackLabel;
    return state.menuCms?.subMenus?.[id]?.label || fallbackLabel;
  }

  function getCustomAmSubDesc(id, fallbackDesc) {
    if (id === 'aip_menu') return state.menuCms?.pages?.aip_menu?.subtitle || fallbackDesc;
    return state.menuCms?.subMenus?.[id]?.desc || fallbackDesc;
  }

  // Pastikan tombol "Reset Semua Aturan Default" ikut mereset AM
  if (typeof window.resetPermsDefault === 'function') {
    const _origResetPerms = window.resetPermsDefault;
    window.resetPermsDefault = function () {
      _origResetPerms();
      AM_ROLES.forEach(r => {
        if (state.perms[r] && DEFAULT_AM_PERMS[r]) {
          state.perms[r].amMenus = [...DEFAULT_AM_PERMS[r].amMenus];
          state.perms[r].aipMenus = [...DEFAULT_AM_PERMS[r].aipMenus];
          state.perms[r].amActions = [...DEFAULT_AM_PERMS[r].amActions];
        }
      });
      safeSet(KEYS.PERMS, state.perms);
      if (typeof pushToCloud === 'function') pushToCloud('set_config', { key: 'perms', value: state.perms });
      renderCurrentView();
    };
  }

  // =========================================================================
  // PROTEKSI NAVIGASI & AKSI FUNGSI AM + AI PLANNING
  // =========================================================================
  if (typeof navigateTo === 'function') {
    const _origNavAmRbac = navigateTo;
    navigateTo = function (view, extra = null) {
      const v = String(view || '').trim();
      if (state.currentUser) {
        if (AM_SUBMENUS_RBAC.some(m => m.id === v) && !canAmMenu(v)) {
          return showToast('Akses sub-menu AM ini tidak diaktifkan untuk role Anda.', 'error');
        }
        if (AIP_SUBMENUS_RBAC.some(m => m.id === v)) {
          if (!canAmMenu('aip_menu') || !canAipMenu(v)) {
            return showToast('Akses sub-menu AI Planning ini tidak diaktifkan untuk role Anda.', 'error');
          }
        }
      }
      return _origNavAmRbac(view, extra);
    };
  }

  // Override aipCanAdmin / aipCanStaff sesuai halaman AI Planning yang dibuka agar mengikuti checklist role
  if (typeof window.aipCanAdmin === 'function') {
    const _origAipAdmin = window.aipCanAdmin;
    window.aipCanAdmin = function () {
      const v = state.currentView || '';
      if (AIP_SUBMENUS_RBAC.some(m => m.id === v)) return canAipMenu(v);
      return _origAipAdmin() || canAmAction('am_act_generator');
    };
  }
  if (typeof window.aipCanStaff === 'function') {
    const _origAipStaff = window.aipCanStaff;
    window.aipCanStaff = function () {
      const v = state.currentView || '';
      if (AIP_SUBMENUS_RBAC.some(m => m.id === v)) return canAipMenu(v);
      return _origAipStaff();
    };
  }

  function guardAmFn(fnName, actionPermId, labelMsg) {
    const orig = window[fnName];
    if (typeof orig !== 'function') return;
    window[fnName] = function (...args) {
      if (!canAmAction(actionPermId)) {
        if (args[0] && typeof args[0].preventDefault === 'function') args[0].preventDefault();
        return showToast(`Akses "${labelMsg}" dikunci untuk role Anda.`, 'error');
      }
      return orig.apply(this, args);
    };
  }

  guardAmFn('amOpenManualModal', 'am_act_manual', '+ Tiket AM Manual');
  guardAmFn('amSubmitManualTicket', 'am_act_manual', '+ Tiket AM Manual');
  guardAmFn('amHandleScheduleFile', 'am_act_generator', 'Upload & Generator AM');
  guardAmFn('amRunAdminRuleGenerator', 'am_act_generator', 'Generator Jadwal AM');
  guardAmFn('amPublishDraftTickets', 'am_act_generator', 'Terbitkan Jadwal AM');
  guardAmFn('amOpenRuleModal', 'am_act_generator', 'Parameter Generator AM');
  guardAmFn('amOpenMachineConfigModal', 'am_act_generator', 'Setting Mesin AM');
  guardAmFn('amOpenActivityModal', 'am_act_generator', 'Master Kegiatan AM');
  guardAmFn('amOpenPointStdModal', 'am_act_generator', 'Poin Standar AM');
  guardAmFn('amOpenAssignModal', 'am_act_assign', 'Assign Eksekutor AM');
  guardAmFn('amConfirmAssign', 'am_act_assign', 'Assign Eksekutor AM');
  guardAmFn('amQuickAssignInline', 'am_act_assign', 'Ganti Eksekutor AM');
  guardAmFn('amOpenAddHelperModal', 'am_act_helper', '+ Tambah MO Bantuan');
  guardAmFn('amConfirmAddHelper', 'am_act_helper', '+ Tambah MO Bantuan');
  guardAmFn('amRequestHelp', 'am_act_sos', 'SOS / Minta Bantuan MO');
  guardAmFn('amStartWork', 'am_act_execute', 'Kerjakan Tugas AM');
  guardAmFn('amOpenExecuteModal', 'am_act_execute', 'Isi Foto Dokumentasi AM');
  guardAmFn('amSubmitExecutionV2', 'am_act_execute', 'Simpan Eksekusi AM');
  guardAmFn('amVerifyTicket', 'am_act_verify', 'Verifikasi Staff AM');
  guardAmFn('amExportCsv', 'am_act_export', 'Export CSV AM');

  // Buka kunci hardcoded amGuard khusus Edit & Hapus supaya patuh pada checklist role am_act_edit & am_act_delete
  if (typeof window.amOpenAdminEditTicketModal === 'function') {
    // Re-wrap agar Role non-Admin yang dicentang am_act_edit diizinkan edit (selama satu grup / Admin)
    const _baseEditOpen = window.amOpenAdminEditTicketModal;
    window.amOpenAdminEditTicketModal = function (id) {
      if (!canAmAction('am_act_edit')) return showToast('Akses "Edit Penuh Tiket AM" tidak diaktifkan untuk role Anda.', 'error');
      if (isAdminNS()) return _baseEditOpen(id);
      const t = (state.amTickets || []).find(x => x.id === id);
      if (!t) return;
      if (typeof window.amCanSee === 'function' && !window.amCanSee(t)) return showToast('Tiket berada di luar grup Anda.', 'error');
      // Jalankan dengan bypass sementara isAdminNS untuk role yang sudah diberi izin eksplisit oleh Admin
      const _origIsAdm = window.isAdminNS;
      try {
        window.isAdminNS = () => true;
        return _baseEditOpen(id);
      } finally {
        window.isAdminNS = _origIsAdm;
      }
    };
  }

  if (typeof window.amSaveAdminEditTicket === 'function') {
    const _baseEditSave = window.amSaveAdminEditTicket;
    window.amSaveAdminEditTicket = async function (e, id) {
      if (!canAmAction('am_act_edit')) {
        e?.preventDefault?.();
        return showToast('Akses "Edit Penuh Tiket AM" tidak diaktifkan untuk role Anda.', 'error');
      }
      if (isAdminNS()) return _baseEditSave(e, id);
      const _origIsAdm = window.isAdminNS;
      try {
        window.isAdminNS = () => true;
        return await _baseEditSave(e, id);
      } finally {
        window.isAdminNS = _origIsAdm;
      }
    };
  }

  if (typeof window.amConfirmDeleteTicket === 'function') {
    const _baseDel = window.amConfirmDeleteTicket;
    window.amConfirmDeleteTicket = async function (id) {
      if (!canAmAction('am_act_delete')) return showToast('Akses "Hapus Tiket AM" tidak diaktifkan untuk role Anda.', 'error');
      if (isAdminNS()) return _baseDel(id);
      const _origIsAdm = window.isAdminNS;
      try {
        window.isAdminNS = () => true;
        return await _baseDel(id);
      } finally {
        window.isAdminNS = _origIsAdm;
      }
    };
  }

  // =========================================================================
  // RENDER TABEL MATRIKS DI ADMIN PANEL -> ATURAN MENU & ROLE + SINKRON UI AM
  // =========================================================================
  function renderAmRbacTablesHtml() {
    ensureAmPermsInitialized();
    return `
      <div id="amRbacTablesContainer" class="space-y-4">
        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#FEF3E8] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Sub-Menu AM (Autonomous Maintenance)</th>
                ${AM_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${AM_SUBMENUS_RBAC.map(x => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(getCustomAmSubLabel(x.id, x.label))}</td>
                  ${AM_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox" ${(state.perms[r]?.amMenus || []).includes(x.id) ? 'checked' : ''}
                        onchange="togglePerm('${r}','amMenus','${x.id}',this.checked)"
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
            <thead class="bg-[#F2EEFF] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Sub-Menu AI Planning (Di Dalam Modul AM)</th>
                ${AM_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${AIP_SUBMENUS_RBAC.map(x => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(getCustomAmSubLabel(x.id, x.label))}</td>
                  ${AM_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox" ${(state.perms[r]?.aipMenus || []).includes(x.id) ? 'checked' : ''}
                        onchange="togglePerm('${r}','aipMenus','${x.id}',this.checked)"
                        class="w-4 h-4 accent-[#5D36FF]" />
                    </td>
                  `).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#EAF8F0] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Tombol Aksi AM</th>
                ${AM_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${AM_ACTIONS_RBAC.map(a => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(a.label)}</td>
                  ${AM_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox" ${(state.perms[r]?.amActions || []).includes(a.id) ? 'checked' : ''}
                        onchange="togglePerm('${r}','amActions','${a.id}',this.checked)"
                        class="w-4 h-4 accent-[#107E3E]" />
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

  function computeAmCardBadges() {
    const u = state.currentUser;
    if (!u || !Array.isArray(state.amTickets)) return { staff: 0, op: 0, mo: 0, future: 0 };
    const role = getNormalizedRole(u);
    const myName = u.idUser;
    const myGrup = (u.grup || '').toUpperCase();
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;

    const openTickets = state.amTickets.filter(t => t.status !== 'CLOSED');
    const future = openTickets.filter(t => (t.planDate || '') > todayStr).length;
    const activeToday = openTickets.filter(t => !t.planDate || t.planDate <= todayStr);

    const staff = activeToday.filter(t =>
      (t.status === 'UNASSIGNED' || t.status === 'WAITING_VERIFY' || t.helpRequested) &&
      (role === 'ADMIN' || role === 'PLANNER' || t.grup === myGrup)
    ).length;

    const op = activeToday.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      t.executorRole === 'OPERATOR' &&
      (role !== 'OPERATOR' ? (role === 'ADMIN' || t.grup === myGrup) : (t.executorName === myName || (t.assistExecutors || []).includes(myName)))
    ).length;

    const mo = activeToday.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      (t.executorRole === 'MO' || (t.assistExecutors || []).includes(myName)) &&
      (role !== 'MO' ? (role === 'ADMIN' || t.grup === myGrup) : (t.executorName === myName || (t.assistExecutors || []).includes(myName)))
    ).length;

    return { staff, op, mo, future };
  }

  function applyAmPermissionsToDom() {
    if (!state.currentUser) return;
    const v = state.currentView || '';
    const container = document.getElementById('appContainer');
    if (!container) return;

    // 1. Sisipkan 3 Tabel Matriks AM ke halaman Admin -> Aturan Menu & Role
    if (v === 'admin_panel' && state.adminTab === 'rules' && isAdminNS()) {
      if (!document.getElementById('amRbacTablesContainer')) {
        const resetBtn = container.querySelector('button[onclick*="resetPermsDefault"]');
        if (resetBtn) {
          resetBtn.insertAdjacentHTML('beforebegin', renderAmRbacTablesHtml());
        }
      }
    }

    // 2. Render Kartu Sub-Menu di Halaman Launcher AM sesuai Checklist Role (termasuk am_admin & am_standards!)
    if (v === 'am_menu') {
      const grid = container.querySelector('.grid.grid-cols-2');
      if (grid) {
        const cnt = computeAmCardBadges();
        const badgeByMenu = { am_staff: cnt.staff, am_op: cnt.op, am_mo: cnt.mo };
        const allowedCards = AM_SUBMENUS_RBAC.filter(c => canAmMenu(c.id));

        grid.innerHTML = allowedCards.length
          ? allowedCards.map(c => {
              const lbl = getCustomAmSubLabel(c.id, c.label);
              const dsc = c.id === 'am_scheduled'
                ? `Daftar Tiket Terjadwal (${cnt.future} Besok/Mendatang) & Edit Isi`
                : getCustomAmSubDesc(c.id, c.desc);
              return `
                <button type="button" onclick="navigateTo('${c.id}')" class="relative sap-card rounded-xl p-3.5 text-left flex flex-col gap-2.5 active:scale-95 transition hover:border-[#0A6ED1]">
                  ${typeof waBadgeHtml === 'function' ? waBadgeHtml(badgeByMenu[c.id] || 0) : ''}
                  <div class="w-10 h-10 rounded-lg ${c.tint} flex items-center justify-center">${svgIcon(c.icon, 'w-5 h-5')}</div>
                  <div>
                    <div class="text-xs font-bold text-[#22262A]">${escapeHtml(lbl)}</div>
                    <div class="text-[11px] text-[#6A6D70] leading-snug">${escapeHtml(dsc)}</div>
                  </div>
                </button>
              `;
            }).join('')
          : `<div class="col-span-full sap-card rounded-xl p-6 text-center text-xs text-[#6A6D70]">Belum ada sub-menu AM yang diaktifkan untuk role Anda.</div>`;
      }
    }

    // 3. Filter Sidebar & Kartu di Halaman AI Planning sesuai Checklist aipMenus
    if (v.startsWith('aip_')) {
      container.querySelectorAll('button[onclick*="navigateTo(\'aip_"]').forEach(btn => {
        const m = (btn.getAttribute('onclick') || '').match(/navigateTo\('(aip_[^']+)'\)/);
        if (m && AIP_SUBMENUS_RBAC.some(x => x.id === m[1]) && !canAipMenu(m[1])) {
          btn.remove();
        }
      });
    }

    // 4. Sembunyikan Tombol Aksi di Seluruh Halaman AM jika tidak dicentang untuk Role aktif
    if (v.startsWith('am_') || v.startsWith('aip_')) {
      if (!canAmAction('am_act_manual')) {
        container.querySelectorAll('button[onclick*="amOpenManualModal"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_assign')) {
        container.querySelectorAll('button[onclick*="amOpenAssignModal"]').forEach(el => el.remove());
        container.querySelectorAll('select[onchange*="amQuickAssignInline"]').forEach(sel => {
          sel.disabled = true;
          sel.classList.add('bg-slate-100', 'opacity-70', 'cursor-not-allowed');
        });
      }
      if (!canAmAction('am_act_helper')) {
        container.querySelectorAll('button[onclick*="amOpenAddHelperModal"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_sos')) {
        container.querySelectorAll('button[onclick*="amRequestHelp"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_execute')) {
        container.querySelectorAll('button[onclick*="amStartWork"], button[onclick*="amOpenExecuteModal"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_verify')) {
        container.querySelectorAll('button[onclick*="amVerifyTicket"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_edit')) {
        container.querySelectorAll('button[onclick*="amOpenAdminEditTicketModal"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_delete')) {
        container.querySelectorAll('button[onclick*="amConfirmDeleteTicket"]').forEach(el => el.remove());
      }
      if (!canAmAction('am_act_export')) {
        container.querySelectorAll('button[onclick*="amExportCsv"]').forEach(el => el.remove());
      }
      if (!canAmMenu('am_scheduled')) {
        container.querySelectorAll('button[onclick*="am_scheduled"]').forEach(el => el.remove());
      }
    }
  }

  // Pasang hook setelah seluruh render selesai (termasuk setelah menu-seo-404.js)
  const _origRenderAmRbac = renderCurrentView;
  renderCurrentView = function () {
    _origRenderAmRbac();
    applyAmPermissionsToDom();
  };

  setTimeout(() => {
    ensureAmPermsInitialized();
    applyAmPermissionsToDom();
  }, 500);
})();