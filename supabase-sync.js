// =========================================================================
// LUMAINT — SUPABASE HYBRID REAL-TIME (< 1d WebSocket + 5d Safety Pull)
// Fix: Anti-hilang tiket, ID unik anti-bentrok, sync notif & badge luar menu
// =========================================================================
const DEFAULT_SB_URL = 'https://dyjyvbxrgvdvqfhotzij.supabase.co';
const DEFAULT_SB_KEY = 'sb_publishable_bLCguF3uoNyizaQr-YeKeA_O6Gu5CJ0';
const SB_BUCKET = 'lumaint-photos';
const SAFETY_PULL_MS = 5000; // Cadangan auto-sync tiap 5 detik (di luar WebSocket)

let sbClient = null;
let sbChannel = null;
let sbPollTimer = null;
let sbRealtimeReady = false;
const pendingAbnIds = new Set();
const pendingEwoIds = new Set();
const pendingNotifIds = new Set();

function getSbCreds() {
  const url = (state.syncCfg.url || DEFAULT_SB_URL).trim().replace(/\/+$/, '');
  const key = (state.syncCfg.key || DEFAULT_SB_KEY).trim();
  return { url, key };
}

function initSupabaseClient() {
  const { url, key } = getSbCreds();
  if (!window.supabase || !url || !url.startsWith('https://') || !key) {
    sbClient = null;
    sbRealtimeReady = false;
    return false;
  }
  sbClient = window.supabase.createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return true;
}

// ID Tiket Unik Anti-Bentrok (aman walau 10 HP kirim tiket di detik yang sama!)
function makeUniqueTicketId(prefix) {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(-2) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');
  const hms = String(d.getHours()).padStart(2, '0') +
    String(d.getMinutes()).padStart(2, '0') +
    String(d.getSeconds()).padStart(2, '0');
  const rnd = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${ymd}-${hms}${rnd}`;
}
nextAbnId = function () { return makeUniqueTicketId('ABN'); };
nextEwoId = function () { return makeUniqueTicketId('EWO'); };

// Update indikator bulat di pojok kanan atas
updateSyncUI = function () {
  const dot = document.getElementById('syncDot');
  const lbl = document.getElementById('syncLabel');
  if (!dot || !lbl) return;
  const { url } = getSbCreds();
  if (!url) {
    dot.className = 'w-2 h-2 rounded-full bg-slate-300';
    lbl.textContent = 'Lokal';
  } else if (state.syncRuntime.status === 'syncing') {
    dot.className = 'w-2 h-2 rounded-full bg-amber-300 animate-ping';
    lbl.textContent = 'Sync...';
  } else if (sbRealtimeReady) {
    dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
    lbl.textContent = 'Real-Time';
  } else if (state.syncRuntime.status === 'online') {
    dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
    lbl.textContent = 'Live 5d';
  } else {
    dot.className = 'w-2 h-2 rounded-full bg-red-400';
    lbl.textContent = 'Offline';
  }
};

function base64ToBlob(dataUrl) {
  const parts = dataUrl.split(',');
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const bin = atob(parts[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return { blob: new Blob([arr], { type: mime }), mime, ext: mime.split('/')[1].replace('jpeg', 'jpg') };
}

async function uploadPhotoToSupabase(val, prefix) {
  if (!sbClient || typeof val !== 'string') return val || '';
  if (!val.startsWith('data:image/') || val.startsWith('data:image/svg+xml')) return val;
  try {
    const { blob, mime, ext } = base64ToBlob(val);
    const filePath = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const { error } = await sbClient.storage.from(SB_BUCKET).upload(filePath, blob, { contentType: mime, upsert: true });
    if (error) return val;
    const { data } = sbClient.storage.from(SB_BUCKET).getPublicUrl(filePath);
    return data?.publicUrl || val;
  } catch {
    return val;
  }
}

async function prepareTicketPhotos(ticket) {
  const copy = JSON.parse(JSON.stringify(ticket));
  if (copy.fotoBefore) copy.fotoBefore = await uploadPhotoToSupabase(copy.fotoBefore, `${copy.id || 'tkt'}_before`);
  if (copy.fotoAfter) copy.fotoAfter = await uploadPhotoToSupabase(copy.fotoAfter, `${copy.id || 'tkt'}_after`);
  return copy;
}

function sortTicketsDesc(arr, dateField) {
  return arr.slice().sort((a, b) => new Date(b[dateField] || 0) - new Date(a[dateField] || 0));
}

function upsertLocalTicket(arr, ticket, dateField) {
  if (!ticket || !ticket.id) return arr;
  const idx = arr.findIndex(x => x.id === ticket.id);
  if (idx >= 0) arr[idx] = ticket;
  else arr.unshift(ticket);
  return sortTicketsDesc(arr, dateField);
}

// Gabungkan data server + tiket lokal yang masih proses upload (agar tidak hilang!)
function mergeTicketsSafe(serverArr, localArr, pendingSet, dateField) {
  const map = new Map();
  serverArr.forEach(t => { if (t && t.id) map.set(t.id, t); });
  localArr.forEach(t => { if (t && t.id && pendingSet.has(t.id)) map.set(t.id, t); });
  return sortTicketsDesc([...map.values()], dateField);
}

function applyConfigEntry(key, val) {
  if (val === undefined || val === null) return;
  if (key === 'users' && Array.isArray(val)) { state.users = val; safeSet(KEYS.USERS, val); }
  else if (key === 'machines' && Array.isArray(val)) { state.machines = val.map(normalizeMachine); safeSet(KEYS.MACHINES, state.machines); }
  else if (key === 'abnParams') { state.abnParams = { ...DEFAULT_ABN_PARAMS, ...val }; safeSet(KEYS.ABN_PARAMS, state.abnParams); }
  else if (key === 'ewoParams') { state.ewoParams = { ...DEFAULT_EWO_PARAMS, ...val }; safeSet(KEYS.EWO_PARAMS, state.ewoParams); }
  else if (key === 'perms') { state.perms = val; safeSet(KEYS.PERMS, val); }
  else if (key === 'shiftCfg') { state.shiftCfg = { ...DEFAULT_SHIFT_CFG, ...val }; safeSet(KEYS.SHIFT, state.shiftCfg); }
  else if (key === 'rosterOverrides') { state.rosterOverrides = val; safeSet(KEYS.ROSTER, val); }
  else if (key === 'themeCms') { state.themeCms = { ...DEFAULT_THEME_CMS, ...val }; safeSet(KEYS.THEME, state.themeCms); applyThemeVariables(); }
}

// Refresh seluruh badge (Home, Abnormality, EWO, Lonceng) tanpa mengganggu input form
function refreshUiSafely() {
  renderNotifications();
  if (!isUserEditingForm()) renderAll();
  else renderChrome();
}

function notifyIncomingTicket(msg, targetGroup) {
  const u = state.currentUser;
  if (!u) return;
  if (isAdminNS(u) || !targetGroup || u.grup === targetGroup || getNormalizedRole(u) === 'STAFF') {
    showToast(msg, 'info');
  }
}

// Pull semua data dari Supabase (dipanggil saat buka, klik sync, dan tiap 5 detik)
pullFromCloud = async function (manual = false) {
  if (!sbClient && !initSupabaseClient()) {
    if (manual) showToast('Project URL Supabase belum diisi!', 'error');
    return;
  }
  if (state.syncRuntime.busy) return;
  state.syncRuntime.busy = true;
  if (manual) { state.syncRuntime.status = 'syncing'; updateSyncUI(); }
  try {
    const [abnRes, ewoRes, notifRes, cfgRes] = await Promise.all([
      sbClient.from('abn_tickets').select('data'),
      sbClient.from('ewo_tickets').select('data'),
      sbClient.from('notifs').select('data').order('created_at', { ascending: false }).limit(80),
      sbClient.from('app_config').select('key, data')
    ]);
    if (abnRes.error || ewoRes.error || notifRes.error || cfgRes.error) {
      throw (abnRes.error || ewoRes.error || notifRes.error || cfgRes.error);
    }

    const oldAbnSig = JSON.stringify(state.abnTickets.map(t => t.id + ':' + t.status + ':' + (t.executorName || '')));
    const oldEwoSig = JSON.stringify(state.ewoTickets.map(t => t.id + ':' + t.status + ':' + (t.mainExecutor || '')));
    const oldNotifIds = new Set(state.notifs.map(n => n.id));
    const oldEwoIds = new Set(state.ewoTickets.map(t => t.id));
    const oldAbnIds = new Set(state.abnTickets.map(t => t.id));

    if (abnRes.data.length) {
      state.abnTickets = mergeTicketsSafe(abnRes.data.map(r => r.data), state.abnTickets, pendingAbnIds, 'createdAt');
      safeSet(KEYS.ABN_TICKETS, state.abnTickets);
    }
    if (ewoRes.data.length) {
      state.ewoTickets = mergeTicketsSafe(ewoRes.data.map(r => r.data), state.ewoTickets, pendingEwoIds, 'reportedAt');
      safeSet(KEYS.EWO_TICKETS, state.ewoTickets);
    }
    if (notifRes.data.length) {
      const serverNotifs = notifRes.data.map(r => r.data).filter(Boolean);
      const mapN = new Map();
      serverNotifs.forEach(n => mapN.set(n.id, n));
      state.notifs.forEach(n => { if (pendingNotifIds.has(n.id)) mapN.set(n.id, n); });
      state.notifs = [...mapN.values()].sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0)).slice(0, 80);
      safeSet(KEYS.NOTIFS, state.notifs);
    }
    cfgRes.data.forEach(r => applyConfigEntry(r.key, r.data));

    const newAbnSig = JSON.stringify(state.abnTickets.map(t => t.id + ':' + t.status + ':' + (t.executorName || '')));
    const newEwoSig = JSON.stringify(state.ewoTickets.map(t => t.id + ':' + t.status + ':' + (t.mainExecutor || '')));
    const hasNewNotif = state.notifs.some(n => !oldNotifIds.has(n.id));

    // Munculkan toast alert otomatis jika ada tiket baru dari HP/PC lain
    const newEwo = state.ewoTickets.find(t => !oldEwoIds.has(t.id));
    if (newEwo && !manual && oldEwoIds.size > 0) {
      notifyIncomingTicket(`🔔 EWO Baru: ${newEwo.namaMesin} (${newEwo.grup})`, newEwo.grup);
    }
    const newAbn = state.abnTickets.find(t => !oldAbnIds.has(t.id));
    if (newAbn && !manual && oldAbnIds.size > 0) {
      notifyIncomingTicket(`🔔 ABN Baru: ${newAbn.bagianMesin} (${newAbn.grup})`, newAbn.grup);
    }

    state.syncCfg.lastSyncOk = new Date().toISOString();
    safeSet(KEYS.SYNC, state.syncCfg);
    state.syncRuntime.status = 'online';
    state.syncRuntime.msg = 'Sync Aktif (WebSocket + Cadangan 5d)';

    if (manual || oldAbnSig !== newAbnSig || oldEwoSig !== newEwoSig || hasNewNotif) {
      refreshUiSafely();
    }
    if (manual) showToast('Data Supabase terbaru berhasil dimuat!');
  } catch (err) {
    state.syncRuntime.status = 'offline';
    state.syncRuntime.msg = err.message || 'Gagal konek Supabase';
    if (manual) showToast('Gagal sync Supabase: ' + state.syncRuntime.msg, 'error');
  } finally {
    state.syncRuntime.busy = false;
    updateSyncUI();
  }
};

// Push 1 perubahan ke Supabase (menampilkan error merah jika gagal!)
pushToCloud = async function (action, payload) {
  if (!sbClient && !initSupabaseClient()) return;
  const now = new Date().toISOString();
  try {
    if (action === 'upsert_abn') {
      pendingAbnIds.add(payload.id);
      const clean = await prepareTicketPhotos(payload);
      const { error } = await sbClient.from('abn_tickets').upsert({ id: clean.id, status: clean.status || '', grup: clean.grup || '', updated_at: now, data: clean });
      if (error) throw error;
      state.abnTickets = upsertLocalTicket(state.abnTickets, clean, 'createdAt');
      safeSet(KEYS.ABN_TICKETS, state.abnTickets);
      pendingAbnIds.delete(payload.id);
    } else if (action === 'upsert_ewo') {
      pendingEwoIds.add(payload.id);
      const clean = await prepareTicketPhotos(payload);
      const { error } = await sbClient.from('ewo_tickets').upsert({ id: clean.id, status: clean.status || '', grup: clean.grup || '', updated_at: now, data: clean });
      if (error) throw error;
      state.ewoTickets = upsertLocalTicket(state.ewoTickets, clean, 'reportedAt');
      safeSet(KEYS.EWO_TICKETS, state.ewoTickets);
      pendingEwoIds.delete(payload.id);
    } else if (action === 'push_notif') {
      const nid = payload.id || ('N-' + Date.now());
      pendingNotifIds.add(nid);
      const { error } = await sbClient.from('notifs').upsert({ id: nid, created_at: payload.time || now, data: payload });
      if (error) throw error;
      pendingNotifIds.delete(nid);
    } else if (action === 'set_config') {
      const { error } = await sbClient.from('app_config').upsert({ key: payload.key, updated_at: now, data: payload.value });
      if (error) throw error;
    }
    state.syncCfg.lastSyncOk = now;
    state.syncRuntime.status = 'online';
  } catch (err) {
    if (action === 'upsert_abn') pendingAbnIds.delete(payload.id);
    if (action === 'upsert_ewo') pendingEwoIds.delete(payload.id);
    if (action === 'push_notif') pendingNotifIds.delete(payload.id);
    state.syncRuntime.status = 'offline';
    state.syncRuntime.msg = err.message || 'Gagal simpan ke server';
    showToast('⚠ Gagal kirim ke Supabase: ' + state.syncRuntime.msg, 'error');
  }
  updateSyncUI();
};

// Upload semua data awal (Push All)
pushFullSnapshotToCloud = async function () {
  if (!sbClient && !initSupabaseClient()) return showToast('Project URL Supabase kosong!', 'error');
  state.syncRuntime.status = 'syncing'; updateSyncUI();
  showToast('Mengupload seluruh data ke Supabase...', 'info');
  try {
    const now = new Date().toISOString();
    const cfgPairs = [
      ['users', state.users], ['machines', state.machines],
      ['abnParams', state.abnParams], ['ewoParams', state.ewoParams],
      ['perms', state.perms], ['shiftCfg', state.shiftCfg],
      ['rosterOverrides', state.rosterOverrides], ['themeCms', state.themeCms]
    ];
    for (const [key, val] of cfgPairs) {
      const { error } = await sbClient.from('app_config').upsert({ key, updated_at: now, data: val });
      if (error) throw error;
    }
    for (const t of state.abnTickets) {
      const clean = await prepareTicketPhotos(t);
      const { error } = await sbClient.from('abn_tickets').upsert({ id: clean.id, status: clean.status || '', grup: clean.grup || '', updated_at: now, data: clean });
      if (error) throw error;
    }
    for (const t of state.ewoTickets) {
      const clean = await prepareTicketPhotos(t);
      const { error } = await sbClient.from('ewo_tickets').upsert({ id: clean.id, status: clean.status || '', grup: clean.grup || '', updated_at: now, data: clean });
      if (error) throw error;
    }
    for (const n of state.notifs.slice(0, 50)) {
      const { error } = await sbClient.from('notifs').upsert({ id: n.id || ('N-' + Date.now()), created_at: n.time || now, data: n });
      if (error) throw error;
    }
    state.syncCfg.enabled = true;
    state.syncCfg.lastSyncOk = now;
    safeSet(KEYS.SYNC, state.syncCfg);
    state.syncRuntime.status = 'online';
    state.syncRuntime.msg = 'Push All sukses & Hybrid Sync aktif!';
    restartSyncLoop();
    renderCurrentView();
    showToast('Semua data berhasil masuk ke Supabase!');
  } catch (err) {
    state.syncRuntime.status = 'offline';
    state.syncRuntime.msg = err.message || 'Upload gagal';
    showToast('Gagal upload: ' + state.syncRuntime.msg, 'error');
  }
  updateSyncUI();
};

// Jalankan Hybrid Sync: WebSocket Real-Time + Safety Pull tiap 5 detik + Sync antar-tab PC
restartSyncLoop = function () {
  if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
  if (sbPollTimer) { clearInterval(sbPollTimer); sbPollTimer = null; }
  if (sbChannel && sbClient) { try { sbClient.removeChannel(sbChannel); } catch {} sbChannel = null; }

  if (!initSupabaseClient()) {
    state.syncRuntime = { status: 'local', msg: 'Belum ada Project URL Supabase', busy: false };
    updateSyncUI();
    return;
  }

  state.syncCfg.enabled = true;
  pullFromCloud(false);

  // Cadangan auto-pull tiap 5 detik agar notif/badge luar menu DIJAMIN selalu up-to-date
  sbPollTimer = setInterval(() => {
    if (!document.hidden) pullFromCloud(false);
  }, SAFETY_PULL_MS);

  sbChannel = sbClient
    .channel('lumaint-realtime-' + Math.random().toString(36).slice(2, 7))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'abn_tickets' }, payload => {
      if (payload.new?.data) {
        const isNew = !state.abnTickets.some(t => t.id === payload.new.data.id);
        state.abnTickets = upsertLocalTicket(state.abnTickets, payload.new.data, 'createdAt');
        safeSet(KEYS.ABN_TICKETS, state.abnTickets);
        if (isNew) notifyIncomingTicket(`🔔 ABN Baru: ${payload.new.data.bagianMesin} (${payload.new.data.grup})`, payload.new.data.grup);
        refreshUiSafely();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ewo_tickets' }, payload => {
      if (payload.new?.data) {
        const isNew = !state.ewoTickets.some(t => t.id === payload.new.data.id);
        state.ewoTickets = upsertLocalTicket(state.ewoTickets, payload.new.data, 'reportedAt');
        safeSet(KEYS.EWO_TICKETS, state.ewoTickets);
        if (isNew) notifyIncomingTicket(`🔔 EWO Baru: ${payload.new.data.namaMesin} (${payload.new.data.grup})`, payload.new.data.grup);
        refreshUiSafely();
      }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifs' }, payload => {
      if (payload.new?.data && !state.notifs.some(n => n.id === payload.new.data.id)) {
        state.notifs.unshift(payload.new.data);
        if (state.notifs.length > 80) state.notifs = state.notifs.slice(0, 80);
        safeSet(KEYS.NOTIFS, state.notifs);
        renderNotifications();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, payload => {
      if (payload.new?.key) {
        applyConfigEntry(payload.new.key, payload.new.data);
        refreshUiSafely();
      }
    })
    .subscribe(status => {
      sbRealtimeReady = (status === 'SUBSCRIBED');
      if (sbRealtimeReady) {
        state.syncRuntime.status = 'online';
        state.syncRuntime.msg = 'Hybrid Aktif: Real-Time (< 1d) + Cadangan 5d';
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        sbRealtimeReady = false;
        state.syncRuntime.msg = 'WebSocket putus, memakai Cadangan 5d';
      }
      updateSyncUI();
    });
};

// Sinkronisasi langsung antar-tab di PC yang sama (tanpa menimpa akun yang sedang login!)
window.addEventListener('storage', ev => {
  if (ev.key === KEYS.ABN_TICKETS && ev.newValue) {
    try { state.abnTickets = JSON.parse(ev.newValue); refreshUiSafely(); } catch {}
  } else if (ev.key === KEYS.EWO_TICKETS && ev.newValue) {
    try { state.ewoTickets = JSON.parse(ev.newValue); refreshUiSafely(); } catch {}
  } else if (ev.key === KEYS.NOTIFS && ev.newValue) {
    try { state.notifs = JSON.parse(ev.newValue); renderNotifications(); } catch {}
  }
});

// Tab Admin Sync khusus Supabase
const _origRenderCurrentView = renderCurrentView;
renderCurrentView = function () {
  _origRenderCurrentView();
  if (state.currentView === 'admin_panel' && state.adminTab === 'sync') {
    const { url, key } = getSbCreds();
    const banner = document.querySelector('#appContainer .bg-\\[\\#EAF8F0\\]');
    if (banner) {
      banner.innerHTML = `
        <div class="font-bold text-[#107E3E] flex items-center gap-1.5">☁ Supabase Hybrid Real-Time (&lt; 1 detik + Cadangan 5 detik)</div>
        <p class="text-[#22262A]">Semua HP, PC &amp; TV Produksi otomatis sinkron seketika, termasuk badge merah di luar menu &amp; lonceng notifikasi.</p>
        <div class="text-[11px] text-[#556B82]">Status: <strong>${escapeHtml(state.syncRuntime.msg)}</strong> ${state.syncCfg.lastSyncOk ? `• Terakhir sukses: ${fmtDateTime(state.syncCfg.lastSyncOk)}` : ''}</div>
      `;
    }
    const form = document.querySelector('#appContainer form[onsubmit="saveSyncSettings(event)"]');
    if (form) {
      form.innerHTML = `
        <div>
          <label class="block text-xs font-semibold mb-1">Supabase Project URL</label>
          <input id="cfgSbUrl" type="url" value="${escapeAttr(url)}" class="sap-input px-3 py-2 text-xs" />
        </div>
        <div>
          <label class="block text-xs font-semibold mb-1">Supabase Publishable Key</label>
          <input id="cfgSbKey" type="text" value="${escapeAttr(key)}" class="sap-input px-3 py-2 text-xs font-mono" />
        </div>
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="submit" class="px-4 py-2 btn-brand rounded-lg text-xs font-bold">Simpan &amp; Hubungkan</button>
          <button type="button" onclick="pullFromCloud(true)" class="px-4 py-2 bg-white border border-[#0A6ED1] text-brand rounded-lg text-xs font-bold">Tarik Data (Pull)</button>
          <button type="button" onclick="pushFullSnapshotToCloud()" class="px-4 py-2 bg-[#107E3E] text-white rounded-lg text-xs font-bold">Upload Semua Data Awal (Push All)</button>
        </div>
      `;
    }
  }
};

saveSyncSettings = function (e) {
  e.preventDefault();
  state.syncCfg.url = document.getElementById('cfgSbUrl').value.trim().replace(/\/+$/, '');
  state.syncCfg.key = document.getElementById('cfgSbKey').value.trim();
  state.syncCfg.enabled = !!(state.syncCfg.url && state.syncCfg.key);
  safeSet(KEYS.SYNC, state.syncCfg);
  restartSyncLoop();
  showToast('Hybrid Sync aktif!', 'info');
};

manualSyncClick = function () { pullFromCloud(true); };

// Jalankan langsung
restartSyncLoop();
// =========================================================================
// PATCH: BADGE & NOTIFIKASI PERSONAL (HANYA YANG BERSANGKUTAN!)
// =========================================================================
getAllBadges = function () {
  const u = state.currentUser;
  if (!u) return {};
  const roleKey = getNormalizedRole(u);
  const myName = (u.idUser || '').trim();
  const myGrup = (u.grup || '').toUpperCase().trim();

  // --- ABNORMALITY ---
  const abnMineActive = state.abnTickets.filter(t => t.status !== 'CLOSED' && t.reporterName === myName).length;
  const abnQueueMyGrup = state.abnTickets.filter(t => (t.status === 'OPEN' || t.status === 'RETURNED_MO') && (isAdminNS(u) || t.grup === myGrup)).length;
  const abnWoMoMine = state.abnTickets.filter(t => t.status === 'IN_PROGRESS_MO' && t.executorName === myName).length;
  const abnWoProjMine = isAdminNS(u)
    ? state.abnTickets.filter(t => t.status === 'WAITING_ADMIN_PROJECT').length
    : (roleKey === 'MO' && myGrup === 'NS')
      ? state.abnTickets.filter(t => t.status === 'IN_PROGRESS_PROJECT' && t.executorName === myName).length
      : 0;

  let abnTotal = 0;
  if (roleKey === 'ADMIN') abnTotal = abnQueueMyGrup + abnWoProjMine;
  else if (roleKey === 'STAFF' || roleKey === 'PLANNER') abnTotal = abnQueueMyGrup;
  else if (roleKey === 'MO') abnTotal = abnWoMoMine + abnWoProjMine;
  else abnTotal = abnMineActive; // OPERATOR

  // --- EWO ---
  const ewoQueueRel = (roleKey === 'ADMIN' || roleKey === 'PLANNER')
    ? state.ewoTickets.filter(t => t.status === 'WAITING' || t.status === 'HANDOVER').length
    : state.ewoTickets.filter(t => (t.status === 'WAITING' || t.status === 'HANDOVER') && t.grup === myGrup).length;

  const ewoMyWoMine = state.ewoTickets.filter(t =>
    t.status === 'IN_PROGRESS' &&
    (t.mainExecutor === myName || (t.assistExecutors || []).includes(myName))
  ).length;

  const ewoConfirmRel = isAdminNS(u)
    ? state.ewoTickets.filter(t => t.status === 'WAITING_CONFIRMATION').length
    : roleKey === 'STAFF'
      ? state.ewoTickets.filter(t => t.status === 'WAITING_CONFIRMATION' && t.grup === myGrup).length
      : state.ewoTickets.filter(t => t.status === 'WAITING_CONFIRMATION' && t.reporterName === myName).length;

  let ewoTotal = 0;
  if (roleKey === 'ADMIN') ewoTotal = ewoQueueRel + ewoConfirmRel;
  else if (roleKey === 'STAFF') ewoTotal = ewoQueueRel + ewoConfirmRel;
  else if (roleKey === 'PLANNER') ewoTotal = ewoQueueRel;
  else if (roleKey === 'MO') ewoTotal = ewoMyWoMine + ewoQueueRel;
  else ewoTotal = ewoConfirmRel; // OPERATOR

  return {
    // Menu Utama (Home)
    abnormality: abnTotal,
    ewo: ewoTotal,
    mo_project: abnWoProjMine,

    // Sub-menu Abnormality (tanpa badge mengganggu di Status/History/Input)
    abn_input: 0,
    abn_queue: (roleKey === 'STAFF' || roleKey === 'ADMIN' || roleKey === 'PLANNER') ? abnQueueMyGrup : 0,
    abn_womo: roleKey === 'MO' ? abnWoMoMine : 0,
    abn_woproj: abnWoProjMine,
    abn_status: roleKey === 'OPERATOR' ? abnMineActive : 0,
    abn_history: 0,

    // Sub-menu EWO (HILANGKAN badge merah di Resource & KPI!)
    ewo_input: 0,
    ewo_queue: (roleKey === 'OPERATOR') ? 0 : ewoQueueRel,
    ewo_mywo: roleKey === 'MO' ? ewoMyWoMine : 0,
    ewo_resource: 0,
    ewo_confirm: (roleKey === 'MO' || roleKey === 'PLANNER') ? 0 : ewoConfirmRel,
    ewo_status: 0
  };
};

// Lonceng: jika notif punya targetUser spesifik, HANYA user itu (+ Admin) yang melihat!
renderNotifications = function () {
  const u = state.currentUser;
  if (!u) return;
  const list = state.notifs.filter(n => {
    if (isAdminNS(u)) return true;
    if (n.targetUser) return n.targetUser === u.idUser;
    if (n.targetGroup) return n.targetGroup === u.grup;
    return true;
  });
  const unread = list.filter(n => !n.read).length;
  const b = document.getElementById('notifBadge');
  if (b) {
    b.textContent = unread > 9 ? '9+' : unread;
    b.classList.toggle('hidden', unread === 0);
  }
  const el = document.getElementById('notifList');
  if (el) {
    el.innerHTML = list.length === 0
      ? `<div class="p-4 text-center text-[#6A6D70]">Tidak ada notifikasi untuk Anda</div>`
      : list.slice(0, 15).map(n =>
          `<div class="p-3 ${n.read ? 'bg-white' : 'bg-[#EBF4FD]'}"><div>${escapeHtml(n.message)}</div><div class="text-[10px] text-[#6A6D70] mt-0.5">${fmtDateTime(n.time)}</div></div>`
        ).join('');
  }
};

// Toast popup pribadi saat tiket baru ditugaskan langsung ke akun yang sedang login
const _origNotifyIncoming = notifyIncomingTicket;
notifyIncomingTicket = function (msg, targetGroup) {
  const u = state.currentUser;
  if (!u) return;
  if (isAdminNS(u) || (getNormalizedRole(u) === 'STAFF' && (!targetGroup || u.grup === targetGroup)) || (getNormalizedRole(u) === 'MO' && (!targetGroup || u.grup === targetGroup))) {
    showToast(msg, 'info');
  }
};

// Refresh langsung agar angka badge baru langsung tampil
renderAll();
// =========================================================================
// PATCH: PISAHKAN TIM NS (KHUSUS PROJECT) DARI ON-DUTY EWO & TV PRODUKSI
// =========================================================================
const _origGetMoStatusList = getMoStatusList;
getMoStatusList = function () {
  return _origGetMoStatusList().map(m => {
    const isNs = (m.grup || '').toUpperCase() === 'NS';
    const isOtToProd = m.ov && m.ov.status === 'OT' && ['A', 'B', 'C'].includes((m.ov.otGrup || '').toUpperCase());
    if (isNs && !isOtToProd) {
      if (m.dutyState === 'STANDBY') return { ...m, dutyState: 'NS_PROJECT', onDuty: false, isNsProject: true };
      return { ...m, onDuty: false, isNsProject: true };
    }
    return { ...m, isNsProject: false };
  });
};

const _origDutyBadgeHtml = dutyBadgeHtml;
dutyBadgeHtml = function (m) {
  if (m.dutyState === 'NS_PROJECT') {
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F2EEFF] text-[#5D36FF] border border-[#D5C9FF] shrink-0">PROJECT (NS)</span>`;
  }
  return _origDutyBadgeHtml(m);
};

viewEwoResource = function () {
  const shift = getActiveShiftInfo(), all = getMoStatusList(), canRoster = canEwoAction('act_roster');
  const shiftList = all.filter(m => m.onDuty);
  const workingCount = shiftList.filter(m => m.working).length;
  const standbyCount = shiftList.filter(m => m.dutyState === 'STANDBY' || m.dutyState === 'OT_STANDBY').length;
  const nsList = all.filter(m => m.isNsProject);
  const cutiList = all.filter(m => m.dutyState === 'CUTI');
  const offList = all.filter(m => !m.isNsProject && (m.dutyState === 'OFF_SHIFT' || m.dutyState === 'OVER_SHIFT'));

  const shown = all.filter(m => {
    if (state.resourceFilter === 'DUTY') return m.onDuty;
    if (state.resourceFilter === 'NS') return m.isNsProject;
    if (state.resourceFilter === 'CUTI') return m.dutyState === 'CUTI';
    if (state.resourceFilter === 'OFF') return !m.isNsProject && (m.dutyState === 'OFF_SHIFT' || m.dutyState === 'OVER_SHIFT');
    return true;
  });

  const borderCls = m => m.dutyState === 'WORKING' ? 'border-l-[#0A6ED1]'
    : m.dutyState === 'OVER_SHIFT' ? 'border-l-[#BB0000]'
    : (m.dutyState === 'OT_STANDBY' || m.dutyState === 'NS_PROJECT') ? 'border-l-[#5D36FF]'
    : m.dutyState === 'STANDBY' ? 'border-l-[#107E3E]'
    : m.dutyState === 'CUTI' ? 'border-l-[#E9730C]'
    : 'border-l-slate-300';

  return `
    <div class="space-y-4">
      <div class="sap-card rounded-xl overflow-hidden border-l-4 border-l-[#0A6ED1]">
        <div class="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-brand">
              <span class="inline-flex items-center gap-1">${svgIcon('clock', 'w-4 h-4')} ${escapeHtml(shift.label)}</span>
              <span class="px-2 py-0.5 rounded bg-[#FEF3E8] text-[#E9730C] text-[10px]">${escapeHtml(shift.dayTypeLabel)}</span>
              <span class="px-2 py-0.5 rounded bg-[#EAF8F0] text-[#107E3E] text-[10px]">● LIVE <span class="tabular-nums" data-live-clock>${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB</span></span>
            </div>
            <div class="text-xs">Bertugas EWO: <strong>Grup ${shift.activeGroup}</strong> (${shiftList.length} MO: Kerja ${workingCount}, Ready ${standbyCount}) • Berikutnya (${shift.nextStart}): <strong>${shift.nextCode} (Grup ${shift.nextGroup})</strong></div>
          </div>
          <div class="flex flex-wrap gap-2">
            ${canRoster ? `<button onclick="navigateTo('admin_panel', 'roster')" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">⚙ Shift & MO</button>` : ''}
            ${canEwoAction('act_tv') ? `<button onclick="navigateTo('ewo_tv')" class="px-3 py-1.5 rounded-lg sap-shell text-white text-xs font-bold flex items-center gap-1">${svgIcon('tv', 'w-3.5 h-3.5')} Mode TV</button>` : ''}
          </div>
        </div>
        <div class="bg-[#F8FAFC] border-t px-3.5 py-2 flex flex-wrap justify-between gap-2 text-[11px] text-[#556B82]">
          <div><strong>Minggu Ini:</strong> S1=${shift.weekMap.S1} | S2=${shift.weekMap.S2} | S3=${shift.weekMap.S3}</div>
          <div><strong>Minggu Depan (3→2→1):</strong> S1=${shift.nextWeekMap.S1} | S2=${shift.nextWeekMap.S2} | S3=${shift.nextWeekMap.S3}</div>
        </div>
      </div>

      <div class="flex gap-1.5 overflow-x-auto pb-1">
        <button onclick="state.resourceFilter='DUTY'; renderCurrentView();" class="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${state.resourceFilter === 'DUTY' ? 'bg-[#354A5F] text-white' : 'bg-white border'}">Shift ${shift.activeGroup} (${shiftList.length}: Kerja ${workingCount}, Ready ${standbyCount})</button>
        <button onclick="state.resourceFilter='NS'; renderCurrentView();" class="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${state.resourceFilter === 'NS' ? 'bg-[#5D36FF] text-white' : 'bg-white border text-[#5D36FF]'}">Tim Project NS (${nsList.length})</button>
        <button onclick="state.resourceFilter='CUTI'; renderCurrentView();" class="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${state.resourceFilter === 'CUTI' ? 'bg-[#E9730C] text-white' : 'bg-white border'}">Cuti (${cutiList.length})</button>
        <button onclick="state.resourceFilter='OFF'; renderCurrentView();" class="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${state.resourceFilter === 'OFF' ? 'bg-[#6A6D70] text-white' : 'bg-white border'}">Off Shift (${offList.length})</button>
        <button onclick="state.resourceFilter='ALL'; renderCurrentView();" class="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${state.resourceFilter === 'ALL' ? 'bg-[#354A5F] text-white' : 'bg-white border'}">Semua (${all.length})</button>
      </div>

      ${state.resourceFilter === 'NS' ? `<div class="bg-[#F2EEFF] border border-[#D5C9FF] rounded-xl px-3.5 py-2.5 text-xs text-[#5D36FF] font-medium">ℹ Tim <strong>NS (Non-Shift)</strong> fokus mengerjakan <strong>MO Project &amp; Abnormality NS</strong> sehingga dipisahkan dari antrean rutin EWO.</div>` : ''}

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${shown.map(m => `
          <div class="sap-card rounded-xl p-3.5 border-l-4 flex flex-col justify-between gap-2.5 ${borderCls(m)}">
            <div>
              <div class="flex items-center justify-between gap-2"><div class="font-bold text-sm truncate">${escapeHtml(m.idUser)}</div>${dutyBadgeHtml(m)}</div>
              <div class="text-[11px] text-[#6A6D70] mt-0.5">Grup <strong>${m.grup}</strong> (${m.scheduledShift}) • Skill: <strong class="text-brand">${escapeHtml(m.skill)}</strong></div>
              ${m.job ? `<div class="mt-2 bg-[#EBF4FD] border border-[#B3D7FF] rounded-lg p-2.5 text-xs space-y-0.5"><div class="flex justify-between items-center"><strong>🔧 ${escapeHtml(m.job.namaMesin)}</strong><span class="font-mono font-bold text-[#BB0000] tabular-nums" data-timer-start="${m.job.currentShiftStart || m.job.startedAt}">${fmtDurationLive(m.job.currentShiftStart || m.job.startedAt)}</span></div><div class="text-[11px] text-[#556B82] truncate">${escapeHtml(m.job.bagianMesin)}</div></div>`
                : `<div class="mt-2 bg-[#F8FAFC] border border-[#ECEEF0] rounded-lg px-2.5 py-2 text-[11px] text-[#6A6D70]">${m.dutyState === 'NS_PROJECT' ? `📁 Fokus pekerjaan Project / Abnormality NS` : m.dutyState === 'OT_STANDBY' ? `🔄 OT ke Grup ${m.effectiveGrup}` : m.dutyState === 'CUTI' ? `📅 ${escapeHtml(m.ov.note || 'Cuti')}` : m.dutyState === 'OFF_SHIFT' ? `🏠 Jadwal: ${m.scheduledShift}` : '✓ Siap siaga di area'}</div>`}
            </div>
            <div class="pt-2 border-t border-[#ECEEF0] flex items-center justify-between text-[11px] text-[#6A6D70]">
              <span>Hari ini: <strong>${m.workload.count} tiket</strong> (${m.workload.minutes} mnt)</span>
              ${canRoster ? `<button onclick="openSingleMoStatus('${escapeAttr(m.idUser)}')" class="text-brand font-bold hover:underline">Edit MO</button>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
};

renderAll();
// =========================================================================
// PATCH: JAM KERJA NS (SEN-JUM 08-16, SABTU 08-13) + FIX KOTAK S3
// =========================================================================
const _origGetActiveShiftInfo = getActiveShiftInfo;
getActiveShiftInfo = function (targetDate = new Date()) {
  const info = _origGetActiveShiftInfo(targetDate);
  const cfg = state.shiftCfg || {};
  const nsWd = cfg.nsWeekdayHours || ['08:00', '16:00'];
  const nsSat = cfg.nsSatHours || ['08:00', '13:00'];
  const realDay = targetDate.getDay();
  const isSat = cfg.daySim === 'SATURDAY' ? true : cfg.daySim === 'WEEKDAY' ? false : (realDay === 6);
  const isSun = cfg.daySim === 'AUTO' && realDay === 0 && cfg.sundayOff;
  const curMin = targetDate.getHours() * 60 + targetDate.getMinutes();
  const nsRange = isSat ? nsSat : nsWd;
  const nsAuto = !isSun && isInTimeRange(curMin, nsRange[0], nsRange[1]);
  const nsOnDuty = (cfg.nsMode || 'AUTO') === 'AUTO' ? nsAuto : cfg.nsMode === 'ON';
  return { ...info, nsOnDuty, nsLabel: `${nsRange[0]}-${nsRange[1]}` };
};

const _origRenderCurrentView2 = renderCurrentView;
renderCurrentView = function () {
  _origRenderCurrentView2();
  if (state.currentView === 'admin_panel' && state.adminTab === 'roster') {
    const form = document.querySelector('#appContainer form[onsubmit="saveInlineShift(event)"]');
    if (!form) return;

    // 1. Pastikan kotak S3 Senin-Jumat punya 2 kolom (22:00 & 06:00)
    const s3a = document.getElementById('wdS3A');
    if (s3a && !document.getElementById('wdS3B')) {
      const endVal = (state.shiftCfg.weekdayHours?.S3?.[1]) || '06:00';
      s3a.insertAdjacentHTML('afterend', `<input id="wdS3B" type="time" value="${endVal}" class="sap-input px-1 py-1" />`);
    }

    // 2. Tambahkan kotak pengaturan Jam Kerja Tim NS (Non-Shift)
    if (!document.getElementById('nsHoursBox')) {
      const nsWd = state.shiftCfg.nsWeekdayHours || ['08:00', '16:00'];
      const nsSat = state.shiftCfg.nsSatHours || ['08:00', '13:00'];
      const nsMode = state.shiftCfg.nsMode || 'AUTO';
      const btn = form.querySelector('button[type="submit"]');
      if (btn) {
        btn.insertAdjacentHTML('beforebegin', `
          <div id="nsHoursBox" class="bg-[#F2EEFF]/70 border border-[#D5C9FF] rounded-xl p-3 space-y-2 text-[11px]">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-[#5D36FF]">Jam Kerja Tim Non-Shift (NS / Project)</span>
              <select id="inNsMode" class="border border-[#D5C9FF] bg-white rounded px-2 py-0.5 text-[11px] font-bold text-[#5D36FF]">
                <option value="AUTO" ${nsMode === 'AUTO' ? 'selected' : ''}>AUTO (Ikut Jam)</option>
                <option value="ON" ${nsMode === 'ON' ? 'selected' : ''}>Paksa Masuk</option>
                <option value="OFF" ${nsMode === 'OFF' ? 'selected' : ''}>Paksa Off</option>
              </select>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><span class="font-semibold block mb-1">Senin – Jumat</span><div class="flex gap-1"><input id="nsWdA" type="time" value="${nsWd[0]}" class="sap-input px-2 py-1" /><input id="nsWdB" type="time" value="${nsWd[1]}" class="sap-input px-2 py-1" /></div></div>
              <div><span class="font-semibold block mb-1">Sabtu</span><div class="flex gap-1"><input id="nsSatA" type="time" value="${nsSat[0]}" class="sap-input px-2 py-1" /><input id="nsSatB" type="time" value="${nsSat[1]}" class="sap-input px-2 py-1" /></div></div>
            </div>
          </div>
        `);
      }
    }
  }
};

saveInlineShift = function (e) {
  e.preventDefault();
  state.shiftCfg = {
    mode: document.getElementById('inScMode').value,
    daySim: document.getElementById('inDaySim').value,
    autoRotateWeekly: document.getElementById('inAutoRot').checked,
    autoHandoverOnShiftEnd: document.getElementById('inAutoHo').checked,
    anchorMonday: document.getElementById('inAnchorDate').value || fmtIsoDate(getMondayOfDate()),
    anchorMap: { S1: document.getElementById('inS1').value, S2: document.getElementById('inS2').value, S3: document.getElementById('inS3').value },
    nsMode: document.getElementById('inNsMode')?.value || 'AUTO',
    nsWeekdayHours: [document.getElementById('nsWdA')?.value || '08:00', document.getElementById('nsWdB')?.value || '16:00'],
    nsSatHours: [document.getElementById('nsSatA')?.value || '08:00', document.getElementById('nsSatB')?.value || '13:00'],
    weekdayHours: {
      S1: [document.getElementById('wdS1A').value, document.getElementById('wdS1B').value],
      S2: [document.getElementById('wdS2A').value, document.getElementById('wdS2B').value],
      S3: [document.getElementById('wdS3A').value, document.getElementById('wdS3B')?.value || '06:00']
    },
    satMode: document.getElementById('inSatMode').value,
    satHours: {
      S1: [document.getElementById('satS1A').value, document.getElementById('satS1B').value],
      S2: [document.getElementById('satS2A').value, document.getElementById('satS2B').value],
      S3: [document.getElementById('satS3A').value, document.getElementById('satS3B').value]
    },
    sundayOff: true
  };
  safeSet(KEYS.SHIFT, state.shiftCfg);
  pushToCloud('set_config', { key: 'shiftCfg', value: state.shiftCfg });
  reconcileShiftHandovers(true);
  renderAll();
  showToast('Jadwal Shift & Jam NS disimpan!');
};

renderAll();
// =========================================================================
// MODE PRODUKSI: SEMBUNYIKAN MENU TESTING SAAT DIPAKAI DI HP & PC
// Ubah ke false jika suatu saat ingin memunculkan lagi menu Testing
// =========================================================================
const PRODUCTION_MODE = true;

const _origRenderViewProd = renderCurrentView;
renderCurrentView = function () {
  _origRenderViewProd();
  if (PRODUCTION_MODE && (!state.currentUser || state.currentView === 'login')) {
    document.querySelectorAll('#appContainer details').forEach(d => {
      if ((d.textContent || '').includes('Testing Cepat')) {
        const box = d.closest('div.border-t');
        if (box) box.remove();
        else d.remove();
      }
    });
  }
};

const _origRenderChromeProd = renderChrome;
renderChrome = function () {
  _origRenderChromeProd();
  if (!PRODUCTION_MODE) return;
  const qs = document.getElementById('quickSwitchSelect');
  if (qs) qs.style.display = 'none';
  const qm = document.getElementById('quickSwitchMobile');
  if (qm && qm.parentElement) qm.parentElement.style.display = 'none';
  const csvBadge = document.getElementById('userCountBadge');
  if (csvBadge && csvBadge.closest('div.border-t')) {
    csvBadge.closest('div.border-t').style.display = isAdminNS() ? '' : 'none';
  }
};

renderAll();
// =========================================================================
// PATCH: MENU GANTI LOGO LUMAINT (UPLOAD GAMBAR / URL / INISIAL TEKS)
// Tampil otomatis di Login, Header Atas, TV Produksi & Favicon Browser
// =========================================================================
let _draftLogoUrl = null; // null = tidak berubah

function getBrandLogoData() {
  return {
    url: (state.themeCms.logoUrl || '').trim(),
    text: (state.themeCms.logoText || 'LM').trim().slice(0, 4) || 'LM'
  };
}

function setBoxToLogo(el, imgCls) {
  if (!el) return;
  const { url, text } = getBrandLogoData();
  el.setAttribute('data-lumaint-logo', '1');
  if (url) {
    el.classList.remove('btn-brand');
    el.style.background = 'rgba(255,255,255,0.95)';
    el.style.padding = '2px';
    el.innerHTML = `<img src="${escapeAttr(url)}" alt="Logo" class="${imgCls} object-contain rounded" />`;
  } else {
    el.classList.add('btn-brand');
    el.style.background = '';
    el.style.padding = '';
    el.textContent = text;
  }
}

function applyFavicon() {
  const { url } = getBrandLogoData();
  if (!url) return;
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = url;
}

function applyBrandLogoToDom() {
  // 1. Logo Header Atas (halaman Home)
  const hdrLogo = document.querySelector('#topBarLeft [data-lumaint-logo]') ||
    document.querySelector('#topBarLeft .w-7.h-7.btn-brand');
  setBoxToLogo(hdrLogo, 'w-full h-full');

  // 2. Logo Halaman Login
  const loginLogo = document.querySelector('#appContainer [data-lumaint-logo="1"].w-12') ||
    document.querySelector('#appContainer .w-12.h-12.btn-brand');
  setBoxToLogo(loginLogo, 'w-full h-full');

  // 3. Logo Display TV Produksi
  const tvLogo = document.querySelector('#appContainer [data-lumaint-logo="1"].w-10') ||
    document.querySelector('#appContainer .w-10.h-10.btn-brand');
  setBoxToLogo(tvLogo, 'w-full h-full');

  applyFavicon();
}

// Kompres logo tapi tetap menjaga transparansi PNG
function readLogoFilePreserveAlpha(file, maxSize = 320) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = e => {
      if (file.type === 'image/svg+xml' || (file.size <= 120000 && file.type === 'image/png')) {
        return res(e.target.result);
      }
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSize / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * s));
        c.height = Math.max(1, Math.round(img.height * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const outType = file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg';
        res(c.toDataURL(outType, 0.85));
      };
      img.onerror = rej;
      img.src = e.target.result;
    };
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

async function onCmsLogoUpload(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const dataUrl = await readLogoFilePreserveAlpha(f);
    _draftLogoUrl = dataUrl;
    const urlInput = document.getElementById('cmsLogoUrl');
    if (urlInput) urlInput.value = '';
    const prev = document.getElementById('cmsLogoPreview');
    if (prev) prev.innerHTML = `<img src="${dataUrl}" class="w-full h-full object-contain rounded" />`;
    showToast('Logo siap — klik "Simpan Tema & Teks"!', 'info');
  } catch {
    showToast('Gagal membaca file gambar logo.', 'error');
  }
}

function clearCmsLogo() {
  _draftLogoUrl = '';
  const urlInput = document.getElementById('cmsLogoUrl');
  if (urlInput) urlInput.value = '';
  const txt = document.getElementById('cmsLogoText')?.value.trim() || 'LM';
  const prev = document.getElementById('cmsLogoPreview');
  if (prev) prev.innerHTML = `<span class="font-extrabold text-sm text-white">${escapeHtml(txt.slice(0, 4))}</span>`;
  showToast('Logo dikembalikan ke teks — klik Simpan!', 'info');
}

const _origRenderChromeLogo = renderChrome;
renderChrome = function () {
  _origRenderChromeLogo();
  applyBrandLogoToDom();
};

const _origRenderViewLogo = renderCurrentView;
renderCurrentView = function () {
  _origRenderViewLogo();
  applyBrandLogoToDom();

  // Suntikkan kotak pengaturan Logo di tab Admin → Tema & Teks
  if (state.currentView === 'admin_panel' && state.adminTab === 'cms') {
    const form = document.querySelector('#appContainer form[onsubmit="saveThemeCms(event)"]');
    if (!form || document.getElementById('cmsLogoBox')) return;
    _draftLogoUrl = null;
    const { url, text } = getBrandLogoData();
    const previewHtml = url
      ? `<img src="${escapeAttr(url)}" class="w-full h-full object-contain rounded" />`
      : `<span class="font-extrabold text-sm text-white">${escapeHtml(text)}</span>`;
    form.insertAdjacentHTML('afterbegin', `
      <div id="cmsLogoBox" class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-xs uppercase text-[#354A5F]">Logo Aplikasi (Login, Header, TV &amp; Favicon)</span>
          <button type="button" onclick="clearCmsLogo()" class="text-[11px] font-bold text-[#BB0000] hover:underline">Reset ke Inisial</button>
        </div>
        <div class="flex flex-col sm:flex-row items-center gap-3">
          <div id="cmsLogoPreview" class="w-16 h-16 rounded-xl ${url ? 'bg-white border border-[#DDE2E7] p-1' : 'btn-brand'} flex items-center justify-center shrink-0 overflow-hidden shadow-sm">${previewHtml}</div>
          <div class="flex-1 w-full space-y-2 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label class="block text-[11px] font-semibold mb-1">Upload File Logo (PNG / JPG / SVG)</label>
                <input type="file" accept="image/*" onchange="onCmsLogoUpload(event)" class="block w-full text-[11px] text-[#6A6D70]" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold mb-1">Teks Inisial (jika tanpa gambar)</label>
                <input id="cmsLogoText" type="text" maxlength="4" value="${escapeAttr(text)}" placeholder="LM" class="sap-input px-2.5 py-1.5 text-xs font-bold uppercase" />
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-semibold mb-1">Atau Tempel URL Gambar Logo (opsional)</label>
              <input id="cmsLogoUrl" type="url" value="${url.startsWith('data:') ? '' : escapeAttr(url)}" placeholder="https://contoh.com/logo-perusahaan.png"
                oninput="if(this.value.trim()){ _draftLogoUrl=this.value.trim(); const p=document.getElementById('cmsLogoPreview'); if(p) p.innerHTML='<img src=&quot;'+escapeAttr(this.value.trim())+'&quot; class=&quot;w-full h-full object-contain rounded&quot; />'; }"
                class="sap-input px-2.5 py-1.5 text-xs" />
            </div>
          </div>
        </div>
      </div>
    `);
  }
};

saveThemeCms = async function (e) {
  e.preventDefault();
  const menuLabels = {};
  EWO_SUBMENUS_META.forEach(m => {
    menuLabels[m.id] = {
      label: document.getElementById('lbl_' + m.id).value.trim() || m.id,
      desc: document.getElementById('dsc_' + m.id).value.trim()
    };
  });

  // Tentukan logo final (upload ke Supabase Storage jika berupa file baru)
  let finalLogoUrl = state.themeCms.logoUrl || '';
  const urlField = (document.getElementById('cmsLogoUrl')?.value || '').trim();
  if (_draftLogoUrl === '') {
    finalLogoUrl = '';
  } else if (_draftLogoUrl && _draftLogoUrl.startsWith('data:image/')) {
    showToast('Mengupload logo ke Supabase...', 'info');
    finalLogoUrl = await uploadPhotoToSupabase(_draftLogoUrl, 'brand_logo');
  } else if (_draftLogoUrl) {
    finalLogoUrl = _draftLogoUrl;
  } else if (urlField) {
    finalLogoUrl = urlField;
  }
  const logoText = (document.getElementById('cmsLogoText')?.value || 'LM').trim().slice(0, 4).toUpperCase() || 'LM';

  state.themeCms = {
    companyName: document.getElementById('cmsComp').value.trim(),
    appTitle: document.getElementById('cmsAppTitle').value.trim(),
    appSubtitle: document.getElementById('cmsAppSub').value.trim(),
    tvTitle: document.getElementById('cmsTvTitle').value.trim(),
    tvAnnouncement: document.getElementById('cmsTvAnn').value.trim(),
    shellColor: document.getElementById('cmsShell').value,
    brandColor: document.getElementById('cmsBrand').value,
    tvBgColor: document.getElementById('cmsTvBg').value,
    logoUrl: finalLogoUrl,
    logoText,
    menuLabels
  };
  _draftLogoUrl = null;
  safeSet(KEYS.THEME, state.themeCms);
  pushToCloud('set_config', { key: 'themeCms', value: state.themeCms });
  renderAll();
  showToast('Logo, tema & teks berhasil diperbarui ke semua perangkat!');
};

renderAll();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
// =========================================================================
// PATCH: VERIFIKASI SELESAI OPERATOR UNTUK ABNORMALITY (SEPERTI EWO)
// MO Lapor Selesai -> WAITING_CONFIRMATION -> OP Verifikasi -> CLOSED
// =========================================================================
const _origAbnBadgeVerif = abnStatusBadge;
abnStatusBadge = function (st) {
  if (st === 'WAITING_CONFIRMATION') {
    return `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border text-[#E9730C] bg-[#FEF3E8] border-[#FAD4B4] whitespace-nowrap">Verifikasi OP</span>`;
  }
  return _origAbnBadgeVerif(st);
};

// Override Lapor Selesai MO Abnormality -> masuk Verifikasi OP dulu!
confirmAbnComplete = function (e, id) {
  e.preventDefault();
  if (!abnTempModalAfter) return showToast('Foto After wajib!', 'error');
  const t = state.abnTickets.find(x => x.id === id);
  if (!t) return;
  t.repairAction = document.getElementById('mAct').value.trim();
  t.sparepartUsed = document.getElementById('mPart').value.trim();
  t.fotoAfter = abnTempModalAfter;
  t.finishedAt = new Date().toISOString();
  t.status = 'WAITING_CONFIRMATION';
  t.rejectReason = '';
  safeSet(KEYS.ABN_TICKETS, state.abnTickets);
  pushToCloud('upsert_abn', t);
  pushNotif(`[VERIF ABN] ${t.id} (${t.bagianMesin}) selesai oleh ${t.executorName}. Mohon verifikasi.`, { targetUser: t.reporterName, targetGroup: t.grup });
  closeActionModal();
  renderAll();
  showToast('Terkirim ke Verifikasi Operator!');
};

window.abnVerifyClose = function (id) {
  const t = state.abnTickets.find(x => x.id === id);
  if (!t) return;
  t.status = 'CLOSED';
  t.closedAt = new Date().toISOString();
  t.verifiedAt = t.closedAt;
  safeSet(KEYS.ABN_TICKETS, state.abnTickets);
  pushToCloud('upsert_abn', t);
  pushNotif(`[CLOSED ABN] ${t.id} (${t.bagianMesin}) diverifikasi selesai oleh ${t.reporterName}.`, { targetUser: t.executorName, targetGroup: t.grup });
  renderAll();
  showToast(`Tiket ${t.id} diverifikasi & CLOSED!`);
};

window.openAbnRejectVerifyModal = function (id) {
  const t = state.abnTickets.find(x => x.id === id);
  if (!t) return;
  document.getElementById('actionModalContent').innerHTML = `
    <div class="px-4 py-3 bg-[#BB0000] text-white flex justify-between items-center text-xs font-bold">
      <span>Tolak Hasil Perbaikan — ${t.id}</span>
      <button onclick="closeActionModal()" class="px-2">✕</button>
    </div>
    <form onsubmit="confirmAbnRejectVerify(event, '${t.id}')" class="p-4 space-y-3 text-xs">
      <p class="text-[#6A6D70]">Tiket dikembalikan ke MO <strong>${escapeHtml(t.executorName || '-')}</strong> untuk diperbaiki ulang.</p>
      <textarea id="abnRejWhy" required rows="2" placeholder="Alasan belum sesuai *" class="sap-input p-2.5"></textarea>
      <button type="submit" class="w-full py-2.5 bg-[#BB0000] text-white rounded-lg font-bold">Kembalikan ke MO</button>
    </form>
  `;
  document.getElementById('actionModal').classList.remove('hidden');
};

window.confirmAbnRejectVerify = function (e, id) {
  e.preventDefault();
  const t = state.abnTickets.find(x => x.id === id);
  if (!t) return;
  t.rejectReason = document.getElementById('abnRejWhy').value.trim();
  t.status = t.isProject ? 'IN_PROGRESS_PROJECT' : 'IN_PROGRESS_MO';
  t.finishedAt = '';
  safeSet(KEYS.ABN_TICKETS, state.abnTickets);
  pushToCloud('upsert_abn', t);
  pushNotif(`[TOLAK OP ABN] ${t.id}: ${t.rejectReason}`, { targetUser: t.executorName, targetGroup: t.executorGrup || t.grup });
  closeActionModal();
  renderAll();
  showToast('Dikembalikan ke MO untuk dicek ulang.', 'info');
};

// Tampilkan kotak "Menunggu Verifikasi Operator" paling atas di Abnormality -> Status Tiket
const _origViewAbnStatus = viewAbnStatusTracker;
viewAbnStatusTracker = function () {
  const u = state.currentUser;
  const needVerify = state.abnTickets.filter(t => t.status === 'WAITING_CONFIRMATION');
  const topHtml = needVerify.length ? `
    <div class="mb-4 space-y-2.5">
      <div class="text-xs font-bold text-[#E9730C] uppercase">✔ Menunggu Verifikasi Selesai Operator (${needVerify.length})</div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${needVerify.map(t => {
          const canVerif = u && (u.idUser === t.reporterName || isAdminNS(u));
          const btns = canVerif
            ? `<button onclick="openAbnRejectVerifyModal('${t.id}')" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] text-xs font-bold">Belum Sesuai</button>
               <button onclick="abnVerifyClose('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">Verifikasi Selesai (Close)</button>`
            : `<span class="text-[11px] text-[#6A6D70]">Menunggu verifikasi ${escapeHtml(t.reporterName)}</span>`;
          const extra = `
            <div class="text-[11px] bg-[#EAF8F0] text-[#107E3E] p-1.5 rounded mt-1">
              <strong>MO (${escapeHtml(t.executorName || '-')}):</strong> ${escapeHtml(t.repairAction)} • Part: ${escapeHtml(t.sparepartUsed)}
            </div>
            ${t.fotoAfter ? `<img src="${t.fotoAfter}" onclick="viewPhotoLightbox('${escapeAttr(t.fotoAfter)}','After ${t.id}')" class="mt-1.5 h-20 w-full object-cover rounded border border-[#107E3E] cursor-zoom-in" />` : ''}
          `;
          return renderAbnCard(t, btns, extra);
        }).join('')}
      </div>
    </div>
  ` : '';
  return topHtml + _origViewAbnStatus();
};

// Hitung badge merah Abnormality Operator juga dari tiket WAITING_CONFIRMATION miliknya
const _origGetAllBadgesVerif = getAllBadges;
getAllBadges = function () {
  const b = _origGetAllBadgesVerif();
  const u = state.currentUser;
  if (!u) return b;
  const roleKey = getNormalizedRole(u);
  const myVerif = state.abnTickets.filter(t => t.status === 'WAITING_CONFIRMATION' && t.reporterName === u.idUser).length;
  const allVerif = state.abnTickets.filter(t => t.status === 'WAITING_CONFIRMATION').length;
  if (roleKey === 'OPERATOR') {
    b.abn_status = myVerif;
    b.abnormality = myVerif;
  } else if (roleKey === 'ADMIN') {
    b.abn_status = allVerif;
    b.abnormality = (b.abnormality || 0) + allVerif;
  }
  return b;
};

renderAll();
// =========================================================================
// FITUR JALUR 2: BANNER INSTALL PASTI MUNCUL (HYBRID PWA PROMPT)
// =========================================================================
let deferredInstallPrompt = null;

// Tangkap sinyal jika Chrome sudah menyediakannya
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

function isAppAlreadyInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches ||
         window.navigator.standalone === true;
}

function showPwaInstallBanner() {
  // Jika aplikasi sudah di-install dan dibuka dari layar utama, jangan tampilkan lagi
  if (isAppAlreadyInstalled()) return;
  if (sessionStorage.getItem('pwa_banner_dismissed')) return;
  if (document.getElementById('pwaInstallBanner')) return;

  const banner = document.createElement('div');
  banner.id = 'pwaInstallBanner';
  banner.className = 'fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-96 bg-white border border-[#DDE2E7] shadow-2xl rounded-2xl p-4 z-50 flex flex-col gap-3';
  banner.innerHTML = `
    <div class="flex items-center gap-3">
      <img src="icon-192.png" alt="LUMAINT" class="w-12 h-12 rounded-xl object-contain shadow-sm bg-slate-50 border border-slate-100 shrink-0" />
      <div class="flex-1 min-w-0">
        <h4 class="font-bold text-xs text-[#22262A] leading-tight">Pasang Aplikasi LUMAINT</h4>
        <p class="text-[11px] text-[#6A6D70] mt-0.5 leading-snug">Jadikan aplikasi di layar HP agar layar penuh & notifikasi aktif.</p>
      </div>
      <button onclick="dismissPwaBanner()" class="text-slate-400 hover:text-slate-600 text-sm font-bold px-1.5 py-0.5">✕</button>
    </div>
    <div class="flex items-center gap-2">
      <button onclick="triggerPwaInstall()" class="flex-1 py-2.5 rounded-xl bg-[#0A6ED1] hover:bg-[#085CAF] text-white text-xs font-bold shadow text-center active:scale-95 transition">
        📲 Install Sekarang
      </button>
      <button onclick="dismissPwaBanner()" class="py-2.5 px-3 rounded-xl bg-[#F3F5F7] text-slate-600 text-xs font-semibold hover:bg-slate-200">
        Nanti
      </button>
    </div>
  `;
  document.body.appendChild(banner);
}

async function triggerPwaInstall() {
  if (deferredInstallPrompt) {
    // Jalur A: Panggil pop-up install resmi Google
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    dismissPwaBanner();
  } else {
    // Jalur B: Jika Chrome belum melepas sinyal otomatis, tampilkan panduan 2 langkah yang sangat mudah
    const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
    showInstallGuideModal(isIos);
  }
}

function showInstallGuideModal(isIos) {
  let modal = document.getElementById('pwaGuideModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pwaGuideModal';
    modal.className = 'fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 shadow-2xl">
        <div class="flex justify-between items-center border-b pb-2">
          <h3 class="font-bold text-xs text-[#354A5F]">Cara Pasang di Layar HP</h3>
          <button onclick="document.getElementById('pwaGuideModal').remove()" class="font-bold text-slate-400 text-sm px-2">✕</button>
        </div>
        <div class="text-xs space-y-2.5 text-[#22262A]">
          ${isIos ? `
            <div class="flex gap-2.5 items-start">
              <span class="w-5 h-5 rounded-full bg-[#EBF4FD] text-[#0A6ED1] font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
              <span>Ketuk ikon <strong>Share</strong> (kotak panah ke atas di bagian bawah Safari).</span>
            </div>
            <div class="flex gap-2.5 items-start">
              <span class="w-5 h-5 rounded-full bg-[#EBF4FD] text-[#0A6ED1] font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
              <span>Pilih menu <strong>"Add to Home Screen"</strong> (Tambahkan ke Layar Utama).</span>
            </div>
          ` : `
            <div class="flex gap-2.5 items-start">
              <span class="w-5 h-5 rounded-full bg-[#EBF4FD] text-[#0A6ED1] font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
              <span>Ketuk tombol <strong>titik tiga (⋮)</strong> di pojok kanan atas Chrome.</span>
            </div>
            <div class="flex gap-2.5 items-start">
              <span class="w-5 h-5 rounded-full bg-[#EBF4FD] text-[#0A6ED1] font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
              <span>Pilih menu <strong>"Install aplikasi"</strong> atau <strong>"Tambahkan ke Layar utama"</strong>.</span>
            </div>
          `}
        </div>
        <button onclick="document.getElementById('pwaGuideModal').remove()" class="w-full py-2.5 rounded-xl bg-[#0A6ED1] text-white text-xs font-bold">
          Saya Mengerti
        </button>
      </div>
    `;
    document.body.appendChild(modal);
  }
}

function dismissPwaBanner() {
  const banner = document.getElementById('pwaInstallBanner');
  if (banner) banner.remove();
  sessionStorage.setItem('pwa_banner_dismissed', '1');
}

window.addEventListener('appinstalled', () => {
  dismissPwaBanner();
  if (typeof showToast === 'function') {
    showToast('Aplikasi LUMAINT berhasil dipasang!', 'success');
  }
});

// PASTI MUNCULKAN BANNER setelah halaman terbuka 1 detik
window.addEventListener('load', () => {
  setTimeout(showPwaInstallBanner, 1000);
});
// =========================================================================
// FITUR NAVIGASI HP NATIVE (TOMBOL KEMBALI HP MUNDUR HALAMAN ALA WHATSAPP)
// =========================================================================
(function () {
  let isNavigatingFromHistory = false;
  let lastHomeBackPress = 0;

  // 1. Inisialisasi riwayat awal browser saat aplikasi dibuka
  window.addEventListener('load', () => {
    const cur = typeof state !== 'undefined' && state.currentUser ? state.currentView : 'login';
    history.replaceState({ view: cur, root: true }, '', location.pathname + '#' + cur);
  });

  // 2. Cegat fungsi navigateTo agar setiap pindah menu tercatat di riwayat tombol kembali HP
  if (typeof navigateTo === 'function') {
    const _origNavigateTo = navigateTo;
    navigateTo = function (view, extra = null) {
      if (!isNavigatingFromHistory && typeof state !== 'undefined' && state.currentView !== view) {
        history.pushState({ view: view, extra: extra }, '', location.pathname + '#' + view);
      }
      _origNavigateTo(view, extra);
    };
  }

  // 3. Catat riwayat saat ada pop-up / modal / zoom foto yang terbuka
  function observeModalOpen(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    const observer = new MutationObserver(() => {
      if (!el.classList.contains('hidden')) {
        history.pushState({ isModal: true, modalId: modalId }, '', location.hash);
      }
    });
    observer.observe(el, { attributes: true, attributeFilter: ['class'] });
  }

  window.addEventListener('DOMContentLoaded', () => {
    observeModalOpen('actionModal');
    observeModalOpen('authModal');
  });

  // 4. Tangkap pencetan tombol KEMBALI dari HP (Tombol Navigasi / Usap Samping)
  window.addEventListener('popstate', (e) => {
    // A. Prioritas 1: Jika ada Pop-up Aksi / Zoom Foto terbuka, tutup pop-up-nya dulu!
    const actionModal = document.getElementById('actionModal');
    if (actionModal && !actionModal.classList.contains('hidden')) {
      actionModal.classList.add('hidden');
      return;
    }

    // B. Prioritas 2: Jika ada menu Profil / Ganti Akun terbuka, tutup menunya dulu!
    const authModal = document.getElementById('authModal');
    if (authModal && !authModal.classList.contains('hidden')) {
      authModal.classList.add('hidden');
      return;
    }

    // C. Prioritas 3: Jika panel lonceng notifikasi terbuka, tutup dulu!
    const notifPanel = document.getElementById('notifPanel');
    if (notifPanel && !notifPanel.classList.contains('hidden')) {
      notifPanel.classList.add('hidden');
      return;
    }

    if (typeof state === 'undefined' || !state.currentUser) return;

    // D. Prioritas 4: Jika berada di Menu Utama (Home), aktifkan "Tekan Sekali Lagi untuk Keluar"
    if (state.currentView === 'home' || state.currentView === 'login') {
      const now = Date.now();
      if (now - lastHomeBackPress < 2000) {
        // Pengguna menekan kembali 2x berturut-turut -> izinkan keluar aplikasi
        history.back();
      } else {
        lastHomeBackPress = now;
        if (typeof showToast === 'function') {
          showToast('Tekan sekali lagi untuk keluar aplikasi', 'info');
        }
        // Tahan agar aplikasi tidak langsung menutup
        history.pushState({ view: 'home', root: true }, '', location.pathname + '#home');
      }
      return;
    }

    // E. Prioritas 5: Mundur satu langkah ke menu induknya
    isNavigatingFromHistory = true;
    if (e.state && e.state.view) {
      navigateTo(e.state.view, e.state.extra || null);
    } else {
      const parentTarget = typeof getBackTarget === 'function' ? getBackTarget(state.currentView) : 'home';
      navigateTo(parentTarget || 'home');
    }
    isNavigatingFromHistory = false;
  });
})();