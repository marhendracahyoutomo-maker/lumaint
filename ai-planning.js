// =========================================================================
// LUMAINT — MODUL AI PLANNING & AUTOMATIC TICKETING (BAGIAN 1: ai-planning.js)
// Terisolasi penuh: TIDAK mengubah kode/logika Abnormality maupun EWO.
// =========================================================================
(function () {
  const AIP_MENUS = [
    { id: 'aip_input', label: 'Input Jadwal', desc: 'Manual, Foto/PDF AI, Excel, GSheet', icon: 'file' },
    { id: 'aip_activities', label: 'Master Kegiatan AM', desc: 'Frekuensi, prioritas & template', icon: 'calendar' },
    { id: 'aip_params', label: 'Parameter & Checklist', desc: 'Nozzle, Checklist & Basic Cond', icon: 'check' },
    { id: 'aip_shift', label: 'Pengaturan Shift', desc: 'Jam shift & jam trigger tiket', icon: 'clock' },
    { id: 'aip_rolling', label: 'Pengaturan Rolling MO', desc: 'Daftar MO, rotasi & kapasitas', icon: 'repeat' },
    { id: 'aip_generate', label: 'Generate Tiket Otomatis', desc: 'Simulasi, anti-bentrok & log', icon: 'cpu' },
    { id: 'aip_monitor', label: 'Monitoring & Approval', desc: 'Dashboard, approval & eksekusi', icon: 'activity' },
    { id: 'aip_gsheet', label: 'Integrasi Google Sheets', desc: 'Sync 2-arah & template CSV', icon: 'cloud' }
  ];

  const DEFAULT_ACTIVITIES = [
    { id: 'ACT-ORING', code: 'ORING', name: 'AM Penggantian O-Ring Nozzle', targetRole: 'MO', frequency: 'SHIFTLY', intervalValue: 1, startRule: 'PER_SHIFT', priority: 1, active: true, onlyScheduled: true, requireBeforePhoto: true, requireAfterPhoto: true, requireNote: true, description: 'Penggantian O-Ring nozzle sesuai jumlah nozzle mesin.' },
    { id: 'ACT-TEFLON', code: 'TEFLON', name: 'AM Penggantian Teflon Head Nozzle', targetRole: 'MO', frequency: 'BIWEEKLY', intervalValue: 2, startRule: 'SAT_WEEK_2', priority: 1, active: true, onlyScheduled: true, rotateMachines: true, machinesPerPeriod: 1, defaultNozzles: 8, requireBeforePhoto: true, requireAfterPhoto: true, requireNote: true, description: 'Penggantian Teflon Head Nozzle 8 nozzle secara rotasi 1 mesin per periode.' },
    { id: 'ACT-CHECKLIST', code: 'CHECKLIST', name: 'AM Checklist Mesin', targetRole: 'OP', frequency: 'SHIFTLY', intervalValue: 1, startRule: 'PER_SHIFT', priority: 2, active: true, onlyScheduled: false, requireBeforePhoto: false, requireAfterPhoto: false, requireNote: false, description: 'Pemeriksaan rutin checklist mesin oleh Operator setiap shift.' },
    { id: 'ACT-BASIC', code: 'BASIC', name: 'AM Pengecekan Basic Condition Mesin', targetRole: 'OP', frequency: 'SHIFTLY', intervalValue: 1, startRule: 'PER_SHIFT', priority: 2, active: true, onlyScheduled: false, requireBeforePhoto: false, requireAfterPhoto: false, requireNote: false, description: 'Pemeriksaan kondisi dasar mesin. Hasil Not OK otomatis membuat tiket Abnormality.' },
    { id: 'ACT-ROLLING-MO', code: 'ROLLING_MO', name: 'Rolling MO Mingguan', targetRole: 'MO', frequency: 'WEEKLY', intervalValue: 1, startRule: 'WEEKLY_DAY', priority: 3, active: true, onlyScheduled: true, rollingDay: 'SENIN', requireBeforePhoto: false, requireAfterPhoto: true, requireNote: true, description: 'Rotasi penugasan MO mingguan secara adil tanpa bentrok dengan Teflon/O-Ring.' }
  ];

  const DEFAULT_RULES = {
    antiConflictScope: 'SAME_SHIFT', // SAME_HOUR | SAME_SHIFT | SAME_DAY
    preventRollingWithTeflon: true,
    preventRollingWithOring: true,
    preventTeflonWithOring: true,
    blockDuplicateTicket: true,
    strictScheduledMachinesOnly: true,
    teflonStartWeekday: 6, // 6 = Sabtu
    teflonStartWeekOfMonth: 2,
    teflonIntervalWeeks: 2,
    rollingWeekday: 1, // 1 = Senin
    rollingIntervalWeeks: 1,
    moDailyCapacity: 3,
    shiftTriggers: { S1: '06:00', S2: '14:00', S3: '22:00' },
    autoCreateAbnOnNotOk: true
  };

  window.AIP = {
    loaded: false,
    channel: null,
    activities: safeGet('lum_aip_activities', DEFAULT_ACTIVITIES),
    rules: { ...DEFAULT_RULES, ...safeGet('lum_aip_rules', {}) },
    templates: safeGet('lum_aip_templates', {}),
    machineMeta: safeGet('lum_aip_machine_meta', []), // [{code,name,jenis,cluster,activeAm,oringQty,teflonQty,teflonOrder}]
    checklists: safeGet('lum_aip_checklists', []),   // [{id,activityId,jenisMesin,component,standard,instruction,requirePhoto,refImg,order,active}]
    basicConds: safeGet('lum_aip_basic_conds', []),  // [{id,jenisMesin,component,standard,instruction,requirePhoto,refImg,order,active}]
    rollingCfg: safeGet('lum_aip_rolling_cfg', []),  // [{moName,grup,active,order,capacity,lastDate}]
    gsheetUrls: safeGet('lum_aip_gsheet_urls', { jadwal: '', mesin: '', kegiatan: '', checklist: '', basic: '', template: '', rules: '', rolling: '', lastSync: '' }),
    schedules: safeGet('lum_aip_schedules', []),
    tickets: safeGet('lum_aip_tickets', []),
    rotLogs: safeGet('lum_aip_rot_logs', []),
    engineLogs: safeGet('lum_aip_engine_logs', []),
    auditLogs: safeGet('lum_aip_audit_logs', []),
    drafts: [],
    draftSource: '',
    paramTab: 'machines', // machines | checklist | basic
    paramJenisFilter: 'ALL',
    schedFilter: 'ALL',
    simResults: null,
    monitorTab: 'dashboard', // dashboard | approval | exec | calendar | list | audit
    monitorFilter: { date: '', machine: '', activity: '', shift: '', status: '', executor: '', search: '' },
    calMonth: new Date().toISOString().slice(0, 7)
  };

  const aipSaveLocal = () => {
    safeSet('lum_aip_activities', AIP.activities);
    safeSet('lum_aip_rules', AIP.rules);
    safeSet('lum_aip_templates', AIP.templates);
    safeSet('lum_aip_machine_meta', AIP.machineMeta);
    safeSet('lum_aip_checklists', AIP.checklists);
    safeSet('lum_aip_basic_conds', AIP.basicConds);
    safeSet('lum_aip_rolling_cfg', AIP.rollingCfg);
    safeSet('lum_aip_gsheet_urls', AIP.gsheetUrls);
    safeSet('lum_aip_schedules', AIP.schedules);
    safeSet('lum_aip_tickets', AIP.tickets);
    safeSet('lum_aip_rot_logs', AIP.rotLogs);
    safeSet('lum_aip_engine_logs', AIP.engineLogs);
    safeSet('lum_aip_audit_logs', AIP.auditLogs);
  };

  // Helpers global untuk dipakai ai-planning-engine.js
  window.aipUid = (p = 'AM') => {
    const d = new Date();
    const ym = String(d.getFullYear()).slice(-2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const hs = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + String(d.getSeconds()).padStart(2, '0');
    return `${p}-${ym}-${hs}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  };
  window.aipToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  window.aipIsValidDate = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s||'')) return false;
    const d=new Date(s+'T00:00:00');
    return !Number.isNaN(d.getTime()) && `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`===s;
  };
  window.aipShiftToGrup = (shiftCode, planDate) => {
    const date = planDate ? new Date(planDate + 'T12:00:00') : new Date();
    const map = (typeof getShiftMapForDate === 'function') ? getShiftMapForDate(date) : { S1: 'A', S2: 'C', S3: 'B' };
    return map[shiftCode] || state.shiftCfg?.anchorMap?.[shiftCode] || 'A';
  };
  window.aipRole = () => (typeof getNormalizedRole === 'function' ? getNormalizedRole(state.currentUser) : 'OPERATOR');
  window.aipCanAdmin = () => isAdminNS(state.currentUser);
  window.aipCanStaff = () => aipCanAdmin() || aipRole() === 'STAFF' || aipRole() === 'PLANNER';
  window.aipActName = (id) => (AIP.activities.find(a => a.id === id)?.name || id || '-');
  window.aipAct = (id) => AIP.activities.find(a => a.id === id) || null;
  window.aipMachinesAll = () => {
    if (AIP.machineMeta.length > 0) return AIP.machineMeta;
    // Turunkan daftar unik dari master mesin LUMAINT yang sudah ada (tanpa data dummy!)
    const seen = new Map();
    (state.machines || []).forEach(m => {
      const nm = String(m.nama || '').trim();
      if (!nm || seen.has(nm.toUpperCase())) return;
      seen.set(nm.toUpperCase(), {
        code: (m.atmoId || nm.toUpperCase().replace(/[^A-Z0-9]+/g, '-')).slice(0, 24),
        name: nm,
        jenis: (m.jenis || 'UMUM').toUpperCase(),
        cluster: '',
        activeAm: true,
        oringQty: 1,
        teflonQty: 8,
        teflonOrder: seen.size + 1
      });
    });
    return [...seen.values()];
  };
  window.aipFindMachine = (raw) => {
    const norm = v => String(v||'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
    const text = ' ' + norm(raw) + ' ';
    const hits = [];
    aipMachinesAll().forEach(m => {
      const aliases=[m.code,m.name,...(m.alias||[])].map(norm).filter(Boolean);
      const score=Math.max(0,...aliases.filter(a=>text.includes(' '+a+' ')).map(a=>a.length));
      if(score) hits.push({m,score});
    });
    hits.sort((a,b)=>b.score-a.score);
    return hits.length && (hits.length===1 || hits[0].score>hits[1].score) ? hits[0].m : null;
  };
  window.aipStatusBadge = (st) => {
    const m = {
      'Draft': 'bg-slate-100 text-slate-700 border-slate-300',
      'Menunggu Validasi': 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]',
      'Tervalidasi': 'bg-[#EAF8F0] text-[#107E3E] border-[#BAE8CD]',
      'Menunggu Approval Staff': 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]',
      'Assigned': 'bg-[#EBF4FD] text-[#0A6ED1] border-[#B3D7FF]',
      'In Progress': 'bg-[#E8F7FA] text-[#007799] border-[#B2E3EE]',
      'Completed': 'bg-[#EAF8F0] text-[#107E3E] border-[#BAE8CD]',
      'Abnormality Generated': 'bg-[#FDECEC] text-[#BB0000] border-[#F5B7B7]',
      'Cancelled': 'bg-slate-100 text-slate-500 border-slate-300 line-through'
    };
    return `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${m[st] || 'bg-slate-100 text-slate-600'} whitespace-nowrap">${escapeHtml(st)}</span>`;
  };
  window.aipParseCsvLine = (line) => {
    const out = []; let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim()); return out;
  };
  window.aipLoadSheetJS = () => new Promise((res, rej) => {
    if (window.XLSX) return res(window.XLSX);
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = () => res(window.XLSX);
    s.onerror = () => rej(new Error('Gagal memuat library Excel. Periksa koneksi internet.'));
    document.head.appendChild(s);
  });

  // Push config ke app_config Supabase + localStorage
  window.aipSaveConfig = async (key, value, auditSummary = '') => {
    aipSaveLocal();
    if (typeof sbClient !== 'undefined' && sbClient) {
      try {
        const { error } = await sbClient.from('app_config').upsert({ key, updated_at: new Date().toISOString(), data: value });
        if (error) throw error;
      } catch (err) {
        showToast('Gagal sync config ke Supabase: ' + (err.message || err), 'error');
        return false;
      }
    }
    if (auditSummary) aipAudit('UPDATE', 'CONFIG', key, auditSummary, {});
    return true;
  };

  window.aipAudit = async (action, entityType, entityId, summary, diff = {}) => {
    const u = state.currentUser || { idUser: 'SYSTEM', role: 'SYSTEM' };
    const rec = {
      id: aipUid('AUD'),
      created_at: new Date().toISOString(),
      actor_name: u.idUser || 'SYSTEM',
      actor_role: aipRole(),
      action,
      entity_type: entityType,
      entity_id: String(entityId || ''),
      summary: String(summary || ''),
      diff: diff || {}
    };
    AIP.auditLogs.unshift(rec);
    if (AIP.auditLogs.length > 300) AIP.auditLogs = AIP.auditLogs.slice(0, 300);
    safeSet('lum_aip_audit_logs', AIP.auditLogs);
    if (typeof sbClient !== 'undefined' && sbClient) {
      try { await sbClient.from('am_audit_logs').insert(rec); } catch {}
    }
  };

  window.aipLogEngine = async (entry) => {
    const rec = {
      id: aipUid('LOG'),
      run_at: new Date().toISOString(),
      plan_date: entry.plan_date || null,
      shift_code: entry.shift_code || '',
      machine_code: entry.machine_code || '',
      activity_id: entry.activity_id || '',
      outcome: entry.outcome || 'ERROR',
      reason: String(entry.reason || ''),
      actor: state.currentUser?.idUser || 'SYSTEM'
    };
    AIP.engineLogs.unshift(rec);
    if (AIP.engineLogs.length > 300) AIP.engineLogs = AIP.engineLogs.slice(0, 300);
    safeSet('lum_aip_engine_logs', AIP.engineLogs);
    if (typeof sbClient !== 'undefined' && sbClient) {
      try { await sbClient.from('am_engine_logs').insert(rec); } catch {}
    }
  };

  // Sinkronisasi awal & Realtime WebSocket khusus tabel am_*
  window.aipLoadFromSupabase = async (silent = true) => {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const [schR, tktR, rotR, engR, audR, cfgR] = await Promise.all([
        sbClient.from('am_schedules').select('*').order('plan_date', { ascending: false }).limit(500),
        Promise.resolve({ data: null, error: null }),
        sbClient.from('am_rotation_logs').select('*').order('created_at', { ascending: false }).limit(300),
        sbClient.from('am_engine_logs').select('*').order('run_at', { ascending: false }).limit(200),
        sbClient.from('am_audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
        sbClient.from('app_config').select('key, data').in('key', [
          'am_activities', 'am_rules', 'am_templates', 'am_machine_meta',
          'am_checklists', 'am_basic_conds', 'am_rolling_cfg', 'am_gsheet_urls'
        ])
      ]);
      if (schR.error) throw schR.error;
      if (schR.data) AIP.schedules = schR.data;
      AIP.tickets = (state.amTickets || []).filter(t => t.scheduleId || t.sourceFile === 'AI Planning');
      if (!rotR.error && rotR.data) AIP.rotLogs = rotR.data;
      if (!engR.error && engR.data) AIP.engineLogs = engR.data;
      if (!audR.error && audR.data) AIP.auditLogs = audR.data;
      if (!cfgR.error && cfgR.data) {
        cfgR.data.forEach(r => {
          if (r.key === 'am_activities' && Array.isArray(r.data)) AIP.activities = r.data;
          else if (r.key === 'am_rules' && r.data) AIP.rules = { ...DEFAULT_RULES, ...r.data };
          else if (r.key === 'am_templates' && r.data) AIP.templates = r.data;
          else if (r.key === 'am_machine_meta' && Array.isArray(r.data)) AIP.machineMeta = r.data;
          else if (r.key === 'am_checklists' && Array.isArray(r.data)) AIP.checklists = r.data;
          else if (r.key === 'am_basic_conds' && Array.isArray(r.data)) AIP.basicConds = r.data;
          else if (r.key === 'am_rolling_cfg' && Array.isArray(r.data)) AIP.rollingCfg = r.data;
          else if (r.key === 'am_gsheet_urls' && r.data) AIP.gsheetUrls = { ...AIP.gsheetUrls, ...r.data };
        });
      }
      AIP.loaded = true;
      aipSaveLocal();
      if (!silent) showToast('Data AI Planning berhasil disinkronkan.');
      if (state.currentView.startsWith('aip_') && !isUserEditingForm()) renderCurrentView();
    } catch (err) {
      if (!silent) showToast('Gagal memuat AI Planning: ' + (err.message || err), 'error');
    }
  };

  function startAipRealtime() {
    if (typeof sbClient === 'undefined' || !sbClient || AIP.channel) return;
    AIP.channel = sbClient.channel('lumaint-aip-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'am_schedules' }, () => aipLoadFromSupabase(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'am_tickets' }, () => aipLoadFromSupabase(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'am_rotation_logs' }, () => aipLoadFromSupabase(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, p => {
        if (String(p.new?.key || '').startsWith('am_')) aipLoadFromSupabase(true);
      })
      .subscribe();
  }

  // Upsert schedule ke Supabase (validasi backend duplikat!)
  window.aipUpsertSchedule = async (rec) => {
    if (rec.status === 'Tervalidasi') {
      const reasons = aipDraftReasons({...rec, participation: rec.data?.participation ?? (rec.source === 'MANUAL' ? true : null)});
      if (reasons.length) throw new Error(reasons.join('; '));
    }
    const row = {
      id: rec.id || aipUid('SCH'),
      plan_date: rec.plan_date,
      shift_code: rec.shift_code,
      grup: rec.grup || aipShiftToGrup(rec.shift_code, rec.plan_date),
      machine_code: rec.machine_code,
      machine_name: rec.machine_name,
      activity_id: rec.activity_id,
      source: rec.source || 'MANUAL',
      status: rec.status || 'Menunggu Validasi',
      needs_verify: Boolean(rec.needs_verify),
      verify_note: rec.verify_note || '',
      suggested_pic: rec.suggested_pic || '',
      notes: rec.notes || '',
      created_by: rec.created_by || state.currentUser?.idUser || 'SYSTEM',
      updated_at: new Date().toISOString(),
      data: rec.data || {}
    };
    const existing = AIP.schedules.find(s => s.id === row.id);
    const ticketExists = (state.amTickets || []).some(t => t.scheduleId === row.id);
    if (!rec.ticketApproved && ticketExists && existing && ['plan_date','shift_code','machine_code','activity_id','status'].some(k => existing[k] !== row[k])) throw new Error('Tiket sudah dibuat. Edit atau batalkan melalui Wadah Jadwal Admin.');
    const dup = AIP.schedules.find(s => s.id !== row.id && s.status !== 'Cancelled' && s.plan_date === row.plan_date && s.shift_code === row.shift_code && s.machine_code === row.machine_code && s.activity_id === row.activity_id);
    if (dup && row.status !== 'Cancelled') throw new Error('Jadwal duplikat untuk mesin, kegiatan, tanggal dan shift.');
    if (!aipIsValidDate(row.plan_date) || !['S1','S2','S3'].includes(row.shift_code) || !['A','B','C','NS'].includes(String(row.grup||'').toUpperCase()) || !aipMachinesAll().some(m=>m.code===row.machine_code && m.activeAm!==false) || !AIP.activities.some(a=>a.id===row.activity_id && a.active)) throw new Error('Tanggal, shift, mesin atau kegiatan tidak valid.');
    if (row.status !== 'Cancelled') {
      const act = aipAct(row.activity_id), day = d => Date.parse(d + 'T00:00:00Z') / 864e5;
      const others = AIP.schedules.filter(x => x.id !== row.id && x.status !== 'Cancelled' && x.machine_code === row.machine_code);
      const period = act?.frequency === 'BIWEEKLY' ? 14 : act?.frequency === 'WEEKLY' ? 7 * (act.intervalValue || 1) : 0;
      if (period && others.some(x => x.activity_id === row.activity_id && Math.abs(day(x.plan_date) - day(row.plan_date)) < period)) throw new Error(`${row.machine_name}: melanggar frekuensi ${period} hari`);
      const rules = [['preventTeflonWithOring','TEFLON','ORING'],['preventRollingWithTeflon','ROLLING_MO','TEFLON'],['preventRollingWithOring','ROLLING_MO','ORING']];
      const clash = others.find(x => x.plan_date === row.plan_date && (AIP.rules.antiConflictScope === 'SAME_DAY' || x.shift_code === row.shift_code) && rules.some(([k,a,b]) => { const c = aipAct(x.activity_id)?.code; return AIP.rules[k] && ((act?.code === a && c === b) || (act?.code === b && c === a)); }));
      if (clash) throw new Error(`${row.machine_name}: bentrok dengan ${aipActName(clash.activity_id)}`);
    }
    if (typeof sbClient !== 'undefined' && sbClient) {
      const { error } = await sbClient.from('am_schedules').upsert(row);
      if (error) throw new Error(error.code === '23505' ? `Jadwal duplikat (${row.plan_date} ${row.shift_code} ${row.machine_name})` : error.message);
    }
    const idx = AIP.schedules.findIndex(x => x.id === row.id);
    if (idx >= 0) AIP.schedules[idx] = row; else AIP.schedules.unshift(row);
    aipSaveLocal();
    return row;
  };

  // =========================================================================
  // SUBMENU FILTER RBAC & LAYOUT SAP FIORI (SIDEBAR DESKTOP + CHIPS MOBILE)
  // =========================================================================
  function allowedAipMenus() {
    const r = aipRole();
    if (r === 'ADMIN') return AIP_MENUS;
    if (r === 'STAFF' || r === 'PLANNER') return AIP_MENUS.filter(m => ['aip_monitor', 'aip_generate', 'aip_rolling', 'aip_input'].includes(m.id));
    return AIP_MENUS.filter(m => m.id === 'aip_monitor'); // OP & MO hanya lihat/kerjakan tugas yang ditugaskan
  }

  function wrapAipLayout(activeId, bodyHtml) {
    const menus = allowedAipMenus();
    return `
      <div class="flex flex-col lg:flex-row gap-4">
        <aside class="lg:w-60 shrink-0">
          <div class="sap-card rounded-xl p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
            <div class="hidden lg:flex items-center justify-between px-2.5 py-1.5 border-b mb-1">
              <span class="text-[10px] font-bold uppercase tracking-wider text-[#556B82]">AI Planning</span>
              <button onclick="aipLoadFromSupabase(false)" class="text-[10px] text-brand font-bold hover:underline">↻ Sync</button>
            </div>
            ${menus.map(m => `
              <button onclick="navigateTo('${m.id}')" class="flex items-center gap-2 px-3 py-2 rounded-lg text-left text-xs font-semibold whitespace-nowrap transition shrink-0 ${activeId === m.id ? 'bg-[#EBF4FD] text-[#0A6ED1] border border-[#B3D7FF]' : 'text-[#32363A] hover:bg-[#F5F7FA] border border-transparent'}">
                ${svgIcon(m.icon, 'w-4 h-4 shrink-0')}
                <span>${m.label}</span>
              </button>
            `).join('')}
          </div>
        </aside>
        <section class="flex-1 min-w-0 space-y-4">${bodyHtml}</section>
      </div>
    `;
  }

  function viewAipHome() {
    const menus = allowedAipMenus();
    const today = aipToday();
    const schToday = AIP.schedules.filter(s => s.plan_date === today && s.status !== 'Cancelled').length;
    const tickets = (state.amTickets || []).filter(t => t.scheduleId);
    const waitApp = tickets.filter(t => t.status === 'UNASSIGNED').length;
    const activeTkt = tickets.filter(t => ['ASSIGNED', 'IN_PROGRESS'].includes(t.status)).length;
    const notOk = tickets.filter(t => t.generatedAbnId).length;
    return `
      <div class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="sap-card rounded-xl p-3.5"><div class="text-[11px] text-[#6A6D70] font-semibold">Jadwal Hari Ini</div><div class="text-2xl font-bold text-[#354A5F] tabular-nums mt-0.5">${schToday}</div></div>
          <div class="sap-card rounded-xl p-3.5"><div class="text-[11px] text-[#6A6D70] font-semibold">Tunggu Approval Staff</div><div class="text-2xl font-bold text-[#E9730C] tabular-nums mt-0.5">${waitApp}</div></div>
          <div class="sap-card rounded-xl p-3.5"><div class="text-[11px] text-[#6A6D70] font-semibold">Tiket Aktif OP/MO</div><div class="text-2xl font-bold text-brand tabular-nums mt-0.5">${activeTkt}</div></div>
          <div class="sap-card rounded-xl p-3.5"><div class="text-[11px] text-[#6A6D70] font-semibold">Abnormality dari AM</div><div class="text-2xl font-bold text-[#BB0000] tabular-nums mt-0.5">${notOk}</div></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          ${menus.map(m => `
            <button onclick="navigateTo('${m.id}')" class="sap-card rounded-xl p-4 text-left flex flex-col gap-2 hover:border-[#0A6ED1] transition active:scale-[0.98]">
              <div class="w-10 h-10 rounded-lg bg-[#EBF4FD] text-[#0A6ED1] flex items-center justify-center">${svgIcon(m.icon, 'w-5 h-5')}</div>
              <div><div class="font-bold text-xs">${m.label}</div><div class="text-[11px] text-[#6A6D70]">${m.desc}</div></div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // SUBMENU 1: INPUT JADWAL (MANUAL, FOTO/PDF AI VISION, EXCEL, GSHEET)
  // =========================================================================
  function viewAipInput() {
    if (!aipCanStaff()) return `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin / Staff.</div>`;
    const machs = aipMachinesAll();
    const acts = aipPlanActs();
    const filteredSch = AIP.schedules.filter(s => AIP.schedFilter === 'ALL' || s.status === AIP.schedFilter);

    return `
      <div class="sap-card rounded-xl p-4 space-y-4">
        <div class="flex flex-wrap justify-between items-center gap-2 border-b pb-2.5">
          <div><h2 class="font-bold text-sm text-[#354A5F]">Input Jadwal Autonomous Maintenance</h2><p class="text-[11px] text-[#6A6D70]">Hanya mesin yang tercantum &amp; tervalidasi yang boleh dibuatkan tiket.</p></div>
          <div class="flex gap-2">
            <button onclick="aipOpenScheduleModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Input Manual</button>
            <button onclick="aipPullScheduleFromGSheet()" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold">Tarik dari GSheet</button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label class="border-2 border-dashed border-[#0A6ED1]/50 bg-[#EBF4FD]/40 rounded-xl p-4 flex flex-col items-center text-center gap-1 cursor-pointer hover:bg-[#EBF4FD]">
            ${svgIcon('camera', 'w-5 h-5 text-[#0A6ED1]')}
            <span class="font-bold text-xs text-[#0A6ED1]">Upload Foto / PDF Jadwal (AI Vision OCR)</span>
            <span class="text-[11px] text-[#6A6D70]">JPG, PNG, WEBP, atau PDF — diproses aman lewat server Supabase</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onchange="aipHandleAiUpload(event)" class="hidden" />
          </label>
          <label class="border-2 border-dashed border-[#107E3E]/50 bg-[#EAF8F0]/40 rounded-xl p-4 flex flex-col items-center text-center gap-1 cursor-pointer hover:bg-[#EAF8F0]">
            ${svgIcon('file', 'w-5 h-5 text-[#107E3E]')}
            <span class="font-bold text-xs text-[#107E3E]">Upload File Excel Planning (.xlsx / .csv)</span>
            <span class="text-[11px] text-[#6A6D70]">Otomatis membaca tab PLANNING (SHIFT 1/2/3 &amp; sel AM)</span>
            <input type="file" accept=".xlsx,.xls,.csv" onchange="aipHandleExcelUpload(event)" class="hidden" />
          </label>
          <select id="aipPlanAct" class="border rounded-lg p-2 text-xs"><option value="">Kegiatan untuk planning produksi (hanya sel AM jika kosong)</option>${aipPlanActs().map(a=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')}</select><button type="button" onclick="aipBuildFromParams()" class="border rounded-lg p-2 text-xs font-bold">Hitung jadwal 15 hari dari parameter</button>
        </div>

        ${AIP.drafts.length ? `
          <div class="border border-[#0A6ED1]/40 bg-[#F8FBFF] rounded-xl p-3 space-y-2.5">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div><div class="font-bold text-xs text-[#0A6ED1]">Preview Ekstraksi (${AIP.drafts.length} baris) — ${escapeHtml(AIP.draftSource)}</div>
              <div class="text-[11px] text-[#6A6D70]">Baris kuning wajib dilengkapi/diverifikasi sebelum disimpan.</div></div>
              <div class="flex gap-2">
                <button onclick="AIP.drafts=[];renderCurrentView()" class="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Batal</button>
                <button onclick="aipSaveDrafts()" class="px-4 py-1.5 btn-brand rounded-lg text-xs font-bold">Simpan Draft Terpilih</button>
              </div>
            </div>
            <div class="overflow-x-auto bg-white border rounded-lg">
              <table class="w-full text-xs text-left">
                <thead class="bg-[#F5F6F7] border-b text-[10px] uppercase text-[#556B82]">
                  <tr><th class="p-2">✓</th><th class="p-2">Tanggal</th><th class="p-2">Shift</th><th class="p-2">Mesin</th><th class="p-2">Kegiatan</th><th class="p-2">PIC / Catatan</th><th class="p-2">Status Cek</th></tr>
                </thead>
                <tbody class="divide-y">
                  ${AIP.drafts.map((d, i) => `
                    <tr class="${d.needs_verify ? 'bg-[#FEF3E8]/50' : ''}">
                      <td class="p-2"><input type="checkbox" ${d.keep ? 'checked' : ''} onchange="AIP.drafts[${i}].keep=this.checked" class="w-4 h-4 accent-[#0A6ED1]"/></td>
                      <td class="p-2"><input type="date" value="${d.plan_date}" onchange="aipEditDraft(${i},'plan_date',this.value)" class="sap-input px-1.5 py-1 text-[11px] w-32"/></td>
                      <td class="p-2"><select onchange="aipEditDraft(${i},'shift_code',this.value)" class="sap-input px-1.5 py-1 text-[11px] w-16"><option value="">-</option>${['S1','S2','S3'].map(s=>`<option value="${s}" ${d.shift_code===s?'selected':''}>${s}</option>`).join('')}</select></td>
                      <td class="p-2 min-w-[150px]">
                        <select onchange="aipEditDraft(${i},'machine_code',this.value)" class="sap-input px-1.5 py-1 text-[11px]">
                          <option value="">-- ${escapeHtml(d.machine_raw || 'Pilih Mesin')} --</option>
                          ${machs.map(m => `<option value="${escapeAttr(m.code)}" ${d.machine_code===m.code?'selected':''}>${escapeHtml(m.name)} (${escapeHtml(m.code)})</option>`).join('')}
                        </select>
                      </td>
                      <td class="p-2 min-w-[170px]">
                        <select onchange="aipEditDraft(${i},'activity_id',this.value)" class="sap-input px-1.5 py-1 text-[11px]">
                          <option value="">-- ${escapeHtml(d.activity_name || 'Pilih Kegiatan')} --</option>
                          ${acts.map(a => `<option value="${escapeAttr(a.id)}" ${d.activity_id===a.id?'selected':''}>${escapeHtml(a.name)}</option>`).join('')}
                        </select>
                      </td>
                      <td class="p-2 min-w-[170px]">${aipPicCell(d, i)}<div class="text-[10px] mt-1">Keikutsertaan mesin</div><select aria-label="Keikutsertaan" onchange="aipEditDraft(${i},'participation',this.value)"><option value="">Perlu cek</option><option value="true" ${d.participation===true?'selected':''}>Ikut</option><option value="false" ${d.participation===false?'selected':''}>Tidak ikut</option></select><input value="${escapeAttr(d.notes || '')}" placeholder="Catatan..." onchange="AIP.drafts[${i}].notes=this.value" class="sap-input px-1.5 py-1 text-[11px]"/></td>
                      <td class="p-2 text-[10px]">${d.needs_verify ? `<span class="text-[#E9730C] font-bold">⚠ Perlu Verifikasi</span><div class="text-[#6A6D70]">${escapeHtml(d.verify_reason)}</div>` : `<span class="text-[#107E3E] font-bold">✓ Siap</span>`}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}

        <div class="space-y-2.5 pt-2 border-t">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div class="font-bold text-xs text-[#354A5F] uppercase">Daftar Jadwal Tersimpan (${filteredSch.length})</div>
            <div class="flex flex-wrap gap-1.5">
              ${['ALL', 'Menunggu Validasi', 'Tervalidasi', 'Cancelled'].map(st => `
                <button onclick="AIP.schedFilter='${st}';renderCurrentView()" class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${AIP.schedFilter === st ? 'bg-[#354A5F] text-white' : 'bg-white'}">${st === 'ALL' ? 'Semua' : st}</button>
              `).join('')}
              ${aipCanAdmin() ? `<button onclick="navigateTo('aip_generate')" class="px-3 py-1 rounded-full bg-[#0A6ED1] text-white text-[11px] font-bold">→ Generate Tiket</button>` : ''}
            </div>
          </div>
          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-xs text-left">
              <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                <tr><th class="p-2.5">Tgl / Shift</th><th class="p-2.5">Mesin</th><th class="p-2.5">Kegiatan</th><th class="p-2.5">Sumber</th><th class="p-2.5">Status</th><th class="p-2.5 text-right">Aksi</th></tr>
              </thead>
              <tbody class="divide-y">
                ${filteredSch.length ? filteredSch.map(s => `
                  <tr class="hover:bg-[#F5F7FA]">
                    <td class="p-2.5 whitespace-nowrap"><div class="font-bold tabular-nums">${escapeHtml(s.plan_date)}</div><div class="text-[10px] text-[#6A6D70]">${escapeHtml(s.shift_code)} • Grup ${escapeHtml(s.grup)}</div></td>
                    <td class="p-2.5"><div class="font-semibold">${escapeHtml(s.machine_name)}</div><div class="text-[10px] text-[#6A6D70]">${escapeHtml(s.machine_code)}</div></td>
                    <td class="p-2.5"><div>${escapeHtml(aipActName(s.activity_id))}</div>${s.notes ? `<div class="text-[10px] text-[#6A6D70]">${escapeHtml(s.notes)}</div>` : ''}</td>
                    <td class="p-2.5 text-[10px] font-semibold">${escapeHtml(s.source)}</td>
                    <td class="p-2.5">${aipStatusBadge(s.status)}</td>
                    <td class="p-2.5 text-right whitespace-nowrap space-x-1">
                      ${s.status === 'Menunggu Validasi' ? `<button onclick="aipValidateSchedule('${s.id}')" class="px-2 py-1 rounded bg-[#107E3E] text-white text-[10px] font-bold">Validasi</button>` : ''}
                      <button onclick="aipOpenScheduleModalById('${s.id}')" class="px-2 py-1 rounded border border-[#0A6ED1] text-brand text-[10px] font-bold">Edit</button>
                      ${s.status !== 'Cancelled' ? `<button onclick="aipCancelSchedule('${s.id}')" class="px-2 py-1 rounded border border-[#BB0000] text-[#BB0000] text-[10px] font-bold">Hapus</button>` : ''}
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="6" class="p-6 text-center text-[#6A6D70]">Belum ada jadwal tersimpan. Gunakan Input Manual, Upload Foto/PDF AI, Excel, atau Tarik GSheet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // Pencocokan hanya dengan identitas/alias eksplisit; angka tidak dicocokkan secara parsial.
  const aipNorm = v => String(v ?? '').toUpperCase().trim().replace(/[^A-Z0-9]/g, '');
  const aipAliases = v => Array.isArray(v) ? v : String(v || '').split(/[,;\n]/);
  const aipMachNo = v => { const t = String(v ?? '').toUpperCase().replace(/M\s*\/\s*C|MACHINE|MESIN|\bMC/g, ' ').split(/[^A-Z0-9]+/).find(x => /^\d+$/.test(x)); return t ? Number(t) : null; };
  window.aipMatchMaster = (raw, list, fields) => {
    const key = aipNorm(raw); if (!key) return null;
    const isMach = fields.includes('code') && !fields.includes('id');
    const names = item => {
      const native = isMach ? (state.amConfig?.machines || []).find(m => [m.code, ...aipAliases(m.alias)].some(x => x && (aipNorm(x) === aipNorm(item.code) || aipNorm(x) === aipNorm(item.name)))) : null;
      return [...fields.flatMap(f => f === 'aliases' ? aipAliases(item[f]) : [item[f]]), ...aipAliases(item.alias), native?.code, ...aipAliases(native?.alias)].filter(Boolean);
    };
    let hits = list.filter(i => names(i).some(v => aipNorm(v) === key));
    // "21", "MC 21", "Machine 21": cocokkan nomor, hanya jika hasilnya tunggal
    if (!hits.length && isMach && /^\s*(M\s*\/\s*C|MC|MACHINE|MESIN)?[\s.#-]*\d+\s*$/i.test(String(raw)))
      hits = list.filter(i => names(i).some(v => aipMachNo(v) === aipMachNo(raw)));
    // Urutan kata & nol di depan diabaikan: "APL4S 21 8L (LIM08020)" = "APL4S 8L 21", "HUITUO 01" = "HUITUO 1"
    const sig = v => String(v).toUpperCase().replace(/\(.*?\)/g, ' ').split(/[^A-Z0-9]+/).filter(Boolean).map(x => x.replace(/^0+(?=\d)/, '')).sort().join(' ');
    if (!hits.length && isMach) hits = list.filter(i => names(i).some(v => sig(v) === sig(raw)));
    return hits.length === 1 ? hits[0] : null;
  };
  const ACT_ALIAS = { ORING: ['Ganti O-Ring','Replace O-Ring'], TEFLON: ['Ganti Teflon','Replace Teflon'], CHECKLIST: ['Cek Mesin','AM Checklist'], BASIC: ['Basic Condition'] };
  const aipParticipation = v => {
    if (v === true || v === false) return v;
    const t = String(v ?? '').trim().toUpperCase();
    return /^(TRUE|YES|YA|Y|OK|1|V|X|✓|✔|☑|IKUT)$/.test(t) ? true : /^(FALSE|NO|TIDAK|N|0|-|☐|✗|TIDAK IKUT)$/.test(t) ? false : null;
  };
  const aipDate = v => {
    if (typeof v === 'number') return new Date(Math.round((Math.floor(v) - 25569) * 864e5)).toISOString().slice(0, 10);
    const t = String(v ?? '').trim().toUpperCase();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const M = ['JAN','FEB','MAR','APR','ME','JUN','JUL','AG','SEP','O','NOV','DE'];
    const m = t.match(/^(\d{1,2})[\s\/.-]+(\d{1,2}|[A-Z]+)[\s\/.-]+(\d{4})$/);
    if (!m) return t;
    const mo = /\d/.test(m[2]) ? Number(m[2]) : M.findIndex(x => m[2].startsWith(x)) + 1;
    return `${m[3]}-${String(mo).padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  };
  const aipShift = v => String(v ?? '').toUpperCase().replace(/SHIFT|\s/g, '').replace(/^([123])$/, 'S$1');
  const HDR = { PLAN_DATE: ['PLANDATE','TANGGAL','TGL','DATE'], SHIFT: ['SHIFT','SHIFTCODE'], MACHINE: ['MACHINECODE','MACHINE','MESIN','NOMESIN','NAMAMESIN','MC'], ACT: ['ACTIVITYID','ACTIVITY','KEGIATAN','JENISKEGIATAN','PEKERJAAN'], IKUT: ['IKUT','KEIKUTSERTAAN','CEKLIS','CENTANG'], PIC: ['PIC','PELAKSANA'], NOTES: ['NOTES','KETERANGAN','CATATAN'] };
  // Satu pembaca tabel untuk Excel, CSV dan Google Sheets
  const aipTableDrafts = rows => {
    const col = (r, k) => r.findIndex(c => HDR[k].includes(aipNorm(c)));
    const h = rows.slice(0, 20).findIndex(r => col(r, 'MACHINE') >= 0 && col(r, 'ACT') >= 0);
    if (h < 0) return null;
    const idx = {}; Object.keys(HDR).forEach(k => idx[k] = col(rows[h], k));
    return rows.slice(h + 1).map(r => {
      const g = k => r[idx[k]] ?? '';
      const mc = String(g('MACHINE')).trim(), act = String(g('ACT')).trim();
      return (mc || act) ? { keep: true, plan_date: aipDate(g('PLAN_DATE')), shift_code: aipShift(g('SHIFT')), machine_raw: mc, activity_raw: act, participation: g('IKUT'), suggested_pic: String(g('PIC')), notes: String(g('NOTES')) } : null;
    }).filter(Boolean);
  };
  const aipFinishDrafts = list => list.map(aipPrepareDraft).map(d => { const r = aipDraftReasons(d); return { ...d, needs_verify: r.length > 0, verify_reason: r.join('; ') }; });
  window.aipPrepareDraft = (d) => {
    const m = aipMatchMaster(d.machine_raw || d.machine_code, aipMachinesAll(), ['code','name','aliases']);
    const a = aipMatchMaster(d.activity_id || d.activity_raw || d.activity_name, aipPlanActs().map(x=>({...x, aliases:[...aipAliases(x.aliases), ...(ACT_ALIAS[x.code]||[])]})), ['id','code','name','aliases']);
    const flag = d.participation ?? d.ikut_kegiatan ?? d.included;
    const participation = aipParticipation(flag);
    return {...d, machine_code:m?.code || '', machine_name:m?.name || d.machine_raw || '', activity_id:a?.id || '', activity_name:a?.name || d.activity_raw || d.activity_name || '', participation};
  };
  // Aturan kalender per kegiatan (Master Kegiatan)
  const aipDay = d => Date.parse(d + 'T00:00:00Z') / 864e5;
  const aipISO = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const aipWd = n => new Date(n * 864e5).getUTCDay();
  const aipNth = n => Math.ceil(new Date(n * 864e5).getUTCDate() / 7);
  window.aipDue = (a, date) => {
    const n = aipDay(date), wd = a.weekday ?? '', wk = Number(a.weekOfMonth) || 0;
    const start = a.startDate ? aipDay(a.startDate) : null;
    const periodic = ['WEEKLY','BIWEEKLY','MONTHLY'].includes(a.frequency);
    if (!periodic) return (start === null || n >= start) && (wd === '' || aipWd(n) === Number(wd));
    if (start === null) return wd === '' || aipWd(n) === Number(wd) ? null : false; // null = tanggal mulai belum diatur
    let first = start;
    for (let i = 0; i < 70 && !((wd === '' || aipWd(first) === Number(wd)) && (!wk || aipNth(first) === wk)); i++) first++;
    if (n < first) return false;
    if (a.frequency === 'MONTHLY') return aipWd(n) === aipWd(first) && aipNth(n) === aipNth(first);
    return (n - first) % (a.frequency === 'BIWEEKLY' ? 14 : 7 * (a.intervalValue || 1)) === 0;
  };
  const aipParamReason = (a, d) => {
    if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(d.plan_date || '')) return '';
    const due = aipDue(a, d.plan_date), list = a.machines || [];
    if (due === false) return 'Parameter: di luar hari/tanggal pelaksanaan';
    if (list.length && !list.includes(d.machine_code)) return 'Parameter: mesin tidak mengikuti kegiatan';
    if (due && a.rotateMachines && list.length && ['WEEKLY','BIWEEKLY'].includes(a.frequency)) {
      let k = -1; for (let n = aipDay(a.startDate); n <= aipDay(d.plan_date); n++) if (aipDue(a, aipISO(n))) k++;
      const order = aipMachinesAll().filter(m => list.includes(m.code)).sort((x, y) => (x.teflonOrder || 0) - (y.teflonOrder || 0));
      const per = a.machinesPerPeriod || 1;
      if (![...Array(per)].some((_, i) => order[(k * per + i) % order.length]?.code === d.machine_code)) return 'Parameter: bukan giliran rotasi mesin ini';
    }
    return '';
  };
  window.aipBuildFromParams = () => {
    const out = [], today = aipDay(aipToday());
    aipPlanActs().filter(a => a.startDate && (a.machines || []).length).forEach(a => {
      for (let n = today; n < today + 15; n++) (a.machines).forEach(code => (a.shift ? [a.shift] : a.frequency === 'SHIFTLY' ? ['S1','S2','S3'] : ['S1']).forEach(shift_code => {
        const d = { keep: true, plan_date: aipISO(n), shift_code, machine_code: code, machine_name: aipMachinesAll().find(m => m.code === code)?.name || code, activity_id: a.id, participation: true };
        if (!aipDraftReasons(d).length) out.push(d);
      }));
    });
    if (!out.length) return showToast('Tidak ada jadwal jatuh tempo. Isi Tanggal Mulai dan Mesin di Master Kegiatan.', 'info');
    AIP.drafts = out; AIP.draftSource = 'Parameter'; renderCurrentView();
  };
  window.aipPlanActs = () => AIP.activities.filter(a => a.active && a.code !== 'ROLLING_MO');
  window.aipMoList = grup => {
    const G = String(grup || '').toUpperCase(), role = u => getNormalizedRole(u) === 'MO';
    const off = n => state.rosterOverrides?.[n]?.status === 'CUTI';
    const cfg = (AIP.rollingCfg || []).filter(m => m.active && String(m.grup || '').toUpperCase() === G && (state.users || []).some(u => u.idUser === m.moName && String(u.grup || '').toUpperCase() === G)).map(m => ({ name: m.moName, order: Number(m.order) || 0, cap: Number(m.capacity) }));
    const list = cfg.length ? cfg : (state.users || []).filter(u => role(u) && String(u.grup || '').toUpperCase() === G).map((u, i) => ({ name: u.idUser, order: i }));
    return list.filter(m => !off(m.name));
  };
  // Giliran: MO yang paling lama tidak mengerjakan kegiatan ini, dalam batas kapasitas harian
  window.aipSuggestMo = (d, planned = []) => {
    const act = aipAct(d.activity_id);
    if (!act || act.targetRole !== 'MO' || !d.plan_date) return { name: '', last: null };
    const past = [...(state.amTickets || []).filter(t => t.status !== 'CANCELLED').map(t => ({ mo: t.executorName || t.suggestedMo, date: t.planDate, shift: t.shiftCode, act: t.planningActivityId, type: t.typeLabel, machine: t.machineName })),
      ...planned.map(p => ({ mo: p.suggested_pic, date: p.plan_date, shift: p.shift_code, act: p.activity_id, machine: p.machine_name }))].filter(x => x.mo);
    const same = past.filter(x => x.act === act.id || x.type === act.name);
    const key = x => `${x.date} ${x.shift}`;
    const lastOf = n => same.filter(x => x.mo === n).map(key).sort().pop() || '';
    const load = n => past.filter(x => x.mo === n && x.date === d.plan_date).length;
    const list = aipMoList(aipShiftToGrup(d.shift_code, d.plan_date));
    const free = list.filter(m => load(m.name) < (m.cap || AIP.rules.moDailyCapacity || 3));
    const pick = (free.length ? free : list).sort((a, b) => lastOf(a.name).localeCompare(lastOf(b.name)) || load(a.name) - load(b.name) || a.order - b.order)[0];
    const last = same.filter(x => String(x.machine).toUpperCase() === String(d.machine_name).toUpperCase() && x.date <= d.plan_date).sort((a, b) => key(b).localeCompare(key(a)))[0];
    return { name: pick?.name || '', last: last || null };
  };
  const aipPicCell = (d, i) => {
    if (aipAct(d.activity_id)?.targetRole !== 'MO') return '<div class="text-[10px]">Pelaksana: Operator (ditentukan Staff)</div>';
    const planned = AIP.drafts.slice(0, i).filter(x => x.keep);
    const s = aipSuggestMo(d, planned);
    if (!d.picManual) d.suggested_pic = s.name;
    const names = aipMoList(aipShiftToGrup(d.shift_code, d.plan_date)).map(m => m.name);
    return `<div class="text-[10px] font-bold">${d.picManual ? 'MO dipilih' : 'Saran MO (rolling)'}</div><select aria-label="MO" class="sap-input px-1.5 py-1 text-[11px]" onchange="AIP.drafts[${i}].suggested_pic=this.value;AIP.drafts[${i}].picManual=true;renderCurrentView()"><option value="">Belum ditentukan</option>${names.map(n => `<option value="${escapeAttr(n)}" ${d.suggested_pic === n ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}</select><div class="text-[10px]">Terakhir di mesin ini: ${s.last ? escapeHtml(`${s.last.mo} (${s.last.date})`) : 'belum ada data'}</div>`;
  };
  window.aipDraftReasons = d => {
    const m = aipMachinesAll().find(x=>x.code===d.machine_code);
    const a = AIP.activities.find(x=>x.id===d.activity_id && x.active);
    const r=[];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.plan_date || '')) r.push('Tanggal tidak valid');
    if (!['S1','S2','S3'].includes(d.shift_code)) r.push('Shift tidak valid');
    if (!m) r.push('Mesin tidak cocok dengan master'); else if (!m.activeAm) r.push('Mesin nonaktif');
    if (!a) r.push('Kegiatan tidak cocok dengan master');
    const param = aipParamReason(a, d); if (param) r.push(param);
    const listed = (a?.machines || []).includes(d.machine_code);
    if (d.participation !== true && ((a?.onlyScheduled !== false && !listed) || d.participation === false)) r.push(d.participation === false ? 'Tidak ikut kegiatan' : 'Keikutsertaan perlu verifikasi');
    return r;
  };
  window.aipEditDraft = (idx, field, val) => {
    const d = AIP.drafts[idx]; if (!d) return;
    d[field] = val;
    if (field === 'machine_code') {
      const m = aipMachinesAll().find(x => x.code === val);
      d.machine_name = m ? m.name : '';
    }
    if (field === 'machine_code' || field === 'activity_id') d[field] = val;
    if (field === 'participation') d.participation = val === 'true' ? true : val === 'false' ? false : null;
    const reasons = aipDraftReasons(d);
    d.needs_verify = reasons.length > 0;
    d.verify_reason = reasons.join('; ');
    renderCurrentView();
  };

  window.aipHandleAiUpload = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (typeof sbClient === 'undefined' || !sbClient) return showToast('Supabase belum terhubung.', 'error');
    if (f.size > 6 * 1024 * 1024) return showToast('Ukuran file maks 6 MB.', 'error');
    showToast('AI sedang membaca dokumen jadwal...', 'info');
    try {
      const b64 = await new Promise((res, rej) => {
        if (f.type.startsWith('image/')) { compressImage(f, 1280).then(res).catch(rej); return; }
        const r = new FileReader(); r.onload = ev => res(ev.target.result); r.onerror = rej; r.readAsDataURL(f);
      });
      const { data, error } = await sbClient.functions.invoke('ai-parse-schedule', {
        body: {
          mimeType: f.type,
          base64Data: b64,
          knownMachines: aipMachinesAll().map(m => ({ code: m.code, name: m.name })),
          knownActivities: aipPlanActs().map(a => ({ id: a.id, name: a.name }))
        }
      });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || 'AI OCR gagal');
      AIP.drafts = (data.items || []).map(it => {
        const mm = aipMachinesAll().find(m => m.code === it.machine_code);
        return { ...it, keep: true, machine_name: mm?.name || it.machine_raw || '' };
      });
      AIP.drafts = AIP.drafts.map(aipPrepareDraft).map(d => { const r=aipDraftReasons(d); return {...d, keep:!r.some(x=>x.startsWith('Parameter:')), needs_verify:r.length>0, verify_reason:r.join('; ')}; });
      AIP.draftSource = `AI Vision (${f.name})`;
      if (!AIP.drafts.length) showToast('Tidak ada baris kegiatan ditemukan di dokumen.', 'info');
      else showToast(`AI menemukan ${AIP.drafts.length} baris jadwal. Silakan periksa & validasi!`);
      renderCurrentView();
    } catch (err) {
      await aipLogEngine({ outcome: 'ERROR', reason: 'AI OCR gagal: ' + (err.message || err) });
      showToast('Gagal baca AI: ' + (err.message || err), 'error');
    } finally { e.target.value = ''; }
  };

  window.aipPullScheduleFromGSheet = async () => {
    if (!aipCanStaff()) return;
    const url = AIP.gsheetUrls?.jadwal;
    if (!url) { navigateTo('aip_gsheet'); return showToast('Isi URL CSV jadwal terlebih dahulu.', 'error'); }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rows = (await res.text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(aipParseCsvLine);
      const list = aipTableDrafts(rows);
      if (!list) throw new Error('Header kolom mesin dan kegiatan tidak ditemukan');
      AIP.drafts = aipFinishDrafts(list);
      AIP.draftSource='Google Sheets'; renderCurrentView();
    } catch(err){showToast('Gagal tarik Google Sheets: '+err.message,'error');}
  };

  window.aipHandleExcelUpload = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    showToast('Membaca file Excel...', 'info');
    try {
      const XLSX = await aipLoadSheetJS();
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const machs = aipMachinesAll();
      const idMonths = { JANUARI:1,FEBRUARI:2,MARET:3,APRIL:4,MEI:5,JUNI:6,JULI:7,AGUSTUS:8,SEPTEMBER:9,OKTOBER:10,NOVEMBER:11,DESEMBER:12 };
      const getDate = txt => {
        const m = String(txt || '').toUpperCase().match(/(\d{1,2})\s+(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(\d{4})/);
        return m ? `${m[3]}-${String(idMonths[m[2]]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}` : '';
      };

      const drafts = [], unknown = new Set(), excluded = new Set();
      let foundPlanSheet = '';
      for (const sn of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
        const top = rows.slice(0, 15).map(r => r.join(' ')).join(' ').toUpperCase();
        const table = aipTableDrafts(rows);
        if (table) { foundPlanSheet = sn; drafts.push(...table); continue; }
        // Dukung format Planning Pabrik MIM/LIQ2/GEN/FRM033 (hanya tarik sel bertuliskan AM atau KETERANGAN AM!)
        if (top.includes('SHIFT 1') && (top.includes('REGU') || top.includes('MESIN'))) {
          foundPlanSheet = sn;
          let planDate = '';
          for (let i = 0; i < Math.min(10, rows.length); i++) { const d = getDate(rows[i].join(' ')); if (d) { planDate = d; break; } }
          let sRow = -1, sCols = {};
          for (let i = 0; i < Math.min(15, rows.length); i++) {
            rows[i].forEach((c, ci) => {
              const u = String(c).toUpperCase().trim();
              if (u === 'SHIFT 1') { sRow = i; sCols.S1 = ci; }
              if (u === 'SHIFT 2') sCols.S2 = ci;
              if (u === 'SHIFT 3') sCols.S3 = ci;
            });
            if (sRow >= 0) break;
          }
          const skeys = Object.keys(sCols);
          const pick = aipAct(document.getElementById('aipPlanAct')?.value);
          for (let r = sRow + 2; r < rows.length; r++) {
            const row = rows[r];
            const raw = row.slice(0, 3).map(x => String(x).trim()).find(x => /[A-Z]{2}/i.test(x));
            const mm = raw && aipMatchMaster(raw, machs, ['code','name','aliases']);
            if (!mm) { if (raw && /\(L[A-Z]+\d+\)/i.test(raw)) unknown.add(raw); continue; }
            skeys.forEach((sk, n) => {
              const block = row.slice(sCols[sk], n + 1 < skeys.length ? sCols[skeys[n + 1]] : sCols[sk] + 6).map(x => String(x ?? '').trim());
              const marked = block.some(x => /^AM\b|\bADA AM\b/i.test(x));
              if (!marked && !(pick && block[1])) return;
              if (!mm.activeAm || (pick?.code === 'ORING' && !mm.oringQty) || (pick?.code === 'TEFLON' && !mm.teflonQty)) { excluded.add(mm.name); return; }
              drafts.push({ keep: true, plan_date: planDate, shift_code: sk, machine_raw: raw, machine_code: mm.code, activity_id: pick?.id || '', participation: pick && !pick.onlyScheduled ? true : marked && pick ? true : null, notes: block.filter(Boolean).join(' ') });
            });
          }
          continue;
        }
      }
      if (!foundPlanSheet || !drafts.length) {
        return showToast('Tidak ada baris jadwal. Untuk planning produksi, pilih dulu kegiatan di bawah tombol upload dan pastikan mesinnya aktif di Master.', 'info');
      }
      if (excluded.size || unknown.size) alert(`Tidak ditarik (nonaktif / nozzle 0): ${[...excluded].join(', ') || '-'}\nTidak cocok Master Mesin: ${[...unknown].join(', ') || '-'}`);
      AIP.drafts = drafts;
      AIP.drafts = AIP.drafts.map(aipPrepareDraft).map(d => { const r=aipDraftReasons(d); return {...d,keep:!r.some(x=>x.startsWith('Parameter:')),needs_verify:r.length>0,verify_reason:r.join('; ')}; });
      AIP.draftSource = `Excel: ${f.name} (semua sheet dikenali)`;
      renderCurrentView();
      showToast(`Ditemukan ${drafts.length} baris dari Excel. Silakan periksa & validasi!`);
    } catch (err) {
      showToast('Gagal baca Excel: ' + err.message, 'error');
    } finally { e.target.value = ''; }
  };

  window.aipSaveDrafts = async () => {
    const picked = AIP.drafts.filter(d => d.keep), valid = picked.filter(d => !aipDraftReasons(d).length);
    if (!valid.length) return showToast(picked.length ? aipDraftReasons(picked[0]).join('; ') : 'Centang minimal 1 baris!', 'error');
    const live = AIP.schedules.filter(s => s.status !== 'Cancelled');
    const same = (s, d) => s.plan_date === d.plan_date && s.machine_code === d.machine_code && s.activity_id === d.activity_id;
    const used = new Set(), plan = valid.map(d => { const old = live.find(s => same(s, d) && s.shift_code === d.shift_code); if (old) used.add(old.id); return { d, old }; });
    // shift berubah pada tanggal yang sama = tiket yang sama
    plan.filter(p => !p.old).forEach(p => { p.old = live.find(s => !used.has(s.id) && same(s, p.d)); if (p.old) used.add(p.old.id); });
    const changed = p => p.old && p.old.shift_code !== p.d.shift_code;
    const acts = new Set(valid.map(d => d.activity_id)), dates = new Set(valid.map(d => d.plan_date));
    const missing = live.filter(s => !used.has(s.id) && acts.has(s.activity_id) && dates.has(s.plan_date));
    const line = s => `${s.plan_date} ${s.shift_code} ${s.machine_name} ${aipActName(s.activity_id)}`;
    const part = (t, a) => `\n${t}: ${a.length}${a.length ? '\n- ' + a.slice(0, 8).join('\n- ') : ''}`;
    if (!confirm('PREVIEW PERUBAHAN' + part('BARU', plan.filter(p => !p.old).map(p => line(p.d))) + part('UBAH SHIFT', plan.filter(changed).map(p => `${line(p.old)} → ${p.d.shift_code}`)) + part('TETAP', plan.filter(p => p.old && !changed(p)).map(p => line(p.old))) + part('TIDAK ADA DI FILE (tidak diubah)', missing.map(line)) + '\n\nApprove?')) return;
    let done = 0; const errors = [], handled = new Set();
    for (const { d, old } of plan) {
      if (old && old.shift_code === d.shift_code && old.status === 'Tervalidasi') { handled.add(d); continue; }
      try {
        const m = aipMachinesAll().find(x => x.code === d.machine_code), code = aipAct(d.activity_id)?.code;
        const rec = { ...(old || { id: aipUid('SCH'), source: AIP.draftSource.includes('AI') ? 'IMAGE_AI' : 'EXCEL', suggested_pic: d.suggested_pic || '' }),
          plan_date: d.plan_date, shift_code: d.shift_code, grup: aipShiftToGrup(d.shift_code, d.plan_date), machine_code: d.machine_code, machine_name: d.machine_name, activity_id: d.activity_id,
          status: aipCanAdmin() ? 'Tervalidasi' : 'Menunggu Validasi', needs_verify: !aipCanAdmin(), notes: d.notes || old?.notes || '',
          data: { participation: d.participation ?? true, nozzle_qty: !AIP.machineMeta.length ? null : code === 'ORING' ? m?.oringQty : code === 'TEFLON' ? m?.teflonQty : null } };
        const hasTicket = old && (state.amTickets || []).some(t => t.scheduleId === old.id);
        if (hasTicket && !aipCanAdmin()) throw new Error('Perubahan tiket khusus Admin');
        await aipUpsertSchedule({ ...rec, ticketApproved: hasTicket });
        if (hasTicket && old.shift_code !== rec.shift_code) await amRescheduleFromPlanning(rec);
        await aipAudit(old ? 'UPDATE' : 'CREATE', 'SCHEDULE', rec.id, line(rec), { before: old || null, after: rec });
        done++; handled.add(d);
      } catch (err) { errors.push(`${d.machine_name}: ${err.message}`); }
    }
    if (aipCanAdmin() && typeof aipRunGenerator === 'function') await aipRunGenerator({ automatic: true });
    AIP.drafts = AIP.drafts.filter(d => d.keep && !handled.has(d));
    renderCurrentView();
    if (errors.length) alert(errors.slice(0, 10).join('\n'));
    showToast(`${done} jadwal diterapkan, ${errors.length} gagal.`);
  };

  window.aipOpenScheduleModalById = (id) => {
    const idx = AIP.schedules.findIndex(x => x.id === id);
    if (idx >= 0) aipOpenScheduleModal(idx);
  };
  window.aipOpenScheduleModal = (idx = -1) => {
    const s = idx >= 0 ? AIP.schedules[idx] : { id: '', plan_date: aipToday(), shift_code: 'S1', machine_code: '', activity_id: AIP.activities[0]?.id || '', suggested_pic: '', notes: '', status: 'Menunggu Validasi' };
    const machs = aipMachinesAll();
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Edit Jadwal AM' : 'Tambah Jadwal AM Manual'}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="aipSubmitScheduleModal(event, ${idx})" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Tanggal *</label><input id="asDate" type="date" required value="${s.plan_date}" class="sap-input px-2.5 py-2"/></div>
          <div><label class="font-semibold block mb-1">Shift *</label><select id="asShift" class="sap-input px-2.5 py-2">${['S1','S2','S3'].map(sh=>`<option value="${sh}" ${s.shift_code===sh?'selected':''}>${sh} (Grup ${aipShiftToGrup(sh)})</option>`).join('')}</select></div>
        </div>
        <div><label class="font-semibold block mb-1">Mesin (hanya mesin terpilih yang dibuatkan tiket) *</label><select id="asMach" required class="sap-input px-2.5 py-2"><option value="">-- Pilih Mesin --</option>${machs.map(m=>`<option value="${escapeAttr(m.code)}" ${s.machine_code===m.code?'selected':''}>${escapeHtml(m.name)} (${escapeHtml(m.code)})</option>`).join('')}</select></div>
        <div><label class="font-semibold block mb-1">Kegiatan AM *</label><select id="asAct" required class="sap-input px-2.5 py-2">${aipPlanActs().map(a=>`<option value="${escapeAttr(a.id)}" ${s.activity_id===a.id?'selected':''}>${escapeHtml(a.name)}</option>`).join('')}</select></div>
        <div><label class="font-semibold block mb-1">Keterangan / Instruksi</label><textarea id="asNote" rows="2" class="sap-input p-2">${escapeHtml(s.notes || '')}</textarea></div>
        <div><label class="font-semibold block mb-1">Status</label><select id="asStat" class="sap-input px-2.5 py-2"><option ${s.status==='Menunggu Validasi'?'selected':''}>Menunggu Validasi</option><option ${s.status==='Tervalidasi'?'selected':''}>Tervalidasi</option></select></div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Jadwal</button>
      </form>`;
    document.getElementById('actionModal').classList.remove('hidden');
  };
  window.aipSubmitScheduleModal = async (e, idx) => {
    e.preventDefault();
    const mc = document.getElementById('asMach').value;
    const mm = aipMachinesAll().find(x => x.code === mc);
    if (!mm) return showToast('Pilih mesin valid!', 'error');
    const rec = {
      id: idx >= 0 ? AIP.schedules[idx].id : aipUid('SCH'),
      plan_date: document.getElementById('asDate').value,
      shift_code: document.getElementById('asShift').value,
      grup: aipShiftToGrup(document.getElementById('asShift').value, document.getElementById('asDate').value),
      machine_code: mm.code, machine_name: mm.name,
      activity_id: document.getElementById('asAct').value,
      source: idx >= 0 ? (AIP.schedules[idx].source || 'MANUAL') : 'MANUAL',
      data: idx >= 0 ? (AIP.schedules[idx].data || {}) : {participation:true},
      status: document.getElementById('asStat').value,
      needs_verify: document.getElementById('asStat').value !== 'Tervalidasi',
      notes: document.getElementById('asNote').value.trim()
    };
    try {
      await aipUpsertSchedule(rec);
      await aipAudit(idx >= 0 ? 'UPDATE' : 'CREATE', 'SCHEDULE', rec.id, `${rec.machine_name} - ${aipActName(rec.activity_id)}`);
      closeActionModal(); renderCurrentView(); showToast('Jadwal disimpan!');
    } catch (err) { showToast(err.message, 'error'); }
  };
  window.aipValidateSchedule = async (id) => {
    const found = AIP.schedules.find(x => x.id === id); if (!found) return;
    const s = { ...found, status:'Tervalidasi', needs_verify:false, verify_note:'' };
    try {
      await aipUpsertSchedule(s);
      await aipAudit('VALIDATE', 'SCHEDULE', s.id, `Validasi jadwal ${s.machine_name}`);
      renderCurrentView(); showToast('Jadwal tervalidasi & siap generate!');
    } catch (err) { showToast(err.message, 'error'); }
  };
  window.aipCancelSchedule = async (id) => {
    if (!confirm('Batalkan jadwal ini? (Riwayat tetap tersimpan di Audit Log)')) return;
    const found = AIP.schedules.find(x => x.id === id); if (!found) return;
    const s = { ...found, status:'Cancelled' };
    try {
      await aipUpsertSchedule(s);
      await aipAudit('CANCEL', 'SCHEDULE', s.id, `Batalkan jadwal ${s.machine_name}`);
      renderCurrentView(); showToast('Jadwal dibatalkan.', 'info');
    } catch (err) { showToast(err.message, 'error'); }
  };

  // =========================================================================
  // SUBMENU 2: MASTER KEGIATAN AM & TEMPLATE TIKET (EDITABLE ADMIN)
  // =========================================================================
  function viewAipActivities() {
    if (!aipCanAdmin()) return `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin.</div>`;
    return `
      <div class="sap-card rounded-xl p-4 space-y-4">
        <div class="flex justify-between items-center border-b pb-2.5">
          <div><h2 class="font-bold text-sm text-[#354A5F]">Master Kegiatan Autonomous Maintenance</h2><p class="text-[11px] text-[#6A6D70]">Atur frekuensi, role pelaksana, kewajiban foto, dan template teks tiket tanpa ubah kode.</p></div>
          <button onclick="aipOpenActModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tambah Kegiatan</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${AIP.activities.map((a, idx) => {
            const tpl = AIP.templates[a.id] || {};
            return `<div class="border rounded-xl p-3.5 bg-white space-y-2 text-xs">
              <div class="flex justify-between items-start gap-2">
                <div><div class="font-bold text-sm">${escapeHtml(a.name)}</div><div class="text-[10px] text-[#6A6D70]">${a.id} • Role: <strong>${a.targetRole}</strong> • Frekuensi: <strong>${a.frequency}</strong></div></div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${a.active ? 'bg-[#EAF8F0] text-[#107E3E] border-[#BAE8CD]' : 'bg-slate-100 text-slate-500'}">${a.active ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <p class="text-[11px] text-[#556B82]">${escapeHtml(tpl.description || a.description)}</p>
              <div class="flex flex-wrap gap-1 text-[10px]">
                <span class="px-1.5 py-0.5 rounded bg-[#F3F5F7]">Prioritas ${a.priority || 1}</span>
                ${a.onlyScheduled ? `<span class="px-1.5 py-0.5 rounded bg-[#EBF4FD] text-brand">Hanya Terjadwal</span>` : `<span class="px-1.5 py-0.5 rounded bg-[#FEF3E8] text-[#E9730C]">Semua Mesin Aktif</span>`}
                ${a.requireBeforePhoto ? `<span class="px-1.5 py-0.5 rounded bg-[#F2EEFF] text-[#5D36FF]">Foto Before</span>` : ''}
                ${a.requireAfterPhoto ? `<span class="px-1.5 py-0.5 rounded bg-[#F2EEFF] text-[#5D36FF]">Foto After</span>` : ''}
              </div>
              <div class="flex gap-2 pt-2 border-t">
                <button onclick="aipOpenActModal(${idx})" class="flex-1 py-1.5 rounded border border-[#0A6ED1] text-brand font-bold">Edit Kegiatan</button>
                <button onclick="aipOpenTemplateModal('${escapeAttr(a.id)}')" class="flex-1 py-1.5 rounded bg-[#354A5F] text-white font-bold">Edit Template Tiket</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  window.aipOpenActModal = (idx) => {
    const a = idx >= 0 ? AIP.activities[idx] : { id: aipUid('ACT'), code: '', name: '', targetRole: 'OP', frequency: 'SHIFTLY', intervalValue: 1, priority: 2, active: true, onlyScheduled: true, requireBeforePhoto: false, requireAfterPhoto: false, requireNote: false, description: '' };
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between text-xs font-bold"><span>${idx >= 0 ? 'Edit Kegiatan AM' : 'Tambah Kegiatan AM'}</span><button onclick="closeActionModal()">✕</button></div>
      <form onsubmit="aipSaveAct(event, ${idx})" class="p-4 space-y-2.5 text-xs">
        <div class="grid grid-cols-2 gap-2"><div><label class="font-semibold block mb-1">ID *</label><input id="aaId" required value="${escapeAttr(a.id)}" ${idx>=0?'readonly':''} class="sap-input px-2.5 py-1.5 ${idx>=0?'bg-slate-100':''}"/></div><div><label class="font-semibold block mb-1">Kode *</label><input id="aaCode" required value="${escapeAttr(a.code)}" class="sap-input px-2.5 py-1.5"/></div></div>
        <div><label class="font-semibold block mb-1">Nama Kegiatan *</label><input id="aaName" required value="${escapeAttr(a.name)}" class="sap-input px-2.5 py-1.5"/></div>
        <div class="grid grid-cols-3 gap-2">
          <div><label class="font-semibold block mb-1">Pelaksana</label><select id="aaRole" class="sap-input px-2 py-1.5"><option ${a.targetRole==='OP'?'selected':''}>OP</option><option ${a.targetRole==='MO'?'selected':''}>MO</option></select></div>
          <div><label class="font-semibold block mb-1">Frekuensi</label><select id="aaFreq" class="sap-input px-2 py-1.5">${['SHIFTLY','DAILY','WEEKLY','BIWEEKLY','MONTHLY'].map(f=>`<option ${a.frequency===f?'selected':''}>${f}</option>`).join('')}</select></div>
          <div><label class="font-semibold block mb-1">Prioritas</label><input id="aaPrio" type="number" min="1" max="5" value="${a.priority||1}" class="sap-input px-2 py-1.5"/></div>
        </div>
        <div><label class="font-semibold block mb-1">Deskripsi</label><textarea id="aaDesc" rows="2" class="sap-input p-2">${escapeHtml(a.description||'')}</textarea></div>
        <div class="grid grid-cols-2 gap-2 pt-1 font-semibold">
          <label class="flex items-center gap-1.5"><input id="aaAct" type="checkbox" ${a.active?'checked':''}/> Aktif</label>
          <label class="flex items-center gap-1.5"><input id="aaSch" type="checkbox" ${a.onlyScheduled?'checked':''}/> Hanya Mesin Terjadwal</label>
          <label class="flex items-center gap-1.5"><input id="aaFb" type="checkbox" ${a.requireBeforePhoto?'checked':''}/> Wajib Foto Before</label>
          <label class="flex items-center gap-1.5"><input id="aaFa" type="checkbox" ${a.requireAfterPhoto?'checked':''}/> Wajib Foto After</label>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label>Hari<select id="aaDay" class="sap-input p-2"><option value="">Setiap hari</option>${['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'].map((h,i)=>`<option value="${i}" ${String(a.weekday??'')===String(i)?'selected':''}>${h}</option>`).join('')}</select></label>
          <label>Minggu ke- (mulai)<select id="aaWeek" class="sap-input p-2">${['',1,2,3,4,5].map(w=>`<option value="${w}" ${String(a.weekOfMonth||'')===String(w)?'selected':''}>${w||'-'}</option>`).join('')}</select></label>
          <label>Tanggal mulai<input id="aaStart" type="date" value="${a.startDate||''}" class="sap-input p-2"/></label>
          <label>Shift<select id="aaShift" class="sap-input p-2">${['','S1','S2','S3'].map(x=>`<option value="${x}" ${(a.shift||'')===x?'selected':''}>${x||'Sesuai planning'}</option>`).join('')}</select></label>
        </div>
        <div><b>Mesin yang mengikuti</b> (kosong = sesuai planning)<div class="max-h-32 overflow-y-auto grid grid-cols-2 border rounded-lg p-2">${aipMachinesAll().filter(m=>m.activeAm).map(m=>`<label><input type="checkbox" name="aaMach" value="${escapeHtml(m.code)}" ${(a.machines||[]).includes(m.code)?'checked':''}/> ${escapeHtml(m.name)}</label>`).join('')}</div></div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Kegiatan</button>
      </form>`;
    document.getElementById('actionModal').classList.remove('hidden');
  };
  window.aipSaveAct = async (e, idx) => {
    e.preventDefault();
    const rec = {
      ...(idx >= 0 ? AIP.activities[idx] : {}),
      id: document.getElementById('aaId').value.trim().toUpperCase(),
      code: document.getElementById('aaCode').value.trim().toUpperCase(),
      name: document.getElementById('aaName').value.trim(),
      targetRole: document.getElementById('aaRole').value,
      frequency: document.getElementById('aaFreq').value,
      priority: Number(document.getElementById('aaPrio').value) || 1,
      description: document.getElementById('aaDesc').value.trim(),
      active: document.getElementById('aaAct').checked,
      onlyScheduled: document.getElementById('aaSch').checked,
      requireBeforePhoto: document.getElementById('aaFb').checked,
      requireAfterPhoto: document.getElementById('aaFa').checked,
      weekday: document.getElementById('aaDay').value,
      weekOfMonth: document.getElementById('aaWeek').value,
      startDate: document.getElementById('aaStart').value,
      shift: document.getElementById('aaShift').value,
      machines: [...document.querySelectorAll('input[name=aaMach]:checked')].map(x => x.value)
    };
    if (idx >= 0) AIP.activities[idx] = rec; else AIP.activities.push(rec);
    await aipSaveConfig('am_activities', AIP.activities, `Simpan kegiatan ${rec.id}`);
    closeActionModal(); renderCurrentView(); showToast('Kegiatan disimpan!');
  };

  window.aipOpenTemplateModal = (actId) => {
    const t = AIP.templates[actId] || { title: aipActName(actId), description: '', standards: [], docs: [] };
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between text-xs font-bold"><span>Edit Template Tiket — ${escapeHtml(actId)}</span><button onclick="closeActionModal()">✕</button></div>
      <form onsubmit="aipSaveTemplate(event,'${escapeAttr(actId)}')" class="p-4 space-y-3 text-xs">
        <div><label class="font-semibold block mb-1">Judul Tiket</label><input id="tpTitle" required value="${escapeAttr(t.title||'')}" class="sap-input px-2.5 py-2"/></div>
        <div><label class="font-semibold block mb-1">Deskripsi Pekerjaan</label><textarea id="tpDesc" rows="3" class="sap-input p-2">${escapeHtml(t.description||'')}</textarea></div>
        <div><label class="font-semibold block mb-1">Standar Hasil (1 baris = 1 poin)</label><textarea id="tpStd" rows="3" class="sap-input p-2">${escapeHtml((t.standards||[]).join('\n'))}</textarea></div>
        <div><label class="font-semibold block mb-1">Dokumentasi Wajib (1 baris = 1 poin)</label><textarea id="tpDoc" rows="3" class="sap-input p-2">${escapeHtml((t.docs||[]).join('\n'))}</textarea></div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Template</button>
      </form>`;
    document.getElementById('actionModal').classList.remove('hidden');
  };
  window.aipSaveTemplate = async (e, actId) => {
    e.preventDefault();
    AIP.templates[actId] = {
      title: document.getElementById('tpTitle').value.trim(),
      description: document.getElementById('tpDesc').value.trim(),
      standards: document.getElementById('tpStd').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean),
      docs: document.getElementById('tpDoc').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
    };
    await aipSaveConfig('am_templates', AIP.templates, `Edit template tiket ${actId}`);
    closeActionModal(); renderCurrentView(); showToast('Template tiket diperbarui!');
  };

  // =========================================================================
  // SUBMENU 3: PARAMETER MESIN (NOZZLE O-RING/TEFLON), CHECKLIST & BASIC COND
  // =========================================================================
  function viewAipParams() {
    if (!aipCanAdmin()) return `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin.</div>`;
    const machs = aipMachinesAll();
    const jenisList = ['ALL', ...new Set(machs.map(m => m.jenis || 'UMUM'))];
    const items = AIP.paramTab === 'checklist' ? AIP.checklists : AIP.basicConds;
    const shownItems = items.filter(x => AIP.paramJenisFilter === 'ALL' || x.jenisMesin === AIP.paramJenisFilter || x.jenisMesin === 'ALL');

    return `
      <div class="sap-card rounded-xl overflow-hidden">
        <div class="flex border-b bg-[#F5F6F7] p-1 gap-1 overflow-x-auto">
          <button onclick="AIP.paramTab='machines';renderCurrentView()" class="py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap ${AIP.paramTab==='machines'?'bg-white text-brand shadow-sm':'text-[#6A6D70]'}">1. Master Mesin &amp; Nozzle</button>
          <button onclick="AIP.paramTab='checklist';renderCurrentView()" class="py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap ${AIP.paramTab==='checklist'?'bg-white text-brand shadow-sm':'text-[#6A6D70]'}">2. Parameter Checklist (${AIP.checklists.length})</button>
          <button onclick="AIP.paramTab='basic';renderCurrentView()" class="py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap ${AIP.paramTab==='basic'?'bg-white text-brand shadow-sm':'text-[#6A6D70]'}">3. Basic Condition (${AIP.basicConds.length})</button>
        </div>

        ${AIP.paramTab === 'machines' ? `
          <div class="p-4 space-y-3">
            <div class="flex justify-between items-center"><span class="text-xs font-bold text-[#354A5F]">Jumlah Nozzle &amp; Urutan Rotasi Teflon (${machs.length} Mesin)</span><button onclick="aipOpenMachModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tambah Mesin</button></div>
            <div class="overflow-x-auto border rounded-xl">
              <table class="w-full text-xs text-left">
                <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                  <tr><th class="p-2.5">Kode</th><th class="p-2.5">Nama Mesin</th><th class="p-2.5">Jenis</th><th class="p-2.5 text-center">Nozzle O-Ring</th><th class="p-2.5 text-center">Nozzle Teflon</th><th class="p-2.5 text-center">Urutan Teflon</th><th class="p-2.5 text-center">Aktif AM</th><th class="p-2.5 text-right">Aksi</th></tr>
                </thead>
                <tbody class="divide-y">
                  ${machs.map((m, i) => `<tr class="hover:bg-[#F5F7FA]">
                    <td class="p-2.5 font-mono text-[11px]">${escapeHtml(m.code)}</td>
                    <td class="p-2.5 font-bold">${escapeHtml(m.name)}</td>
                    <td class="p-2.5">${escapeHtml(m.jenis)}</td>
                    <td class="p-2.5 text-center font-bold">${m.oringQty || 0}</td>
                    <td class="p-2.5 text-center font-bold">${m.teflonQty || 0}</td>
                    <td class="p-2.5 text-center">${m.teflonOrder || '-'}</td>
                    <td class="p-2.5 text-center">${m.activeAm ? '✅' : '—'}</td>
                    <td class="p-2.5 text-right"><button onclick="aipOpenMachModal(${i})" class="px-2 py-1 border border-[#0A6ED1] text-brand rounded text-[10px] font-bold">Edit</button></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <div class="p-4 space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div class="flex gap-1 overflow-x-auto">
                ${jenisList.map(j => `<button onclick="AIP.paramJenisFilter='${escapeAttr(j)}';renderCurrentView()" class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${AIP.paramJenisFilter===j?'bg-[#354A5F] text-white':'bg-white'}">${escapeHtml(j)}</button>`).join('')}
              </div>
              <button onclick="aipOpenParamModal('${AIP.paramTab}', -1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tambah Parameter</button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${shownItems.length ? shownItems.map(p => {
                const idx = items.indexOf(p);
                return `<div class="border rounded-xl p-3 bg-white flex gap-3 items-start text-xs">
                  ${p.refImg ? `<img src="${p.refImg}" onclick="viewPhotoLightbox('${escapeAttr(p.refImg)}','${escapeAttr(p.component)}')" class="w-14 h-14 object-cover rounded border shrink-0 cursor-zoom-in"/>` : ''}
                  <div class="flex-1 min-w-0 space-y-0.5">
                    <div class="font-bold">${escapeHtml(p.component)} <span class="text-[10px] font-normal text-brand">[${escapeHtml(p.jenisMesin)}]</span></div>
                    <div class="text-[11px] text-[#107E3E]">Standar: ${escapeHtml(p.standard)}</div>
                    <div class="text-[11px] text-[#6A6D70]">${escapeHtml(p.instruction)}</div>
                    <div class="flex gap-1 pt-1">
                      ${p.requirePhoto ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-[#FEF3E8] text-[#E9730C] font-bold">Wajib Foto</span>` : ''}
                      <button onclick="aipOpenParamModal('${AIP.paramTab}', ${idx})" class="text-[10px] text-brand font-bold px-1.5">Edit</button>
                      <button onclick="aipDeleteParam('${AIP.paramTab}', ${idx})" class="text-[10px] text-[#BB0000] font-bold px-1.5">Hapus</button>
                    </div>
                  </div>
                </div>`;
              }).join('') : `<div class="md:col-span-2 p-6 border rounded-xl text-center text-xs text-[#6A6D70]">Belum ada parameter. Klik <strong>+ Tambah Parameter</strong> atau sinkronkan dari Google Sheets.</div>`}
            </div>
          </div>
        `}
      </div>
    `;
  }

  window.aipOpenMachModal = (idx) => {
    const machs = aipMachinesAll();
    const m = idx >= 0 ? machs[idx] : { code: '', name: '', jenis: 'BOTOL', cluster: '', activeAm: true, oringQty: 1, teflonQty: 8, teflonOrder: machs.length + 1 };
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between text-xs font-bold"><span>${idx>=0?'Edit Mesin AM':'Tambah Mesin AM'}</span><button onclick="closeActionModal()">✕</button></div>
      <form onsubmit="aipSaveMach(event, ${idx})" class="p-4 space-y-2.5 text-xs">
        <div class="grid grid-cols-2 gap-2"><div><label class="font-semibold block mb-1">Kode Unik *</label><input id="mmCode" required value="${escapeAttr(m.code)}" class="sap-input px-2.5 py-1.5"/></div><div><label class="font-semibold block mb-1">Jenis Mesin *</label><input id="mmJenis" required value="${escapeAttr(m.jenis)}" class="sap-input px-2.5 py-1.5"/></div></div>
        <div><label class="font-semibold block mb-1">Nama Mesin *</label><input id="mmName" required value="${escapeAttr(m.name)}" class="sap-input px-2.5 py-1.5"/></div>
        <div class="grid grid-cols-3 gap-2">
          <div><label class="font-semibold block mb-1">Nozzle O-Ring</label><input id="mmOr" type="number" min="0" max="16" value="${m.oringQty??1}" class="sap-input px-2 py-1.5"/></div>
          <div><label class="font-semibold block mb-1">Nozzle Teflon</label><input id="mmTf" type="number" min="0" max="16" value="${m.teflonQty??8}" class="sap-input px-2 py-1.5"/></div>
          <div><label class="font-semibold block mb-1">Urutan Teflon</label><input id="mmOrd" type="number" min="0" value="${m.teflonOrder||1}" class="sap-input px-2 py-1.5"/></div>
        </div>
        <label class="flex items-center gap-2 font-semibold pt-1"><input id="mmAct" type="checkbox" ${m.activeAm?'checked':''}/> Aktif untuk AM (Checklist / Basic Condition)</label>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Mesin</button>
      </form>`;
    document.getElementById('actionModal').classList.remove('hidden');
  };
  window.aipSaveMach = async (e, idx) => {
    e.preventDefault();
    if (!AIP.machineMeta.length) AIP.machineMeta = aipMachinesAll();
    const rec = {
      ...(idx >= 0 ? AIP.machineMeta[idx] : {}),
      code: document.getElementById('mmCode').value.trim(),
      name: document.getElementById('mmName').value.trim(),
      jenis: document.getElementById('mmJenis').value.trim().toUpperCase(),
      cluster: '',
      oringQty: Number(document.getElementById('mmOr').value) || 0,
      teflonQty: Number(document.getElementById('mmTf').value) || 0,
      teflonOrder: Number(document.getElementById('mmOrd').value) || 0,
      activeAm: document.getElementById('mmAct').checked
    };
    if (idx >= 0) AIP.machineMeta[idx] = rec; else AIP.machineMeta.push(rec);
    await aipSaveConfig('am_machine_meta', AIP.machineMeta, `Update mesin AM ${rec.name}`);
    closeActionModal(); renderCurrentView(); showToast('Master mesin AM disimpan!');
  };

  let tmpRefImg = '';
  window.aipOpenParamModal = (tab, idx) => {
    const arr = tab === 'checklist' ? AIP.checklists : AIP.basicConds;
    const p = idx >= 0 ? arr[idx] : { id: aipUid('PRM'), jenisMesin: 'ALL', component: '', standard: '', instruction: '', requirePhoto: false, refImg: '', order: arr.length + 1, active: true };
    tmpRefImg = p.refImg || '';
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between text-xs font-bold"><span>${idx>=0?'Edit':'Tambah'} Parameter ${tab==='checklist'?'Checklist':'Basic Condition'}</span><button onclick="closeActionModal()">✕</button></div>
      <form onsubmit="aipSaveParam(event,'${tab}',${idx})" class="p-4 space-y-2.5 text-xs">
        <div class="grid grid-cols-2 gap-2"><div><label class="font-semibold block mb-1">Jenis Mesin (atau ALL)</label><input id="pmJenis" required value="${escapeAttr(p.jenisMesin)}" class="sap-input px-2.5 py-1.5"/></div><div><label class="font-semibold block mb-1">Urutan</label><input id="pmOrd" type="number" value="${p.order||1}" class="sap-input px-2.5 py-1.5"/></div></div>
        <div><label class="font-semibold block mb-1">Nama Komponen / Titik Periksa *</label><input id="pmComp" required value="${escapeAttr(p.component)}" class="sap-input px-2.5 py-1.5"/></div>
        <div><label class="font-semibold block mb-1">Standar Kondisi Normal *</label><input id="pmStd" required value="${escapeAttr(p.standard)}" class="sap-input px-2.5 py-1.5"/></div>
        <div><label class="font-semibold block mb-1">Instruksi Pengecekan</label><textarea id="pmIns" rows="2" class="sap-input p-2">${escapeHtml(p.instruction||'')}</textarea></div>
        <div><label class="font-semibold block mb-1">Gambar Referensi (opsional)</label><input type="file" accept="image/*" onchange="aipPickRef(event)" class="text-xs"/></div>
        <label class="flex items-center gap-2 font-semibold"><input id="pmReq" type="checkbox" ${p.requirePhoto?'checked':''}/> Wajib Upload Foto</label>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Parameter</button>
      </form>`;
    document.getElementById('actionModal').classList.remove('hidden');
  };
  window.aipPickRef = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    tmpRefImg = await compressImage(f, 640);
    showToast('Gambar referensi siap disimpan.', 'info');
  };
  window.aipSaveParam = async (e, tab, idx) => {
    e.preventDefault();
    const arr = tab === 'checklist' ? AIP.checklists : AIP.basicConds;
    let imgUrl = tmpRefImg;
    if (imgUrl && imgUrl.startsWith('data:image/') && typeof uploadPhotoToSupabase === 'function') {
      imgUrl = await uploadPhotoToSupabase(imgUrl, 'am_ref');
    }
    const rec = {
      id: idx >= 0 ? arr[idx].id : aipUid('PRM'),
      jenisMesin: document.getElementById('pmJenis').value.trim().toUpperCase(),
      component: document.getElementById('pmComp').value.trim(),
      standard: document.getElementById('pmStd').value.trim(),
      instruction: document.getElementById('pmIns').value.trim(),
      requirePhoto: document.getElementById('pmReq').checked,
      refImg: imgUrl,
      order: Number(document.getElementById('pmOrd').value) || 1,
      active: true
    };
    if (idx >= 0) arr[idx] = rec; else arr.push(rec);
    await aipSaveConfig(tab === 'checklist' ? 'am_checklists' : 'am_basic_conds', arr, `Update parameter ${rec.component}`);
    closeActionModal(); renderCurrentView(); showToast('Parameter disimpan!');
  };
  window.aipDeleteParam = async (tab, idx) => {
    if (!confirm('Hapus parameter ini?')) return;
    const arr = tab === 'checklist' ? AIP.checklists : AIP.basicConds;
    arr.splice(idx, 1);
    await aipSaveConfig(tab === 'checklist' ? 'am_checklists' : 'am_basic_conds', arr, `Hapus parameter ${tab}`);
    renderCurrentView(); showToast('Parameter dihapus.', 'info');
  };

  // =========================================================================
  // SUBMENU 4: PENGATURAN SHIFT & JAM TRIGGER TIKET
  // =========================================================================
  function viewAipShift() {
    if (!aipCanAdmin()) return `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin.</div>`;
    const r = AIP.rules, sh = getActiveShiftInfo();
    return `
      <form onsubmit="aipSaveShiftRules(event)" class="sap-card rounded-xl p-4 space-y-4 text-xs">
        <div class="border-b pb-2.5 flex flex-wrap justify-between gap-2">
          <div><h2 class="font-bold text-sm text-[#354A5F]">Pengaturan Shift, Jam Trigger &amp; Aturan Anti-Bentrok</h2><p class="text-[11px] text-[#6A6D70]">Rotasi grup mengikuti jadwal aktif LUMAINT: <strong>S1=${sh.weekMap.S1} | S2=${sh.weekMap.S2} | S3=${sh.weekMap.S3}</strong></p></div>
          <button type="button" onclick="navigateTo('admin_panel','roster')" class="px-3 py-1 border border-[#0A6ED1] text-brand rounded-lg font-bold">Ubah Jam Kerja Shift</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label class="font-semibold block mb-1">Jam Trigger Shift 1</label><input id="arT1" type="time" value="${r.shiftTriggers?.S1||'06:00'}" class="sap-input px-3 py-2"/></div>
          <div><label class="font-semibold block mb-1">Jam Trigger Shift 2</label><input id="arT2" type="time" value="${r.shiftTriggers?.S2||'14:00'}" class="sap-input px-3 py-2"/></div>
          <div><label class="font-semibold block mb-1">Jam Trigger Shift 3</label><input id="arT3" type="time" value="${r.shiftTriggers?.S3||'22:00'}" class="sap-input px-3 py-2"/></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8FAFC] border rounded-xl p-3">
          <div><label class="font-semibold block mb-1">Lingkup Anti-Bentrok</label><select id="arScope" class="sap-input px-2.5 py-2"><option value="SAME_HOUR" ${r.antiConflictScope==='SAME_HOUR'?'selected':''}>Jam yang Sama</option><option value="SAME_SHIFT" ${r.antiConflictScope==='SAME_SHIFT'?'selected':''}>Shift yang Sama</option><option value="SAME_DAY" ${r.antiConflictScope==='SAME_DAY'?'selected':''}>Sepanjang Hari</option></select></div>
          <div><label class="font-semibold block mb-1">Kapasitas MO / Hari (Tiket)</label><input id="arCap" type="number" min="1" max="20" value="${r.moDailyCapacity||3}" class="sap-input px-2.5 py-2"/></div>
          <div><label class="font-semibold block mb-1">Interval Teflon (Minggu)</label><input id="arTefInt" type="number" min="1" max="8" value="${r.teflonIntervalWeeks||2}" class="sap-input px-2.5 py-2"/></div>
          <div><label class="font-semibold block mb-1">Teflon Mulai Minggu ke-</label><input id="arTefWk" type="number" min="1" max="4" value="${r.teflonStartWeekOfMonth||2}" class="sap-input px-2.5 py-2"/></div>
          <div><label class="font-semibold block mb-1">Hari Teflon</label><select id="arTefDay" class="sap-input px-2.5 py-2">${[[1,'Senin'],[2,'Selasa'],[3,'Rabu'],[4,'Kamis'],[5,'Jumat'],[6,'Sabtu'],[0,'Minggu']].map(([v,l])=>`<option value="${v}" ${Number(r.teflonStartWeekday)===v?'selected':''}>${l}</option>`).join('')}</select></div>
          <div><label class="font-semibold block mb-1">Hari Rolling MO</label><select id="arRolDay" class="sap-input px-2.5 py-2">${[[1,'Senin'],[2,'Selasa'],[3,'Rabu'],[4,'Kamis'],[5,'Jumat'],[6,'Sabtu']].map(([v,l])=>`<option value="${v}" ${Number(r.rollingWeekday)===v?'selected':''}>${l}</option>`).join('')}</select></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 font-semibold">
          <label class="flex items-center gap-2"><input id="arC1" type="checkbox" ${r.preventRollingWithTeflon?'checked':''}/> Larang Rolling MO bentrok Teflon</label>
          <label class="flex items-center gap-2"><input id="arC2" type="checkbox" ${r.preventRollingWithOring?'checked':''}/> Larang Rolling MO bentrok O-Ring</label>
          <label class="flex items-center gap-2"><input id="arC3" type="checkbox" ${r.preventTeflonWithOring?'checked':''}/> Larang Teflon bentrok O-Ring</label>
          <label class="flex items-center gap-2"><input id="arC4" type="checkbox" ${r.blockDuplicateTicket?'checked':''}/> Blokir tiket duplikat</label>
          <label class="flex items-center gap-2"><input id="arC5" type="checkbox" ${r.strictScheduledMachinesOnly?'checked':''}/> Ketat: hanya mesin di jadwal</label>
          <label class="flex items-center gap-2"><input id="arC6" type="checkbox" ${r.autoCreateAbnOnNotOk?'checked':''}/> Auto-buat Abnormality saat Not OK</label>
        </div>
        <button type="submit" class="px-5 py-2.5 btn-brand rounded-lg font-bold">Simpan Pengaturan Shift &amp; Rule Engine</button>
      </form>`;
  }
  window.aipSaveShiftRules = async (e) => {
    e.preventDefault();
    AIP.rules = {
      ...AIP.rules,
      shiftTriggers: { S1: document.getElementById('arT1').value, S2: document.getElementById('arT2').value, S3: document.getElementById('arT3').value },
      antiConflictScope: document.getElementById('arScope').value,
      moDailyCapacity: Number(document.getElementById('arCap').value) || 3,
      teflonIntervalWeeks: Number(document.getElementById('arTefInt').value) || 2,
      teflonStartWeekOfMonth: Number(document.getElementById('arTefWk').value) || 2,
      teflonStartWeekday: Number(document.getElementById('arTefDay').value),
      rollingWeekday: Number(document.getElementById('arRolDay').value),
      preventRollingWithTeflon: document.getElementById('arC1').checked,
      preventRollingWithOring: document.getElementById('arC2').checked,
      preventTeflonWithOring: document.getElementById('arC3').checked,
      blockDuplicateTicket: document.getElementById('arC4').checked,
      strictScheduledMachinesOnly: document.getElementById('arC5').checked,
      autoCreateAbnOnNotOk: document.getElementById('arC6').checked
    };
    await aipSaveConfig('am_rules', AIP.rules, 'Update aturan anti-bentrok & trigger shift');
    showToast('Pengaturan Shift & Anti-Bentrok disimpan!');
  };

  // =========================================================================
  // SUBMENU 5: PENGATURAN ROLLING MO
  // =========================================================================
  function getRollingList() {
    const mos = state.users.filter(u => (u.role || '').toUpperCase() === 'MO');
    const byName = new Map(AIP.rollingCfg.map(x => [x.moName, x]));
    return mos.map((m, i) => byName.get(m.idUser) || { moName: m.idUser, grup: m.grup, active: true, order: i + 1, capacity: AIP.rules.moDailyCapacity || 3 });
  }
  function viewAipRolling() {
    if (!aipCanStaff()) return `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin / Staff.</div>`;
    const list = getRollingList().sort((a, b) => (a.order || 99) - (b.order || 99));
    const logs = AIP.rotLogs.filter(l => l.rotation_type === 'ROLLING_MO').slice(0, 20);
    return `
      <div class="sap-card rounded-xl p-4 space-y-4 text-xs">
        <div class="flex flex-wrap justify-between items-center gap-2 border-b pb-2.5">
          <div><h2 class="font-bold text-sm text-[#354A5F]">Pengaturan Rolling MO Mingguan</h2><p class="text-[11px] text-[#6A6D70]">Semua rekomendasi otomatis tetap wajib melalui Approval Staff sebelum dikirim ke MO.</p></div>
          <button onclick="aipSaveRollingCfg()" class="px-4 py-1.5 btn-brand rounded-lg font-bold">Simpan Urutan MO</button>
        </div>
        <div class="overflow-x-auto border rounded-xl">
          <table class="w-full text-left">
            <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
              <tr><th class="p-2.5">Aktif</th><th class="p-2.5">Nama MO</th><th class="p-2.5">Grup</th><th class="p-2.5 text-center">Urutan Rotasi</th><th class="p-2.5 text-center">Kapasitas/Hari</th><th class="p-2.5">Terakhir Rolling</th></tr>
            </thead>
            <tbody class="divide-y">
              ${list.map((m, i) => {
                const last = AIP.rotLogs.find(l => l.rotation_type === 'ROLLING_MO' && l.target_name === m.moName);
                return `<tr>
                  <td class="p-2.5"><input type="checkbox" data-rol-act="${i}" ${m.active ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]"/></td>
                  <td class="p-2.5 font-bold" data-rol-name="${i}">${escapeHtml(m.moName)}</td>
                  <td class="p-2.5">${escapeHtml(m.grup)}</td>
                  <td class="p-2.5 text-center"><input type="number" min="1" data-rol-ord="${i}" value="${m.order || i + 1}" class="w-16 sap-input px-2 py-1 text-center"/></td>
                  <td class="p-2.5 text-center"><input type="number" min="1" max="10" data-rol-cap="${i}" value="${m.capacity || 3}" class="w-16 sap-input px-2 py-1 text-center"/></td>
                  <td class="p-2.5 text-[11px] text-[#6A6D70]">${last ? escapeHtml(last.plan_date) : 'Belum pernah'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div>
          <div class="font-bold text-[#354A5F] uppercase mb-1.5">Riwayat Rolling MO Terbaru (${logs.length})</div>
          <div class="border rounded-lg divide-y max-h-48 overflow-y-auto">
            ${logs.length ? logs.map(l => `<div class="p-2 flex justify-between"><span><strong>${escapeHtml(l.target_name)}</strong> • ${escapeHtml(l.plan_date)} (${escapeHtml(l.shift_code)})</span><span class="text-[#6A6D70]">${escapeHtml(l.ticket_id)}</span></div>`).join('') : `<div class="p-4 text-center text-[#6A6D70]">Belum ada riwayat rolling.</div>`}
          </div>
        </div>
      </div>`;
  }
  window.aipSaveRollingCfg = async () => {
    const out = [];
    document.querySelectorAll('[data-rol-name]').forEach(el => {
      const i = el.getAttribute('data-rol-name');
      const name = el.textContent.trim();
      const usr = state.users.find(u => u.idUser === name);
      out.push({
        moName: name,
        grup: usr?.grup || 'A',
        active: Boolean(document.querySelector(`[data-rol-act="${i}"]`)?.checked),
        order: Number(document.querySelector(`[data-rol-ord="${i}"]`)?.value) || 1,
        capacity: Number(document.querySelector(`[data-rol-cap="${i}"]`)?.value) || 3
      });
    });
    AIP.rollingCfg = out;
    await aipSaveConfig('am_rolling_cfg', out, 'Update urutan & kapasitas Rolling MO');
    showToast('Pengaturan Rolling MO disimpan!');
  };

  window.AIP_GSHEET_VIEW = function() {
    if (!aipCanAdmin()) return '<div class="sap-card p-4">Akses khusus Admin.</div>';
    return `<div class="sap-card rounded-xl p-4 space-y-3"><h2 class="font-bold text-sm">Integrasi Google Sheets</h2>
      <p class="text-xs">Masukkan URL CSV publik untuk jadwal. Header: PLAN_DATE, SHIFT_CODE, MACHINE_CODE, ACTIVITY_ID, PIC, NOTES. Penarikan hanya membaca draft; Admin wajib validasi.</p>
      <input id="aipSheetUrl" class="sap-input w-full p-2 text-xs" value="${escapeAttr(AIP.gsheetUrls.jadwal||'')}" placeholder="URL CSV Google Sheets" />
      <button class="btn-brand rounded-lg p-2 text-xs" onclick="aipSaveSheetUrl()">Simpan URL</button>
      <button class="border rounded-lg p-2 text-xs" onclick="aipPullScheduleFromGSheet()">Tarik Jadwal</button></div>`;
  };
  window.aipSaveSheetUrl = async () => {
    if (!aipCanAdmin()) return;
    const url=document.getElementById('aipSheetUrl').value.trim();
    if(url && !/^https:\/\//i.test(url)) return showToast('Gunakan URL HTTPS.','error');
    AIP.gsheetUrls={...AIP.gsheetUrls,jadwal:url};
    const ok=await aipSaveConfig('am_gsheet_urls',AIP.gsheetUrls,'Update URL jadwal');
    showToast(ok?'URL jadwal disimpan.':'URL belum tersimpan di server.',ok?'success':'error');
  };

  // Hooks navigasi (AM tile & submenu AI Planning -> tanpa merusak ABN / EWO!)
  const _origOpenMainAip = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'am') { aipLoadFromSupabase(true); navigateTo('am_menu'); return; }
    _origOpenMainAip(modId, label);
  };

  const _origBackAip = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'aip_menu') return 'am_menu';
    if (String(v || '').startsWith('aip_')) return 'aip_menu';
    return _origBackAip(v);
  };

  // Daftarkan view handler yang juga akan dilengkapi oleh ai-planning-engine.js (Tahap 4)
  window.AIP_VIEWS = {
    aip_menu: viewAipHome,
    aip_input: viewAipInput,
    aip_activities: viewAipActivities,
    aip_params: viewAipParams,
    aip_shift: viewAipShift,
    aip_rolling: viewAipRolling,
    aip_gsheet: window.AIP_GSHEET_VIEW
  };

  const _origRenderAip = renderCurrentView;
  renderCurrentView = function () {
    const v = state.currentView || '';
    if (v.startsWith('aip_')) {
      const el = document.getElementById('appContainer');
      if (!state.currentUser) { _origRenderAip(); return; }
      const fn = window.AIP_VIEWS[v];
      const inner = fn ? fn() : `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#6A6D70]">Submenu sedang dimuat (pastikan <code>ai-planning-engine.js</code> terpasang)...</div>`;
      el.innerHTML = v === 'aip_menu' ? inner : wrapAipLayout(v, inner);
      return;
    }
    _origRenderAip();
  };

  // Rename label menu AM di Home agar langsung jelas "AI PLANNING"
  const amMod = MAIN_MODULES.find(m => m.id === 'am');
  if (amMod) { amMod.label = 'AM'; amMod.desc = 'Autonomous Maintenance & AI Planning'; }

  // Muat data awal + aktifkan realtime am_*
  setTimeout(() => { aipLoadFromSupabase(true); startAipRealtime(); }, 800);
})();