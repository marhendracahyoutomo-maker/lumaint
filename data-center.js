// =========================================================================
// LUMAINT — PUSAT DATA, EXCEL MULTI-SHEET, BACKUP & SYNC SEMUA GSHEET
// File: data-center.js (otomatis menambah tab "Data & Export" di Admin)
// =========================================================================
(function () {
  const dcState = {
    preset: 'MONTH', // TODAY | WEEK | MONTH | ALL | CUSTOM
    fromDate: '',
    toDate: '',
    userSearch: ''
  };

  function toLocalYmd(input) {
    const d = input ? new Date(input) : new Date();
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function applyDcPreset(preset) {
    dcState.preset = preset;
    const now = new Date();
    if (preset === 'TODAY') {
      dcState.fromDate = toLocalYmd(now);
      dcState.toDate = toLocalYmd(now);
    } else if (preset === 'WEEK') {
      const mon = typeof getMondayOfDate === 'function' ? getMondayOfDate(now) : now;
      dcState.fromDate = toLocalYmd(mon);
      dcState.toDate = toLocalYmd(now);
    } else if (preset === 'MONTH') {
      dcState.fromDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      dcState.toDate = toLocalYmd(now);
    } else if (preset === 'ALL') {
      dcState.fromDate = '';
      dcState.toDate = '';
    }
  }
  applyDcPreset('MONTH');

  function inDateRange(isoStr) {
    if (!dcState.fromDate && !dcState.toDate) return true;
    const ymd = toLocalYmd(isoStr);
    if (!ymd) return false;
    if (dcState.fromDate && ymd < dcState.fromDate) return false;
    if (dcState.toDate && ymd > dcState.toDate) return false;
    return true;
  }

  function safeExcelCell(val) {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (s.startsWith('data:image/')) return '[Foto Tersimpan di Aplikasi]';
    return s.length > 32000 ? s.slice(0, 32000) + '...' : s;
  }

  function loadSheetJS() {
    return new Promise((resolve, reject) => {
      if (window.XLSX) return resolve(window.XLSX);
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => resolve(window.XLSX);
      sc.onerror = () => reject(new Error('Gagal memuat library Excel (cek koneksi internet).'));
      document.head.appendChild(sc);
    });
  }

  // Ambil SEMUA baris dari Supabase (melewati batas default 1.000 baris)
  async function fetchAllTableRows(tableName, orderCol) {
    if (typeof sbClient === 'undefined' || !sbClient) return null;
    const all = [];
    let from = 0;
    const step = 1000;
    while (true) {
      let q = sbClient.from(tableName).select('data').range(from, from + step - 1);
      if (orderCol) q = q.order(orderCol, { ascending: false });
      const { data, error } = await q;
      if (error) throw error;
      if (!data || data.length === 0) break;
      data.forEach(r => { if (r.data) all.push(r.data); });
      if (data.length < step) break;
      from += step;
    }
    return all;
  }

  async function fetchFreshDataset() {
    let abn = state.abnTickets, ewo = state.ewoTickets, notifs = state.notifs;
    if (typeof sbClient !== 'undefined' && sbClient) {
      try {
        const [fAbn, fEwo, fNotif] = await Promise.all([
          fetchAllTableRows('abn_tickets', 'updated_at'),
          fetchAllTableRows('ewo_tickets', 'updated_at'),
          fetchAllTableRows('notifs', 'created_at')
        ]);
        if (fAbn && fAbn.length) abn = fAbn;
        if (fEwo && fEwo.length) ewo = fEwo;
        if (fNotif && fNotif.length) notifs = fNotif;
      } catch (e) {
        showToast('Memakai data lokal sementara: ' + (e.message || ''), 'info');
      }
    }
    return {
      abn: abn.filter(t => inDateRange(t.createdAt)),
      ewo: ewo.filter(t => inDateRange(t.reportedAt)),
      notifs: notifs.filter(n => inDateRange(n.time)),
      abnAll: abn,
      ewoAll: ewo,
      notifsAll: notifs
    };
  }

  function autoFitCols(ws, rows) {
    if (!rows.length) return;
    const keys = Object.keys(rows[0]);
    ws['!cols'] = keys.map(k => {
      let maxLen = k.length;
      rows.slice(0, 120).forEach(r => {
        const len = String(r[k] ?? '').length;
        if (len > maxLen) maxLen = len;
      });
      return { wch: Math.min(48, Math.max(11, maxLen + 2)) };
    });
  }

  function parseCsvLine(line) {
    const out = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        out.push(cur.trim()); cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  // Export 1 File Excel (.xlsx) Multi-Sheet Lengkap untuk Meeting Manajemen
  window.dcExportExcel = async function () {
    showToast('Menyiapkan file Excel multi-sheet...', 'info');
    try {
      const XLSX = await loadSheetJS();
      const { abn, ewo, notifs } = await fetchFreshDataset();

      const abnClosed = abn.filter(t => t.status === 'CLOSED');
      const ewoClosed = ewo.filter(t => t.status === 'CLOSED');
      const ewoMttaArr = ewo.filter(t => t.startedAt).map(t => diffMinutes(t.reportedAt, t.startedAt) || 0);
      const ewoMttrArr = ewoClosed.filter(t => t.startedAt && t.finishedAt).map(t => diffMinutes(t.startedAt, t.finishedAt) || 0);
      const avgMtta = ewoMttaArr.length ? Math.round(ewoMttaArr.reduce((a, b) => a + b, 0) / ewoMttaArr.length) : 0;
      const avgMttr = ewoMttrArr.length ? Math.round(ewoMttrArr.reduce((a, b) => a + b, 0) / ewoMttrArr.length) : 0;
      const totalDowntime = ewoClosed.reduce((a, t) => a + (diffMinutes(t.reportedAt, t.finishedAt) || 0), 0);
      const overSlaCnt = ewo.filter(t => t.startedAt && (diffMinutes(t.reportedAt, t.startedAt) || 0) > getSlaMinutes(t.urgency)).length;

      // 1. TAB RINGKASAN_KPI
      const kpiRows = [
        { Metrik: 'Perusahaan', Nilai: state.themeCms.companyName || 'LUMAINT', Keterangan: '' },
        { Metrik: 'Periode Laporan', Nilai: (dcState.fromDate || 'Awal') + ' s/d ' + (dcState.toDate || 'Sekarang'), Keterangan: 'Diexport: ' + new Date().toLocaleString('id-ID') },
        { Metrik: '--- ABNORMALITY ---', Nilai: '', Keterangan: '' },
        { Metrik: 'Total Temuan Abnormality', Nilai: abn.length, Keterangan: 'Tiket' },
        { Metrik: 'Abnormality Closed', Nilai: abnClosed.length, Keterangan: abn.length ? Math.round((abnClosed.length / abn.length) * 100) + '%' : '0%' },
        { Metrik: 'Abnormality Open / Progress', Nilai: abn.length - abnClosed.length, Keterangan: 'Tiket' },
        { Metrik: 'Abnormality Eskalasi Project NS', Nilai: abn.filter(t => t.isProject).length, Keterangan: 'Tiket' },
        { Metrik: '--- EWO (BREAKDOWN) ---', Nilai: '', Keterangan: '' },
        { Metrik: 'Total Kasus EWO', Nilai: ewo.length, Keterangan: 'Tiket' },
        { Metrik: 'EWO Closed', Nilai: ewoClosed.length, Keterangan: ewo.length ? Math.round((ewoClosed.length / ewo.length) * 100) + '%' : '0%' },
        { Metrik: 'EWO Aktif / Menunggu', Nilai: ewo.length - ewoClosed.length, Keterangan: 'Tiket' },
        { Metrik: 'Avg Response Time (MTTA)', Nilai: avgMtta, Keterangan: 'Menit' },
        { Metrik: 'Avg Repair Time (MTTR)', Nilai: avgMttr, Keterangan: 'Menit' },
        { Metrik: 'Total Downtime (Closed)', Nilai: totalDowntime, Keterangan: (totalDowntime / 60).toFixed(2) + ' Jam' },
        { Metrik: 'Kasus Over SLA Respon', Nilai: overSlaCnt, Keterangan: 'Tiket' },
        { Metrik: '--- PER GRUP (ABN / EWO) ---', Nilai: '', Keterangan: '' },
        ...['A', 'B', 'C', 'NS'].map(g => ({
          Metrik: `Grup ${g}`,
          Nilai: `${abn.filter(t => t.grup === g).length} ABN / ${ewo.filter(t => t.grup === g).length} EWO`,
          Keterangan: `Closed: ${abnClosed.filter(t => t.grup === g).length} ABN, ${ewoClosed.filter(t => t.grup === g).length} EWO`
        })),
        { Metrik: '--- EWO PER SHIFT ---', Nilai: '', Keterangan: '' },
        ...['S1', 'S2', 'S3'].map(s => ({
          Metrik: `Shift ${s}`,
          Nilai: ewo.filter(t => t.shiftCode === s).length,
          Keterangan: `Closed: ${ewoClosed.filter(t => t.shiftCode === s).length}`
        }))
      ];

      // 2. TAB ABNORMALITY_DETAIL
      const abnRows = abn.map(t => {
        const dt = t.createdAt ? new Date(t.createdAt) : null;
        const leadH = (t.createdAt && t.closedAt) ? ((new Date(t.closedAt) - new Date(t.createdAt)) / 3600000).toFixed(2) : '';
        return {
          ID_Tiket: t.id, Tanggal_Lapor: t.createdAt || '', Bulan: dt ? dt.getMonth() + 1 : '', Tahun: dt ? dt.getFullYear() : '',
          Pelapor: t.reporterName || '', NIK: t.reporterNik || '', Grup: t.grup || '', Jabatan: t.jabatan || '',
          Jenis_Mesin: t.jenisMesin || '', Bagian_Mesin: t.bagianMesin || '', Jenis_Kerusakan: t.jenisKerusakan || '',
          Kategori_Tag: t.kategori || '', Deskripsi: safeExcelCell(t.deskripsi), Pilihan_Eksekusi: t.pilihanEksekusi || '',
          Status: t.status || '', Eksekutor: t.executorName || '', Grup_Eksekutor: t.executorGrup || '',
          Is_Project: t.isProject ? 'YA' : 'TIDAK', Returned_By: t.returnedBy || '', Alasan_Return: safeExcelCell(t.returnReason),
          Tindakan_Perbaikan: safeExcelCell(t.repairAction), Sparepart: safeExcelCell(t.sparepartUsed),
          Tanggal_Closed: t.closedAt || '', Lead_Time_Jam: leadH,
          Foto_Before: safeExcelCell(t.fotoBefore), Foto_After: safeExcelCell(t.fotoAfter)
        };
      });

      // 3. TAB EWO_DETAIL
      const ewoRows = ewo.map(t => {
        const dt = t.reportedAt ? new Date(t.reportedAt) : null;
        const slaTarget = getSlaMinutes(t.urgency);
        const resp = t.startedAt ? diffMinutes(t.reportedAt, t.startedAt) : '';
        const mttr = (t.startedAt && t.finishedAt) ? diffMinutes(t.startedAt, t.finishedAt) : '';
        const totalDt = t.finishedAt ? diffMinutes(t.reportedAt, t.finishedAt) : '';
        const slaStatus = resp === '' ? 'MENUNGGU' : (resp <= slaTarget ? 'OK' : 'OVER SLA');
        return {
          ID_Tiket: t.id, Source: t.source || '', Shift_Lapor: t.shiftCode || '',
          Tanggal_Lapor: t.reportedAt || '', Bulan: dt ? dt.getMonth() + 1 : '', Tahun: dt ? dt.getFullYear() : '',
          Pelapor: t.reporterName || '', Grup: t.grup || '', Nama_Mesin: t.namaMesin || '', Bagian_Mesin: t.bagianMesin || '',
          Kondisi_Mesin: t.machineCond || '', Kategori_Masalah: t.problemCat || '', Urgency: t.urgency || '',
          Target_SLA_Mnt: slaTarget, Status_SLA: slaStatus,
          Deskripsi: safeExcelCell(t.deskripsi), Penanganan_Awal: safeExcelCell(t.penangananAwal), Status: t.status || '',
          MO_Utama: t.mainExecutor || '', MO_Bantuan: (t.assistExecutors || []).join(', '), Ditugaskan_Oleh: t.assignedBy || '',
          Waktu_Mulai: t.startedAt || '', Waktu_Selesai: t.finishedAt || '', Waktu_Verifikasi_OP: t.verifiedAt || '',
          MTTA_Respon_Mnt: resp, MTTR_Repair_Mnt: mttr, Total_Downtime_Mnt: totalDt,
          Log_Handover_Shift: safeExcelCell((t.handoverLogs || []).map(l => `${l.shift}:${l.moName}(${l.durationMin}m)-${l.progressNote}`).join(' | ')),
          Root_Cause_4M: t.rootCauseCat || '', Detail_Root_Cause: safeExcelCell(t.rootCause),
          Status_Perbaikan: t.repairType || '', Tindakan_Perbaikan: safeExcelCell(t.repairAction),
          Sparepart_Diganti: safeExcelCell(t.sparepartUsed),
          Foto_Before: safeExcelCell(t.fotoBefore), Foto_After: safeExcelCell(t.fotoAfter)
        };
      });

      // 4. TAB PARETO_MESIN_PART
      const partMap = {};
      ewo.forEach(t => {
        const k = `${t.namaMesin} | ${t.bagianMesin}`;
        if (!partMap[k]) partMap[k] = { Mesin: t.namaMesin, Bagian: t.bagianMesin, Freq_EWO: 0, Downtime_Mnt: 0, Temporary: 0, Permanent: 0, Sparepart_List: new Set() };
        partMap[k].Freq_EWO += 1;
        if (t.finishedAt) partMap[k].Downtime_Mnt += diffMinutes(t.reportedAt, t.finishedAt) || 0;
        if ((t.repairType || '').includes('Temporary')) partMap[k].Temporary += 1;
        if ((t.repairType || '').includes('Permanent')) partMap[k].Permanent += 1;
        if (t.sparepartUsed && !/tidak ada|nihil/i.test(t.sparepartUsed)) partMap[k].Sparepart_List.add(t.sparepartUsed);
      });
      const paretoRows = Object.values(partMap).sort((a, b) => b.Freq_EWO - a.Freq_EWO).map((p, i) => ({
        Rank: i + 1, Mesin: p.Mesin, Bagian: p.Bagian, Frekuensi_EWO: p.Freq_EWO,
        Total_Downtime_Mnt: p.Downtime_Mnt, Repair_Temporary: p.Temporary, Repair_Permanent: p.Permanent,
        Sparepart_Dipakai: [...p.Sparepart_List].join('; '),
        Rekomendasi: p.Freq_EWO >= 2 ? 'REPEAT TROUBLE - Evaluasi PM / Stok Standar' : 'Monitor'
      }));

      // 5. TAB KARYAWAN
      const userRows = state.users.map(u => {
        const ov = state.rosterOverrides[u.idUser] || {};
        return {
          Nama_Lengkap: u.idUser, NIK_Password: u.password, Role: u.role, Grup: u.grup,
          Telepon: u.phone || '', Email: u.email || '',
          Skill_MO: u.role === 'MO' ? (ov.skill || 'Multi-Skill') : '',
          Status_Kehadiran: u.role === 'MO' ? (ov.status || 'NORMAL') : '',
          OT_Grup: ov.otGrup || '', OT_Shift: ov.otShift || '', Catatan: ov.note || ''
        };
      });

      // 6. TAB MASTER_MESIN
      const machRows = state.machines.map(m => ({ Jenis: m.jenis, Nama_Mesin: m.nama, Bagian_Mesin: m.bagian, ATMO_ID: m.atmoId || '' }));

      // 7. TAB NOTIFIKASI
      const notifRows = notifs.map(n => ({ Waktu: n.time || '', Target_Grup: n.targetGroup || '', Target_User: n.targetUser || '', Pesan: safeExcelCell(n.message) }));

      const wb = XLSX.utils.book_new();
      const addSheet = (name, rows) => {
        const safeRows = rows.length ? rows : [{ Info: 'Tidak ada data pada periode ini' }];
        const ws = XLSX.utils.json_to_sheet(safeRows);
        autoFitCols(ws, safeRows);
        XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
      };
      addSheet('RINGKASAN_KPI', kpiRows);
      addSheet('ABNORMALITY_DETAIL', abnRows);
      addSheet('EWO_DETAIL', ewoRows);
      addSheet('PARETO_MESIN_PART', paretoRows);
      addSheet('KARYAWAN', userRows);
      addSheet('MASTER_MESIN', machRows);
      addSheet('NOTIFIKASI', notifRows);

      const fname = `LUMAINT_REPORT_${dcState.fromDate || 'ALL'}_${dcState.toDate || toLocalYmd()}.xlsx`;
      XLSX.writeFile(wb, fname);
      showToast(`Excel ${fname} berhasil didownload!`);
    } catch (err) {
      showToast('Gagal export Excel: ' + (err.message || err), 'error');
    }
  };

  // Backup full ekosistem (.json)
  window.dcBackupJson = async function () {
    showToast('Menyusun backup lengkap...', 'info');
    try {
      const { abnAll, ewoAll, notifsAll } = await fetchFreshDataset();
      const payload = {
        app: 'LUMAINT',
        exportedAt: new Date().toISOString(),
        users: state.users,
        machines: state.machines,
        abnParams: state.abnParams,
        ewoParams: state.ewoParams,
        perms: state.perms,
        shiftCfg: state.shiftCfg,
        rosterOverrides: state.rosterOverrides,
        themeCms: state.themeCms,
        gsheetCfg: state.gsheetCfg,
        abnTickets: abnAll,
        ewoTickets: ewoAll,
        notifs: notifsAll
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      a.download = `LUMAINT_BACKUP_${toLocalYmd()}.json`;
      a.click();
      showToast('Backup JSON berhasil disimpan!');
    } catch (err) {
      showToast('Gagal backup: ' + (err.message || err), 'error');
    }
  };

  window.dcRestoreJson = function (e) {
    const f = e.target.files[0];
    if (!f) return;
    if (!confirm('Restore akan menimpa data lokal & upload ulang ke Supabase. Lanjutkan?')) { e.target.value = ''; return; }
    const r = new FileReader();
    r.onload = async ev => {
      try {
        const d = JSON.parse(ev.target.result);
        if (!d || (!d.abnTickets && !d.ewoTickets && !d.users)) throw new Error('File bukan backup LUMAINT yang valid.');
        if (Array.isArray(d.users)) { state.users = d.users; safeSet(KEYS.USERS, state.users); }
        if (Array.isArray(d.machines)) { state.machines = d.machines.map(normalizeMachine); safeSet(KEYS.MACHINES, state.machines); }
        if (d.abnParams) { state.abnParams = d.abnParams; safeSet(KEYS.ABN_PARAMS, state.abnParams); }
        if (d.ewoParams) { state.ewoParams = d.ewoParams; safeSet(KEYS.EWO_PARAMS, state.ewoParams); }
        if (d.perms) { state.perms = d.perms; safeSet(KEYS.PERMS, state.perms); }
        if (d.shiftCfg) { state.shiftCfg = d.shiftCfg; safeSet(KEYS.SHIFT, state.shiftCfg); }
        if (d.rosterOverrides) { state.rosterOverrides = d.rosterOverrides; safeSet(KEYS.ROSTER, state.rosterOverrides); }
        if (d.themeCms) { state.themeCms = d.themeCms; safeSet(KEYS.THEME, state.themeCms); }
        if (d.gsheetCfg) { state.gsheetCfg = d.gsheetCfg; safeSet(KEYS.GSHEET, state.gsheetCfg); }
        if (Array.isArray(d.abnTickets)) { state.abnTickets = d.abnTickets; safeSet(KEYS.ABN_TICKETS, state.abnTickets); }
        if (Array.isArray(d.ewoTickets)) { state.ewoTickets = d.ewoTickets; safeSet(KEYS.EWO_TICKETS, state.ewoTickets); }
        if (Array.isArray(d.notifs)) { state.notifs = d.notifs; safeSet(KEYS.NOTIFS, state.notifs); }
        if (typeof pushFullSnapshotToCloud === 'function') await pushFullSnapshotToCloud();
        renderAll();
        showToast('Restore backup selesai!');
      } catch (err) {
        showToast('Gagal restore: ' + err.message, 'error');
      }
    };
    r.readAsText(f);
  };

  // Download template CSV tambahan (Karyawan & Parameter Abnormality)
  window.dcDownloadTemplate = function (type) {
    let csv = '', fname = '';
    if (type === 'user') {
      csv = ['ID_USER,PASSWORD_NIK,ROLE,GRUP,PHONE,EMAIL', ...state.users.map(u => `"${u.idUser}","${u.password}","${u.role}","${u.grup}","${u.phone || ''}","${u.email || ''}"`)].join('\n');
      fname = 'GSHEET_MASTER_USER.csv';
    } else if (type === 'abn_param') {
      const rows = ['TIPE_PARAMETER,NILAI'];
      state.abnParams.jabatan.forEach(x => rows.push(`JABATAN,"${x}"`));
      state.abnParams.kerusakan.forEach(x => rows.push(`KERUSAKAN,"${x}"`));
      state.abnParams.kategori.forEach(x => rows.push(`KATEGORI,"${x}"`));
      csv = rows.join('\n');
      fname = 'GSHEET_PARAMETER_ABN.csv';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = fname;
    a.click();
  };

  // Sync GSheet tambahan (Karyawan & Parameter Abnormality)
  window.dcSyncGSheet = async function (type, silent = false) {
    const urlId = type === 'user' ? 'dcGsUserUrl' : 'dcGsAbnParamUrl';
    const el = document.getElementById(urlId);
    const url = (el ? el.value : (type === 'user' ? state.gsheetCfg.userCsvUrl : state.gsheetCfg.abnParamCsvUrl) || '').trim();
    if (!url) { if (!silent) showToast('Isi URL Publish CSV dulu!', 'error'); return false; }
    try {
      const txt = await (await fetch(url)).text();
      const lines = txt.split(/\r?\n/).filter(l => l.trim());
      if (type === 'user') {
        const list = [];
        lines.forEach((l, i) => {
          if (i === 0 && /id|nama/i.test(l)) return;
          const c = parseCsvLine(l);
          if (c.length >= 4 && c[0] && c[1]) {
            list.push({ idUser: c[0], password: String(c[1]), role: c[2].toUpperCase(), grup: c[3].toUpperCase(), phone: c[4] || '', email: c[5] || '' });
          }
        });
        if (!list.length) throw new Error('CSV user kosong / format salah');
        state.users = list; safeSet(KEYS.USERS, list);
        pushToCloud('set_config', { key: 'users', value: list });
        state.gsheetCfg.userCsvUrl = url;
      } else {
        const np = { jabatan: [], kerusakan: [], kategori: [] };
        lines.forEach((l, i) => {
          if (i === 0 && /tipe/i.test(l)) return;
          const c = parseCsvLine(l);
          if (!c[0] || !c[1]) return;
          const tp = c[0].toUpperCase();
          if (tp === 'JABATAN') np.jabatan.push(c[1]);
          else if (tp === 'KERUSAKAN') np.kerusakan.push(c[1]);
          else if (tp === 'KATEGORI') np.kategori.push(c[1]);
        });
        Object.keys(np).forEach(k => { if (!np[k].length) np[k] = state.abnParams[k]; });
        state.abnParams = np; safeSet(KEYS.ABN_PARAMS, np);
        pushToCloud('set_config', { key: 'abnParams', value: np });
        state.gsheetCfg.abnParamCsvUrl = url;
      }
      state.gsheetCfg.lastSync = new Date().toISOString();
      safeSet(KEYS.GSHEET, state.gsheetCfg);
      pushToCloud('set_config', { key: 'gsheetCfg', value: state.gsheetCfg });
      if (!silent) { renderAll(); showToast(`Sync GSheet ${type.toUpperCase()} berhasil!`); }
      return true;
    } catch (err) {
      if (!silent) showToast('Gagal sync GSheet: ' + err.message, 'error');
      return false;
    }
  };

  window.dcSyncAllGSheet = async function () {
    showToast('Menyinkronkan semua Google Sheet yang terisi...', 'info');
    let okCount = 0;
    const tasks = [
      ['user', state.gsheetCfg.userCsvUrl],
      ['abn_param', state.gsheetCfg.abnParamCsvUrl],
      ['mesin', state.gsheetCfg.mesinCsvUrl],
      ['mo', state.gsheetCfg.moCsvUrl],
      ['param', state.gsheetCfg.paramCsvUrl]
    ];
    for (const [tp, url] of tasks) {
      if (!url) continue;
      if (tp === 'user' || tp === 'abn_param') {
        if (await window.dcSyncGSheet(tp, true)) okCount++;
      } else {
        try {
          const txt = await (await fetch(url)).text();
          const lines = txt.split(/\r?\n/).filter(l => l.trim());
          if (tp === 'mesin') {
            const parsed = [];
            lines.forEach((l, i) => {
              if (i === 0 && /nama|jenis/i.test(l)) return;
              const c = parseCsvLine(l);
              if (c.length >= 3) parsed.push(normalizeMachine({ jenis: c[0], nama: c[1], bagian: c[2], atmoId: c[3] || '' }));
            });
            if (parsed.length) { state.machines = parsed; safeSet(KEYS.MACHINES, parsed); pushToCloud('set_config', { key: 'machines', value: parsed }); okCount++; }
          } else if (tp === 'mo') {
            const nonMo = state.users.filter(u => u.role !== 'MO'), newMos = [];
            lines.forEach((l, i) => {
              if (i === 0 && /nama/i.test(l)) return;
              const c = parseCsvLine(l);
              if (c.length >= 3 && c[0]) {
                newMos.push({ idUser: c[0], password: String(c[1] || '123'), role: 'MO', grup: (c[2] || 'A').toUpperCase() });
                state.rosterOverrides[c[0]] = { skill: c[3] || 'Multi-Skill', status: (c[4] || 'NORMAL').toUpperCase(), otGrup: (c[5] || '').toUpperCase(), otShift: (c[6] || '').toUpperCase(), note: c[7] || '' };
              }
            });
            if (newMos.length) { state.users = [...nonMo, ...newMos]; safeSet(KEYS.USERS, state.users); safeSet(KEYS.ROSTER, state.rosterOverrides); pushToCloud('set_config', { key: 'users', value: state.users }); pushToCloud('set_config', { key: 'rosterOverrides', value: state.rosterOverrides }); okCount++; }
          } else if (tp === 'param') {
            const np = { kondisiMesin: [], kategoriMasalah: [], urgencyList: [], rootCause4M: [], statusPerbaikan: [] };
            lines.forEach((l, i) => {
              if (i === 0 && /tipe/i.test(l)) return;
              const c = parseCsvLine(l);
              if (!c[0] || !c[1]) return;
              const t = c[0].toUpperCase();
              if (t === 'KONDISI_MESIN') np.kondisiMesin.push(c[1]);
              else if (t === 'KATEGORI_MASALAH') np.kategoriMasalah.push(c[1]);
              else if (t === 'URGENCY') np.urgencyList.push({ name: c[1], sla: Number(c[2]) || 10 });
              else if (t === 'ROOT_CAUSE_4M') np.rootCause4M.push(c[1]);
              else if (t === 'STATUS_PERBAIKAN') np.statusPerbaikan.push(c[1]);
            });
            Object.keys(np).forEach(k => { if (!np[k].length) np[k] = state.ewoParams[k]; });
            state.ewoParams = np; safeSet(KEYS.EWO_PARAMS, np); pushToCloud('set_config', { key: 'ewoParams', value: np }); okCount++;
          }
        } catch {}
      }
    }
    state.gsheetCfg.lastSync = new Date().toISOString();
    safeSet(KEYS.GSHEET, state.gsheetCfg);
    pushToCloud('set_config', { key: 'gsheetCfg', value: state.gsheetCfg });
    renderAll();
    showToast(okCount ? `${okCount} Google Sheet berhasil disinkronkan!` : 'Belum ada URL GSheet yang tersimpan / valid.', okCount ? 'success' : 'info');
  };

  window.dcSaveAbnParams = function () {
    const sc = id => document.getElementById(id).value.split(',').map(x => x.trim()).filter(Boolean);
    state.abnParams = { jabatan: sc('dcAbnJab'), kerusakan: sc('dcAbnKer'), kategori: sc('dcAbnKat') };
    safeSet(KEYS.ABN_PARAMS, state.abnParams);
    pushToCloud('set_config', { key: 'abnParams', value: state.abnParams });
    showToast('Parameter Abnormality disimpan & disinkronkan!');
  };

  window.dcOpenUserModal = function (idx = -1) {
    const u = idx >= 0 ? state.users[idx] : { idUser: '', password: '', role: 'OPERATOR', grup: 'A', phone: '', email: '' };
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Edit Karyawan' : 'Tambah Karyawan Baru'}</span>
        <button onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="dcSaveUser(event, ${idx})" class="p-4 space-y-3 text-xs">
        <div><label class="font-semibold block mb-1">Nama Lengkap (ID User) *</label><input id="duName" required value="${escapeAttr(u.idUser)}" class="sap-input px-3 py-2" /></div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Password / NIK *</label><input id="duNik" required value="${escapeAttr(u.password)}" class="sap-input px-3 py-2" /></div>
          <div><label class="font-semibold block mb-1">Grup *</label><select id="duGrup" class="sap-input px-2.5 py-2">${['A', 'B', 'C', 'NS'].map(g => `<option value="${g}" ${u.grup === g ? 'selected' : ''}>Grup ${g}</option>`).join('')}</select></div>
        </div>
        <div><label class="font-semibold block mb-1">Role *</label><select id="duRole" class="sap-input px-2.5 py-2">${['OPERATOR', 'OP FORKLIFT', 'OP MIX', 'MO', 'STAFF', 'PLANNER', 'ADMIN'].map(r => `<option value="${r}" ${(u.role || '').toUpperCase() === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">No. HP / WA</label><input id="duPhone" value="${escapeAttr(u.phone || '')}" placeholder="628..." class="sap-input px-3 py-2" /></div>
          <div><label class="font-semibold block mb-1">Email</label><input id="duEmail" value="${escapeAttr(u.email || '')}" class="sap-input px-3 py-2" /></div>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan &amp; Sinkronkan</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.dcSaveUser = function (e, idx) {
    e.preventDefault();
    const rec = {
      idUser: document.getElementById('duName').value.trim(),
      password: document.getElementById('duNik').value.trim(),
      role: document.getElementById('duRole').value.toUpperCase(),
      grup: document.getElementById('duGrup').value.toUpperCase(),
      phone: document.getElementById('duPhone').value.trim(),
      email: document.getElementById('duEmail').value.trim()
    };
    if (idx >= 0) state.users[idx] = rec;
    else state.users.push(rec);
    safeSet(KEYS.USERS, state.users);
    pushToCloud('set_config', { key: 'users', value: state.users });
    closeActionModal();
    renderAll();
    showToast(`Data ${rec.idUser} tersimpan!`);
  };

  window.dcDeleteUser = function (idx) {
    const u = state.users[idx];
    if (!u || !confirm(`Hapus karyawan "${u.idUser}"?`)) return;
    state.users.splice(idx, 1);
    safeSet(KEYS.USERS, state.users);
    pushToCloud('set_config', { key: 'users', value: state.users });
    renderAll();
    showToast(`${u.idUser} dihapus.`, 'info');
  };

  window.dcSetPreset = function (p) { applyDcPreset(p); renderCurrentView(); };
  window.dcUpdateDates = function () {
    dcState.preset = 'CUSTOM';
    dcState.fromDate = document.getElementById('dcFrom').value;
    dcState.toDate = document.getElementById('dcTo').value;
    renderCurrentView();
  };
  window.dcSearchUser = function (val) { dcState.userSearch = val; renderCurrentView(); };

  function renderDataCenterBody() {
    const abnFiltered = state.abnTickets.filter(t => inDateRange(t.createdAt));
    const ewoFiltered = state.ewoTickets.filter(t => inDateRange(t.reportedAt));
    const q = (dcState.userSearch || '').toLowerCase();
    const filteredUsers = state.users
      .map((u, idx) => ({ u, idx }))
      .filter(({ u }) => !q || `${u.idUser} ${u.role} ${u.grup} ${u.password}`.toLowerCase().includes(q));

    return `
      <div class="p-4 space-y-5">
        <!-- 1. EXPORT EXCEL MULTI-SHEET & BACKUP -->
        <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="font-bold text-xs text-[#354A5F] uppercase">1. Tarikan Laporan Manajemen &amp; Backup Full</div>
              <div class="text-[11px] text-[#6A6D70]">Excel otomatis berisi 7 sheet rapi: <strong>KPI, Abnormality, EWO, Pareto &amp; Part, Karyawan, Mesin, Notifikasi</strong>.</div>
            </div>
            <button onclick="dcSyncAllGSheet()" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold">↻ Sync Semua GSheet</button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${[['TODAY', 'Hari Ini'], ['WEEK', 'Minggu Ini'], ['MONTH', 'Bulan Ini'], ['ALL', 'Semua Data']].map(([k, lbl]) => `
              <button onclick="dcSetPreset('${k}')" class="px-3 py-1 rounded-full text-xs font-bold border ${dcState.preset === k ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">${lbl}</button>
            `).join('')}
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div><label class="text-[10px] font-bold text-[#6A6D70] block mb-1">Dari Tanggal</label><input id="dcFrom" type="date" value="${dcState.fromDate}" onchange="dcUpdateDates()" class="sap-input px-2.5 py-1.5 text-xs" /></div>
            <div><label class="text-[10px] font-bold text-[#6A6D70] block mb-1">Sampai Tanggal</label><input id="dcTo" type="date" value="${dcState.toDate}" onchange="dcUpdateDates()" class="sap-input px-2.5 py-1.5 text-xs" /></div>
            <div class="bg-white border rounded-lg px-3 py-1.5"><div class="text-[10px] text-[#6A6D70] font-bold">Abnormality</div><div class="font-extrabold text-sm text-brand tabular-nums">${abnFiltered.length} tiket</div></div>
            <div class="bg-white border rounded-lg px-3 py-1.5"><div class="text-[10px] text-[#6A6D70] font-bold">EWO</div><div class="font-extrabold text-sm text-[#BB0000] tabular-nums">${ewoFiltered.length} tiket</div></div>
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button onclick="dcExportExcel()" class="px-4 py-2.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold shadow">⬇ Download Excel Multi-Sheet (.xlsx)</button>
            <button onclick="dcBackupJson()" class="px-4 py-2.5 rounded-lg btn-brand text-xs font-bold">💾 Backup Full Ekosistem (.json)</button>
            <label class="px-4 py-2.5 rounded-lg bg-white border border-[#BFC6CE] text-xs font-bold cursor-pointer">
              ⤒ Restore Backup (.json)
              <input type="file" accept=".json" onchange="dcRestoreJson(event)" class="hidden" />
            </label>
          </div>
        </div>

        <!-- 2. PARAMETER ABNORMALITY & GSHEET -->
        <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <div class="font-bold text-xs text-[#354A5F] uppercase">2. Parameter Abnormality (Dropdown Input)</div>
              <div class="text-[11px] text-[#6A6D70]">Kolom CSV: <code>TIPE_PARAMETER (JABATAN/KERUSAKAN/KATEGORI), NILAI</code></div>
            </div>
            <button onclick="dcDownloadTemplate('abn_param')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white text-[11px] font-bold">Template CSV</button>
          </div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="dcGsAbnParamUrl" type="url" value="${escapeAttr(state.gsheetCfg.abnParamCsvUrl || '')}" placeholder="URL Publish CSV PARAMETER_ABN" class="sap-input px-3 py-2 text-xs flex-1" />
            <button onclick="dcSyncGSheet('abn_param')" class="px-4 py-2 btn-brand rounded-lg text-xs font-bold shrink-0">Sync Param ABN</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div><label class="font-semibold block mb-1">Jabatan (pisah koma)</label><input id="dcAbnJab" value="${escapeAttr((state.abnParams.jabatan || []).join(', '))}" class="sap-input px-2.5 py-1.5" /></div>
            <div><label class="font-semibold block mb-1">Jenis Kerusakan (koma)</label><input id="dcAbnKer" value="${escapeAttr((state.abnParams.kerusakan || []).join(', '))}" class="sap-input px-2.5 py-1.5" /></div>
            <div><label class="font-semibold block mb-1">Kategori Tag (koma)</label><input id="dcAbnKat" value="${escapeAttr((state.abnParams.kategori || []).join(', '))}" class="sap-input px-2.5 py-1.5" /></div>
          </div>
          <button onclick="dcSaveAbnParams()" class="px-4 py-2 btn-brand rounded-lg text-xs font-bold">Simpan Parameter Abnormality</button>
        </div>

        <!-- 3. KELOLA KARYAWAN (USER) & GSHEET -->
        <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <div class="font-bold text-xs text-[#354A5F] uppercase">3. Master Data Karyawan (${state.users.length} Akun)</div>
              <div class="text-[11px] text-[#6A6D70]">Kolom CSV: <code>ID_USER, PASSWORD_NIK, ROLE, GRUP, PHONE, EMAIL</code></div>
            </div>
            <div class="flex gap-2">
              <button onclick="dcDownloadTemplate('user')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white text-[11px] font-bold">Template CSV</button>
              <button onclick="dcOpenUserModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-[11px] font-bold">+ Tambah User</button>
            </div>
          </div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="dcGsUserUrl" type="url" value="${escapeAttr(state.gsheetCfg.userCsvUrl || '')}" placeholder="URL Publish CSV MASTER_USER" class="sap-input px-3 py-2 text-xs flex-1" />
            <button onclick="dcSyncGSheet('user')" class="px-4 py-2 btn-brand rounded-lg text-xs font-bold shrink-0">Sync User GSheet</button>
          </div>
          <input type="text" value="${escapeAttr(dcState.userSearch)}" oninput="dcSearchUser(this.value)" placeholder="Cari nama / NIK / role / grup..." class="sap-input px-3 py-1.5 text-xs max-w-xs" />
          <div class="overflow-x-auto bg-white border rounded-xl max-h-80 overflow-y-auto">
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-[#F5F6F7] border-b sticky top-0 text-[11px] uppercase text-[#556B82]">
                <tr><th class="p-2.5">Nama</th><th class="p-2.5">NIK</th><th class="p-2.5">Role</th><th class="p-2.5">Grup</th><th class="p-2.5 text-right">Aksi</th></tr>
              </thead>
              <tbody class="divide-y">
                ${filteredUsers.map(({ u, idx }) => `
                  <tr class="hover:bg-[#F5F7FA]">
                    <td class="p-2.5 font-semibold">${escapeHtml(u.idUser)}</td>
                    <td class="p-2.5 tabular-nums">${escapeHtml(u.password)}</td>
                    <td class="p-2.5"><span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand text-[10px] font-bold">${escapeHtml(u.role)}</span></td>
                    <td class="p-2.5 font-bold">${escapeHtml(u.grup)}</td>
                    <td class="p-2.5 text-right whitespace-nowrap space-x-1">
                      <button onclick="dcOpenUserModal(${idx})" class="px-2 py-1 rounded border border-[#0A6ED1] text-brand text-[11px] font-bold">Edit</button>
                      <button onclick="dcDeleteUser(${idx})" class="px-2 py-1 rounded border border-[#BB0000] text-[#BB0000] text-[11px] font-bold">Hapus</button>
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

  // Sambungkan tab baru "📊 Data & Export" ke Admin Panel
  const _origRenderViewDC = renderCurrentView;
  renderCurrentView = function () {
    _origRenderViewDC();
    if (state.currentView !== 'admin_panel' || !isAdminNS()) return;
    const card = document.querySelector('#appContainer .sap-card');
    if (!card) return;
    const tabBar = card.querySelector('.flex.border-b');
    if (tabBar && !document.getElementById('tabBtnDataCenter')) {
      tabBar.insertAdjacentHTML('beforeend', `
        <button id="tabBtnDataCenter" onclick="state.adminTab='data_center'; renderCurrentView();"
          class="py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap ${state.adminTab === 'data_center' ? 'bg-white text-[#107E3E] shadow-sm' : 'text-[#6A6D70]'}">📊 Data &amp; Export</button>
      `);
    }
    if (state.adminTab === 'data_center') {
      while (tabBar && tabBar.nextElementSibling) tabBar.nextElementSibling.remove();
      card.insertAdjacentHTML('beforeend', renderDataCenterBody());
    }
  };

  // Sinkronkan juga URL GSheet dari Supabase agar bisa klik "Sync Semua GSheet" dari PC mana saja
  const _origApplyCfgDC = applyConfigEntry;
  applyConfigEntry = function (key, val) {
    if (key === 'gsheetCfg' && val && typeof val === 'object') {
      state.gsheetCfg = { ...state.gsheetCfg, ...val };
      safeSet(KEYS.GSHEET, state.gsheetCfg);
      return;
    }
    _origApplyCfgDC(key, val);
  };
})();