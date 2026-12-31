// =========================================================================
// LUMAINT — WEINTEK HMI MODBUS TCP BRIDGE (STRICT READ-ONLY FC03)
// File: weintek-bridge-atmo.js
// Jalankan di folder LUMAINT WEBAPP: node weintek-bridge-atmo.js
// =========================================================================
const express = require('express');
const cors = require('cors');
const net = require('net');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 8787;

// Header Private Network Access agar tetap aman jika dibuka dari origin lokal/HTTPS
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  next();
});
app.use(cors());
app.use(express.json());

// Lindungi file backend & konfigurasi internal agar tidak ikut ter-serve ke browser
app.use((req, res, next) => {
  if (/^\/(weintek-bridge|machines-config\.json|package(-lock)?\.json)/i.test(req.path)) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }
  next();
});

// -------------------------------------------------------------------------
// 1. Load & Hot-Reload atmo-mapping.json
// -------------------------------------------------------------------------
const mappingPath = path.join(__dirname, 'atmo-mapping.json');
let mappingData = { meta: {}, reasons: {}, users: {} };

function loadMapping() {
  try {
    if (fs.existsSync(mappingPath)) {
      mappingData = JSON.parse(fs.readFileSync(mappingPath, 'utf8'));
    }
  } catch (err) {
    console.error('[ATMO-MAPPING] Gagal memuat atmo-mapping.json:', err.message);
  }
}

loadMapping();
if (fs.existsSync(mappingPath)) {
  fs.watchFile(mappingPath, { interval: 2000 }, () => {
    console.log('[ATMO-MAPPING] Perubahan terdeteksi, memuat ulang...');
    loadMapping();
  });
}

// -------------------------------------------------------------------------
// 2. Load machines-config.json (fallback ke bench test 10.9.1.119:8000)
// -------------------------------------------------------------------------
const configPath = path.join(__dirname, 'machines-config.json');
const DEFAULT_MACHINES_CONFIG = {
  pollIntervalMs: 1000,
  requestTimeoutMs: 2000,
  reconnectDelayMs: 3000,
  triggerOnStopWithoutOns: false,
  emitActiveOnStartup: false,
  machines: [
    {
      id: 'HMI-BENCH-119',
      enabled: true,
      ip: '10.9.1.119',
      port: 8000,
      unitId: 1,
      machineCode: 'XF05',
      namaMesin: 'XIANFEI 5',
      area: 'Bench Test MT8071iP',
      startAddr: 0,
      quantity: 20,
      dintWordSwap: true,
      stringByteSwap: true,
      registers: {
        statusMesin: 0,
        reasonCode: 2,
        noIncident: 4,
        onsToDatabase: 6,
        nikStart: 10,
        nikWords: 10
      }
    }
  ]
};

function loadMachinesConfig() {
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return {
        ...DEFAULT_MACHINES_CONFIG,
        ...parsed,
        machines: Array.isArray(parsed.machines) && parsed.machines.length
          ? parsed.machines
          : DEFAULT_MACHINES_CONFIG.machines
      };
    }
    console.warn('[CONFIG] machines-config.json belum ada, memakai default 10.9.1.119:8000');
  } catch (err) {
    console.error('[CONFIG] Gagal membaca machines-config.json:', err.message);
  }
  return DEFAULT_MACHINES_CONFIG;
}

const machinesConfig = loadMachinesConfig();
const latestReadings = new Map();
const eventLogs = [];
const MAX_EVENT_LOGS = 200;

function recordEvent(ev) {
  latestReadings.set(ev.tagName, ev);
  eventLogs.unshift(ev);
  if (eventLogs.length > MAX_EVENT_LOGS) eventLogs.length = MAX_EVENT_LOGS;
}

// -------------------------------------------------------------------------
// 3. Helper Enrichment (Cocokkan kode reason & NIK dari atmo-mapping.json)
// -------------------------------------------------------------------------
function enrichPayload(payload = {}) {
  const reasonIdRaw = payload.reasonId !== undefined && payload.reasonId !== null ? String(payload.reasonId) : '';
  const nik = payload.nik !== undefined && payload.nik !== null ? String(payload.nik).trim() : '';
  const reasonCfg = reasonIdRaw !== '' && mappingData.reasons ? mappingData.reasons[reasonIdRaw] : null;
  const userCfg = nik && mappingData.users ? mappingData.users[nik] : null;

  const machineName =
    payload.machineName ||
    (mappingData.meta && mappingData.meta.namaMesin) ||
    'XIANFEI 5';

  const bagianMesin =
    payload.bagianMesin ||
    (reasonCfg && reasonCfg.bagianMesin) ||
    'Unit Mesin';

  const urgency =
    payload.urgency ||
    (reasonCfg && reasonCfg.urgency) ||
    'High';

  const problemCat =
    payload.problemCat ||
    (reasonCfg && reasonCfg.problemCat) ||
    'Mekanikal';

  const reasonLabel =
    payload.reasonLabel ||
    (reasonCfg && reasonCfg.content) ||
    (reasonIdRaw !== '' ? `Reason Kode ${reasonIdRaw} (Belum di-map)` : (payload.tagName || 'Alarm HMI'));

  const autoEwo =
    payload.autoEwo !== undefined
      ? Boolean(payload.autoEwo)
      : reasonCfg
        ? Boolean(reasonCfg.autoEwo)
        : (Number(reasonIdRaw) > 0);

  const hmiIp = payload.hmiIp || '';
  const reporterName =
    payload.reporterName ||
    (userCfg ? `${userCfg.nama} (${nik})` : nik ? `NIK ${nik}` : `HMI ${machineName}${hmiIp ? ' (' + hmiIp + ')' : ''}`);

  const tagName =
    payload.tagName ||
    (reasonCfg && reasonCfg.plcTag) ||
    (mappingData.meta && mappingData.meta.plcTag) ||
    'XianFei_8.Val_Reason_DT';

  const noIncident = Number(payload.noIncident || 0);
  const nowIso = new Date().toISOString();
  const eventId = payload.eventId || `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const incidentKey = payload.incidentKey || (noIncident > 0 && hmiIp ? `${hmiIp}_INC_${noIncident}` : `${hmiIp || 'PUSH'}_${eventId}`);

  return {
    eventId,
    incidentKey,
    triggerType: payload.triggerType || 'PUSH',
    source: payload.source || 'MODBUS_HMI',
    hmiId: payload.hmiId || '',
    hmiIp,
    hmiPort: payload.hmiPort || null,
    machineCode: payload.machineCode || (mappingData.meta && mappingData.meta.machineCode) || '',
    tagName,
    value: payload.value !== undefined ? Number(payload.value) : 1,
    statusMesin: payload.statusMesin !== undefined ? Number(payload.statusMesin) : 0,
    reasonId: reasonIdRaw !== '' ? Number(reasonIdRaw) : null,
    reasonLabel,
    noIncident,
    onsToDatabase: payload.onsToDatabase !== undefined ? Number(payload.onsToDatabase) : 1,
    nik: nik || '',
    reporterName,
    machineName,
    bagianMesin,
    problemCat,
    urgency,
    autoEwo,
    updatedAt: nowIso
  };
}

// -------------------------------------------------------------------------
// 4. Native Modbus TCP Collector (STRICT READ-ONLY: Function Code 0x03)
// -------------------------------------------------------------------------
function buildReadHoldingRegs(txId, unitId, startAddr, qty) {
  const b = Buffer.alloc(12);
  b.writeUInt16BE(txId & 0xffff, 0);
  b.writeUInt16BE(0x0000, 2); // Modbus TCP Protocol ID
  b.writeUInt16BE(6, 4);      // Length
  b.writeUInt8(unitId & 0xff, 6);
  b.writeUInt8(0x03, 7);      // STRICT READ-ONLY: FC03 Read Holding Registers
  b.writeUInt16BE(startAddr & 0xffff, 8);
  b.writeUInt16BE(qty & 0xffff, 10);
  return b;
}

function decodeInt32(regs, offset, wordSwap) {
  if (offset < 0 || offset + 1 >= regs.length) return 0;
  const high = wordSwap ? regs[offset + 1] : regs[offset];
  const low = wordSwap ? regs[offset] : regs[offset + 1];
  const b = Buffer.alloc(4);
  b.writeUInt16BE(high & 0xffff, 0);
  b.writeUInt16BE(low & 0xffff, 2);
  return b.readInt32BE(0);
}

function decodeAscii(regs, offset, wordCount, byteSwap) {
  if (offset < 0 || offset >= regs.length) return '';
  const safeCount = Math.max(0, Math.min(wordCount, regs.length - offset));
  const b = Buffer.alloc(safeCount * 2);
  for (let i = 0; i < safeCount; i++) {
    const val = regs[offset + i] & 0xffff;
    if (byteSwap) b.writeUInt16LE(val, i * 2);
    else b.writeUInt16BE(val, i * 2);
  }
  return b.toString('ascii').replace(/\0/g, '').replace(/[^\x20-\x7E]/g, '').trim();
}

const machineStates = [];

function startMachineCollector(mCfg) {
  const mState = {
    cfg: mCfg,
    online: false,
    lastPollAt: '',
    lastChangeAt: '',
    lastError: '',
    last: null,
    downStartedAtMs: null,
    lastEmittedKey: '',
    txId: 1,
    waiting: false,
    consecutiveTimeouts: 0,
    recvBuf: Buffer.alloc(0),
    socket: null,
    pollTimer: null,
    reqTimer: null,
    reconnectTimer: null
  };
  machineStates.push(mState);

  if (!mCfg.enabled) {
    mState.lastError = 'Dinonaktifkan di machines-config.json';
    return;
  }

  const startAddr = Number(mCfg.startAddr) || 0;
  const quantity = Number(mCfg.quantity) || 20;
  const regMap = mCfg.registers || {
    statusMesin: 0,
    reasonCode: 2,
    noIncident: 4,
    onsToDatabase: 6,
    nikStart: 10,
    nikWords: 10
  };
  const pollMs = Math.max(500, Number(mCfg.pollIntervalMs || machinesConfig.pollIntervalMs) || 1000);
  const timeoutMs = Math.max(800, Number(mCfg.requestTimeoutMs || machinesConfig.requestTimeoutMs) || 2000);
  const reconnectMs = Math.max(1000, Number(mCfg.reconnectDelayMs || machinesConfig.reconnectDelayMs) || 3000);

  function evaluateRead(regs) {
    const idx = (addr) => addr - startAddr;
    const statusMesin = regs[idx(regMap.statusMesin)] ?? 0;
    const reasonCode = decodeInt32(regs, idx(regMap.reasonCode), Boolean(mCfg.dintWordSwap));
    const noIncident = decodeInt32(regs, idx(regMap.noIncident), Boolean(mCfg.dintWordSwap));
    const onsToDatabase = decodeInt32(regs, idx(regMap.onsToDatabase), Boolean(mCfg.dintWordSwap));
    const nik = decodeAscii(regs, idx(regMap.nikStart), Number(regMap.nikWords) || 10, Boolean(mCfg.stringByteSwap));

    const curr = { statusMesin, reasonCode, noIncident, onsToDatabase, nik };
    const nowIso = new Date().toISOString();
    mState.online = true;
    mState.lastPollAt = nowIso;
    mState.lastError = '';
    mState.consecutiveTimeouts = 0;

    const prev = mState.last;
    const changed = !prev ||
      prev.statusMesin !== curr.statusMesin ||
      prev.reasonCode !== curr.reasonCode ||
      prev.noIncident !== curr.noIncident ||
      prev.onsToDatabase !== curr.onsToDatabase ||
      prev.nik !== curr.nik;

    if (changed) {
      mState.lastChangeAt = nowIso;
      const rCfg = mappingData.reasons ? mappingData.reasons[String(curr.reasonCode)] : null;
      console.log(
        `[${new Date().toLocaleTimeString('id-ID')}] [${mCfg.ip}] status=${curr.statusMesin} reason=${curr.reasonCode}${rCfg ? ' (' + rCfg.content + ')' : ''} inc=${curr.noIncident} nik="${curr.nik}" ons=${curr.onsToDatabase}`
      );
    }

    if (!prev) {
      if (curr.statusMesin === 0) mState.downStartedAtMs = Date.now();
      mState.last = curr;
      if (!machinesConfig.emitActiveOnStartup) return;
    }

    if (prev && prev.statusMesin === 1 && curr.statusMesin === 0) {
      mState.downStartedAtMs = Date.now();
    } else if (prev && prev.statusMesin === 0 && curr.statusMesin === 1) {
      mState.downStartedAtMs = null;
      mState.lastEmittedKey = '';
      console.log(`[${new Date().toLocaleTimeString('id-ID')}] [${mCfg.ip}] Mesin kembali RUNNING.`);
    }

    const onsRising = prev
      ? (prev.onsToDatabase === 0 && curr.onsToDatabase === 1)
      : (curr.onsToDatabase === 1 && machinesConfig.emitActiveOnStartup);
    const newIncWhileOns = prev && curr.onsToDatabase === 1 && curr.noIncident > 0 && curr.noIncident !== prev.noIncident;
    const stopWithReason = prev && Boolean(machinesConfig.triggerOnStopWithoutOns) && prev.statusMesin === 1 && curr.statusMesin === 0 && curr.reasonCode > 0;

    let triggerType = '';
    if (onsRising) triggerType = 'ONS_RISING';
    else if (newIncWhileOns) triggerType = 'NEW_INCIDENT';
    else if (stopWithReason) triggerType = 'STOP_WITH_REASON';

    if (triggerType) {
      const incidentKey = curr.noIncident > 0
        ? `${mCfg.ip}_INC_${curr.noIncident}`
        : `${mCfg.ip}_TS_${mState.downStartedAtMs || Date.now()}_R${curr.reasonCode}`;

      if (incidentKey === mState.lastEmittedKey) {
        console.log(`[SKIP-DUP] [${mCfg.ip}] ${incidentKey} sudah diproses.`);
      } else {
        const ev = enrichPayload({
          triggerType,
          source: 'MODBUS_HMI',
          incidentKey,
          hmiId: mCfg.id,
          hmiIp: mCfg.ip,
          hmiPort: mCfg.port,
          machineCode: mCfg.machineCode,
          machineName: mCfg.namaMesin,
          statusMesin: curr.statusMesin,
          reasonId: curr.reasonCode,
          noIncident: curr.noIncident,
          onsToDatabase: curr.onsToDatabase,
          nik: curr.nik,
          value: 1
        });
        mState.lastEmittedKey = incidentKey;
        recordEvent(ev);
        console.log(
          `[${ev.autoEwo ? 'EWO-TRIGGER' : 'ATMO-NON-EWO'}] [${mCfg.ip}] key=${ev.incidentKey} -> ${ev.machineName} | Kode ${ev.reasonId}: ${ev.reasonLabel} | Reporter: ${ev.reporterName} | autoEwo=${ev.autoEwo}`
        );
      }
    }

    mState.last = curr;
  }

  function sendPoll() {
    if (!mState.socket || mState.socket.destroyed || !mState.socket.writable || mState.waiting) return;
    mState.waiting = true;
    mState.txId = ((mState.txId + 1) & 0xffff) || 1;
    mState.socket.write(buildReadHoldingRegs(mState.txId, Number(mCfg.unitId) || 1, startAddr, quantity));

    clearTimeout(mState.reqTimer);
    mState.reqTimer = setTimeout(() => {
      mState.waiting = false;
      mState.consecutiveTimeouts++;
      mState.lastError = `Timeout (${timeoutMs}ms) dari ${mCfg.ip}:${mCfg.port}`;
      if (mState.consecutiveTimeouts >= 3) {
        mState.online = false;
        console.error(`[MODBUS] ${mCfg.ip}:${mCfg.port} 3x timeout, menyambung ulang...`);
        if (mState.socket && !mState.socket.destroyed) mState.socket.destroy();
      }
    }, timeoutMs);
  }

  function connect() {
    clearTimeout(mState.reconnectTimer);
    mState.recvBuf = Buffer.alloc(0);
    mState.waiting = false;

    const sock = new net.Socket();
    mState.socket = sock;

    sock.connect(Number(mCfg.port) || 8000, mCfg.ip, () => {
      console.log(`[MODBUS] Terhubung ke ${mCfg.namaMesin} (${mCfg.ip}:${mCfg.port}, Unit ${mCfg.unitId}, Read-Only FC03)`);
      mState.online = true;
      mState.lastError = '';
      sendPoll();
      clearInterval(mState.pollTimer);
      mState.pollTimer = setInterval(sendPoll, pollMs);
    });

    sock.on('data', (chunk) => {
      mState.recvBuf = Buffer.concat([mState.recvBuf, chunk]);
      while (mState.recvBuf.length >= 6) {
        const protoId = mState.recvBuf.readUInt16BE(2);
        const mbapLen = mState.recvBuf.readUInt16BE(4);
        if (protoId !== 0 || mbapLen < 2 || mbapLen > 260) {
          mState.recvBuf = Buffer.alloc(0);
          clearTimeout(mState.reqTimer);
          mState.waiting = false;
          mState.lastError = 'Frame Modbus TCP tidak valid';
          break;
        }
        const totalLen = 6 + mbapLen;
        if (mState.recvBuf.length < totalLen) break;

        const frame = mState.recvBuf.subarray(0, totalLen);
        mState.recvBuf = mState.recvBuf.subarray(totalLen);

        clearTimeout(mState.reqTimer);
        mState.waiting = false;
        if (frame.length < 9) continue;

        const fc = frame[7];
        if (fc & 0x80) {
          mState.lastError = `Modbus Exception FC=0x${fc.toString(16)} Code=0x${frame[8].toString(16)}`;
          console.error(`[MODBUS] ${mCfg.ip}: ${mState.lastError}`);
          continue;
        }
        if (fc !== 0x03) continue;

        const byteCount = frame[8];
        if (frame.length < 9 + byteCount) continue;

        const regs = [];
        for (let i = 0; i < byteCount / 2; i++) {
          regs.push(frame.readUInt16BE(9 + i * 2));
        }
        evaluateRead(regs);
      }
    });

    sock.on('error', (err) => {
      mState.online = false;
      mState.lastError = err.message;
      console.error(`[MODBUS] ${mCfg.ip}:${mCfg.port} error: ${err.message}`);
    });

    sock.on('close', () => {
      clearInterval(mState.pollTimer);
      clearTimeout(mState.reqTimer);
      mState.waiting = false;
      mState.online = false;
      if (!mState.lastError) mState.lastError = 'Koneksi terputus';
      mState.reconnectTimer = setTimeout(connect, reconnectMs);
    });
  }

  connect();
}

function getMachinesStatus() {
  return machineStates.map((ms) => {
    const d = ms.last;
    const rCfg = d && mappingData.reasons ? mappingData.reasons[String(d.reasonCode)] : null;
    const uCfg = d && d.nik && mappingData.users ? mappingData.users[d.nik] : null;
    return {
      id: ms.cfg.id,
      enabled: Boolean(ms.cfg.enabled),
      ip: ms.cfg.ip,
      port: ms.cfg.port,
      unitId: ms.cfg.unitId,
      machineCode: ms.cfg.machineCode,
      namaMesin: ms.cfg.namaMesin,
      area: ms.cfg.area || '',
      online: ms.online,
      lastPollAt: ms.lastPollAt,
      lastChangeAt: ms.lastChangeAt,
      lastError: ms.lastError,
      data: d
        ? {
            statusMesin: d.statusMesin,
            statusLabel: d.statusMesin === 1 ? 'RUNNING' : 'DOWN',
            reasonCode: d.reasonCode,
            reasonLabel: rCfg ? rCfg.content : (d.reasonCode > 0 ? `Kode ${d.reasonCode}` : '-'),
            bagianMesin: rCfg ? rCfg.bagianMesin : '-',
            problemCat: rCfg ? rCfg.problemCat : '-',
            urgency: rCfg ? rCfg.urgency : '-',
            autoEwo: rCfg ? Boolean(rCfg.autoEwo) : false,
            noIncident: d.noIncident,
            onsToDatabase: d.onsToDatabase,
            nik: d.nik,
            operatorName: uCfg ? uCfg.nama : (d.nik ? `NIK ${d.nik}` : '-')
          }
        : null
    };
  });
}

// -------------------------------------------------------------------------
// 5. HTTP API Endpoints
// -------------------------------------------------------------------------
app.get('/api/plc/health', (req, res) => {
  res.json({
    ok: true,
    status: 'online',
    mode: 'MODBUS_TCP_READ_ONLY',
    mappingLoaded: Object.keys(mappingData.reasons || {}).length,
    usersCount: Object.keys(mappingData.users || {}).length,
    machinesEnabled: machineStates.filter((m) => m.cfg.enabled).length,
    machinesOnline: machineStates.filter((m) => m.online).length
  });
});

app.get('/api/hmi-status', (req, res) => {
  res.json({
    ok: true,
    mode: 'MODBUS_TCP_READ_ONLY',
    updatedAt: new Date().toISOString(),
    machines: getMachinesStatus()
  });
});

app.get('/api/plc/mapping', (req, res) => {
  res.json(mappingData);
});

app.post('/api/plc/push', (req, res) => {
  const enriched = enrichPayload({ ...(req.body || {}), source: 'HTTP_PUSH' });
  recordEvent(enriched);
  console.log('[ATMO-PUSH]', JSON.stringify(enriched));
  res.json({ ok: true, count: eventLogs.length, data: enriched });
});

app.get('/api/plc/read', (req, res) => {
  const mode = String(req.query.mode || '').toLowerCase();
  const tagsParam = String(req.query.tags || '');
  const requestedTags = tagsParam.split(',').map((t) => t.trim()).filter(Boolean);

  let readings = [];
  if (mode === 'atmo' || requestedTags.length === 0) {
    // Kembalikan event terbaru agar semua kode reason dinamis (22, 11, 5, dst.) terbaca penuh
    readings = eventLogs.slice(0, 30);
  } else {
    for (const tag of requestedTags) {
      if (latestReadings.has(tag)) readings.push(latestReadings.get(tag));
    }
  }

  res.json({
    ok: true,
    mode: 'MODBUS_TCP_READ_ONLY',
    readings,
    events: eventLogs.slice(0, 30),
    machines: getMachinesStatus()
  });
});

// Serve LUMAINT web app langsung secara lokal di http://127.0.0.1:8787
app.use(express.static(__dirname, { index: 'index.html' }));

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`LUMAINT Web App + HMI Modbus Bridge aktif di http://127.0.0.1:${PORT}`);
  console.log(`Loaded ${Object.keys(mappingData.reasons || {}).length} ATMO reasons dari atmo-mapping.json`);
  machinesConfig.machines.forEach(startMachineCollector);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[ERROR] Port ${PORT} sedang dipakai proses lain. Tutup node weintek-bridge lama terlebih dahulu.`);
  } else {
    console.error('[ERROR] Server:', err.message);
  }
  process.exit(1);
});