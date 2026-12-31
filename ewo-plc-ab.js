// =========================================================================
// LUMAINT — KONEKTOR PLC ALLEN-BRADLEY / HMI WEINTEK (LAN BRIDGE -> EWO)
// File: ewo-plc-ab.js (ATMO Modbus TCP Aware + Live Status + Anti-Duplikat)
// =========================================================================
(function () {
  if (typeof state === 'undefined') return;

  const PLC_KEY = 'lumaint_ewo_plc_ab_v1';
  const PLC_LOG_KEY = 'lumaint_ewo_plc_ab_logs_v1';
  const PLC_SEEN_KEY = 'lumaint_ewo_plc_seen_v1';

  const DEFAULT_BRIDGE_URL = (typeof location !== 'undefined' && location.port === '8787')
    ? location.origin
    : 'http://127.0.0.1:8787';

  const DEFAULT_PLC_CFG = {
    enabled: true,
    transport: 'HTTP_POLL', // 'WS' | 'HTTP_POLL'
    bridgeUrl: DEFAULT_BRIDGE_URL,
    pollIntervalSec: 2,
    plcIp: '10.9.1.119',
    slot: 0,
    autoCreateEwo: true,
    requireAckBeforeEwo: false,
    dedupWindowMin: 15,
    tags: [
      {
        id: 'TAG-XF05-ALM',
        tagName: 'Line05.Alarm.RotaryStop',
        machineName: 'XIANFEI 5',
        bagianMesin: 'Filling Nozzle',
        problemCat: 'Pneumatik / Hidrolik',
        urgency: 'High',
        description: 'Alarm PLC / HMI Weintek: Rotary Valve / Nozzle Stop',
        active: true,
        lastValue: 0,
        lastTriggeredAt: ''
      },
      {
        id: 'TAG-MX72-TRIP',
        tagName: 'Mixer72.Fault.VFD_Overload',
        machineName: 'Mixer 7.2',
        bagianMesin: 'Mechanical Seal',
        problemCat: 'Elektrikal / PLC',
        urgency: 'Medium',
        description: 'Fault PLC / HMI Weintek: VFD Overload / Trip',
        active: true,
        lastValue: 0,
        lastTriggeredAt: ''
      }
    ]
  };

  function loadSeenState() {
    const saved = safeGet(PLC_SEEN_KEY, { eventIds: [], incidentKeys: [] });
    return {
      eventIds: Array.isArray(saved?.eventIds) ? saved.eventIds.slice(0, 500) : [],
      incidentKeys: Array.isArray(saved?.incidentKeys) ? saved.incidentKeys.slice(0, 500) : []
    };
  }

  window.PLC_AB = window.PLC_AB || {
    cfg: (() => {
      const saved = safeGet(PLC_KEY, null);
      if (!saved || typeof saved !== 'object') return JSON.parse(JSON.stringify(DEFAULT_PLC_CFG));
      return {
        ...DEFAULT_PLC_CFG,
        ...saved,
        tags: Array.isArray(saved.tags) && saved.tags.length ? saved.tags : JSON.parse(JSON.stringify(DEFAULT_PLC_CFG.tags))
      };
    })(),
    logs: safeGet(PLC_LOG_KEY, []),
    seen: loadSeenState(),
    runtime: {
      connected: false,
      lastPing: '',
      lastError: '',
      modeLabel: 'Standby',
      machines: []
    },
    ws: null,
    timer: null,
    activeTriggers: new Map()
  };

  function savePlcLocal() {
    safeSet(PLC_KEY, PLC_AB.cfg);
    safeSet(PLC_LOG_KEY, (PLC_AB.logs || []).slice(0, 100));
    safeSet(PLC_SEEN_KEY, {
      eventIds: (PLC_AB.seen?.eventIds || []).slice(0, 500),
      incidentKeys: (PLC_AB.seen?.incidentKeys || []).slice(0, 500)
    });
  }

  function markEventSeen(eventId, incidentKey) {
    if (eventId && !PLC_AB.seen.eventIds.includes(eventId)) {
      PLC_AB.seen.eventIds.unshift(eventId);
      if (PLC_AB.seen.eventIds.length > 500) PLC_AB.seen.eventIds.length = 500;
    }
    if (incidentKey && !PLC_AB.seen.incidentKeys.includes(incidentKey)) {
      PLC_AB.seen.incidentKeys.unshift(incidentKey);
      if (PLC_AB.seen.incidentKeys.length > 500) PLC_AB.seen.incidentKeys.length = 500;
    }
  }

  function pushPlcLog(level, tagName, message, ewoId = '') {
    PLC_AB.logs.unshift({
      id: 'PLC-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5).toUpperCase(),
      time: new Date().toISOString(),
      level,
      tagName: tagName || '-',
      message,
      ewoId
    });
    if (PLC_AB.logs.length > 100) PLC_AB.logs = PLC_AB.logs.slice(0, 100);
    savePlcLocal();
  }

  function plcEsc(s) {
    return typeof escapeHtml === 'function' ? escapeHtml(s) : String(s || '');
  }
  function plcEscAttr(s) {
    return typeof escapeAttr === 'function' ? escapeAttr(s) : String(s || '').replace(/"/g, '&quot;');
  }

  function getEffectiveBridgeUrl() {
    const raw = String(PLC_AB.cfg.bridgeUrl || '').trim().replace(/\/+$/, '');
    if (typeof location !== 'undefined' && location.port === '8787' && (!raw || raw.includes('127.0.0.1:8787') || raw.includes('localhost:8787'))) {
      return location.origin;
    }
    return raw || DEFAULT_BRIDGE_URL;
  }

  function resolveReporterName(rd, hmiIp) {
    const nik = String(rd.nik || '').trim();
    if (nik && Array.isArray(state.users)) {
      const matchedUser = state.users.find(u => String(u.password || '').trim() === nik);
      if (matchedUser) return `${matchedUser.idUser} (${nik})`;
    }
    if (rd.reporterName) return String(rd.reporterName);
    if (nik) return `NIK ${nik}`;
    return `ATMO HMI (${hmiIp || PLC_AB.cfg.plcIp})`;
  }

  function createEwoFromPlcAlarm(payload, rawValue) {
    const shift = typeof getActiveShiftInfo === 'function' ? getActiveShiftInfo() : { code: 'S1', activeGroup: 'A' };
    const shiftCode = shift.code === 'OFF' ? 'S1' : shift.code;
    const grup = shift.activeGroup === '-' ? 'A' : shift.activeGroup;
    const id = typeof nextEwoId === 'function' ? nextEwoId() : ('EWO-ATMO-' + Date.now());
    const nowIso = new Date().toISOString();

    const targetMachine = payload.machineName || 'XIANFEI 5';
    const mMatch = (state.machines || []).find(m => m.nama.toLowerCase() === String(targetMachine).toLowerCase()) || {
      nama: targetMachine,
      bagian: payload.bagianMesin || 'Unit Mesin'
    };

    const hmiIp = payload.hmiIp || PLC_AB.cfg.plcIp;
    const reasonLabel = payload.reasonLabel || payload.description || `Alarm ${payload.tagName}`;
    const reasonCodeTxt = payload.reasonId !== null && payload.reasonId !== undefined ? ` • Kode ${payload.reasonId}` : '';
    const incTxt = payload.noIncident ? ` • Inc #${payload.noIncident}` : '';
    const reporterName = resolveReporterName(payload, hmiIp);

    const ticket = {
      id,
      source: 'ATMO_SERVER', // Memakai badge ungu "ATMO" bawaan index.html
      plcIp: hmiIp,
      plcTag: payload.tagName,
      plcValue: rawValue,
      incidentKey: payload.incidentKey || '',
      noIncident: payload.noIncident || 0,
      reasonId: payload.reasonId ?? null,
      reasonLabel,
      nik: payload.nik || '',
      shiftCode,
      reportedAt: nowIso,
      reporterName,
      grup,
      namaMesin: mMatch.nama,
      bagianMesin: payload.bagianMesin || mMatch.bagian || 'Unit Mesin',
      machineCond: (state.ewoParams?.kondisiMesin?.[0]) || 'Stop Total (Line Stop)',
      problemCat: payload.problemCat || 'Mekanikal',
      deskripsi: `[ATMO ${hmiIp}${reasonCodeTxt}${incTxt}] ${reasonLabel}`,
      fotoBefore: typeof makeImg === 'function' ? makeImg(`ATMO: ${mMatch.nama}`, '#5D36FF', '#0F172A') : '',
      penangananAwal: `Auto-captured dari HMI Weintek (${hmiIp}${payload.nik ? ' • NIK ' + payload.nik : ''})`,
      urgency: payload.urgency || 'High',
      status: 'WAITING',
      mainExecutor: '',
      assistExecutors: [],
      assignedBy: '',
      startedAt: '',
      currentShiftStart: '',
      finishedAt: '',
      verifiedAt: '',
      handoverLogs: [],
      rootCauseCat: '',
      rootCause: '',
      repairType: '',
      repairAction: '',
      sparepartUsed: '',
      fotoAfter: ''
    };

    state.ewoTickets.unshift(ticket);
    if (typeof KEYS !== 'undefined') safeSet(KEYS.EWO_TICKETS, state.ewoTickets);
    if (typeof pushToCloud === 'function') pushToCloud('upsert_ewo', ticket);
    if (typeof pushNotif === 'function') {
      pushNotif(`[ATMO ${ticket.urgency}] ${ticket.namaMesin}: ${reasonLabel} (${id})`, { targetGroup: grup });
    }
    return ticket;
  }

  window.plcHandleIncomingReadings = function (readings) {
    if (!Array.isArray(readings) || !readings.length) return;
    const dedupMs = (Number(PLC_AB.cfg.dedupWindowMin) || 15) * 60 * 1000;
    const nowMs = Date.now();
    let createdCount = 0;

    // Proses dari yang terlama ke terbaru agar urutan tiket rapi
    const ordered = readings.slice().reverse();

    ordered.forEach(rd => {
      const tName = String(rd.tagName || rd.tag || '').trim();
      if (!tName) return;
      const val = rd.value;
      const isAlarm = val === true || val === 1 || String(val).toUpperCase() === 'TRUE' || String(val).toUpperCase() === 'ALARM';

      const eventId = rd.eventId || '';
      const incidentKey = rd.incidentKey || '';
      const isAtmoEvent = rd.source === 'MODBUS_HMI' || rd.source === 'HTTP_PUSH' || Boolean(eventId);

      // Update nilai terakhir pada tabel tag manual bila cocok
      const manualTag = (PLC_AB.cfg.tags || []).find(t => t.tagName.toLowerCase() === tName.toLowerCase());
      if (manualTag) {
        manualTag.lastValue = val;
        if (!manualTag.active) return;
      }

      if (!isAlarm) return;

      // Deduplikasi ketat berbasis Event ID & Incident Key (mencegah tiket ganda!)
      if (isAtmoEvent) {
        if (eventId && PLC_AB.seen.eventIds.includes(eventId)) return;
        const alreadyInTickets = incidentKey && (state.ewoTickets || []).some(t => t.incidentKey === incidentKey);
        if ((incidentKey && PLC_AB.seen.incidentKeys.includes(incidentKey)) || alreadyInTickets) {
          markEventSeen(eventId, incidentKey);
          pushPlcLog('SKIP', tName, `Duplikat diabaikan (${incidentKey}).`);
          return;
        }

        // Hormati flag autoEwo dari atmo-mapping.json (kode RESET / GUDANG PENUH / dll.)
        if (rd.autoEwo === false) {
          markEventSeen(eventId, incidentKey);
          pushPlcLog('SKIP', tName, `Non-EWO (${rd.reasonId ?? '-'}: ${rd.reasonLabel || '-'}) dicatat tanpa bikin tiket.`);
          return;
        }
      } else {
        const prevMs = PLC_AB.activeTriggers.get(tName) || 0;
        const hasOpenSameTag = (state.ewoTickets || []).some(
          t => t.status !== 'CLOSED' && t.plcTag === tName && (nowMs - new Date(t.reportedAt || 0).getTime()) < dedupMs
        );
        if (nowMs - prevMs < dedupMs || hasOpenSameTag) {
          pushPlcLog('SKIP', tName, `Alarm aktif (val=${val}) diabaikan (dedup ${PLC_AB.cfg.dedupWindowMin} mnt).`);
          return;
        }
        PLC_AB.activeTriggers.set(tName, nowMs);
      }

      const payload = {
        tagName: tName,
        eventId,
        incidentKey,
        hmiIp: rd.hmiIp || PLC_AB.cfg.plcIp,
        machineName: rd.machineName || (manualTag && manualTag.machineName) || 'XIANFEI 5',
        bagianMesin: rd.bagianMesin || (manualTag && manualTag.bagianMesin) || 'Unit Mesin',
        problemCat: rd.problemCat || (manualTag && manualTag.problemCat) || 'Mekanikal',
        urgency: rd.urgency || (manualTag && manualTag.urgency) || 'High',
        reasonId: rd.reasonId ?? null,
        reasonLabel: rd.reasonLabel || (manualTag && manualTag.description) || `Alarm ${tName}`,
        noIncident: rd.noIncident || 0,
        nik: rd.nik || '',
        reporterName: rd.reporterName || ''
      };

      if (manualTag) manualTag.lastTriggeredAt = new Date().toISOString();

      if (PLC_AB.cfg.autoCreateEwo && !PLC_AB.cfg.requireAckBeforeEwo) {
        const tkt = createEwoFromPlcAlarm(payload, val);
        if (isAtmoEvent) markEventSeen(eventId, incidentKey);
        createdCount++;
        pushPlcLog('EWO_CREATED', tName, `${payload.machineName} • ${payload.reasonLabel} (NIK: ${payload.nik || '-'}) -> ${tkt.id}`, tkt.id);
      } else {
        if (isAtmoEvent) markEventSeen(eventId, incidentKey);
        pushPlcLog('ALARM_PENDING', tName, `${payload.machineName} • ${payload.reasonLabel} ditahan (mode tahan / auto-EWO mati).`);
      }
    });

    savePlcLocal();
    if (createdCount > 0) {
      if (typeof showToast === 'function') showToast(`${createdCount} tiket EWO otomatis terbit dari HMI!`);
      if (state.currentView === 'ewo_plc') {
        updatePlcLiveBoxes();
      } else if (typeof renderAll === 'function' && (typeof isUserEditingForm !== 'function' || !isUserEditingForm())) {
        renderAll();
      } else if (typeof renderChrome === 'function') {
        renderChrome();
      }
    }
  };

  async function pollHttpBridgeOnce(manual = false) {
    const base = getEffectiveBridgeUrl();
    if (!base) {
      PLC_AB.runtime.connected = false;
      PLC_AB.runtime.lastError = 'Bridge URL kosong';
      return;
    }
    try {
      const resp = await fetch(`${base}/api/plc/read?mode=atmo&ip=${encodeURIComponent(PLC_AB.cfg.plcIp || '')}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const json = await resp.json();
      PLC_AB.runtime.connected = true;
      PLC_AB.runtime.lastPing = new Date().toISOString();
      PLC_AB.runtime.lastError = '';
      PLC_AB.runtime.machines = Array.isArray(json.machines) ? json.machines : [];
      const onlineCnt = PLC_AB.runtime.machines.filter(m => m.online).length;
      const enabledCnt = PLC_AB.runtime.machines.filter(m => m.enabled).length;
      PLC_AB.runtime.modeLabel = enabledCnt > 0
        ? `Bridge Online • HMI ${onlineCnt}/${enabledCnt}`
        : 'LAN Bridge Online';

      const events = Array.isArray(json.events) && json.events.length
        ? json.events
        : (Array.isArray(json.readings) ? json.readings : []);
      if (events.length) plcHandleIncomingReadings(events);

      if (manual && typeof showToast === 'function') showToast(`Terhubung! HMI online: ${onlineCnt}/${enabledCnt}`);
      if (state.currentView === 'ewo_plc') updatePlcLiveBoxes();
    } catch (err) {
      PLC_AB.runtime.connected = false;
      PLC_AB.runtime.lastError = String(err && err.message ? err.message : err);
      PLC_AB.runtime.modeLabel = 'LAN Bridge Offline';
      if (manual && typeof showToast === 'function') showToast('Gagal konek LAN Bridge: ' + PLC_AB.runtime.lastError, 'error');
      if (state.currentView === 'ewo_plc') updatePlcLiveBoxes();
    }
  }

  window.plcConnectBridge = function (manual = false) {
    plcDisconnectBridge();
    const base = getEffectiveBridgeUrl();
    if (!base) {
      if (manual && typeof showToast === 'function') showToast('Masukkan URL LAN Bridge terlebih dahulu.', 'error');
      return;
    }
    if (PLC_AB.cfg.transport === 'WS') {
      const wsUrl = base.replace(/^http/i, 'ws');
      try {
        const ws = new WebSocket(wsUrl);
        PLC_AB.ws = ws;
        ws.onopen = () => {
          PLC_AB.runtime.connected = true;
          PLC_AB.runtime.lastPing = new Date().toISOString();
          PLC_AB.runtime.lastError = '';
          PLC_AB.runtime.modeLabel = 'WebSocket Connected';
          ws.send(JSON.stringify({ type: 'subscribe', ip: PLC_AB.cfg.plcIp, slot: PLC_AB.cfg.slot, tags: PLC_AB.cfg.tags }));
          if (manual && typeof showToast === 'function') showToast('WebSocket terhubung!');
          if (state.currentView === 'ewo_plc') updatePlcLiveBoxes();
        };
        ws.onmessage = ev => {
          try {
            const msg = JSON.parse(ev.data);
            if (Array.isArray(msg.readings)) plcHandleIncomingReadings(msg.readings);
            else if (msg.tagName) plcHandleIncomingReadings([msg]);
          } catch {}
        };
        ws.onerror = () => {
          PLC_AB.runtime.connected = false;
          PLC_AB.runtime.lastError = 'WebSocket error / jaringan LAN tidak terjangkau';
          PLC_AB.runtime.modeLabel = 'WS Error';
          if (state.currentView === 'ewo_plc') updatePlcLiveBoxes();
        };
        ws.onclose = () => {
          PLC_AB.runtime.connected = false;
          PLC_AB.runtime.modeLabel = 'Disconnected';
          if (state.currentView === 'ewo_plc') updatePlcLiveBoxes();
        };
      } catch (err) {
        PLC_AB.runtime.lastError = String(err);
      }
      return;
    }

    const sec = Math.max(1, Math.min(60, Number(PLC_AB.cfg.pollIntervalSec) || 2));
    pollHttpBridgeOnce(manual);
    PLC_AB.timer = setInterval(() => pollHttpBridgeOnce(false), sec * 1000);
  };

  window.plcDisconnectBridge = function () {
    if (PLC_AB.timer) { clearInterval(PLC_AB.timer); PLC_AB.timer = null; }
    if (PLC_AB.ws) { try { PLC_AB.ws.close(); } catch {} PLC_AB.ws = null; }
    PLC_AB.runtime.connected = false;
    PLC_AB.runtime.modeLabel = 'Disconnected';
  };

  window.plcResetSeenCache = function () {
    PLC_AB.seen = { eventIds: [], incidentKeys: [] };
    PLC_AB.activeTriggers.clear();
    savePlcLocal();
    pushPlcLog('INFO', 'CACHE', 'Cache anti-duplikat direset manual.');
    updatePlcLiveBoxes();
    if (typeof showToast === 'function') showToast('Cache dedup direset.');
  };

  window.plcSimulateAlarm = function (idx = 0) {
    const t = (PLC_AB.cfg.tags || [])[idx];
    if (!t) return;
    PLC_AB.activeTriggers.delete(t.tagName);
    plcHandleIncomingReadings([{
      tagName: t.tagName,
      value: 1,
      eventId: 'SIM-' + Date.now(),
      incidentKey: 'SIM_' + Date.now(),
      source: 'MODBUS_HMI',
      hmiIp: PLC_AB.cfg.plcIp,
      machineName: t.machineName,
      bagianMesin: t.bagianMesin,
      problemCat: t.problemCat,
      urgency: t.urgency,
      reasonLabel: t.description,
      autoEwo: true
    }]);
    updatePlcLiveBoxes();
  };

  window.plcSaveConfigForm = function (e) {
    if (e) e.preventDefault();
    if (typeof isAdminNS === 'function' && !isAdminNS()) {
      return showToast('Hanya Admin yang dapat mengubah konfigurasi PLC.', 'error');
    }
    PLC_AB.cfg.enabled = Boolean(document.getElementById('plcEnabled')?.checked);
    PLC_AB.cfg.transport = document.getElementById('plcTransport')?.value || 'HTTP_POLL';
    PLC_AB.cfg.bridgeUrl = (document.getElementById('plcBridgeUrl')?.value || '').trim();
    PLC_AB.cfg.pollIntervalSec = Math.max(1, Number(document.getElementById('plcPollSec')?.value) || 2);
    PLC_AB.cfg.plcIp = (document.getElementById('plcIp')?.value || '').trim();
    PLC_AB.cfg.slot = Number(document.getElementById('plcSlot')?.value) || 0;
    PLC_AB.cfg.autoCreateEwo = Boolean(document.getElementById('plcAutoEwo')?.checked);
    PLC_AB.cfg.requireAckBeforeEwo = Boolean(document.getElementById('plcReqAck')?.checked);
    PLC_AB.cfg.dedupWindowMin = Number(document.getElementById('plcDedupMin')?.value) || 15;
    savePlcLocal();
    if (PLC_AB.cfg.enabled) plcConnectBridge(true);
    else plcDisconnectBridge();
    updatePlcLiveBoxes();
    showToast('Konfigurasi PLC/HMI disimpan!');
  };

  window.plcAddTagRow = function (e) {
    if (e) e.preventDefault();
    if (typeof isAdminNS === 'function' && !isAdminNS()) return;
    const tagName = (document.getElementById('plcNewTag')?.value || '').trim();
    const machineName = (document.getElementById('plcNewMachine')?.value || '').trim();
    const bagianMesin = (document.getElementById('plcNewBagian')?.value || '').trim();
    const urgency = document.getElementById('plcNewUrgency')?.value || 'High';
    const description = (document.getElementById('plcNewDesc')?.value || '').trim();
    if (!tagName || !machineName) return showToast('Tag PLC & Nama Mesin wajib diisi.', 'error');

    PLC_AB.cfg.tags.push({
      id: 'TAG-' + Date.now().toString(36).toUpperCase(),
      tagName,
      machineName,
      bagianMesin: bagianMesin || 'Unit PLC',
      problemCat: 'Elektrikal / PLC',
      urgency,
      description: description || `Alarm PLC ${tagName}`,
      active: true,
      lastValue: 0,
      lastTriggeredAt: ''
    });
    savePlcLocal();
    renderEwoPlcIntoContainer();
    showToast('Tag PLC ditambahkan.');
  };

  window.plcRemoveTagRow = function (idx) {
    if (typeof isAdminNS === 'function' && !isAdminNS()) return;
    PLC_AB.cfg.tags.splice(idx, 1);
    savePlcLocal();
    renderEwoPlcIntoContainer();
  };

  function renderLiveMachinesHtml() {
    const list = PLC_AB.runtime.machines || [];
    if (!list.length) {
      return `<div class="p-3 rounded-lg bg-[#F8FAFC] border text-[#6A6D70] text-xs">Belum ada data mesin dari Bridge. Pastikan <code>node weintek-bridge-atmo.js</code> sedang berjalan.</div>`;
    }
    return `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${list.map(m => {
          const d = m.data;
          const badge = !m.enabled
            ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F3F5F7] text-[#6A6D70] border">NONAKTIF</span>`
            : m.online
              ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]">ONLINE</span>`
              : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FDECEC] text-[#BB0000] border border-[#F5B7B7]">OFFLINE</span>`;
          return `
            <div class="border rounded-xl p-3 bg-[#F8FAFC] space-y-1.5 text-xs border-l-4 ${!m.enabled ? 'border-l-slate-300 opacity-75' : m.online ? (d && d.statusMesin === 0 ? 'border-l-[#BB0000]' : 'border-l-[#107E3E]') : 'border-l-[#BB0000]'}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-[#354A5F]">${plcEsc(m.namaMesin)} <span class="font-normal text-[#6A6D70]">(${plcEsc(m.area || m.id)})</span></span>
                ${badge}
              </div>
              <div class="text-[11px] font-mono text-[#556B82]">${plcEsc(m.ip)}:${plcEsc(m.port)} • Unit ${plcEsc(m.unitId)}</div>
              ${d ? `
                <div class="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  <div class="bg-white border rounded px-2 py-1">Status: <strong class="${d.statusMesin === 0 ? 'text-[#BB0000]' : 'text-[#107E3E]'}">${d.statusMesin === 0 ? 'MATI (0)' : 'JALAN (1)'}</strong></div>
                  <div class="bg-white border rounded px-2 py-1">Inc #: <strong class="font-mono">${plcEsc(d.noIncident)}</strong></div>
                  <div class="bg-white border rounded px-2 py-1 col-span-2">Reason: <strong>${plcEsc(d.reasonCode)} — ${plcEsc(d.reasonLabel)}</strong> ${d.autoEwo ? '<span class="text-[#107E3E] font-bold">[Auto-EWO]</span>' : '<span class="text-[#6A6D70]">[Non-EWO]</span>'}</div>
                  <div class="bg-white border rounded px-2 py-1">NIK: <strong class="font-mono">${plcEsc(d.nik || '-')}</strong></div>
                  <div class="bg-white border rounded px-2 py-1">ONS Kirim: <strong class="font-mono">${plcEsc(d.onsToDatabase)}</strong></div>
                </div>
              ` : `<div class="text-[11px] text-[#6A6D70]">Menunggu pembacaan register pertama...</div>`}
              ${m.lastError ? `<div class="text-[10.5px] text-[#BB0000] font-semibold">${plcEsc(m.lastError)}</div>` : ''}
              ${m.lastPollAt ? `<div class="text-[10px] text-[#6A6D70]">Poll terakhir: ${typeof fmtDate === 'function' ? fmtDate(m.lastPollAt) : m.lastPollAt}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderLogsHtml() {
    return PLC_AB.logs.length ? PLC_AB.logs.map(l => `
      <div class="px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <span class="px-1.5 py-0.5 rounded text-[9px] font-bold mr-1 ${l.level === 'EWO_CREATED' ? 'bg-[#EAF8F0] text-[#107E3E]' : l.level === 'SKIP' ? 'bg-[#F3F5F7] text-[#6A6D70]' : 'bg-[#FEF3E8] text-[#E9730C]'}">${plcEsc(l.level)}</span>
          <span class="font-mono font-bold text-brand">${plcEsc(l.tagName)}</span>
          <span class="text-[#22262A]">— ${plcEsc(l.message)}</span>
        </div>
        <span class="text-[10px] text-[#6A6D70] shrink-0">${typeof fmtDate === 'function' ? fmtDate(l.time) : l.time}</span>
      </div>
    `).join('') : `<div class="p-4 text-center text-[#6A6D70]">Belum ada log trigger.</div>`;
  }

  function updatePlcLiveBoxes() {
    const rt = PLC_AB.runtime;
    const badge = document.getElementById('plcRuntimeBadge');
    if (badge) {
      badge.textContent = rt.modeLabel;
      badge.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${rt.connected ? 'bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]' : 'bg-[#F3F5F7] text-[#6A6D70] border'}`;
    }
    const errBox = document.getElementById('plcRuntimeErr');
    if (errBox) {
      errBox.textContent = rt.lastError ? `Error: ${rt.lastError}` : '';
      errBox.classList.toggle('hidden', !rt.lastError);
    }
    const card = document.getElementById('plcStatusCard');
    if (card) {
      card.classList.toggle('border-l-[#107E3E]', rt.connected);
      card.classList.toggle('border-l-[#0A6ED1]', !rt.connected);
    }
    const machBox = document.getElementById('plcLiveMachinesBox');
    if (machBox) machBox.innerHTML = renderLiveMachinesHtml();
    const logBox = document.getElementById('plcLogsBox');
    if (logBox) logBox.innerHTML = renderLogsHtml();
    const logCnt = document.getElementById('plcLogsCount');
    if (logCnt) logCnt.textContent = String(PLC_AB.logs.length);
  }

  window.viewEwoPlcConnector = function () {
    const cfg = PLC_AB.cfg;
    const rt = PLC_AB.runtime;
    const machNames = [...new Set((state.machines || []).map(m => m.nama).filter(Boolean))].sort();

    return `
      <div class="space-y-4">
        <div id="plcStatusCard" class="sap-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border-l-4 ${rt.connected ? 'border-l-[#107E3E]' : 'border-l-[#0A6ED1]'}">
          <div class="space-y-1 text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-extrabold text-sm text-[#354A5F]">HMI Weintek (Modbus TCP Read-Only) → EWO Otomatis</span>
              <span id="plcRuntimeBadge" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${rt.connected ? 'bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]' : 'bg-[#F3F5F7] text-[#6A6D70] border'}">${plcEsc(rt.modeLabel)}</span>
            </div>
            <div class="text-[#556B82]">Bridge: <span class="font-mono">${plcEsc(getEffectiveBridgeUrl())}</span> • Default IP: <strong class="font-mono">${plcEsc(cfg.plcIp)}</strong></div>
            <div id="plcRuntimeErr" class="text-[#BB0000] font-semibold ${rt.lastError ? '' : 'hidden'}">${rt.lastError ? 'Error: ' + plcEsc(rt.lastError) : ''}</div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="plcConnectBridge(true)" class="px-3.5 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">↻ Test / Konek</button>
            <button type="button" onclick="plcResetSeenCache()" class="px-3 py-2 rounded-lg border border-[#E9730C] text-[#E9730C] bg-[#FEF3E8] text-xs font-bold">Reset Dedup</button>
            <button type="button" onclick="plcDisconnectBridge(); updatePlcLiveBoxes();" class="px-3 py-2 rounded-lg border text-xs font-bold">Putus</button>
          </div>
        </div>

        <div class="sap-card rounded-xl p-4 space-y-3 text-xs">
          <div class="font-bold text-xs uppercase text-[#354A5F] border-b pb-2">Monitoring Register Live HMI (dari machines-config.json)</div>
          <div id="plcLiveMachinesBox">${renderLiveMachinesHtml()}</div>
        </div>

        <form onsubmit="plcSaveConfigForm(event)" class="sap-card rounded-xl p-4 space-y-3 text-xs">
          <div class="font-bold text-xs uppercase text-[#354A5F] border-b pb-2">Pengaturan Jaringan &amp; Otomatisasi EWO</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label class="font-semibold block mb-1">IP Default HMI</label><input id="plcIp" value="${plcEscAttr(cfg.plcIp)}" class="sap-input px-3 py-2 font-mono" /></div>
            <div><label class="font-semibold block mb-1">Slot CPU (Opsional)</label><input id="plcSlot" type="number" min="0" max="16" value="${cfg.slot}" class="sap-input px-3 py-2 tabular-nums" /></div>
            <div><label class="font-semibold block mb-1">Protokol Bridge</label><select id="plcTransport" class="sap-input px-2.5 py-2"><option value="HTTP_POLL" ${cfg.transport === 'HTTP_POLL' ? 'selected' : ''}>HTTP REST Polling</option><option value="WS" ${cfg.transport === 'WS' ? 'selected' : ''}>WebSocket (ws://)</option></select></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="sm:col-span-2"><label class="font-semibold block mb-1">URL LAN Bridge Gateway Lokal</label><input id="plcBridgeUrl" value="${plcEscAttr(cfg.bridgeUrl)}" placeholder="http://127.0.0.1:8787" class="sap-input px-3 py-2 font-mono" /></div>
            <div><label class="font-semibold block mb-1">Interval Poll (detik)</label><input id="plcPollSec" type="number" min="1" max="60" value="${cfg.pollIntervalSec}" class="sap-input px-3 py-2 tabular-nums" /></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div><label class="font-semibold block mb-1">Dedup Alarm Manual (menit)</label><input id="plcDedupMin" type="number" min="1" max="240" value="${cfg.dedupWindowMin}" class="sap-input px-3 py-2 tabular-nums" /></div>
            <label class="flex items-center gap-2 font-semibold pt-5 cursor-pointer"><input id="plcEnabled" type="checkbox" ${cfg.enabled ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" /> Aktifkan Konektor</label>
            <label class="flex items-center gap-2 font-semibold pt-5 cursor-pointer"><input id="plcAutoEwo" type="checkbox" ${cfg.autoCreateEwo ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> Auto-Buat Tiket EWO</label>
          </div>
          <label class="flex items-center gap-2 font-semibold cursor-pointer"><input id="plcReqAck" type="checkbox" ${cfg.requireAckBeforeEwo ? 'checked' : ''} class="w-4 h-4 accent-[#E9730C]" /> Tahan dulu (catat di log saja, tidak langsung buat EWO)</label>
          <button type="submit" class="px-4 py-2.5 rounded-lg btn-brand font-bold">Simpan Konfigurasi</button>
        </form>

        <div class="sap-card rounded-xl p-4 space-y-2 text-xs">
          <div class="font-bold text-xs uppercase text-[#354A5F]">Log Trigger Terbaru (<span id="plcLogsCount">${PLC_AB.logs.length}</span>)</div>
          <div id="plcLogsBox" class="divide-y border rounded-lg max-h-60 overflow-y-auto bg-[#F8FAFC]">${renderLogsHtml()}</div>
        </div>

        <div class="sap-card rounded-xl p-4 space-y-3 text-xs">
          <div class="font-bold text-xs uppercase text-[#354A5F] border-b pb-2">Tag Manual / Simulasi Uji (${cfg.tags.length})</div>
          <form onsubmit="plcAddTagRow(event)" class="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input id="plcNewTag" placeholder="Tag (misal: Line05.Alm)" class="sap-input px-2.5 py-2 font-mono" />
            <select id="plcNewMachine" class="sap-input px-2.5 py-2">
              <option value="">-- Pilih Mesin --</option>
              ${machNames.map(n => `<option value="${plcEscAttr(n)}">${plcEsc(n)}</option>`).join('')}
            </select>
            <input id="plcNewBagian" placeholder="Bagian Mesin" class="sap-input px-2.5 py-2" />
            <select id="plcNewUrgency" class="sap-input px-2.5 py-2"><option>High</option><option>Medium</option><option>Low</option></select>
            <button type="submit" class="py-2 px-3 rounded-lg bg-[#354A5F] text-white font-bold">+ Tambah Tag</button>
          </form>
          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-left border-collapse">
              <thead class="bg-[#F5F6F7] border-b text-[10.5px] uppercase text-[#556B82]">
                <tr><th class="p-2.5">Tag</th><th class="p-2.5">Mesin &amp; Bagian</th><th class="p-2.5">Urgency</th><th class="p-2.5">Nilai Terakhir</th><th class="p-2.5 text-right">Aksi</th></tr>
              </thead>
              <tbody class="divide-y">
                ${cfg.tags.map((t, i) => `
                  <tr>
                    <td class="p-2.5 font-mono font-bold text-brand">${plcEsc(t.tagName)}</td>
                    <td class="p-2.5"><strong>${plcEsc(t.machineName)}</strong> • ${plcEsc(t.bagianMesin)}</td>
                    <td class="p-2.5">${plcEsc(t.urgency)}</td>
                    <td class="p-2.5 font-mono">${plcEsc(t.lastValue ?? 0)}</td>
                    <td class="p-2.5 text-right space-x-1">
                      <button type="button" onclick="plcSimulateAlarm(${i})" class="px-2 py-1 rounded bg-[#FEF3E8] border border-[#E9730C] text-[#E9730C] font-bold text-[10px]">Simulasi Alarm</button>
                      <button type="button" onclick="plcRemoveTagRow(${i})" class="px-2 py-1 rounded border border-[#BB0000] text-[#BB0000] font-bold text-[10px]">Hapus</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  };

  function renderEwoPlcIntoContainer() {
    const el = document.getElementById('appContainer');
    if (el && state.currentUser && state.currentView === 'ewo_plc') {
      el.innerHTML = window.viewEwoPlcConnector();
      return true;
    }
    return false;
  }

  window.openEwoPlc = function () {
    state.currentView = 'ewo_plc';
    if (typeof renderChrome === 'function') renderChrome();
    renderEwoPlcIntoContainer();
    pollHttpBridgeOnce(false);
  };

  function installPlcHooks() {
    if (typeof window.viewEwoMenu === 'function' && !window.viewEwoMenu.__plcWrapped) {
      const orig = window.viewEwoMenu;
      const wrapped = function () {
        const html = orig.apply(this, arguments);
        if (html.includes("navigateTo('ewo_plc')") || html.includes('openEwoPlc()')) return html;
        const plcBtn = `<button type="button" onclick="openEwoPlc()" class="px-3 py-1.5 rounded-lg border border-[#0A6ED1] bg-[#EBF4FD] text-brand text-xs font-bold flex items-center gap-1">${typeof svgIcon === 'function' ? svgIcon('cpu', 'w-3.5 h-3.5') : ''} PLC / HMI Weintek</button>`;
        if (/<div class="flex gap-2">/.test(html)) {
          return html.replace(/<div class="flex gap-2">/, `<div class="flex flex-wrap gap-2">${plcBtn}`);
        }
        return plcBtn + html;
      };
      wrapped.__plcWrapped = true;
      window.viewEwoMenu = wrapped;
    }

    if (typeof window.getBackTarget === 'function' && !window.getBackTarget.__plcWrapped) {
      const orig = window.getBackTarget;
      const wrapped = function (v) {
        if (v === 'ewo_plc') return 'ewo_menu';
        return orig.apply(this, arguments);
      };
      wrapped.__plcWrapped = true;
      window.getBackTarget = wrapped;
    }

    if (typeof window.renderChrome === 'function' && !window.renderChrome.__plcWrapped) {
      const orig = window.renderChrome;
      const wrapped = function () {
        orig.apply(this, arguments);
        if (state.currentUser && state.currentView === 'ewo_plc') {
          const left = document.getElementById('topBarLeft');
          if (left) {
            left.innerHTML = `
              <button type="button" onclick="navigateTo('ewo_menu')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${typeof svgIcon === 'function' ? svgIcon('back', 'w-4 h-4') : '←'}</button>
              <button type="button" onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${typeof svgIcon === 'function' ? svgIcon('home', 'w-4 h-4') : '⌂'}</button>
              <div class="min-w-0 leading-tight pl-1"><div class="font-bold text-sm truncate">PLC / HMI Weintek (LAN Bridge)</div><div class="text-[10px] text-slate-300 truncate">Integrasi Modbus TCP Read-Only &amp; Auto-EWO</div></div>
            `;
          }
        }
      };
      wrapped.__plcWrapped = true;
      window.renderChrome = wrapped;
    }

    if (typeof window.renderCurrentView === 'function' && !window.renderCurrentView.__plcWrapped) {
      const orig = window.renderCurrentView;
      const wrapped = function () {
        if (state.currentUser && state.currentView === 'ewo_plc') {
          if (renderEwoPlcIntoContainer()) return;
        }
        return orig.apply(this, arguments);
      };
      wrapped.__plcWrapped = true;
      window.renderCurrentView = wrapped;
    }

    if (state.currentUser && state.currentView === 'ewo_plc') {
      const el = document.getElementById('appContainer');
      if (el && (el.innerHTML.includes('404') || !el.innerHTML.includes('Monitoring Register Live HMI'))) {
        if (typeof window.renderChrome === 'function') window.renderChrome();
        renderEwoPlcIntoContainer();
      }
    }
  }

  installPlcHooks();
  document.addEventListener('DOMContentLoaded', installPlcHooks);
  window.addEventListener('load', installPlcHooks);

  let guardTicks = 0;
  const guardTimer = setInterval(() => {
    installPlcHooks();
    guardTicks++;
    if (guardTicks >= 20) clearInterval(guardTimer);
  }, 400);

  setTimeout(() => {
    if (PLC_AB.cfg.enabled && getEffectiveBridgeUrl()) {
      plcConnectBridge(false);
    }
  }, 1200);
})();