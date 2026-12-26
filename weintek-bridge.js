// Jalankan di laptop (LAN 10.9.1.251):
// npm i express cors && node weintek-bridge.js
const express = require('express');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());

const latestReadings = new Map();

// HMI Weintek / PLC / script bisa POST alarm ke sini:
// POST http://10.9.1.251:8787/api/plc/push  { "tagName": "Line05.Alarm.RotaryStop", "value": 1 }
app.post('/api/plc/push', (req, res) => {
  const items = Array.isArray(req.body?.readings) ? req.body.readings : [req.body];
  items.forEach(it => {
    if (it && it.tagName) {
      latestReadings.set(String(it.tagName), {
        tagName: String(it.tagName),
        value: it.value ?? 1,
        machineName: it.machineName || '',
        bagianMesin: it.bagianMesin || '',
        updatedAt: new Date().toISOString()
      });
    }
  });
  res.json({ ok: true, count: items.length });
});

// Dipanggil oleh LUMAINT (ewo-plc-ab.js):
// GET http://127.0.0.1:8787/api/plc/read?ip=10.9.1.118&tags=...
app.get('/api/plc/read', (req, res) => {
  const tags = String(req.query.tags || '').split(',').map(s => s.trim()).filter(Boolean);
  const readings = tags.map(tagName => latestReadings.get(tagName) || { tagName, value: 0 });
  res.json({ ok: true, ip: req.query.ip || '10.9.1.118', readings });
});

app.listen(8787, '0.0.0.0', () => {
  console.log('LUMAINT HMI/PLC LAN Bridge running on http://0.0.0.0:8787');
});
