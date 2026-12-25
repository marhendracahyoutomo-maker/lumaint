// =========================================================================
// LUMAINT — MODUL AUTONOMOUS MAINTENANCE (AM) V2.2
// Pembaruan V2.2 (Tanpa mengubah fitur V2.1 yang sudah OK):
// 1. Parameter Aturan Generator Fleksibel oleh Admin (Setiap Hari, Setiap Shift Aktif,
//    Mingguan/2-Mingguan pilih Hari, Setiap Tanggal 1-31, Keterangan Planning, Multi-Sheet Excel).
// 2. Dropdown Ganti/Pilih Nama MO & OP langsung di Preview Generator, Wadah Staff & Wadah Admin.
// 3. Auto-Gate Jam Kerja Hari Ini: Tiket untuk besok/mendatang TIDAK muncul di Wadah Staff/OP/MO
//    & Badge hari ini; otomatis muncul saat tanggal & jam kerja shift-nya tiba.
// 4. Wadah Baru: "Wadah Jadwal Admin" untuk melihat semua tiket terjadwal (Hari Ini / Besok / Semua)
//    dan mengedit penuh seluruh isi tiket maupun menghapusnya.
// =========================================================================
(function () {
  const AM_KEYS = {
    TICKETS: 'lumaint_app_am_tickets',
    CONFIG: 'lumaint_app_am_config'
  };

  function escSvgText(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeStdSvg(title, subtitle, c1 = '#0A6ED1', c2 = '#354A5F') {
    const safeTitle = escSvgText(title);
    const safeSub = escSvgText(subtitle);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="14" y="14" width="392" height="212" rx="12" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2" stroke-dasharray="6,4"/><text x="50%" y="44%" fill="#FFFFFF" font-family="sans-serif" font-size="16" font-weight="bold" text-anchor="middle">STANDAR: ${safeTitle}</text><text x="50%" y="62%" fill="#E2E8F0" font-family="sans-serif" font-size="13" text-anchor="middle">${safeSub}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }

  function localYmd(d = new Date()) {
    const dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  // Tanggal kerja operasional (jika Shift 3 lewat tengah malam misal 01:00 pagi, masih terhitung jam kerja kemarin + hari ini)
  function getOperationalWorkWindow() {
    const now = new Date();
    const todayStr = localYmd(now);
    const shift = typeof getActiveShiftInfo === 'function'
      ? getActiveShiftInfo(now)
      : { code: 'S1', outsideHours: false, activeHours: { S1: ['06:00', '14:00'], S2: ['14:00', '22:00'], S3: ['22:00', '06:00'] } };

    const curMin = now.getHours() * 60 + now.getMinutes();
    const hrs = shift.activeHours || { S1: ['06:00', '14:00'], S2: ['14:00', '22:00'], S3: ['22:00', '06:00'] };
    const toM = s => { const [h, m] = String(s || '00:00').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

    // Shift mana saja yang jam kerjanya sudah dimulai pada hari ini
    const unlockedShiftsToday = new Set(['S1']);
    if (curMin >= toM(hrs.S1?.[0] || '06:00')) unlockedShiftsToday.add('S1');
    if (curMin >= toM(hrs.S2?.[0] || '14:00') || shift.code === 'S2' || shift.code === 'S3') unlockedShiftsToday.add('S2');
    if (curMin >= toM(hrs.S3?.[0] || '22:00') || shift.code === 'S3') unlockedShiftsToday.add('S3');
    // Jika dini hari sebelum S1 mulai (masih lanjutan S3 kemarin), S1 hari ini tetap bisa dilihat persiapan pagi
    if (curMin < toM(hrs.S1?.[0] || '06:00')) unlockedShiftsToday.add('S1');

    return { todayStr, shiftCode: shift.code, unlockedShiftsToday };
  }

  // Filter Utama: Apakah tiket sudah waktunya muncul di Wadah Operasional (Staff / OP / MO)?
  // - Tiket masa depan (planDate > hari ini) -> TIDAK MUNCUL (tersimpan di Wadah Jadwal Admin)
  // - Tiket hari ini tetapi shift-nya belum mulai (jika kunci jam shift diaktifkan) -> menunggu jam shift
  // - Tiket hari ini yang sudah masuk jam kerjanya ATAU tiket kemarin yang belum selesai (overdue) -> MUNCUL
  function isTicketVisibleForWorkNow(t) {
    if (!t || !t.planDate) return true;
    const { todayStr, unlockedShiftsToday } = getOperationalWorkWindow();
    if (t.planDate > todayStr) return false; // Tiket besok / lusa ditahan sampai harinya tiba!
    if (t.planDate < todayStr) return true;  // Tiket hari lalu yang belum CLOSED tetap tampil agar diselesaikan
    const lockShiftHour = state.amConfig?.ticketParams?.gateByShiftHour !== false;
    if (!lockShiftHour) return true;
    const code = (t.shiftCode || 'S1').toUpperCase();
    const configured = window.AIP?.rules?.shiftTriggers?.[code];
    const hours = getActiveShiftInfo(new Date()).activeHours || {};
    const trigger = configured || hours[code]?.[0];
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trigger || '')) return false;
    const [h,m] = trigger.split(':').map(Number);
    const now = new Date();
    return now.getHours()*60 + now.getMinutes() >= h*60+m;
  }

  // Master Kegiatan + Poin Standar Default
  const DEFAULT_ACTIVITY_TYPES = [
    {
      id: 'ORING_SHIFTLY',
      label: 'AM O-Ring Nozzle (Shiftly)',
      mode: 'NOZZLE',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'O-Ring utuh, elastis (tidak getas/robek), terpasang presisi di alur nozzle & tidak menetes saat tes tekanan.',
      stdPhoto: makeStdSvg('O-RING NOZZLE', 'Utuh, Rapat & Tidak Menetes', '#0A6ED1', '#1E3A8A'),
      points: []
    },
    {
      id: 'ROLLING_MINGGUAN',
      label: 'Rolling Mingguan MO (O-Ring & Seal)',
      mode: 'NOZZLE',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'Seluruh O-Ring & seal nozzle diganti/dicek sesuai jadwal rolling mingguan, ulir bersih dari kerak produk.',
      stdPhoto: makeStdSvg('ROLLING O-RING & SEAL', 'Ulir Bersih & Seal Baru Presisi', '#5D36FF', '#312E81'),
      points: []
    },
    {
      id: 'TEFLON_2MINGGUAN',
      label: 'Ganti Teflon Rutin (2 Mingguan)',
      mode: 'POINTS',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'Teflon mulus tanpa goresan/gosong, ketebalan rata, hasil sealing rapat sempurna.',
      stdPhoto: makeStdSvg('PENGGANTIAN TEFLON', 'Permukaan Mulus & Presisi', '#0284C7', '#0F172A'),
      points: [
        { name: 'Teflon Jaw / Heater Depan', stdCond: 'Permukaan teflon rata, tidak gosong/sobek, kencang', stdPhoto: makeStdSvg('Teflon Depan', 'Tidak Sobek / Gosong', '#0284C7', '#1E293B') },
        { name: 'Teflon Jaw / Heater Belakang', stdCond: 'Permukaan teflon rata, tidak terkelupas, bersih dari sisa plastik', stdPhoto: makeStdSvg('Teflon Belakang', 'Bersih & Rata', '#0284C7', '#1E293B') },
        { name: 'Rubber / Silicone Pad Penekan', stdCond: 'Karet penekan kenyal, tidak penyok/retak, posisi lurus', stdPhoto: makeStdSvg('Silicone Pad', 'Permukaan Rata & Kenyal', '#0284C7', '#1E293B') },
        { name: 'Tes Hasil Sealing & Kebocoran', stdCond: 'Jalankan sampel: hasil seal kuat, rapi, tidak bocor saat ditekan', stdPhoto: makeStdSvg('Tes Sealing', 'Seal Rapat Tidak Bocor', '#107E3E', '#064E3B') }
      ]
    },
    {
      id: 'BASIC_CONDITION',
      label: 'Pengecekan Mesin (Basic Condition)',
      mode: 'POINTS',
      defaultTargetRole: 'OP_MO',
      requireBeforeAfter: true,
      requirePartInput: false,
      stdCondition: 'Mesin bersih, baut kencang, pelumasan cukup, tidak ada kebocoran angin/cairan.',
      stdPhoto: makeStdSvg('BASIC CONDITION (CLIT)', 'Clean, Lubricate, Inspect, Tighten', '#107E3E', '#064E3B'),
      points: [
        { name: '1. Area Frame & Body Utama', stdCond: 'Bersih dari tumpahan cairan, debu & sisa kemasan', stdPhoto: makeStdSvg('1. Frame & Body', 'Bersih Tanpa Tumpahan Cairan', '#107E3E', '#14532D') },
        { name: '2. Unit Filling Valve & Piping', stdCond: 'Sambungan clamp/pipa rapat, tidak ada rembesan produk', stdPhoto: makeStdSvg('2. Filling & Piping', 'Clamp Kencang & Kering', '#107E3E', '#14532D') },
        { name: '3. Pneumatic, Regulator & Selang PU', stdCond: 'Tekanan angin sesuai std (5-6 Bar), tidak ada selang bocor/tertekuk', stdPhoto: makeStdSvg('3. Pneumatic 5-6 Bar', 'Tidak Ada Bocor Angin', '#107E3E', '#14532D') },
        { name: '4. Conveyor, Guide Rail & Rantai', stdCond: 'Lancar, pelumasan cukup, baut guide tidak kendor', stdPhoto: makeStdSvg('4. Conveyor & Rail', 'Baut Kencang & Terlumasi', '#107E3E', '#14532D') },
        { name: '5. Sensor Photoelectric & Proximity', stdCond: 'Lensa sensor bersih, bracket kokoh, indikator menyala responsif', stdPhoto: makeStdSvg('5. Sensor & Bracket', 'Lensa Bersih & Fokus Tepat', '#107E3E', '#14532D') },
        { name: '6. Unit Capping / Sealing Head', stdCond: 'Head bersih, spring/torsi normal, tidak merusak tutup/kemasan', stdPhoto: makeStdSvg('6. Capping / Sealing', 'Torsi Normal & Bersih', '#107E3E', '#14532D') },
        { name: '7. Panel HMI, Tombol & Kabel', stdCond: 'Layar HMI bersih, pintu panel rapat, tidak ada kabel terkelupas', stdPhoto: makeStdSvg('7. Panel & HMI', 'Tertutup Rapat & Aman', '#107E3E', '#14532D') },
        { name: '8. Safety Cover, Interlock & Emergency', stdCond: 'Cover terpasang utuh, baut lengkap, tombol Emergency berfungsi', stdPhoto: makeStdSvg('8. Safety & Cover', 'Cover Lengkap & Aman', '#107E3E', '#14532D') }
      ]
    },
    {
      id: 'PERSIAPAN_MESIN',
      label: 'AM Persiapan Mesin (Shift Berikutnya)',
      mode: 'POINTS',
      defaultTargetRole: 'OP_MO',
      requireBeforeAfter: true,
      requirePartInput: false,
      stdCondition: 'Jalur bersih, change-part sesuai varian berikutnya, parameter siap start tanpa kendala.',
      stdPhoto: makeStdSvg('PERSIAPAN SHIFT BERIKUTNYA', 'Siap Running Tepat Waktu', '#E9730C', '#7C2D12'),
      points: [
        { name: '1. Flushing / Kebersihan Jalur Produk', stdCond: 'Jalur tangki & nozzle bersih dari sisa varian sebelumnya', stdPhoto: makeStdSvg('1. Kebersihan Jalur', 'Bebas Sisa Produk Lama', '#E9730C', '#7C2D12') },
        { name: '2. Pengecekan Nozzle & Koneksi Selang', stdCond: 'Nozzle lengkap, lurus, tidak mampet & clamp terpasang kuat', stdPhoto: makeStdSvg('2. Nozzle & Selang', 'Rapat & Tidak Mampet', '#E9730C', '#7C2D12') },
        { name: '3. Setting Guide, Change Part & Kemasan', stdCond: 'Lebar rail & ukuran starwheel/holder sesuai varian shift berikutnya', stdPhoto: makeStdSvg('3. Guide & Change Part', 'Sesuai Ukuran Varian Baru', '#E9730C', '#7C2D12') },
        { name: '4. Verifikasi Parameter HMI & Tekanan', stdCond: 'Resep HMI, suhu heater & tekanan angin sesuai standar SOP', stdPhoto: makeStdSvg('4. Parameter HMI', 'Suhu & Tekanan Sesuai Std', '#E9730C', '#7C2D12') }
      ]
    },
    {
      id: 'AM_KETERANGAN',
      label: 'AM Terjadwal (Keterangan Planning)',
      mode: 'NOZZLE',
      defaultTargetRole: 'MO',
      requireBeforeAfter: true,
      requirePartInput: true,
      stdCondition: 'Seluruh item kerja AM 1 Jam pada keterangan planning diselesaikan & dites normal.',
      stdPhoto: makeStdSvg('AM TERJADWAL PLANNING', 'Sesuai Instruksi Planning Produksi', '#0A6ED1', '#1E293B'),
      points: []
    }
  ];

  // PARAMETER ATURAN GENERATOR JADWAL (BISA DIEDIT/DITAMBAH/ON-OFF OLEH ADMIN!)
  // freqType:
  // - 'PLAN_RUNNING_SHIFT' : Setiap shift dimana mesin tsb aktif jalan di file Planning
  // - 'PLAN_PREP_NEXT'     : Saat mesin off di shift sebelumnya lalu start jalan di shift berikutnya (File Planning)
  // - 'PLAN_KETERANGAN'    : Saat nama mesin disebut di baris KETERANGAN Planning ("ADA AM")
  // - 'DAILY'              : Setiap Hari
  // - 'WEEKLY'             : Mingguan pada hari tertentu (daysOfWeek: [1]=Senin, dst)
  // - 'BIWEEKLY'           : 2 Minggu Sekali (mulai minggu ke-2 dari patokan Senin) pada hari tertentu
  // - 'MONTHLY_DATES'      : Setiap Tanggal Tertentu dalam sebulan (datesOfMonth: [1, 15], dst)
  const DEFAULT_GENERATOR_RULES = [
    {
      id: 'RULE_ORING_SHIFT',
      enabled: true,
      name: 'O-Ring Nozzle Setiap Shift Mesin Jalan',
      activityId: 'ORING_SHIFTLY',
      freqType: 'PLAN_RUNNING_SHIFT',
      shifts: ['S1', 'S2', 'S3'],
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      datesOfMonth: [],
      machineScope: 'FLAG_ORING_SHIFTLY', // ALL | FLAG_ORING_SHIFTLY | FLAG_ROLLING_MO | FLAG_TEFLON_2W | FLAG_BASIC | CUSTOM
      customMachines: [],
      targetRole: 'MO',
      autoAssignRollingMo: false, // false = masuk Wadah Staff (rekomendasi rolling tetap tampil), true = langsung ter-assign ke MO
      includeInFileUpload: true,
      includeInRoutineBtn: false
    },
    {
      id: 'RULE_PREP_SHIFT',
      enabled: true,
      name: 'Persiapan Mesin Sebelum Shift Berikutnya Jalan',
      activityId: 'PERSIAPAN_MESIN',
      freqType: 'PLAN_PREP_NEXT',
      shifts: ['S1', 'S2'],
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      datesOfMonth: [],
      machineScope: 'ALL',
      customMachines: [],
      targetRole: 'OP_MO',
      autoAssignRollingMo: false,
      includeInFileUpload: true,
      includeInRoutineBtn: false
    },
    {
      id: 'RULE_KET_PLAN',
      enabled: true,
      name: 'Instruksi Baris KETERANGAN Planning (Misal: ADA AM 1 JAM)',
      activityId: 'AM_KETERANGAN',
      freqType: 'PLAN_KETERANGAN',
      shifts: ['S1'],
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      datesOfMonth: [],
      machineScope: 'ALL',
      customMachines: [],
      targetRole: 'MO',
      autoAssignRollingMo: false,
      includeInFileUpload: true,
      includeInRoutineBtn: false
    },
    {
      id: 'RULE_ROLLING_WEEKLY',
      enabled: true,
      name: 'Rolling MO 1 Minggu 1x (O-Ring & Seal)',
      activityId: 'ROLLING_MINGGUAN',
      freqType: 'WEEKLY',
      shifts: ['S1'],
      daysOfWeek: [1], // Default setiap Senin (Admin bebas ubah ke hari apa saja / tanggal berapa saja)
      datesOfMonth: [],
      machineScope: 'FLAG_ROLLING_MO',
      customMachines: [],
      targetRole: 'MO',
      autoAssignRollingMo: false,
      includeInFileUpload: true,
      includeInRoutineBtn: true
    },
    {
      id: 'RULE_TEFLON_2W',
      enabled: true,
      name: 'Penggantian Teflon Rutin 2 Minggu Sekali',
      activityId: 'TEFLON_2MINGGUAN',
      freqType: 'BIWEEKLY',
      shifts: ['S1'],
      daysOfWeek: [1], // Default Senin pada minggu ke-2
      datesOfMonth: [],
      machineScope: 'FLAG_TEFLON_2W',
      customMachines: [],
      targetRole: 'MO',
      autoAssignRollingMo: false,
      includeInFileUpload: true,
      includeInRoutineBtn: true
    },
    {
      id: 'RULE_BASIC_COND',
      enabled: true,
      name: 'Pengecekan Mesin Basic Condition (CLIT)',
      activityId: 'BASIC_CONDITION',
      freqType: 'WEEKLY',
      shifts: ['S1'],
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      datesOfMonth: [],
      machineScope: 'FLAG_BASIC',
      customMachines: [],
      targetRole: 'OP_MO',
      autoAssignRollingMo: false,
      includeInFileUpload: false, // Tidak otomatis numpuk saat upload planning kecuali diaktifkan Admin!
      includeInRoutineBtn: true
    }
  ];

  function makeNozArr(n) {
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  const DEFAULT_AM_CONFIG = {
    anchorMonday: '2026-12-14',
    gsheetStdCsvUrl: '',
    gsheetMachCsvUrl: '',
    okLabel: 'OK (Sesuai Standar)',
    ngLabel: 'TIDAK OK (Ada Temuan)',
    actionOptions: [
      'Bersihkan & Kencangkan Sesuai Standar',
      'Ganti O-Ring / Seal Baru',
      'Ganti Teflon Baru',
      'Adjustment / Setting Ulang',
      'Lubrikasi / Pelumasan Ulang',
      'Butuh Follow-Up Tiket Abnormality / Part Baru'
    ],
    ticketParams: {
      mandatoryPhotoPerPoint: true,
      mandatoryNoteOnNg: true,
      autoCreateAbnOnNg: false,
      gateByShiftHour: true // Tiket muncul hanya saat tanggal & jam kerja shift hari ini tiba!
    },
    generatorRules: DEFAULT_GENERATOR_RULES,
    activityTypes: DEFAULT_ACTIVITY_TYPES,
    machines: [
      { code: 'APL4S 21 8L', alias: ['APL4S 21', 'LIM08020'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 22 8L', alias: ['APL4S 22', 'LIM08037'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 23 8L', alias: ['APL4S 23', 'LIM08038'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 24 8L', alias: ['APL4S 24', 'LIM08023'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 25 8L', alias: ['APL4S 25', 'LIM08024'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 27 8L', alias: ['APL4S 27', 'LIM08026'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 29 8L', alias: ['APL4S 29', 'LIM08028'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 02 8L', alias: ['APL4S 02', 'LIM08002'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'APL4S 31 6L', alias: ['APL4S 31', 'LIM06001'], teflon2Weekly: true, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 6, enabledNozzles: makeNozArr(6), basicInspection: true },
      { code: 'AR60PM2 18', alias: ['APK 18', 'AR60PM2 18', 'LIRTM007', 'ARP60 18'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'AR60P 23', alias: ['APK 23', 'AR60P 23', 'LIRTM010', 'ARP60 23'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'SUNPACK', alias: ['SUNPACK', 'LIRTS015'], teflon2Weekly: false, oringShiftly: true, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true },
      { code: 'HUITUO 01', alias: ['HUITUO 01', 'LIFLB008'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 04', alias: ['XIANFEI 04', 'LIFLB010'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 05', alias: ['XIANFEI 05', 'LIFLB014'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 08', alias: ['XIANFEI 08', 'LIFLB012'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 09', alias: ['XIANFEI 09', 'LIFLB013'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'XIANFEI 10', alias: ['XIANFEI 10', 'LIFLB025'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 12, enabledNozzles: makeNozArr(12), basicInspection: true },
      { code: 'YIYUAN 01', alias: ['YIYUAN 01', 'LIFLB031'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 10, enabledNozzles: makeNozArr(10), basicInspection: true },
      { code: 'VEGA 01', alias: ['VEGA 01', 'LIFLB011'], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: false, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true }
    ]
  };

  function repairBrokenDefaultSvg(photoUrl, fallbackTitle, fallbackSub) {
    if (!photoUrl) return makeStdSvg(fallbackTitle, fallbackSub);
    if (photoUrl.startsWith('data:image/svg+xml;base64,')) {
      try {
        const decoded = decodeURIComponent(escape(atob(photoUrl.split(',')[1])));
        if (/&(?!amp;|lt;|gt;|quot;|#39;)/.test(decoded)) {
          return makeStdSvg(fallbackTitle, fallbackSub);
        }
      } catch {
        return makeStdSvg(fallbackTitle, fallbackSub);
      }
    }
    return photoUrl;
  }

  function normalizeAmConfig(raw) {
    const cfg = { ...DEFAULT_AM_CONFIG, ...(raw || {}) };
    cfg.ticketParams = { ...DEFAULT_AM_CONFIG.ticketParams, ...(raw?.ticketParams || {}) };
    if (!Array.isArray(cfg.actionOptions) || !cfg.actionOptions.length) cfg.actionOptions = DEFAULT_AM_CONFIG.actionOptions.slice();
    if (!Array.isArray(cfg.activityTypes) || !cfg.activityTypes.length) cfg.activityTypes = JSON.parse(JSON.stringify(DEFAULT_ACTIVITY_TYPES));
    if (!Array.isArray(cfg.machines) || !cfg.machines.length) cfg.machines = JSON.parse(JSON.stringify(DEFAULT_AM_CONFIG.machines));
    if (!Array.isArray(cfg.generatorRules) || !cfg.generatorRules.length) cfg.generatorRules = JSON.parse(JSON.stringify(DEFAULT_GENERATOR_RULES));

    cfg.activityTypes = cfg.activityTypes.map(a => ({
      ...a,
      stdPhoto: repairBrokenDefaultSvg(a.stdPhoto, a.label, 'Standar AM'),
      points: (a.points || []).map(p => ({
        ...p,
        stdPhoto: repairBrokenDefaultSvg(p.stdPhoto, p.name, 'Kondisi Standar OK')
      }))
    }));

    cfg.machines = cfg.machines.map(m => {
      const en = Array.isArray(m.enabledNozzles) && m.enabledNozzles.length
        ? m.enabledNozzles.map(Number).filter(Boolean).sort((a, b) => a - b)
        : makeNozArr(Number(m.activeNozzles) || 0);
      return { ...m, enabledNozzles: en, activeNozzles: en.length };
    });
    return cfg;
  }

  state.amTickets = safeGet(AM_KEYS.TICKETS, []);
  state.amConfig = normalizeAmConfig(safeGet(AM_KEYS.CONFIG, {}));

  const amUi = window.amUi = {
    filterGrup: 'ALL',
    search: '',
    parsedPreview: null,
    planDate: localYmd(),
    planEndDate: localYmd(),
    selectedActId: 'BASIC_CONDITION',
    stdTab: 'activities', // activities | rules | params | gsheet
    schedFilter: 'UPCOMING', // TODAY | UPCOMING | ALL
    schedGrup: 'ALL',
    schedSearch: ''
  };

  window.amSelectActivity = function (actId) { amUi.selectedActId = actId; renderCurrentView(); };
  window.amSelectStdTab = function (tabName) { amUi.stdTab = tabName; renderCurrentView(); };
  window.amSetFilterGrup = function (g) { amUi.filterGrup = g; renderCurrentView(); };
  window.amSetSchedFilter = function (f) { amUi.schedFilter = f; renderCurrentView(); };

  let amExecDraft = null;
  const pendingAmIds = new Set();
  let amChannel = null;

  // =========================================================================
  // 1. LOADER LIBRARY EXCEL & PDF
  // =========================================================================
  function ensureXlsxLib() {
    return new Promise((resolve, reject) => {
      if (window.XLSX) return resolve(window.XLSX);
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => resolve(window.XLSX);
      sc.onerror = () => reject(new Error('Gagal memuat library Excel.'));
      document.head.appendChild(sc);
    });
  }

  function ensurePdfLib() {
    return new Promise((resolve, reject) => {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      sc.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      sc.onerror = () => reject(new Error('Gagal memuat library PDF.'));
      document.head.appendChild(sc);
    });
  }

  // =========================================================================
  // 2. SUPABASE REAL-TIME SYNC (+ SUPPORT DELETE TIKET OLEH ADMIN)
  // =========================================================================
  function makeAmId() {
    return typeof makeUniqueTicketId === 'function'
      ? makeUniqueTicketId('AM')
      : 'AM-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5).toUpperCase();
  }

  function sortAmDesc(arr) {
    return (arr || []).slice().sort((a, b) => {
      if ((a.planDate || '') !== (b.planDate || '')) return (b.planDate || '').localeCompare(a.planDate || '');
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }

  async function pushAmTicket(ticket) {
    state.amTickets = sortAmDesc([ticket, ...state.amTickets.filter(x => x.id !== ticket.id)]);
    safeSet(AM_KEYS.TICKETS, state.amTickets);

    if (typeof sbClient === 'undefined' || !sbClient) return false;
    try {
      pendingAmIds.add(ticket.id);
      const copy = JSON.parse(JSON.stringify(ticket));
      if (typeof uploadPhotoToSupabase === 'function') {
        if (copy.fotoBefore) copy.fotoBefore = await uploadPhotoToSupabase(copy.fotoBefore, `${copy.id}_am_b`);
        if (copy.fotoAfter) copy.fotoAfter = await uploadPhotoToSupabase(copy.fotoAfter, `${copy.id}_am_a`);
        if (Array.isArray(copy.pointResults)) {
          for (let i = 0; i < copy.pointResults.length; i++) {
            const pr = copy.pointResults[i];
            if (pr.fotoBefore && pr.fotoBefore.startsWith('data:image/')) {
              pr.fotoBefore = await uploadPhotoToSupabase(pr.fotoBefore, `${copy.id}_pt${i + 1}_b`);
            }
            if (pr.fotoAfter && pr.fotoAfter.startsWith('data:image/')) {
              pr.fotoAfter = await uploadPhotoToSupabase(pr.fotoAfter, `${copy.id}_pt${i + 1}_a`);
            }
          }
        }
      }
      const { error } = await sbClient.from('am_tickets').upsert({
        id: copy.id,
        status: copy.status || 'UNASSIGNED',
        grup: copy.grup || '',
        updated_at: new Date().toISOString(),
        data: copy
      });
      if (error) throw error;
      state.amTickets = sortAmDesc([copy, ...state.amTickets.filter(x => x.id !== copy.id)]);
      safeSet(AM_KEYS.TICKETS, state.amTickets);
    } catch (err) {
      console.warn('AM Supabase sync:', err.message || err);
      return false;
    } finally {
      pendingAmIds.delete(ticket.id);
    }
    return true;
  }

  async function deleteAmTicketFromCloud(id) {
    state.amTickets = state.amTickets.filter(x => x.id !== id);
    safeSet(AM_KEYS.TICKETS, state.amTickets);
    if (typeof sbClient !== 'undefined' && sbClient) {
      try { await sbClient.from('am_tickets').delete().eq('id', id); } catch {}
    }
  }

  async function pullAmTickets() {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const { data, error } = await sbClient.from('am_tickets').select('data');
      if (error || !data) return;
      const map = new Map();
      data.forEach(r => { if (r.data && r.data.id) map.set(r.data.id, r.data); });
      state.amTickets.forEach(t => { if (t && pendingAmIds.has(t.id)) map.set(t.id, t); });
      const merged = sortAmDesc([...map.values()]);
      const oldSig = state.amTickets.map(t => `${t.id}:${t.planDate}:${t.shiftCode}:${t.status}:${t.executorName}:${(t.assistExecutors || []).join(',')}:${t.helpRequested}`).join('|');
      const newSig = merged.map(t => `${t.id}:${t.planDate}:${t.shiftCode}:${t.status}:${t.executorName}:${(t.assistExecutors || []).join(',')}:${t.helpRequested}`).join('|');
      state.amTickets = merged;
      safeSet(AM_KEYS.TICKETS, state.amTickets);
      if (oldSig !== newSig && typeof refreshUiSafely === 'function') refreshUiSafely();
    } catch {}
  }

  async function saveAmConfig() {
    state.amConfig = normalizeAmConfig(state.amConfig);
    safeSet(AM_KEYS.CONFIG, state.amConfig);
    if (typeof uploadPhotoToSupabase === 'function' && typeof sbClient !== 'undefined' && sbClient) {
      for (const act of state.amConfig.activityTypes) {
        if (act.stdPhoto && act.stdPhoto.startsWith('data:image/') && !act.stdPhoto.startsWith('data:image/svg+xml')) {
          act.stdPhoto = await uploadPhotoToSupabase(act.stdPhoto, `am_std_${act.id}`);
        }
        for (let i = 0; i < (act.points || []).length; i++) {
          const pt = act.points[i];
          if (pt.stdPhoto && pt.stdPhoto.startsWith('data:image/') && !pt.stdPhoto.startsWith('data:image/svg+xml')) {
            pt.stdPhoto = await uploadPhotoToSupabase(pt.stdPhoto, `am_std_${act.id}_p${i + 1}`);
          }
        }
      }
      safeSet(AM_KEYS.CONFIG, state.amConfig);
    }
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: 'amConfig', value: state.amConfig });
    }
  }
  window.saveAmConfig = saveAmConfig;

  function setupAmRealtime() {
    if (typeof sbClient === 'undefined' || !sbClient || amChannel) return;
    try {
      amChannel = sbClient
        .channel('lumaint-am-rt-' + Math.random().toString(36).slice(2, 6))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'am_tickets' }, payload => {
          if (payload.eventType === 'DELETE' && payload.old?.id) {
            state.amTickets = state.amTickets.filter(x => x.id !== payload.old.id);
            safeSet(AM_KEYS.TICKETS, state.amTickets);
            if (typeof refreshUiSafely === 'function') refreshUiSafely();
          } else if (payload.new?.data) {
            const t = payload.new.data;
            state.amTickets = sortAmDesc([t, ...state.amTickets.filter(x => x.id !== t.id)]);
            safeSet(AM_KEYS.TICKETS, state.amTickets);
            if (typeof refreshUiSafely === 'function') refreshUiSafely();
          }
        })
        .subscribe();
    } catch {}
  }

  const _origApplyCfgAm = applyConfigEntry;
  applyConfigEntry = function (key, val) {
    if (key === 'amConfig' && val && typeof val === 'object') {
      state.amConfig = normalizeAmConfig(val);
      safeSet(AM_KEYS.CONFIG, state.amConfig);
      return;
    }
    _origApplyCfgAm(key, val);
  };

  const _origPullAm = pullFromCloud;
  pullFromCloud = async function (manual = false) {
    await _origPullAm(manual);
    setupAmRealtime();
    await pullAmTickets();
  };

  // =========================================================================
  // 3. GENERATOR POIN STANDAR DINAMIS
  // =========================================================================
  function getActivityDef(amType) {
    return state.amConfig.activityTypes.find(a => a.id === amType) || state.amConfig.activityTypes[0];
  }

  function matchMachineConfig(rawName) {
    const up = String(rawName || '').toUpperCase().trim();
    if (!up) return null;
    return state.amConfig.machines.find(m => {
      if (up.includes(m.code.toUpperCase())) return true;
      return (m.alias || []).some(al => al && up.includes(al.toUpperCase()));
    }) || null;
  }

  function buildRequiredPointsForTicket(t) {
    const act = getActivityDef(t.amType);
    const mCfg = matchMachineConfig(t.machineName);

    if (act && act.mode === 'NOZZLE') {
      const nozList = (mCfg && Array.isArray(mCfg.enabledNozzles) && mCfg.enabledNozzles.length)
        ? mCfg.enabledNozzles
        : makeNozArr(Number(t.activeNozzles) || 8);

      return nozList.map(n => ({
        key: `NOZ_${n}`,
        name: `Nozzle #${n}`,
        stdCond: act.stdCondition || 'O-Ring & Nozzle bersih, rapat, tidak bocor/menetes.',
        stdPhoto: repairBrokenDefaultSvg(act.stdPhoto, `Nozzle #${n}`, 'O-Ring Utuh & Tidak Bocor')
      }));
    }

    if (act && Array.isArray(act.points) && act.points.length) {
      const filtered = act.points.filter(p => !p.machineFilter || t.machineName.toUpperCase().includes(p.machineFilter.toUpperCase()));
      const sourcePts = filtered.length ? filtered : act.points;
      return sourcePts.map((p, idx) => ({
        key: `PT_${idx + 1}`,
        name: p.name,
        stdCond: p.stdCond || act.stdCondition || 'Sesuai standar operasional mesin.',
        stdPhoto: repairBrokenDefaultSvg(p.stdPhoto || act.stdPhoto, p.name, 'Kondisi Standar OK')
      }));
    }

    return [{
      key: 'PT_1',
      name: t.machineName,
      stdCond: act?.stdCondition || 'Kondisi bersih, kencang & berfungsi normal.',
      stdPhoto: repairBrokenDefaultSvg(act?.stdPhoto, t.machineName, 'Kondisi Standar')
    }];
  }

  // =========================================================================
  // 4. MESIN RULE-ENGINE GENERATOR (BERDASARKAN PARAMETER ADMIN!)
  // =========================================================================
  function getWeekIndex(dateStr) {
    const target = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    const anchor = new Date((state.amConfig.anchorMonday || '2026-12-14') + 'T00:00:00');
    const diffDays = Math.floor((getMondayOfDate(target) - getMondayOfDate(anchor)) / 86400000);
    return Math.max(0, Math.floor(diffDays / 7));
  }

  function getCandidatesForGroupRole(grup, targetRole) {
    return state.users.filter(u => {
      const r = getNormalizedRole(u);
      if (r !== 'OPERATOR' && r !== 'MO') return false;
      if (targetRole === 'MO' && r !== 'MO') return false;
      if (targetRole === 'OP' && r !== 'OPERATOR') return false;
      const sameGrup = (u.grup || '').toUpperCase() === (grup || '').toUpperCase();
      const ov = state.rosterOverrides[u.idUser] || {};
      const isOtHere = ov.status === 'OT' && (ov.otGrup || '').toUpperCase() === (grup || '').toUpperCase();
      if (ov.status === 'CUTI') return false;
      return sameGrup || isOtHere;
    });
  }

  function getSuggestedRollingMo(grup, dateStr, machineIdx = 0) {
    const mos = state.users.filter(u =>
      (u.role || '').toUpperCase() === 'MO' &&
      (u.grup || '').toUpperCase() === (grup || 'A').toUpperCase() &&
      ((state.rosterOverrides[u.idUser]?.status || 'NORMAL') !== 'CUTI')
    );
    if (!mos.length) return '';
    const wk = getWeekIndex(dateStr);
    return mos[(wk + machineIdx) % mos.length].idUser;
  }

  function getGroupForShiftOnDate(shiftCode, dateStr) {
    const d = dateStr ? new Date(dateStr + 'T08:00:00') : new Date();
    const map = typeof getShiftMapForDate === 'function' ? getShiftMapForDate(d) : { S1: 'A', S2: 'C', S3: 'B' };
    return map[shiftCode] || 'A';
  }

  function getMachinesMatchingRule(rule) {
    const all = state.amConfig.machines || [];
    const sc = rule.machineScope || 'ALL';
    if (sc === 'FLAG_ORING_SHIFTLY') return all.filter(m => m.oringShiftly);
    if (sc === 'FLAG_ROLLING_MO') return all.filter(m => m.oringWeeklyMo);
    if (sc === 'FLAG_TEFLON_2W') return all.filter(m => m.teflon2Weekly);
    if (sc === 'FLAG_BASIC') return all.filter(m => m.basicInspection);
    if (sc === 'CUSTOM') {
      const set = new Set((rule.customMachines || []).map(x => x.toUpperCase()));
      return all.filter(m => set.has(m.code.toUpperCase()));
    }
    return all;
  }

  function doesCalendarRuleMatchDate(rule, dateStr) {
    const dt = new Date(dateStr + 'T08:00:00');
    if (isNaN(dt.getTime())) return false;
    const dow = dt.getDay(); // 0=Minggu, 1=Senin ... 6=Sabtu
    const dom = dt.getDate(); // 1..31
    const wkIdx = getWeekIndex(dateStr);

    if (rule.freqType === 'DAILY') {
      // Jika Minggu libur dan tidak dicentang di daysOfWeek, hormati pilihan hari
      if (Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.length) return rule.daysOfWeek.includes(dow);
      return dow !== 0;
    }
    if (rule.freqType === 'WEEKLY') {
      const days = Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.length ? rule.daysOfWeek : [1];
      return days.includes(dow);
    }
    if (rule.freqType === 'BIWEEKLY') {
      const days = Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.length ? rule.daysOfWeek : [1];
      return (wkIdx % 2 === 1) && days.includes(dow);
    }
    if (rule.freqType === 'MONTHLY_DATES') {
      const dates = (rule.datesOfMonth || []).map(Number).filter(Boolean);
      return dates.includes(dom);
    }
    return false;
  }

  // Jalankan semua aturan kalender (DAILY / WEEKLY / BIWEEKLY / MONTHLY_DATES) pada 1 tanggal
  function evaluateCalendarRulesForDate(planDate, { forFileUpload = false, onlyRuleIds = null } = {}) {
    const drafts = [];
    const rules = (state.amConfig.generatorRules || []).filter(r => {
      if (!r.enabled) return false;
      if (!['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY_DATES'].includes(r.freqType)) return false;
      if (onlyRuleIds && !onlyRuleIds.includes(r.id)) return false;
      if (forFileUpload && !r.includeInFileUpload) return false;
      if (!forFileUpload && !onlyRuleIds && !r.includeInRoutineBtn) return false;
      return doesCalendarRuleMatchDate(r, planDate);
    });

    rules.forEach(rule => {
      const act = getActivityDef(rule.activityId);
      if (!act) return;
      const machs = getMachinesMatchingRule(rule);
      const shifts = Array.isArray(rule.shifts) && rule.shifts.length ? rule.shifts : ['S1'];
      shifts.forEach(sh => {
        const grup = getGroupForShiftOnDate(sh, planDate);
        machs.forEach((cfg, mIdx) => {
          const sugMo = getSuggestedRollingMo(grup, planDate, mIdx);
          const tRole = rule.targetRole || act.defaultTargetRole || 'MO';
          const ptCount = act.mode === 'NOZZLE' ? (cfg.activeNozzles || 8) : (act.points?.length || 1);
          drafts.push({
            ruleId: rule.id,
            ruleName: rule.name,
            amType: act.id,
            typeLabel: act.label,
            targetRole: tRole,
            planDate,
            shiftCode: sh,
            grup,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 0,
            suggestedMo: sugMo,
            directAssignee: rule.autoAssignRollingMo && sugMo ? `${sugMo}|MO` : '',
            detail: `[${rule.name}] ${act.label} mesin ${cfg.code} (${ptCount} ${act.mode === 'NOZZLE' ? 'Nozzle' : 'Poin'} wajib foto B/A).`
          });
        });
      });
    });

    return drafts;
  }

  const IND_MONTHS = {
    JANUARI: '01', FEBRUARI: '02', MARET: '03', APRIL: '04', MEI: '05', JUNI: '06',
    JULI: '07', AGUSTUS: '08', SEPTEMBER: '09', OKTOBER: '10', NOVEMBER: '11', DESEMBER: '12'
  };

  function extractDateFromText(txt, fallbackDate) {
    // Cari tanggal spesifik (misal: "PLANNING : Selasa , 22 DESEMBER 2026" atau "30 NOVEMBER 2026")
    const up = String(txt || '').toUpperCase();
    // Abaikan baris "Tgl.Berlaku : 12 Februari 2025" agar tidak salah ambil tanggal dokumen SOP!
    const cleaned = up.replace(/TGL\.?\s*BERLAKU[^\n]*/g, '');
    const m = cleaned.match(/(\d{1,2})\s+(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(\d{4})/);
    if (m) return `${m[3]}-${IND_MONTHS[m[2]]}-${String(m[1]).padStart(2, '0')}`;
    // Cek juga pola rentang seperti "30 NOVEMBER - 05 DESEMBER 2026" -> ambil tanggal awal
    const mRange = cleaned.match(/(\d{1,2})\s+(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s*-\s*\d{1,2}\s+[A-Z]+\s+(\d{4})/);
    if (mRange) return `${mRange[3]}-${IND_MONTHS[mRange[2]]}-${String(mRange[1]).padStart(2, '0')}`;
    return fallbackDate || amUi.planDate || localYmd();
  }

  // Evaluasi 1 lembar matriks Planning Produksi dengan Aturan Generator Admin
  function parseMatrixRowsWithAdminRules(rows2D, fallbackDate) {
    const flatText = rows2D.slice(0, 15).map(r => r.join(' ')).join('\n');
    const planDate = extractDateFromText(flatText, fallbackDate);

    let s1Col = 2, s2Col = 8, s3Col = 14, machineCol = 1;
    rows2D.slice(0, 12).forEach(row => {
      row.forEach((cell, idx) => {
        const v = String(cell || '').toUpperCase().trim();
        if (v === 'MESIN') machineCol = idx;
        if (v.includes('SHIFT 1') || v === 'SHIFT1') s1Col = idx;
        if (v.includes('SHIFT 2') || v === 'SHIFT2') s2Col = idx;
        if (v.includes('SHIFT 3') || v === 'SHIFT3') s3Col = idx;
      });
    });

    const activePlanRules = (state.amConfig.generatorRules || []).filter(r => r.enabled && r.includeInFileUpload);
    const runningRules = activePlanRules.filter(r => r.freqType === 'PLAN_RUNNING_SHIFT');
    const prepRules = activePlanRules.filter(r => r.freqType === 'PLAN_PREP_NEXT');
    const ketRules = activePlanRules.filter(r => r.freqType === 'PLAN_KETERANGAN');

    const draftTickets = [];
    const keteranganNotes = [];
    let inKeterangan = false;

    rows2D.forEach((row) => {
      const rowStr = row.map(c => String(c || '').trim()).filter(Boolean).join(' ');
      if (!rowStr) return;

      if (/KETERANGAN\s*:/i.test(rowStr)) {
        inKeterangan = true;
        const cleanKet = rowStr.replace(/.*KETERANGAN\s*:\s*/i, '').trim();
        if (cleanKet) keteranganNotes.push(cleanKet);
        return;
      }
      if (inKeterangan) {
        if (/^\(|SUKESI|ANDRE|RECKY|HERLI/i.test(rowStr)) { inKeterangan = false; return; }
        if (rowStr.length > 4) keteranganNotes.push(rowStr);
      }

      const rawMesin = String(row[machineCol] || row[1] || row[0] || '').trim();
      const cfg = matchMachineConfig(rawMesin);
      if (!cfg) return;

      const sliceHasRun = (startC, endC) => {
        const seg = row.slice(startC, endC).map(x => String(x || '').trim()).filter(Boolean);
        return seg.length >= 2 ? seg.join(' • ') : '';
      };
      const s1Info = sliceHasRun(s1Col, s2Col);
      const s2Info = sliceHasRun(s2Col, s3Col);
      const s3Info = sliceHasRun(s3Col, s3Col + 6);
      const shiftsRun = [
        { code: 'S1', info: s1Info, grup: getGroupForShiftOnDate('S1', planDate) },
        { code: 'S2', info: s2Info, grup: getGroupForShiftOnDate('S2', planDate) },
        { code: 'S3', info: s3Info, grup: getGroupForShiftOnDate('S3', planDate) }
      ];

      // 1. Jalankan semua Rule bertipe PLAN_RUNNING_SHIFT yang sesuai dengan mesin & shift ini
      runningRules.forEach(rule => {
        const allowedMachs = getMachinesMatchingRule(rule);
        if (!allowedMachs.some(m => m.code === cfg.code)) return;
        const act = getActivityDef(rule.activityId);
        if (!act) return;
        shiftsRun.forEach((sh, idx) => {
          if (!sh.info) return;
          if (Array.isArray(rule.shifts) && rule.shifts.length && !rule.shifts.includes(sh.code)) return;
          const sugMo = getSuggestedRollingMo(sh.grup, planDate, idx);
          draftTickets.push({
            ruleId: rule.id,
            ruleName: rule.name,
            amType: act.id,
            typeLabel: act.label,
            targetRole: rule.targetRole || act.defaultTargetRole || 'MO',
            planDate,
            shiftCode: sh.code,
            grup: sh.grup,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 8,
            suggestedMo: sugMo,
            directAssignee: rule.autoAssignRollingMo && sugMo ? `${sugMo}|MO` : '',
            detail: `Mesin aktif ${sh.code} (${sh.info}). ${act.label}.`
          });
        });
      });

      // 2. Jalankan semua Rule bertipe PLAN_PREP_NEXT (Transisi mesin off -> shift berikutnya jalan)
      prepRules.forEach(rule => {
        const allowedMachs = getMachinesMatchingRule(rule);
        if (!allowedMachs.some(m => m.code === cfg.code)) return;
        const act = getActivityDef(rule.activityId);
        if (!act) return;

        if (!s1Info && s2Info && (!rule.shifts?.length || rule.shifts.includes('S1'))) {
          const prepGrup = getGroupForShiftOnDate('S1', planDate);
          const sugMo = getSuggestedRollingMo(prepGrup, planDate, 1);
          draftTickets.push({
            ruleId: rule.id,
            ruleName: rule.name,
            amType: act.id,
            typeLabel: act.label,
            targetRole: rule.targetRole || act.defaultTargetRole || 'OP_MO',
            planDate,
            shiftCode: 'S1',
            grup: prepGrup,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 0,
            suggestedMo: sugMo,
            directAssignee: rule.autoAssignRollingMo && sugMo ? `${sugMo}|MO` : '',
            detail: `Persiapan start produksi Shift 2 (${s2Info}).`
          });
        }
        if (!s2Info && s3Info && (!rule.shifts?.length || rule.shifts.includes('S2'))) {
          const prepGrup = getGroupForShiftOnDate('S2', planDate);
          const sugMo = getSuggestedRollingMo(prepGrup, planDate, 2);
          draftTickets.push({
            ruleId: rule.id,
            ruleName: rule.name,
            amType: act.id,
            typeLabel: act.label,
            targetRole: rule.targetRole || act.defaultTargetRole || 'OP_MO',
            planDate,
            shiftCode: 'S2',
            grup: prepGrup,
            machineName: cfg.code,
            activeNozzles: cfg.activeNozzles || 0,
            suggestedMo: sugMo,
            directAssignee: rule.autoAssignRollingMo && sugMo ? `${sugMo}|MO` : '',
            detail: `Persiapan start produksi Shift 3 (${s3Info}).`
          });
        }
      });
    });

    // 3. Jalankan Rule bertipe PLAN_KETERANGAN
    ketRules.forEach(rule => {
      const act = getActivityDef(rule.activityId);
      if (!act) return;
      keteranganNotes.forEach((note, idx) => {
        // Pisahkan jika 1 sel keterangan berisi beberapa kalimat dipisah titik koma
        note.split(/[;\n]+/).map(s => s.trim()).filter(Boolean).forEach(part => {
          if (!/AM\b|TEFLON|ORING|O-RING|NOZZLE|MAINTENANCE|SETTING/i.test(part)) return;
          const matched = matchMachineConfig(part);
          if (!matched && !/AM\b|TEFLON|ORING/i.test(part)) return;
          const shMatch = part.match(/SHIFT\s*([123])/i);
          const sh = shMatch ? `S${shMatch[1]}` : (rule.shifts?.[0] || 'S1');
          const g = getGroupForShiftOnDate(sh, planDate);
          const sugMo = getSuggestedRollingMo(g, planDate, idx);
          draftTickets.push({
            ruleId: rule.id,
            ruleName: rule.name,
            amType: act.id,
            typeLabel: act.label,
            targetRole: rule.targetRole || act.defaultTargetRole || 'MO',
            planDate,
            shiftCode: sh,
            grup: g,
            machineName: matched ? matched.code : 'MESIN SESUAI KETERANGAN',
            activeNozzles: matched ? matched.activeNozzles : 8,
            suggestedMo: sugMo,
            directAssignee: rule.autoAssignRollingMo && sugMo ? `${sugMo}|MO` : '',
            detail: `Keterangan Planning: "${part}"`
          });
        });
      });
    });

    // 4. Jalankan juga Rule Kalender Admin yang dicentang "Aktif saat Upload File" untuk tanggal planning tersebut
    const calDrafts = evaluateCalendarRulesForDate(planDate, { forFileUpload: true });
    draftTickets.push(...calDrafts);

    return { planDate, keteranganNotes, tickets: draftTickets };
  }

  function deduplicateDrafts(tickets) {
    const seen = new Set();
    return tickets.filter(d => {
      const k = `${d.planDate}|${d.shiftCode}|${d.machineName}|${d.amType}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  window.amHandleScheduleFile = async function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    showToast(`Membaca file ${file.name} sesuai Parameter Generator...`, 'info');
    try {
      let allDrafts = [];
      let allNotes = [];
      let detectedDates = [];

      if (['xlsx', 'xls', 'csv'].includes(ext)) {
        const XLSX = await ensureXlsxLib();
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });

        // Cek sheet pertama apakah format Template Jadwal AM Langsung
        const firstRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
        const hdr = (firstRows[0] || []).map(x => String(x || '').toUpperCase());
        if (hdr.includes('KEGIATAN') || hdr.includes('KODE_KEGIATAN')) {
          const simpleDrafts = firstRows.slice(1).filter(r => r[0] && r[1]).map((r, idx) => {
            const mCfg = matchMachineConfig(r[0]);
            const act = state.amConfig.activityTypes.find(a => a.id === String(r[1]).toUpperCase() || a.label.toUpperCase() === String(r[1]).toUpperCase()) || getActivityDef('BASIC_CONDITION');
            const dt = r[5] || amUi.planDate;
            const sh = String(r[2] || 'S1').toUpperCase();
            const gr = String(r[3] || getGroupForShiftOnDate(sh, dt)).toUpperCase();
            const sugMo = getSuggestedRollingMo(gr, dt, idx);
            return {
              amType: act.id,
              typeLabel: act.label,
              targetRole: String(r[4] || act.defaultTargetRole || 'MO').toUpperCase(),
              planDate: dt,
              shiftCode: sh,
              grup: gr,
              machineName: mCfg ? mCfg.code : String(r[0]),
              activeNozzles: mCfg ? mCfg.activeNozzles : Number(r[6] || 8),
              suggestedMo: sugMo,
              directAssignee: r[8] ? `${r[8]}|MO` : '',
              detail: String(r[7] || act.stdCondition)
            };
          });
          amUi.parsedPreview = { sourceFileName: file.name, planDate: amUi.planDate, keteranganNotes: ['Template Jadwal AM'], tickets: simpleDrafts };
          renderCurrentView();
          showToast(`${simpleDrafts.length} jadwal AM terbaca!`);
          e.target.value = '';
          return;
        }

        // Baca SEMUA sheet di dalam file Excel Planning (mendukung file planning mingguan 6 sheet!)
        const fallbackFromName = extractDateFromText(file.name, amUi.planDate);
        wb.SheetNames.forEach((shName, sIdx) => {
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[shName], { header: 1, defval: '' });
          if (rows.length < 5) return;
          const fbDate = extractDateFromText(shName, fallbackFromName);
          const res = parseMatrixRowsWithAdminRules(rows, fbDate);
          if (res.tickets.length || sIdx === 0) {
            detectedDates.push(res.planDate);
            allNotes.push(...res.keteranganNotes);
            allDrafts.push(...res.tickets);
          }
        });
      } else if (ext === 'pdf') {
        const pdfjsLib = await ensurePdfLib();
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          const yMap = new Map();
          content.items.forEach(it => {
            const y = Math.round(it.transform[5] / 4) * 4;
            if (!yMap.has(y)) yMap.set(y, []);
            yMap.get(y).push({ x: it.transform[4], str: it.str });
          });
          const pageRows = [];
          [...yMap.entries()].sort((a, b) => b[0] - a[0]).forEach(([, items]) => {
            const sorted = items.sort((a, b) => a.x - b.x).map(i => i.str.trim()).filter(Boolean);
            if (sorted.length) pageRows.push(sorted);
          });
          const res = parseMatrixRowsWithAdminRules(pageRows, extractDateFromText(file.name, amUi.planDate));
          if (res.tickets.length || p === 1) {
            detectedDates.push(res.planDate);
            allNotes.push(...res.keteranganNotes);
            allDrafts.push(...res.tickets);
          }
        }
      } else {
        return showToast('Gunakan file .xlsx, .csv, atau .pdf!', 'error');
      }

      const cleanTickets = deduplicateDrafts(allDrafts);
      const uniqDates = [...new Set(detectedDates)].sort();
      amUi.parsedPreview = {
        sourceFileName: file.name,
        planDate: uniqDates.length > 1 ? `${uniqDates[0]} s/d ${uniqDates[uniqDates.length - 1]}` : (uniqDates[0] || amUi.planDate),
        keteranganNotes: [...new Set(allNotes)],
        tickets: cleanTickets
      };
      renderCurrentView();
      showToast(`Diekstrak ${cleanTickets.length} tiket AM sesuai Parameter Generator Admin!`);
    } catch (err) {
      showToast('Gagal membaca file: ' + (err.message || err), 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Generator Rutin Berbasis Parameter Admin (Mendukung rentang Dari Tanggal s/d Sampai Tanggal!)
  window.amRunAdminRuleGenerator = function (specificRuleId = '') {
    const startStr = document.getElementById('amPlanDateInput')?.value || amUi.planDate;
    const endStr = document.getElementById('amPlanEndDateInput')?.value || startStr;
    amUi.planDate = startStr;
    amUi.planEndDate = endStr < startStr ? startStr : endStr;

    const startDt = new Date(amUi.planDate + 'T08:00:00');
    const endDt = new Date(amUi.planEndDate + 'T08:00:00');
    const diffDays = Math.min(31, Math.max(0, Math.round((endDt - startDt) / 86400000)));

    let allDrafts = [];
    for (let i = 0; i <= diffDays; i++) {
      const cur = new Date(startDt);
      cur.setDate(cur.getDate() + i);
      const dStr = localYmd(cur);
      const dayDrafts = evaluateCalendarRulesForDate(dStr, {
        forFileUpload: false,
        onlyRuleIds: specificRuleId ? [specificRuleId] : null
      });
      allDrafts.push(...dayDrafts);
    }

    allDrafts = deduplicateDrafts(allDrafts);
    amUi.parsedPreview = {
      sourceFileName: specificRuleId
        ? `Rule: ${(state.amConfig.generatorRules.find(r => r.id === specificRuleId)?.name) || specificRuleId}`
        : `Generator Parameter Admin (${amUi.planDate}${diffDays > 0 ? ' s/d ' + amUi.planEndDate : ''})`,
      planDate: diffDays > 0 ? `${amUi.planDate} s/d ${amUi.planEndDate}` : amUi.planDate,
      keteranganNotes: [],
      tickets: allDrafts
    };
    renderCurrentView();
    if (!allDrafts.length) {
      showToast('Tidak ada aturan yang cocok pada tanggal/hari tersebut. Cek pengaturan Hari/Tanggal di Parameter Generator.', 'info');
    } else {
      showToast(`${allDrafts.length} draft jadwal berhasil disusun! Anda bisa pilih/ganti MO sebelum terbit.`);
    }
  };

  // Ubah field pada item Preview sebelum diterbitkan (termasuk ganti nama MO langsung, tanggal, shift!)
  window.amUpdateDraftField = function (idx, field, val) {
    if (!amUi.parsedPreview || !amUi.parsedPreview.tickets[idx]) return;
    const item = amUi.parsedPreview.tickets[idx];
    item[field] = val;
    if (field === 'planDate' || field === 'shiftCode') {
      item.grup = getGroupForShiftOnDate(item.shiftCode, item.planDate);
      item.suggestedMo = getSuggestedRollingMo(item.grup, item.planDate, idx);
      renderCurrentView();
    }
  };

  // Terapkan Auto-Assign Rolling MO ke seluruh baris preview sekaligus (1 klik untuk Admin)
  window.amApplyRollingMoToAllPreview = function () {
    if (!amUi.parsedPreview) return;
    amUi.parsedPreview.tickets.forEach(d => {
      if (d.suggestedMo && (d.targetRole === 'MO' || d.targetRole === 'OP_MO')) {
        d.directAssignee = `${d.suggestedMo}|MO`;
      }
    });
    renderCurrentView();
    showToast('Seluruh baris preview diisi dengan nama Rolling MO masing-masing grup!');
  };

  window.amClearAllPreviewAssignee = function () {
    if (!amUi.parsedPreview) return;
    amUi.parsedPreview.tickets.forEach(d => { d.directAssignee = ''; });
    renderCurrentView();
    showToast('Dikembalikan ke mode Assign oleh Staff.', 'info');
  };

  window.amDownloadExcelTemplate = function () {
    const csv = [
      'MESIN,KODE_KEGIATAN,SHIFT,GRUP,TARGET_ROLE,TANGGAL,JUMLAH_NOZZLE,DETAIL_INSTRUKSI,NAMA_MO_OPSIONAL',
      `"AR60PM2 18","ORING_SHIFTLY","S1","A","MO","${amUi.planDate}","12","Penggantian & cek O-Ring 12 Nozzle aktif",""`,
      `"APL4S 23 8L","TEFLON_2MINGGUAN","S1","A","MO","${amUi.planDate}","8","Ganti teflon seal head rutin",""`,
      `"XIANFEI 05","BASIC_CONDITION","S2","C","OP_MO","${amUi.planDate}","12","Pengecekan 8 bagian Basic Condition Mesin",""`,
      `"APL4S 31 6L","PERSIAPAN_MESIN","S1","A","OP","${amUi.planDate}","6","Persiapan start produksi Shift 2",""`
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'TEMPLATE_JADWAL_AM_LUMAINT.csv';
    a.click();
  };

  window.amRemoveDraftItem = function (idx) {
    if (!amUi.parsedPreview) return;
    amUi.parsedPreview.tickets.splice(idx, 1);
    renderCurrentView();
  };

  function createTicketObject(d, sourceName) {
    let status = 'UNASSIGNED';
    let execName = '';
    let execRole = '';
    let assignedBy = '';

    if (d.directAssignee && d.directAssignee.includes('|')) {
      const [nm, rl] = d.directAssignee.split('|');
      if (nm) {
        status = 'ASSIGNED';
        execName = nm;
        execRole = rl || 'MO';
        assignedBy = state.currentUser?.idUser || 'Admin';
      }
    }

    const base = {
      id: makeAmId(),
      createdAt: new Date().toISOString(),
      createdBy: state.currentUser.idUser,
      sourceFile: sourceName || 'Input Manual',
      planDate: d.planDate,
      shiftCode: d.shiftCode,
      grup: d.grup,
      machineName: d.machineName,
      amType: d.amType,
      typeLabel: d.typeLabel,
      targetRole: d.targetRole,
      activeNozzles: Number(d.activeNozzles) || 0,
      suggestedMo: d.suggestedMo || '',
      detail: d.detail,
      status,
      assignedBy,
      executorName: execName,
      executorRole: execRole,
      assistExecutors: [],
      startedAt: '',
      finishedAt: '',
      verifiedAt: '',
      verifiedBy: '',
      pointResults: [],
      sparepartUsed: '',
      generalNote: '',
      fotoBefore: '',
      fotoAfter: '',
      helpRequested: false,
      helpNote: ''
    };
    const reqPts = buildRequiredPointsForTicket(base);
    base.pointResults = reqPts.map(p => ({
      key: p.key,
      name: p.name,
      stdCond: p.stdCond,
      stdPhoto: p.stdPhoto,
      status: '',
      actionTaken: '',
      note: '',
      fotoBefore: '',
      fotoAfter: ''
    }));
    return base;
  }

  window.amPublishDraftTickets = async function () {
    if (!amUi.parsedPreview || !amUi.parsedPreview.tickets.length) return;
    const list = amUi.parsedPreview.tickets;
    showToast(`Menyimpan ${list.length} jadwal tiket AM...`, 'info');
    let todayCount = 0, futureCount = 0;

    for (const d of list) {
      const t = createTicketObject(d, amUi.parsedPreview.sourceFileName);
      if (isTicketVisibleForWorkNow(t)) todayCount++;
      else futureCount++;
      await pushAmTicket(t);
    }

    // Kirim notifikasi HANYA untuk tiket yang memang aktif hari ini (tiket besok tidak mengganggu lonceng hari ini!)
    const todayItems = list.filter(d => d.planDate <= localYmd());
    [...new Set(todayItems.map(x => x.grup))].forEach(g => {
      pushNotif(`[JADWAL AM HARI INI] ${todayItems.filter(x => x.grup === g).length} tiket AM aktif untuk Grup ${g}.`, { targetGroup: g });
    });

    amUi.parsedPreview = null;
    if (futureCount > 0 && todayCount === 0) {
      amUi.schedFilter = 'UPCOMING';
      navigateTo('am_scheduled');
      showToast(`${futureCount} tiket terjadwal disimpan di Wadah Jadwal Admin & otomatis muncul sesuai tanggal kerjanya!`);
    } else {
      navigateTo('am_scheduled');
      showToast(`Terbit: ${todayCount} aktif hari ini, ${futureCount} terjadwal untuk hari berikutnya!`);
    }
  };

  // AI Planning memakai objek dan alur AM yang sama, bukan tabel tiket terpisah.
  const AIP_ACTIVITY_MAP = { 'ACT-ORING':'ORING_SHIFTLY', 'ACT-TEFLON':'TEFLON_2MINGGUAN', 'ACT-CHECKLIST':'CHECKLIST_MESIN', 'ACT-BASIC':'BASIC_CONDITION', 'ACT-ROLLING-MO':'ROLLING_MINGGUAN' };
  window.amCreateFromAiSchedule = async function(s) {
    const act = state.amConfig.activityTypes.find(a => a.id === s.activity_id) || state.amConfig.activityTypes.find(a => a.id === AIP_ACTIVITY_MAP[s.activity_id]);
    if (!act) throw new Error('Kegiatan belum terhubung ke master AM: ' + s.activity_id);
    const machine = state.amConfig.machines.find(m => [m.code,...(m.alias||[])].some(a => String(a).trim().toUpperCase() === String(s.machine_name||'').trim().toUpperCase() || String(a).trim().toUpperCase() === String(s.machine_code||'').trim().toUpperCase()));
    if (!machine) throw new Error('Mesin belum ada di master AM: ' + (s.machine_name || s.machine_code));
    const key = t => t.planDate === s.plan_date && t.shiftCode === s.shift_code && t.machineName === machine.code && t.amType === act.id;
    const duplicate = state.amTickets.find(t => t.scheduleId === s.id || (t.status !== 'CANCELLED' && key(t)));
    if (duplicate) return { ticket: duplicate, created: false };
    const stableId = 'AIP-' + encodeURIComponent(s.id);
    if (typeof sbClient === 'undefined' || !sbClient) throw new Error('Supabase belum terhubung.');
    const remote = await sbClient.from('am_tickets').select('data').eq('id', stableId).maybeSingle();
    if (remote.error) throw remote.error;
    if (remote.data?.data) {
      const old = remote.data.data;
      state.amTickets = [old, ...state.amTickets.filter(x=>x.id!==old.id)];
      safeSet(AM_KEYS.TICKETS, state.amTickets);
      return {ticket:old,created:false};
    }
    const d = { planDate:s.plan_date, shiftCode:s.shift_code, grup:s.grup, machineName:machine.code,
      amType:act.id, typeLabel:act.label, targetRole:s.target_role || (window.AIP?.activities||[]).find(a=>a.id===s.activity_id)?.targetRole || act.defaultTargetRole,
      activeNozzles:Number(s.data?.nozzle_qty) || machine.activeNozzles, suggestedMo:s.suggested_pic || '', detail:s.notes || '' };
    const t = createTicketObject(d, 'AI Planning');
    t.id = stableId;
    t.scheduleId = s.id; t.planningActivityId = s.activity_id;
    // ID stabil: dua klien yang membaca jadwal yang sama tidak membuat dua tiket.
    const ok = await pushAmTicket(t);
    if (!ok) throw new Error('Tiket tersimpan lokal tetapi belum terkonfirmasi ke server. Coba sinkronkan.');
    return { ticket:t, created:true };
  };

  // =========================================================================
  // 5. MODAL INPUT MANUAL & MODAL EDIT PENUH TIKET OLEH ADMIN (WADAH JADWAL ADMIN)
  // =========================================================================
  window.amOpenManualModal = function () {
    const shift = getActiveShiftInfo();
    const sCode = shift.code === 'OFF' ? 'S1' : shift.code;
    const g = shift.activeGroup === '-' ? 'A' : shift.activeGroup;
    const cands = getCandidatesForGroupRole(g, 'OP_MO');

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Buat Tiket AM Manual</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSubmitManualTicket(event)" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Tanggal Jadwal Tayang *</label><input id="amManDate" type="date" required value="${amUi.planDate}" class="sap-input px-2.5 py-2" /></div>
          <div><label class="font-semibold block mb-1">Shift *</label><select id="amManShift" class="sap-input px-2.5 py-2">${['S1', 'S2', 'S3'].map(s => `<option value="${s}" ${s === sCode ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="font-semibold block mb-1">Grup Tujuan *</label>
            <select id="amManGrup" onchange="amRefreshManualPersonDropdown()" class="sap-input px-2.5 py-2">
              ${['A', 'B', 'C', 'NS'].map(gr => `<option value="${gr}" ${gr === g ? 'selected' : ''}>Grup ${gr}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="font-semibold block mb-1">Target Role *</label>
            <select id="amManRole" onchange="amRefreshManualPersonDropdown()" class="sap-input px-2.5 py-2">
              <option value="MO">MO</option>
              <option value="OP">Operator (OP)</option>
              <option value="OP_MO">OP atau MO</option>
            </select>
          </div>
        </div>
        <div>
          <label class="font-semibold block mb-1">Assign Langsung Nama MO / OP (Opsional)</label>
          <select id="amManDirectExec" class="sap-input px-2.5 py-2 font-semibold">
            <option value="">-- Biarkan Staff Grup yang Assign --</option>
            ${cands.filter(c => getNormalizedRole(c) === 'MO').map(c => `<option value="${escapeAttr(c.idUser)}|${getNormalizedRole(c)}">[${getNormalizedRole(c)}] ${escapeHtml(c.idUser)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Mesin *</label>
          <select id="amManMachine" class="sap-input px-2.5 py-2">
            ${state.amConfig.machines.map(m => `<option value="${escapeAttr(m.code)}">${escapeHtml(m.code)} (${m.activeNozzles} Nozzle Aktif)</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Jenis Kegiatan AM *</label>
          <select id="amManType" class="sap-input px-2.5 py-2">
            ${state.amConfig.activityTypes.map(a => `<option value="${escapeAttr(a.id)}">${escapeHtml(a.label)} (${a.mode === 'NOZZLE' ? 'Ikut Jumlah Nozzle Mesin' : (a.points?.length || 1) + ' Poin Bagian'})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Instruksi Detail *</label>
          <textarea id="amManDetail" required rows="2" placeholder="Tulis catatan tugas AM..." class="sap-input p-2.5"></textarea>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Jadwal Tiket AM</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amRefreshManualPersonDropdown = function () {
    const gr = document.getElementById('amManGrup')?.value || 'A';
    const rl = document.getElementById('amManRole')?.value || 'OP_MO';
    const sel = document.getElementById('amManDirectExec');
    if (!sel) return;
    const cands = getCandidatesForGroupRole(gr, rl);
    sel.innerHTML = `<option value="">-- Biarkan Staff Grup ${escapeHtml(gr)} yang Assign --</option>` +
      cands.map(c => `<option value="${escapeAttr(c.idUser)}|${getNormalizedRole(c)}">[${getNormalizedRole(c)}] ${escapeHtml(c.idUser)}</option>`).join('');
  };

  window.amSubmitManualTicket = async function (e) {
    e.preventDefault();
    const mCode = document.getElementById('amManMachine').value;
    const cfg = matchMachineConfig(mCode);
    const tp = document.getElementById('amManType').value;
    const act = getActivityDef(tp);
    const dt = document.getElementById('amManDate').value;
    const gr = document.getElementById('amManGrup').value;
    const direct = document.getElementById('amManDirectExec')?.value || '';

    const t = createTicketObject({
      planDate: dt,
      shiftCode: document.getElementById('amManShift').value,
      grup: gr,
      machineName: mCode,
      amType: act.id,
      typeLabel: act.label,
      targetRole: document.getElementById('amManRole').value,
      activeNozzles: cfg ? cfg.activeNozzles : 8,
      suggestedMo: getSuggestedRollingMo(gr, dt, 0),
      directAssignee: direct,
      detail: document.getElementById('amManDetail').value.trim()
    }, 'Input Manual');

    await pushAmTicket(t);
    if (isTicketVisibleForWorkNow(t)) {
      pushNotif(`[TIKET AM] ${t.typeLabel} — ${t.machineName} aktif untuk Grup ${gr}${t.executorName ? ' (' + t.executorName + ')' : ''}.`, { targetUser: t.executorName || '', targetGroup: gr });
    }
    closeActionModal();
    renderAll();
    showToast(isTicketVisibleForWorkNow(t) ? `Tiket AM ${t.machineName} aktif hari ini!` : `Tiket AM ${t.machineName} disimpan untuk tanggal ${dt}!`);
  };

  // EDIT PENUH ISI TIKET OLEH ADMIN / STAFF (Tanggal, Shift, Grup, Mesin, Kegiatan, Nama MO/OP, Instruksi, Hapus)
  window.amOpenAdminEditTicketModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const cands = getCandidatesForGroupRole(t.grup, 'OP_MO');
    const curExecVal = t.executorName ? `${t.executorName}|${t.executorRole || 'MO'}` : '';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Edit Penuh Jadwal &amp; Isi Tiket — ${escapeHtml(t.id)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveAdminEditTicket(event, '${t.id}')" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="font-semibold block mb-1">Tanggal Tayang *</label>
            <input id="amEdDate" type="date" required value="${escapeAttr(t.planDate)}" class="sap-input px-2 py-2" />
          </div>
          <div>
            <label class="font-semibold block mb-1">Shift *</label>
            <select id="amEdShift" class="sap-input px-2 py-2">
              ${['S1', 'S2', 'S3'].map(s => `<option value="${s}" ${t.shiftCode === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="font-semibold block mb-1">Grup *</label>
            <select id="amEdGrup" onchange="amRefreshEditExecDropdown('${t.id}')" class="sap-input px-2 py-2">
              ${['A', 'B', 'C', 'NS'].map(g => `<option value="${g}" ${t.grup === g ? 'selected' : ''}>Grup ${g}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label class="font-semibold block mb-1">Mesin *</label>
            <select id="amEdMachine" class="sap-input px-2.5 py-2">
              ${state.amConfig.machines.map(m => `<option value="${escapeAttr(m.code)}" ${m.code === t.machineName ? 'selected' : ''}>${escapeHtml(m.code)} (${m.activeNozzles} Noz)</option>`).join('')}
              ${!state.amConfig.machines.some(m => m.code === t.machineName) ? `<option value="${escapeAttr(t.machineName)}" selected>${escapeHtml(t.machineName)}</option>` : ''}
            </select>
          </div>
          <div>
            <label class="font-semibold block mb-1">Jenis Kegiatan AM *</label>
            <select id="amEdType" class="sap-input px-2.5 py-2">
              ${state.amConfig.activityTypes.map(a => `<option value="${escapeAttr(a.id)}" ${a.id === t.amType ? 'selected' : ''}>${escapeHtml(a.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label class="font-semibold block mb-1">Target Role</label>
            <select id="amEdTargetRole" class="sap-input px-2.5 py-2">
              <option value="MO" ${t.targetRole === 'MO' ? 'selected' : ''}>Khusus MO</option>
              <option value="OP" ${t.targetRole === 'OP' ? 'selected' : ''}>Khusus Operator (OP)</option>
              <option value="OP_MO" ${t.targetRole === 'OP_MO' ? 'selected' : ''}>OP atau MO</option>
            </select>
          </div>
          <div>
            <label class="font-semibold block mb-1">Nama Eksekutor (Ganti MO / OP Langsung)</label>
            <select id="amEdExec" class="sap-input px-2.5 py-2 font-semibold text-brand">
              <option value="">-- Belum Di-Assign (Menunggu Staff) --</option>
              ${cands.map(c => {
                const v = `${c.idUser}|${getNormalizedRole(c)}`;
                return `<option value="${escapeAttr(v)}" ${v === curExecVal ? 'selected' : ''}>[${getNormalizedRole(c)}] ${escapeHtml(c.idUser)}</option>`;
              }).join('')}
            </select>
          </div>
        </div>

        <div>
          <label class="font-semibold block mb-1">Detail Instruksi Kerja *</label>
          <textarea id="amEdDetail" required rows="2" class="sap-input p-2.5">${escapeHtml(t.detail || '')}</textarea>
        </div>

        <div class="flex gap-2 pt-1">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Perubahan Tiket</button>
          <button type="button" onclick="amConfirmDeleteTicket('${t.id}')" class="px-3.5 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus Tiket</button>
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amRefreshEditExecDropdown = function () {
    const gr = document.getElementById('amEdGrup')?.value || 'A';
    const sel = document.getElementById('amEdExec');
    if (!sel) return;
    const cands = getCandidatesForGroupRole(gr, 'OP_MO');
    sel.innerHTML = `<option value="">-- Belum Di-Assign (Menunggu Staff Grup ${escapeHtml(gr)}) --</option>` +
      cands.map(c => `<option value="${escapeAttr(c.idUser)}|${getNormalizedRole(c)}">[${getNormalizedRole(c)}] ${escapeHtml(c.idUser)}</option>`).join('');
  };

  window.amSaveAdminEditTicket = async function (e, id) {
    e.preventDefault();
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;

    const newMachine = document.getElementById('amEdMachine').value;
    const newType = document.getElementById('amEdType').value;
    const act = getActivityDef(newType);
    const mCfg = matchMachineConfig(newMachine);
    const machineOrTypeChanged = (t.machineName !== newMachine) || (t.amType !== newType);

    t.planDate = document.getElementById('amEdDate').value;
    t.shiftCode = document.getElementById('amEdShift').value;
    t.grup = document.getElementById('amEdGrup').value;
    t.machineName = newMachine;
    t.amType = act.id;
    t.typeLabel = act.label;
    t.targetRole = document.getElementById('amEdTargetRole').value;
    t.activeNozzles = mCfg ? mCfg.activeNozzles : t.activeNozzles;
    t.detail = document.getElementById('amEdDetail').value.trim();

    const execVal = document.getElementById('amEdExec').value;
    if (execVal && execVal.includes('|')) {
      const [nm, rl] = execVal.split('|');
      t.executorName = nm;
      t.executorRole = rl || 'MO';
      t.assignedBy = state.currentUser.idUser;
      if (t.status === 'UNASSIGNED') t.status = 'ASSIGNED';
      t.assistExecutors = (t.assistExecutors || []).filter(x => x !== nm);
    } else {
      t.executorName = '';
      t.executorRole = '';
      if (t.status === 'ASSIGNED') t.status = 'UNASSIGNED';
    }

    if (machineOrTypeChanged && t.status !== 'CLOSED') {
      const reqPts = buildRequiredPointsForTicket(t);
      t.pointResults = reqPts.map(p => ({
        key: p.key, name: p.name, stdCond: p.stdCond, stdPhoto: p.stdPhoto,
        status: '', actionTaken: '', note: '', fotoBefore: '', fotoAfter: ''
      }));
    }

    await pushAmTicket(t);
    closeActionModal();
    renderAll();
    showToast(`Tiket ${t.machineName} (${t.planDate}) berhasil diperbarui!`);
  };

  window.amConfirmDeleteTicket = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t || !confirm(`Hapus tiket AM "${t.machineName} — ${t.typeLabel} (${t.planDate})"?`)) return;
    await deleteAmTicketFromCloud(id);
    closeActionModal();
    renderAll();
    showToast('Tiket AM dihapus.', 'info');
  };

  // Quick Change MO/OP langsung dari dropdown di kartu Wadah Staff / Wadah Admin (1 Klik tanpa buka modal!)
  window.amQuickAssignInline = async function (id, val) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    if (!val) {
      t.executorName = '';
      t.executorRole = '';
      if (t.status === 'ASSIGNED') t.status = 'UNASSIGNED';
    } else {
      const [nm, rl] = val.split('|');
      t.executorName = nm;
      t.executorRole = rl || 'MO';
      t.assignedBy = state.currentUser.idUser;
      if (t.status === 'UNASSIGNED') t.status = 'ASSIGNED';
      t.assistExecutors = (t.assistExecutors || []).filter(x => x !== nm);
      if (isTicketVisibleForWorkNow(t)) {
        pushNotif(`[TUGAS AM] ${t.typeLabel} di ${t.machineName} ditugaskan kepada ${nm}.`, { targetUser: nm, targetGroup: t.grup });
      }
    }
    await pushAmTicket(t);
    renderAll();
    showToast(t.executorName ? `Eksekutor diubah ke ${t.executorName}!` : 'Eksekutor dikosongkan.');
  };

  // =========================================================================
  // 6. CRUD PARAMETER ATURAN GENERATOR ADMIN (MODAL SETTING FREKUENSI HARI/TANGGAL)
  // =========================================================================
  window.amToggleRuleEnabled = async function (ruleId, checked) {
    const r = (state.amConfig.generatorRules || []).find(x => x.id === ruleId);
    if (!r) return;
    r.enabled = checked;
    await saveAmConfig();
    renderCurrentView();
    showToast(`Aturan "${r.name}" ${checked ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
  };

  window.amOpenRuleModal = function (ruleId = '') {
    const existing = (state.amConfig.generatorRules || []).find(r => r.id === ruleId);
    const r = existing || {
      id: 'RULE_' + Date.now().toString(36).toUpperCase(),
      enabled: true,
      name: '',
      activityId: state.amConfig.activityTypes[0]?.id || 'BASIC_CONDITION',
      freqType: 'WEEKLY',
      shifts: ['S1'],
      daysOfWeek: [1],
      datesOfMonth: [1, 15],
      machineScope: 'ALL',
      customMachines: [],
      targetRole: 'MO',
      autoAssignRollingMo: false,
      includeInFileUpload: true,
      includeInRoutineBtn: true
    };

    const dayNames = [
      [1, 'Senin'], [2, 'Selasa'], [3, 'Rabu'], [4, 'Kamis'], [5, 'Jumat'], [6, 'Sabtu'], [0, 'Minggu']
    ];
    const customSet = new Set((r.customMachines || []).map(x => x.toUpperCase()));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${existing ? 'Edit Parameter Aturan Generator' : '+ Tambah Aturan Generator Baru'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveGeneratorRule(event, '${escapeAttr(existing ? r.id : '')}')" class="p-4 space-y-3.5 text-xs">
        <div>
          <label class="font-bold block mb-1">Nama Aturan Jadwal *</label>
          <input id="amRlName" required value="${escapeAttr(r.name)}" placeholder="Contoh: Ganti O-Ring Tanggal 1 & 15 / Cek Harian Mesin" class="sap-input px-3 py-2" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="font-bold block mb-1">Kegiatan AM yang Diturunkan *</label>
            <select id="amRlAct" class="sap-input px-2.5 py-2 font-semibold">
              ${state.amConfig.activityTypes.map(a => `<option value="${escapeAttr(a.id)}" ${a.id === r.activityId ? 'selected' : ''}>${escapeHtml(a.label)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">Target Eksekutor *</label>
            <select id="amRlRole" class="sap-input px-2.5 py-2">
              <option value="MO" ${r.targetRole === 'MO' ? 'selected' : ''}>MO</option>
              <option value="OP" ${r.targetRole === 'OP' ? 'selected' : ''}>Operator (OP)</option>
              <option value="OP_MO" ${r.targetRole === 'OP_MO' ? 'selected' : ''}>OP atau MO</option>
            </select>
          </div>
        </div>

        <!-- FREKUENSI / PEMICU JADWAL -->
        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2.5">
          <div>
            <label class="font-bold block mb-1 text-brand">Tipe Frekuensi / Pemicu Penurunan Jadwal *</label>
            <select id="amRlFreq" onchange="amRefreshRuleModalFields()" class="sap-input px-2.5 py-2 font-bold">
              <option value="DAILY" ${r.freqType === 'DAILY' ? 'selected' : ''}>Setiap Hari (Harian)</option>
              <option value="WEEKLY" ${r.freqType === 'WEEKLY' ? 'selected' : ''}>Setiap Minggu di Hari Tertentu (1x / beberapa hari seminggu)</option>
              <option value="BIWEEKLY" ${r.freqType === 'BIWEEKLY' ? 'selected' : ''}>Setiap 2 Minggu Sekali (Mulai Minggu ke-2)</option>
              <option value="MONTHLY_DATES" ${r.freqType === 'MONTHLY_DATES' ? 'selected' : ''}>Setiap Tanggal Tertentu dalam Sebulan (1 – 31)</option>
              <option value="PLAN_RUNNING_SHIFT" ${r.freqType === 'PLAN_RUNNING_SHIFT' ? 'selected' : ''}>Dari File Planning: Setiap Shift Mesin Aktif Berproduksi</option>
              <option value="PLAN_PREP_NEXT" ${r.freqType === 'PLAN_PREP_NEXT' ? 'selected' : ''}>Dari File Planning: Persiapan Sebelum Shift Berikutnya Jalan</option>
              <option value="PLAN_KETERANGAN" ${r.freqType === 'PLAN_KETERANGAN' ? 'selected' : ''}>Dari File Planning: Baris KETERANGAN (Misal: ADA AM 1 JAM)</option>
            </select>
          </div>

          <!-- Pilihan Hari (Muncul untuk DAILY / WEEKLY / BIWEEKLY) -->
          <div id="amRlDaysBox" class="${['DAILY', 'WEEKLY', 'BIWEEKLY'].includes(r.freqType) ? '' : 'hidden'} space-y-1">
            <label class="font-semibold block text-[11px]">Pilih Hari Aktif:</label>
            <div class="flex flex-wrap gap-1.5">
              ${dayNames.map(([num, lbl]) => `
                <label class="flex items-center gap-1 bg-white border rounded-lg px-2.5 py-1 cursor-pointer font-semibold">
                  <input type="checkbox" class="am-rl-day-cb accent-[#0A6ED1]" value="${num}" ${(r.daysOfWeek || []).includes(num) ? 'checked' : ''} />
                  <span>${lbl}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <!-- Pilihan Tanggal 1-31 (Muncul untuk MONTHLY_DATES) -->
          <div id="amRlDatesBox" class="${r.freqType === 'MONTHLY_DATES' ? '' : 'hidden'} space-y-1">
            <label class="font-semibold block text-[11px]">Masukkan Tanggal setiap Bulannya (pisahkan koma, misal: <code>1, 15</code> atau <code>5, 15, 25</code>):</label>
            <input id="amRlDatesInput" type="text" value="${escapeAttr((r.datesOfMonth || []).join(', '))}" placeholder="1, 15" class="sap-input px-3 py-1.5 font-mono" />
          </div>

          <!-- Pilihan Shift -->
          <div class="space-y-1">
            <label class="font-semibold block text-[11px]">Turun pada Shift:</label>
            <div class="flex gap-2">
              ${['S1', 'S2', 'S3'].map(s => `
                <label class="flex items-center gap-1.5 bg-white border rounded-lg px-3 py-1 cursor-pointer font-bold">
                  <input type="checkbox" class="am-rl-shift-cb accent-[#0A6ED1]" value="${s}" ${(r.shifts || ['S1']).includes(s) ? 'checked' : ''} />
                  <span>${s}</span>
                </label>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- CAKUPAN MESIN -->
        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2">
          <div>
            <label class="font-bold block mb-1">Berlaku untuk Mesin Mana Saja? *</label>
            <select id="amRlScope" onchange="document.getElementById('amRlCustomMachBox').classList.toggle('hidden', this.value!=='CUSTOM')" class="sap-input px-2.5 py-2 font-semibold">
              <option value="ALL" ${r.machineScope === 'ALL' ? 'selected' : ''}>Semua Mesin Terdaftar</option>
              <option value="FLAG_ORING_SHIFTLY" ${r.machineScope === 'FLAG_ORING_SHIFTLY' ? 'selected' : ''}>Mesin Bercentang "O-Ring Shiftly" (ARP60, Sunpack, dll)</option>
              <option value="FLAG_ROLLING_MO" ${r.machineScope === 'FLAG_ROLLING_MO' ? 'selected' : ''}>Mesin Bercentang "Rolling MO Mingguan"</option>
              <option value="FLAG_TEFLON_2W" ${r.machineScope === 'FLAG_TEFLON_2W' ? 'selected' : ''}>Mesin Bercentang "Teflon 2 Mingguan" (APL4S, dll)</option>
              <option value="FLAG_BASIC" ${r.machineScope === 'FLAG_BASIC' ? 'selected' : ''}>Mesin Bercentang "Basic Condition"</option>
              <option value="CUSTOM" ${r.machineScope === 'CUSTOM' ? 'selected' : ''}>Pilih Mesin Tertentu Secara Manual...</option>
            </select>
          </div>
          <div id="amRlCustomMachBox" class="${r.machineScope === 'CUSTOM' ? '' : 'hidden'} max-h-36 overflow-y-auto grid grid-cols-2 gap-1.5 pt-1">
            ${state.amConfig.machines.map(m => `
              <label class="flex items-center gap-1.5 bg-white border rounded px-2 py-1 cursor-pointer text-[11px]">
                <input type="checkbox" class="am-rl-mach-cb accent-[#0A6ED1]" value="${escapeAttr(m.code)}" ${customSet.has(m.code.toUpperCase()) ? 'checked' : ''} />
                <span class="truncate font-semibold">${escapeHtml(m.code)}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <!-- SUMBER EKSEKUSI & AUTO ASSIGN -->
        <div class="bg-[#EBF4FD]/50 border border-[#B3D7FF] rounded-xl p-3 space-y-2">
          <label class="flex items-center gap-2 cursor-pointer font-semibold">
            <input id="amRlInUpload" type="checkbox" ${r.includeInFileUpload ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" />
            <span>Jalankan aturan ini otomatis saat Admin <strong>Upload File Planning Excel/PDF</strong></span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer font-semibold">
            <input id="amRlInBtn" type="checkbox" ${r.includeInRoutineBtn ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" />
            <span>Jalankan aturan ini saat klik tombol <strong>Generate Jadwal sesuai Parameter</strong></span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer font-semibold text-[#5D36FF]">
            <input id="amRlAutoMo" type="checkbox" ${r.autoAssignRollingMo ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" />
            <span>Langsung isi Nama MO sesuai Rolling Mingguan (tanpa perlu di-assign manual lagi oleh Staff)</span>
          </label>
        </div>

        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Parameter Generator</button>
          ${existing ? `<button type="button" onclick="amDeleteGeneratorRule('${escapeAttr(r.id)}')" class="px-3.5 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amRefreshRuleModalFields = function () {
    const f = document.getElementById('amRlFreq')?.value || 'WEEKLY';
    document.getElementById('amRlDaysBox')?.classList.toggle('hidden', !['DAILY', 'WEEKLY', 'BIWEEKLY'].includes(f));
    document.getElementById('amRlDatesBox')?.classList.toggle('hidden', f !== 'MONTHLY_DATES');
  };

  window.amSaveGeneratorRule = async function (e, existingId) {
    e.preventDefault();
    const id = existingId || ('RULE_' + Date.now().toString(36).toUpperCase());
    const shifts = [...document.querySelectorAll('.am-rl-shift-cb:checked')].map(x => x.value);
    const daysOfWeek = [...document.querySelectorAll('.am-rl-day-cb:checked')].map(x => Number(x.value));
    const datesOfMonth = (document.getElementById('amRlDatesInput')?.value || '')
      .split(',')
      .map(x => parseInt(x.trim(), 10))
      .filter(n => !isNaN(n) && n >= 1 && n <= 31);
    const customMachines = [...document.querySelectorAll('.am-rl-mach-cb:checked')].map(x => x.value);

    const rec = {
      id,
      enabled: true,
      name: document.getElementById('amRlName').value.trim(),
      activityId: document.getElementById('amRlAct').value,
      targetRole: document.getElementById('amRlRole').value,
      freqType: document.getElementById('amRlFreq').value,
      shifts: shifts.length ? shifts : ['S1'],
      daysOfWeek: daysOfWeek.length ? daysOfWeek : [1],
      datesOfMonth,
      machineScope: document.getElementById('amRlScope').value,
      customMachines,
      includeInFileUpload: document.getElementById('amRlInUpload').checked,
      includeInRoutineBtn: document.getElementById('amRlInBtn').checked,
      autoAssignRollingMo: document.getElementById('amRlAutoMo').checked
    };

    const idx = state.amConfig.generatorRules.findIndex(r => r.id === id);
    if (idx >= 0) {
      rec.enabled = state.amConfig.generatorRules[idx].enabled;
      state.amConfig.generatorRules[idx] = rec;
    } else {
      state.amConfig.generatorRules.push(rec);
    }

    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast(`Parameter Generator "${rec.name}" disimpan!`);
  };

  window.amDeleteGeneratorRule = async function (ruleId) {
    if (!confirm('Hapus aturan generator ini?')) return;
    state.amConfig.generatorRules = state.amConfig.generatorRules.filter(r => r.id !== ruleId);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast('Aturan generator dihapus.', 'info');
  };

  // =========================================================================
  // 7. ASSIGN UTAMA, "+ TAMBAH MO BANTUAN" & EKSEKUSI DOKUMENTASI POIN (UTUH V2.1)
  // =========================================================================
  function canStaffManageAm(grup) {
    const u = state.currentUser;
    if (!u) return false;
    const r = getNormalizedRole(u);
    if (r === 'ADMIN' || r === 'PLANNER') return true;
    return r === 'STAFF' && (u.grup || '').toUpperCase() === (grup || '').toUpperCase();
  }

  function isUserExecutorOfTicket(u, t) {
    if (!u || !t) return false;
    if (isAdminNS(u)) return true;
    return u.idUser === t.executorName || (t.assistExecutors || []).includes(u.idUser);
  }

  window.amOpenAssignModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const candidates = getCandidatesForGroupRole(t.grup, t.targetRole);

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>Assign / Ganti Eksekutor Grup ${escapeHtml(t.grup)} — ${escapeHtml(t.machineName)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amConfirmAssign(event, '${t.id}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3 space-y-1">
          <div class="font-bold text-[#E9730C]">${escapeHtml(t.typeLabel)} (${escapeHtml(t.shiftCode)} • ${escapeHtml(t.planDate)})</div>
          <div class="text-[#22262A]">${escapeHtml(t.detail)}</div>
          ${t.suggestedMo ? `<div class="text-[11px] text-[#5D36FF] font-bold pt-1">🔄 Rekomendasi Rolling Mingguan MO: ${escapeHtml(t.suggestedMo)}</div>` : ''}
        </div>
        <div>
          <label class="block font-semibold mb-1">Pilih Eksekutor Utama (Grup ${escapeHtml(t.grup)}) *</label>
          <select id="amSelExec" required class="sap-input px-3 py-2.5 text-xs font-semibold">
            <option value="">-- Pilih Nama Personil --</option>
            ${candidates.map(c => {
              const r = getNormalizedRole(c);
              const isCur = t.executorName ? c.idUser === t.executorName : c.idUser === t.suggestedMo;
              return `<option value="${escapeAttr(c.idUser)}|${r}" ${isCur ? 'selected' : ''}>[${r}] ${escapeHtml(c.idUser)} ${c.idUser === t.suggestedMo ? '★ (Jadwal Rolling)' : ''}</option>`;
            }).join('')}
          </select>
        </div>
        <button type="submit" class="w-full py-2.5 btn-brand rounded-lg font-bold">Simpan Eksekutor Utama</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amConfirmAssign = async function (e, id) {
    e.preventDefault();
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const [name, role] = document.getElementById('amSelExec').value.split('|');
    t.executorName = name;
    t.executorRole = role || 'MO';
    t.assignedBy = state.currentUser.idUser;
    if (t.status === 'UNASSIGNED') t.status = 'ASSIGNED';
    t.assistExecutors = (t.assistExecutors || []).filter(x => x !== name);
    await pushAmTicket(t);
    if (isTicketVisibleForWorkNow(t)) {
      pushNotif(`[TUGAS AM] ${t.typeLabel} di ${t.machineName} ditugaskan kepada ${name}.`, { targetUser: name, targetGroup: t.grup });
    }
    closeActionModal();
    renderAll();
    showToast(`Ditugaskan ke ${name}!`);
  };

  window.amOpenAddHelperModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const allMos = (typeof getMoStatusList === 'function' ? getMoStatusList() : state.users.filter(u => getNormalizedRole(u) === 'MO'))
      .filter(m => m.idUser !== t.executorName && m.dutyState !== 'CUTI' && (isAdminNS() || (m.grup || '') === t.grup));

    allMos.sort((a, b) => ((a.grup || '') === t.grup ? 0 : 1) - ((b.grup || '') === t.grup ? 0 : 1));
    const curAssists = t.assistExecutors || [];

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 bg-[#5D36FF] text-white flex justify-between items-center text-xs font-bold">
        <span>+ Tambah MO Bantuan — ${escapeHtml(t.machineName)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amConfirmAddHelper(event, '${t.id}')" class="p-4 space-y-3 text-xs">
        <div class="bg-[#F2EEFF] border border-[#D5C9FF] rounded-xl p-3 space-y-1">
          <div class="font-bold text-[#5D36FF]">Eksekutor Utama Tetap: ${escapeHtml(t.executorName || '-')}</div>
          ${t.helpNote ? `<div class="text-[#BB0000] font-semibold">🆘 Permintaan Bantuan: "${escapeHtml(t.helpNote)}"</div>` : `<div class="text-[#556B82]">Pilih 1 atau lebih MO tambahan untuk membantu mengerjakan tiket ini bersama ${escapeHtml(t.executorName)}.</div>`}
        </div>
        <div class="max-h-64 overflow-y-auto space-y-2 pr-1">
          ${allMos.map(m => {
            const checked = curAssists.includes(m.idUser);
            const sameG = (m.grup || '') === t.grup;
            return `
              <label class="flex items-center justify-between gap-2 border rounded-xl p-2.5 cursor-pointer ${sameG ? 'bg-[#F7FDF9] border-[#BAE8CD]' : 'bg-white'}">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" name="amHelperMo" value="${escapeAttr(m.idUser)}" ${checked ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" />
                  <div class="min-w-0">
                    <div class="font-bold truncate">${escapeHtml(m.idUser)}</div>
                    <div class="text-[10px] text-[#6A6D70]">Grup ${escapeHtml(m.grup)} ${m.skill ? `• ${escapeHtml(m.skill)}` : ''}</div>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${sameG ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-[#F3F5F7] text-[#556B82]'}">${sameG ? 'Satu Grup' : 'Grup ' + escapeHtml(m.grup)}</span>
              </label>
            `;
          }).join('')}
        </div>
        <button type="submit" class="w-full py-2.5 bg-[#5D36FF] text-white rounded-lg font-bold">+ Tambahkan MO Bantuan Terpilih</button>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amConfirmAddHelper = async function (e, id) {
    e.preventDefault();
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const selected = [...document.querySelectorAll('input[name="amHelperMo"]:checked')].map(el => el.value);
    t.assistExecutors = selected;
    t.helpRequested = false;
    if (selected.length && t.helpNote && !t.helpNote.startsWith('[Dibantu')) {
      t.helpNote = `[Dibantu: ${selected.join(', ')}] ${t.helpNote}`;
    }
    await pushAmTicket(t);
    if (isTicketVisibleForWorkNow(t)) {
      selected.forEach(moName => {
        pushNotif(`[BANTUAN AM] Anda ditambahkan membantu ${t.executorName} pada ${t.machineName} (${t.typeLabel}).`, { targetUser: moName, targetGroup: t.grup });
      });
    }
    closeActionModal();
    renderAll();
    showToast(selected.length ? `MO Bantuan ditambahkan: ${selected.join(', ')}` : 'Daftar MO Bantuan diperbarui.');
  };

  window.amStartWork = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    t.status = 'IN_PROGRESS';
    if (!t.startedAt) t.startedAt = new Date().toISOString();
    await pushAmTicket(t);
    renderAll();
    amOpenExecuteModal(id);
  };

  window.amRequestHelp = async function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    const note = prompt(`Tulis kendala pada ${t.machineName} untuk meminta tambahan MO Bantuan:`, 'Butuh tambahan personil MO untuk mempercepat pengerjaan');
    if (!note) return;
    t.helpRequested = true;
    t.helpNote = note.trim();
    await pushAmTicket(t);
    pushNotif(`[MINTA TAMBAH MO] ${t.executorName} meminta tambahan MO di ${t.machineName}: ${t.helpNote}`, { targetGroup: t.grup });
    renderAll();
    showToast('Permintaan Tambah MO dikirim ke Wadah Staff & rekan MO!');
  };

  function ensureTicketPointsReady(t) {
    const freshPts = buildRequiredPointsForTicket(t);
    if (!Array.isArray(t.pointResults) || t.pointResults.length !== freshPts.length) {
      const oldMap = new Map((t.pointResults || []).map(p => [p.key || p.name, p]));
      t.pointResults = freshPts.map(fp => {
        const prev = oldMap.get(fp.key) || oldMap.get(fp.name);
        return {
          key: fp.key, name: fp.name, stdCond: fp.stdCond, stdPhoto: fp.stdPhoto,
          status: prev?.status || '', actionTaken: prev?.actionTaken || '',
          note: prev?.note || '', fotoBefore: prev?.fotoBefore || '', fotoAfter: prev?.fotoAfter || ''
        };
      });
    } else {
      t.pointResults.forEach((pr, idx) => {
        pr.stdPhoto = repairBrokenDefaultSvg(pr.stdPhoto || freshPts[idx]?.stdPhoto, pr.name, 'Kondisi Standar OK');
      });
    }
  }

  window.amOpenExecuteModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    ensureTicketPointsReady(t);
    amExecDraft = {
      ticketId: t.id,
      sparepartUsed: t.sparepartUsed || '',
      generalNote: t.generalNote || '',
      points: JSON.parse(JSON.stringify(t.pointResults))
    };
    renderAmExecuteModalDom();
    document.getElementById('actionModal').classList.remove('hidden');
  };

  function countCompletedPoints(pts) {
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    return pts.filter(p => p.status && (!mustPhoto || (p.fotoBefore && p.fotoAfter))).length;
  }

  function renderAmExecuteModalDom() {
    if (!amExecDraft) return;
    const t = state.amTickets.find(x => x.id === amExecDraft.ticketId);
    if (!t) return;
    const act = getActivityDef(t.amType);
    const pts = amExecDraft.points;
    const doneCnt = countCompletedPoints(pts);
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    const actionsList = state.amConfig.actionOptions || [];

    const modalBox = document.getElementById('actionModalContent');
    modalBox.className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto pb-safe';

    modalBox.innerHTML = `
      <div class="px-4 py-3 bg-[#107E3E] text-white sticky top-0 z-20 flex justify-between items-center text-xs font-bold shadow">
        <div>
          <div>Eksekusi AM — ${escapeHtml(t.machineName)}</div>
          <div class="text-[10px] text-emerald-100 font-normal">${escapeHtml(t.typeLabel)} • Progres Wajib: <strong id="amProgCounter">${doneCnt}/${pts.length}</strong> Item Lengkap</div>
        </div>
        <button type="button" onclick="amSaveDraftAndClose()" class="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px]">Simpan Draft ✕</button>
      </div>

      <form onsubmit="amSubmitExecutionV2(event)" class="p-4 space-y-4 text-xs">
        <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <div class="font-bold text-brand">${escapeHtml(t.detail)}</div>
            <div class="text-[11px] text-[#556B82]">
              Tim Eksekutor: <strong>${escapeHtml(t.executorName)}</strong>
              ${(t.assistExecutors || []).length ? ` + Bantuan: <strong class="text-[#5D36FF]">${escapeHtml(t.assistExecutors.join(', '))}</strong>` : ''}
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-white border border-[#B3D7FF] text-brand font-bold text-[11px]">
            Wajib ${pts.length} Foto Before &amp; ${pts.length} Foto After
          </span>
        </div>

        <div class="space-y-3.5">
          ${pts.map((pt, idx) => {
            const isComplete = pt.status && (!mustPhoto || (pt.fotoBefore && pt.fotoAfter));
            return `
              <div id="amPtCard_${idx}" class="border-2 rounded-xl overflow-hidden ${isComplete ? 'border-[#107E3E]/60 bg-[#F7FDF9]' : pt.status === 'NG' ? 'border-[#BB0000]/60 bg-[#FFF8F8]' : 'border-[#DDE2E7] bg-white'}">
                <div class="px-3.5 py-2.5 bg-[#F8FAFC] border-b flex flex-wrap items-center justify-between gap-2">
                  <div class="font-extrabold text-xs text-[#22262A]">
                    <span class="inline-block w-5 h-5 rounded-full bg-[#354A5F] text-white text-center leading-5 text-[10px] mr-1">${idx + 1}</span>
                    ${escapeHtml(pt.name)}
                  </div>
                  <span id="amPtBadge_${idx}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isComplete ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-[#FEF3E8] text-[#E9730C]'}">
                    ${isComplete ? '✓ Lengkap' : 'Belum Lengkap'}
                  </span>
                </div>

                <div class="p-3.5 space-y-3">
                  <div class="bg-[#F3F5F7] rounded-xl p-2.5 flex gap-3 items-center">
                    ${pt.stdPhoto ? `
                      <img src="${escapeAttr(pt.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(pt.stdPhoto)}', 'Standar: ${escapeAttr(pt.name)}')"
                        class="w-20 h-14 object-cover rounded-lg border border-[#BFC6CE] shrink-0 cursor-zoom-in bg-white" />
                    ` : ''}
                    <div class="min-w-0 flex-1">
                      <div class="text-[10px] font-bold uppercase text-brand">Kondisi Standar Acuan:</div>
                      <div class="text-[11px] text-[#22262A] leading-snug">${escapeHtml(pt.stdCond)}</div>
                    </div>
                  </div>

                  <div>
                    <label class="block text-[11px] font-bold text-[#354A5F] mb-1">Hasil Pengecekan Poin #${idx + 1} *</label>
                    <div class="grid grid-cols-2 gap-2">
                      <button type="button" id="amBtnOk_${idx}" onclick="amSetPointStatus(${idx}, 'OK')"
                        class="py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'OK' ? 'bg-[#107E3E] text-white border-[#107E3E] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}">
                        ✓ ${escapeHtml(state.amConfig.okLabel || 'OK')}
                      </button>
                      <button type="button" id="amBtnNg_${idx}" onclick="amSetPointStatus(${idx}, 'NG')"
                        class="py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'NG' ? 'bg-[#BB0000] text-white border-[#BB0000] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}">
                        ✕ ${escapeHtml(state.amConfig.ngLabel || 'TIDAK OK')}
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label class="block text-[10px] font-bold text-[#6A6D70] mb-1">Action / Tindakan yang Dilakukan</label>
                      <select onchange="amUpdatePointField(${idx}, 'actionTaken', this.value)" class="sap-input px-2.5 py-1.5 text-xs">
                        <option value="">-- Pilih Action Standar --</option>
                        ${actionsList.map(ac => `<option value="${escapeAttr(ac)}" ${pt.actionTaken === ac ? 'selected' : ''}>${escapeHtml(ac)}</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold text-[#6A6D70] mb-1">Catatan Kondisi (Wajib jika TIDAK OK)</label>
                      <input type="text" value="${escapeAttr(pt.note || '')}" oninput="amUpdatePointField(${idx}, 'note', this.value)"
                        placeholder="Misal: O-ring lama getas, sudah diganti baru..." class="sap-input px-2.5 py-1.5 text-xs" />
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-2.5 pt-1">
                    <div class="border rounded-xl p-2 bg-[#FEF3E8]/40 space-y-1.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[10px] font-bold text-[#E9730C] uppercase">Foto Before #${idx + 1} ${mustPhoto ? '*' : ''}</span>
                        <button type="button" onclick="amSamplePointPhoto(${idx}, 'before')" class="text-[10px] text-[#E9730C] font-bold underline">Contoh</button>
                      </div>
                      <label class="block border border-dashed border-[#E9730C] bg-white rounded-lg py-2 text-center cursor-pointer font-bold text-[11px] text-[#E9730C]">
                        📷 Foto Before
                        <input type="file" accept="image/*" capture="environment" class="hidden" onchange="amUploadPointPhoto(event, ${idx}, 'before')" />
                      </label>
                      <img id="amPtPrevB_${idx}" src="${escapeAttr(pt.fotoBefore || '')}" class="${pt.fotoBefore ? '' : 'hidden'} w-full h-24 object-cover rounded-lg border" />
                    </div>

                    <div class="border rounded-xl p-2 bg-[#EAF8F0]/50 space-y-1.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[10px] font-bold text-[#107E3E] uppercase">Foto After #${idx + 1} ${mustPhoto ? '*' : ''}</span>
                        <button type="button" onclick="amSamplePointPhoto(${idx}, 'after')" class="text-[10px] text-[#107E3E] font-bold underline">Contoh</button>
                      </div>
                      <label class="block border border-dashed border-[#107E3E] bg-white rounded-lg py-2 text-center cursor-pointer font-bold text-[11px] text-[#107E3E]">
                        📷 Foto After
                        <input type="file" accept="image/*" capture="environment" class="hidden" onchange="amUploadPointPhoto(event, ${idx}, 'after')" />
                      </label>
                      <img id="amPtPrevA_${idx}" src="${escapeAttr(pt.fotoAfter || '')}" class="${pt.fotoAfter ? '' : 'hidden'} w-full h-24 object-cover rounded-lg border" />
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-2.5">
          <div>
            <label class="block font-bold text-xs text-[#354A5F] mb-1">Total Part / Material yang Diganti ${act?.requirePartInput ? '*' : '(Opsional)'}</label>
            <input id="amExecPartInput" ${act?.requirePartInput ? 'required' : ''} type="text"
              value="${escapeAttr(amExecDraft.sparepartUsed)}"
              oninput="amUpdateExecMeta('sparepartUsed', this.value)"
              placeholder="Contoh: O-Ring Viton 8 pcs / Teflon 1 set / Nihil" class="sap-input px-3 py-2" />
          </div>
          <div>
            <label class="block font-bold text-xs text-[#354A5F] mb-1">Kesimpulan / Catatan Tambahan</label>
            <input id="amExecGenNote" type="text"
              value="${escapeAttr(amExecDraft.generalNote)}"
              oninput="amUpdateExecMeta('generalNote', this.value)"
              placeholder="Catatan tambahan setelah seluruh poin selesai..." class="sap-input px-3 py-2" />
          </div>
        </div>

        <div class="flex gap-2 sticky bottom-0 bg-white pt-2 pb-1 border-t">
          <button type="button" onclick="amSaveDraftAndClose()" class="px-4 py-3 rounded-xl border border-[#0A6ED1] text-brand font-bold">Simpan Draft</button>
          <button type="submit" class="flex-1 py-3 rounded-xl bg-[#107E3E] text-white font-bold uppercase shadow">Simpan Semua Dokumentasi &amp; Lapor Selesai</button>
        </div>
      </form>
    `;
  }

  window.amUpdateExecMeta = function (field, val) {
    if (amExecDraft) amExecDraft[field] = val;
  };

  function refreshPointCardStatusDom(idx) {
    if (!amExecDraft) return;
    const pt = amExecDraft.points[idx];
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    const isComplete = pt.status && (!mustPhoto || (pt.fotoBefore && pt.fotoAfter));

    const btnOk = document.getElementById(`amBtnOk_${idx}`);
    const btnNg = document.getElementById(`amBtnNg_${idx}`);
    if (btnOk) btnOk.className = `py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'OK' ? 'bg-[#107E3E] text-white border-[#107E3E] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}`;
    if (btnNg) btnNg.className = `py-2 rounded-lg border font-bold text-xs transition ${pt.status === 'NG' ? 'bg-[#BB0000] text-white border-[#BB0000] shadow' : 'bg-white text-[#354A5F] border-[#BFC6CE]'}`;

    const badge = document.getElementById(`amPtBadge_${idx}`);
    if (badge) {
      badge.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${isComplete ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-[#FEF3E8] text-[#E9730C]'}`;
      badge.textContent = isComplete ? '✓ Lengkap' : 'Belum Lengkap';
    }
    const card = document.getElementById(`amPtCard_${idx}`);
    if (card) {
      card.className = `border-2 rounded-xl overflow-hidden ${isComplete ? 'border-[#107E3E]/60 bg-[#F7FDF9]' : pt.status === 'NG' ? 'border-[#BB0000]/60 bg-[#FFF8F8]' : 'border-[#DDE2E7] bg-white'}`;
    }
    const counter = document.getElementById('amProgCounter');
    if (counter) counter.textContent = `${countCompletedPoints(amExecDraft.points)}/${amExecDraft.points.length}`;
  }

  window.amSetPointStatus = function (idx, st) { if (!amExecDraft) return; amExecDraft.points[idx].status = st; refreshPointCardStatusDom(idx); };
  window.amUpdatePointField = function (idx, field, val) { if (!amExecDraft) return; amExecDraft.points[idx][field] = val; };

  window.amUploadPointPhoto = async function (e, idx, which) {
    const f = e.target.files[0];
    if (!f || !amExecDraft) return;
    const b64 = await compressImage(f, 520);
    if (which === 'before') {
      amExecDraft.points[idx].fotoBefore = b64;
      const img = document.getElementById(`amPtPrevB_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    } else {
      amExecDraft.points[idx].fotoAfter = b64;
      const img = document.getElementById(`amPtPrevA_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    }
    refreshPointCardStatusDom(idx);
  };

  window.amSamplePointPhoto = function (idx, which) {
    if (!amExecDraft) return;
    const pt = amExecDraft.points[idx];
    const b64 = which === 'before'
      ? makeStdSvg(`BEFORE ${pt.name}`, 'Kondisi Awal Sebelum AM', '#B45309', '#78350F')
      : makeStdSvg(`AFTER ${pt.name}`, 'Kondisi Sesudah AM (OK)', '#107E3E', '#064E3B');
    if (which === 'before') {
      pt.fotoBefore = b64;
      const img = document.getElementById(`amPtPrevB_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    } else {
      pt.fotoAfter = b64;
      const img = document.getElementById(`amPtPrevA_${idx}`);
      if (img) { img.src = b64; img.classList.remove('hidden'); }
    }
    refreshPointCardStatusDom(idx);
  };

  window.amSaveDraftAndClose = async function () {
    if (amExecDraft) {
      const t = state.amTickets.find(x => x.id === amExecDraft.ticketId);
      if (t) {
        t.pointResults = amExecDraft.points;
        t.sparepartUsed = amExecDraft.sparepartUsed;
        t.generalNote = amExecDraft.generalNote;
        await pushAmTicket(t);
        showToast('Draft dokumentasi poin tersimpan.', 'info');
      }
    }
    amExecDraft = null;
    document.getElementById('actionModalContent').className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe';
    closeActionModal();
    renderAll();
  };

  window.amSubmitExecutionV2 = async function (e) {
    e.preventDefault();
    if (!amExecDraft) return;
    const t = state.amTickets.find(x => x.id === amExecDraft.ticketId);
    if (!t) return;

    const pts = amExecDraft.points;
    const mustPhoto = state.amConfig.ticketParams.mandatoryPhotoPerPoint !== false;
    const mustNgNote = state.amConfig.ticketParams.mandatoryNoteOnNg !== false;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p.status) {
        document.getElementById(`amPtCard_${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return showToast(`Poin #${i + 1} (${p.name}): Wajib pilih OK atau TIDAK OK!`, 'error');
      }
      if (mustPhoto && (!p.fotoBefore || !p.fotoAfter)) {
        document.getElementById(`amPtCard_${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return showToast(`Poin #${i + 1} (${p.name}): Wajib lengkapi Foto Before DAN Foto After!`, 'error');
      }
      if (p.status === 'NG' && mustNgNote && (!p.actionTaken && !p.note.trim())) {
        document.getElementById(`amPtCard_${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return showToast(`Poin #${i + 1} (${p.name}) berstatus TIDAK OK: Wajib isi Action / Catatan!`, 'error');
      }
    }

    showToast(`Mengupload ${pts.length * 2} foto dokumentasi ke server...`, 'info');
    t.pointResults = pts;
    t.sparepartUsed = amExecDraft.sparepartUsed.trim() || 'Nihil';
    t.generalNote = amExecDraft.generalNote.trim();
    t.fotoBefore = pts[0]?.fotoBefore || '';
    t.fotoAfter = pts[0]?.fotoAfter || '';
    if (!t.startedAt) t.startedAt = new Date().toISOString();
    t.finishedAt = new Date().toISOString();
    t.helpRequested = false;
    t.status = 'WAITING_VERIFY';

    const ngPts = pts.filter(p => p.status === 'NG');
    // Tiket abnormality otomatis hanya untuk temuan Basic Condition (bukan O-Ring, Teflon, dll.)
    const isBasic = t.amType === 'BASIC_CONDITION' || t.planningActivityId === 'ACT-BASIC';
    const autoAbn = isBasic && (t.scheduleId ? window.AIP?.rules?.autoCreateAbnOnNotOk !== false : state.amConfig.ticketParams.autoCreateAbnOnNg);
    if (ngPts.length > 0 && autoAbn && !t.generatedAbnId && typeof nextAbnId === 'function') {
      const prior = state.abnTickets.find(a => a.sourceAmId === t.id);
      if (prior) t.generatedAbnId = prior.id;
    }
    if (ngPts.length > 0 && autoAbn && !t.generatedAbnId && typeof nextAbnId === 'function') {
      const u = state.currentUser;
      const abnTkt = {
        id: nextAbnId(),
        createdAt: new Date().toISOString(),
        reporterName: u.idUser,
        reporterNik: u.password,
        grup: t.grup,
        jabatan: u.role,
        jenisMesin: t.machineName,
        bagianMesin: `${t.machineName} — ${ngPts.map(x => x.name).join(', ')}`,
        jenisKerusakan: 'Temuan AM (TIDAK OK)',
        deskripsi: `[Auto dari AM ${t.id}] ${ngPts.map(x => `${x.name}: ${x.note || x.actionTaken}`).join(' | ')}`,
        fotoBefore: ngPts[0].fotoBefore || t.fotoBefore,
        kategori: 'Minor (White Tag)',
        pilihanEksekusi: 'Report ke MO',
        status: 'OPEN',
        executorName: '', returnedBy: '', executorGrup: '', isProject: false,
        returnReason: '', repairAction: '', sparepartUsed: '', fotoAfter: '', closedAt: ''
      };
      abnTkt.sourceAmId = t.id;
      t.generatedAbnId = abnTkt.id;
      state.abnTickets.unshift(abnTkt);
      safeSet(KEYS.ABN_TICKETS, state.abnTickets);
      pushToCloud('upsert_abn', abnTkt);
    }

    await pushAmTicket(t);
    pushNotif(`[VERIFIKASI AM] ${t.machineName} (${pts.length} poin lengkap foto B/A) selesai oleh ${t.executorName}.`, { targetGroup: t.grup });
    document.getElementById('actionModalContent').className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe';
    amExecDraft = null;
    closeActionModal();
    renderAll();
    showToast('Seluruh dokumentasi Before/After tersimpan & dikirim ke Verifikasi Staff!');
  };

  window.amOpenDetailPointsModal = function (id) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    ensureTicketPointsReady(t);
    const pts = t.pointResults || [];
    const modalBox = document.getElementById('actionModalContent');
    modalBox.className = 'bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto pb-safe';
    modalBox.innerHTML = `
      <div class="px-4 py-3 sap-shell text-white sticky top-0 z-10 flex justify-between items-center text-xs font-bold">
        <span>Detail Dokumentasi AM (${pts.length} Poin) — ${escapeHtml(t.machineName)}</span>
        <button type="button" onclick="document.getElementById('actionModalContent').className='bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto pb-safe'; closeActionModal();" class="px-2">✕</button>
      </div>
      <div class="p-4 space-y-3 text-xs">
        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-1">
          <div class="font-bold text-brand">${escapeHtml(t.typeLabel)} (${escapeHtml(t.planDate)} • ${escapeHtml(t.shiftCode)})</div>
          <div>Eksekutor Utama: <strong>${escapeHtml(t.executorName || '-')}</strong> ${(t.assistExecutors || []).length ? `• Bantuan: <strong>${escapeHtml(t.assistExecutors.join(', '))}</strong>` : ''}</div>
          <div>Part Diganti: <strong>${escapeHtml(t.sparepartUsed || '-')}</strong> ${t.generalNote ? `• Catatan: ${escapeHtml(t.generalNote)}` : ''}</div>
        </div>
        <div class="space-y-2.5">
          ${pts.map((p, i) => `
            <div class="border rounded-xl p-3 space-y-2 ${p.status === 'NG' ? 'border-[#F5B7B7] bg-[#FFF8F8]' : 'bg-white'}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold">#${i + 1} ${escapeHtml(p.name)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'OK' ? 'bg-[#EAF8F0] text-[#107E3E]' : p.status === 'NG' ? 'bg-[#FDECEC] text-[#BB0000]' : 'bg-slate-100 text-slate-600'}">
                  ${p.status === 'OK' ? '✓ OK' : p.status === 'NG' ? '✕ TIDAK OK' : 'Belum Diisi'}
                </span>
              </div>
              <div class="text-[11px] text-[#6A6D70]">Std: ${escapeHtml(p.stdCond)}</div>
              ${(p.actionTaken || p.note) ? `<div class="text-[11px] bg-[#F3F5F7] px-2.5 py-1.5 rounded"><strong>Action:</strong> ${escapeHtml(p.actionTaken || '-')} ${p.note ? `• <em>${escapeHtml(p.note)}</em>` : ''}</div>` : ''}
              <div class="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <div class="text-[10px] font-bold text-[#6A6D70] mb-0.5">STANDAR</div>
                  ${p.stdPhoto ? `<img src="${escapeAttr(p.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(p.stdPhoto)}','Standar ${escapeAttr(p.name)}')" class="w-full h-20 object-cover rounded border cursor-zoom-in" />` : '<div class="h-20 bg-slate-100 rounded flex items-center justify-center text-[10px]">-</div>'}
                </div>
                <div>
                  <div class="text-[10px] font-bold text-[#E9730C] mb-0.5">BEFORE</div>
                  ${p.fotoBefore ? `<img src="${escapeAttr(p.fotoBefore)}" onclick="viewPhotoLightbox('${escapeAttr(p.fotoBefore)}','Before ${escapeAttr(p.name)}')" class="w-full h-20 object-cover rounded border cursor-zoom-in" />` : '<div class="h-20 bg-slate-100 rounded flex items-center justify-center text-[10px]">Kosong</div>'}
                </div>
                <div>
                  <div class="text-[10px] font-bold text-[#107E3E] mb-0.5">AFTER</div>
                  ${p.fotoAfter ? `<img src="${escapeAttr(p.fotoAfter)}" onclick="viewPhotoLightbox('${escapeAttr(p.fotoAfter)}','After ${escapeAttr(p.name)}')" class="w-full h-20 object-cover rounded border border-[#107E3E] cursor-zoom-in" />` : '<div class="h-20 bg-slate-100 rounded flex items-center justify-center text-[10px]">Kosong</div>'}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amVerifyTicket = async function (id, approve) {
    const t = state.amTickets.find(x => x.id === id);
    if (!t) return;
    if (approve) {
      t.status = 'CLOSED';
      t.verifiedAt = new Date().toISOString();
      t.verifiedBy = state.currentUser.idUser;
      await pushAmTicket(t);
      pushNotif(`[AM CLOSED] ${t.machineName} diverifikasi OK oleh ${t.verifiedBy}.`, { targetUser: t.executorName, targetGroup: t.grup });
      showToast(`Tiket AM ${t.machineName} CLOSED!`);
    } else {
      const reason = prompt('Catatan revisi untuk eksekutor:');
      if (!reason) return;
      t.status = 'IN_PROGRESS';
      t.helpNote = `Revisi Staff (${state.currentUser.idUser}): ${reason}`;
      await pushAmTicket(t);
      pushNotif(`[REVISI AM] ${t.machineName} dikembalikan ke ${t.executorName}: ${reason}`, { targetUser: t.executorName });
      showToast('Tiket dikembalikan untuk dilengkapi.', 'info');
    }
    renderAll();
  };

  // =========================================================================
  // 8. PENGATURAN MESIN, MASTER STANDAR & GSHEET (UTUH V2.1 + ATURAN JAM TAYANG)
  // =========================================================================
  window.amOpenMachineConfigModal = function (idx = -1) {
    const m = idx >= 0
      ? state.amConfig.machines[idx]
      : { code: '', alias: [], teflon2Weekly: false, oringShiftly: false, oringWeeklyMo: true, activeNozzles: 8, enabledNozzles: makeNozArr(8), basicInspection: true };
    const enSet = new Set(m.enabledNozzles || makeNozArr(m.activeNozzles || 0));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${idx >= 0 ? 'Setting Nozzle & Siklus Mesin — ' + escapeHtml(m.code) : 'Tambah Mesin AM Baru'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveMachineConfig(event, ${idx})" class="p-4 space-y-3.5 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div><label class="font-semibold block mb-1">Nama / Kode Mesin *</label><input id="amCfgCode" required value="${escapeAttr(m.code)}" placeholder="AR60PM2 18" class="sap-input px-3 py-2" /></div>
          <div><label class="font-semibold block mb-1">Alias di File Planning (koma)</label><input id="amCfgAlias" value="${escapeAttr((m.alias || []).join(', '))}" placeholder="APK 18, LIRTM007" class="sap-input px-3 py-2" /></div>
        </div>

        <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2">
          <div class="font-bold text-[#354A5F] uppercase text-[11px]">Kelompok Mesin (Digunakan oleh Parameter Generator)</div>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgShiftly" type="checkbox" ${m.oringShiftly ? 'checked' : ''} class="w-4 h-4 accent-[#E9730C]" /> <span>Kelompok <strong>O-Ring Nozzle Shiftly</strong></span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgWeekly" type="checkbox" ${m.oringWeeklyMo ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" /> <span>Kelompok <strong>Rolling Mingguan MO</strong></span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgTeflon" type="checkbox" ${m.teflon2Weekly ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> <span>Kelompok <strong>Teflon Rutin 2 Mingguan</strong></span></label>
          <label class="flex items-center gap-2 cursor-pointer"><input id="amCfgBasic" type="checkbox" ${m.basicInspection ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" /> <span>Kelompok <strong>Basic Condition Inspection</strong></span></label>
        </div>

        <div class="bg-[#EBF4FD]/60 border border-[#B3D7FF] rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-bold text-brand uppercase text-[11px]">Pilih Nomor Nozzle yang Aktif (Wajib Foto Before/After)</span>
            <span id="amNozCountLabel" class="px-2 py-0.5 rounded bg-[#0A6ED1] text-white font-bold text-[10px]">${enSet.size} Nozzle Aktif</span>
          </div>
          <div class="grid grid-cols-5 gap-1.5">
            ${Array.from({ length: 20 }, (_, i) => i + 1).map(n => `
              <label class="flex items-center gap-1 bg-white border rounded px-2 py-1 cursor-pointer text-[11px] font-semibold">
                <input type="checkbox" class="am-cfg-noz-cb w-3.5 h-3.5 accent-[#0A6ED1]" value="${n}" ${enSet.has(n) ? 'checked' : ''}
                  onchange="document.getElementById('amNozCountLabel').textContent = document.querySelectorAll('.am-cfg-noz-cb:checked').length + ' Nozzle Aktif'" />
                <span>#${n}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Mesin</button>
          ${idx >= 0 ? `<button type="button" onclick="amDeleteMachineConfig(${idx})" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSaveMachineConfig = async function (e, idx) {
    e.preventDefault();
    const enabledNozzles = [...document.querySelectorAll('.am-cfg-noz-cb:checked')].map(el => Number(el.value)).sort((a, b) => a - b);
    const code = document.getElementById('amCfgCode').value.trim();
    const alias = document.getElementById('amCfgAlias').value.split(',').map(x => x.trim()).filter(Boolean);
    const rec = {
      code,
      alias: alias.length ? alias : [code],
      oringShiftly: document.getElementById('amCfgShiftly').checked,
      oringWeeklyMo: document.getElementById('amCfgWeekly').checked,
      teflon2Weekly: document.getElementById('amCfgTeflon').checked,
      basicInspection: document.getElementById('amCfgBasic').checked,
      enabledNozzles,
      activeNozzles: enabledNozzles.length
    };
    if (idx >= 0) state.amConfig.machines[idx] = rec;
    else state.amConfig.machines.push(rec);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast(`Konfigurasi ${code} (${enabledNozzles.length} nozzle aktif) disimpan!`);
  };

  window.amDeleteMachineConfig = async function (idx) {
    const m = state.amConfig.machines[idx];
    if (!m || !confirm(`Hapus mesin ${m.code}?`)) return;
    state.amConfig.machines.splice(idx, 1);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
  };

  let _tempStdPhoto = '';
  window.amOpenActivityModal = function (actId = '') {
    const existing = state.amConfig.activityTypes.find(a => a.id === actId);
    const a = existing || { id: '', label: '', mode: 'POINTS', defaultTargetRole: 'OP_MO', requirePartInput: false, stdCondition: '', stdPhoto: '' };
    _tempStdPhoto = a.stdPhoto || '';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${existing ? 'Edit Jenis Kegiatan AM' : 'Tambah Jenis Kegiatan AM Baru'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSaveActivityType(event, '${escapeAttr(actId)}')" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Kode Unik *</label><input id="amActId" required ${existing ? 'readonly' : ''} value="${escapeAttr(a.id)}" placeholder="CEK_LUBRIKASI" class="sap-input px-2.5 py-2 uppercase font-mono" /></div>
          <div><label class="font-semibold block mb-1">Target Role *</label><select id="amActRole" class="sap-input px-2.5 py-2"><option value="MO" ${a.defaultTargetRole === 'MO' ? 'selected' : ''}>MO</option><option value="OP" ${a.defaultTargetRole === 'OP' ? 'selected' : ''}>Operator (OP)</option><option value="OP_MO" ${a.defaultTargetRole === 'OP_MO' ? 'selected' : ''}>OP atau MO</option></select></div>
        </div>
        <div><label class="font-semibold block mb-1">Nama Kegiatan AM *</label><input id="amActLabel" required value="${escapeAttr(a.label)}" placeholder="Contoh: Pengecekan Pelumasan Mingguan" class="sap-input px-3 py-2" /></div>
        <div>
          <label class="font-semibold block mb-1">Mode Daftar Dokumentasi Wajib *</label>
          <select id="amActMode" class="sap-input px-2.5 py-2 font-semibold">
            <option value="POINTS" ${a.mode === 'POINTS' ? 'selected' : ''}>Berdasarkan Daftar Bagian / Poin Standar</option>
            <option value="NOZZLE" ${a.mode === 'NOZZLE' ? 'selected' : ''}>Otomatis Mengikuti Nomor Nozzle Aktif Mesin</option>
          </select>
        </div>
        <div><label class="font-semibold block mb-1">Kondisi Standar Umum *</label><textarea id="amActStdCond" required rows="2" class="sap-input p-2.5">${escapeHtml(a.stdCondition || '')}</textarea></div>
        <div class="space-y-1.5">
          <label class="font-semibold block">Foto Standar Acuan (Upload Foto Asli atau URL)</label>
          <input type="file" accept="image/*" onchange="amOnUploadStdImg(event)" class="text-[11px]" />
          <input id="amActStdUrl" type="url" value="${(a.stdPhoto || '').startsWith('data:') ? '' : escapeAttr(a.stdPhoto || '')}" placeholder="Atau tempel URL gambar https://..." class="sap-input px-2.5 py-1.5" />
          <img id="amStdImgPrev" src="${escapeAttr(_tempStdPhoto)}" class="${_tempStdPhoto ? '' : 'hidden'} h-24 w-full object-cover rounded border" />
        </div>
        <label class="flex items-center gap-2 font-semibold cursor-pointer"><input id="amActReqPart" type="checkbox" ${a.requirePartInput ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> Wajib isi pemakaian Sparepart saat selesai</label>
        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Jenis Kegiatan</button>
          ${existing && state.amConfig.activityTypes.length > 1 ? `<button type="button" onclick="amDeleteActivityType('${escapeAttr(actId)}')" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amDeleteActivityType = async function (actId) {
    if (!confirm(`Hapus jenis kegiatan [${actId}]?`)) return;
    state.amConfig.activityTypes = state.amConfig.activityTypes.filter(a => a.id !== actId);
    amUi.selectedActId = state.amConfig.activityTypes[0]?.id || '';
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast('Jenis kegiatan dihapus.', 'info');
  };

  window.amOnUploadStdImg = async function (e) {
    const f = e.target.files[0];
    if (!f) return;
    _tempStdPhoto = await compressImage(f, 480);
    const prev = document.getElementById('amStdImgPrev');
    if (prev) { prev.src = _tempStdPhoto; prev.classList.remove('hidden'); }
  };

  window.amSaveActivityType = async function (e, origId) {
    e.preventDefault();
    const id = (origId || document.getElementById('amActId').value).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const lbl = document.getElementById('amActLabel').value.trim();
    const urlVal = document.getElementById('amActStdUrl').value.trim();
    const photo = urlVal || _tempStdPhoto || makeStdSvg(lbl || id, 'Standar AM');
    const idx = state.amConfig.activityTypes.findIndex(x => x.id === id);
    const prevPts = idx >= 0 ? (state.amConfig.activityTypes[idx].points || []) : [];

    const rec = {
      id, label: lbl, mode: document.getElementById('amActMode').value,
      defaultTargetRole: document.getElementById('amActRole').value,
      requireBeforeAfter: true, requirePartInput: document.getElementById('amActReqPart').checked,
      stdCondition: document.getElementById('amActStdCond').value.trim(),
      stdPhoto: photo, points: prevPts
    };
    if (idx >= 0) state.amConfig.activityTypes[idx] = rec;
    else state.amConfig.activityTypes.push(rec);

    amUi.selectedActId = id;
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast(`Kegiatan "${lbl}" berhasil disimpan!`);
  };

  window.amOpenPointStdModal = function (actId, ptIdx = -1) {
    const act = state.amConfig.activityTypes.find(a => a.id === actId);
    if (!act) return;
    const pt = ptIdx >= 0 ? act.points[ptIdx] : { name: '', stdCond: '', stdPhoto: '', machineFilter: '' };
    _tempStdPhoto = pt.stdPhoto || '';

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span>${ptIdx >= 0 ? 'Edit Poin Standar' : 'Tambah Poin Bagian Wajib Cek'} — ${escapeHtml(act.label)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2">✕</button>
      </div>
      <form onsubmit="amSavePointStd(event, '${escapeAttr(actId)}', ${ptIdx})" class="p-4 space-y-3 text-xs">
        <div><label class="font-semibold block mb-1">Nama Bagian / Poin Pemeriksaan *</label><input id="amPtName" required value="${escapeAttr(pt.name)}" placeholder="Contoh: 1. Unit Clamp & Valve Tangki" class="sap-input px-3 py-2" /></div>
        <div><label class="font-semibold block mb-1">Kondisi Standar (Kriteria OK) *</label><textarea id="amPtStd" required rows="2" class="sap-input p-2.5">${escapeHtml(pt.stdCond || '')}</textarea></div>
        <div><label class="font-semibold block mb-1">Khusus Mesin Tertentu (Kosongkan jika Semua Mesin)</label><input id="amPtMachFilter" value="${escapeAttr(pt.machineFilter || '')}" placeholder="Kosongkan = Semua Mesin" class="sap-input px-3 py-2" /></div>
        <div class="space-y-1.5">
          <label class="font-semibold block">Foto Standar Poin Ini</label>
          <input type="file" accept="image/*" onchange="amOnUploadStdImg(event)" class="text-[11px]" />
          <input id="amPtPhotoUrl" type="url" value="${(pt.stdPhoto || '').startsWith('data:') ? '' : escapeAttr(pt.stdPhoto || '')}" placeholder="Atau URL https://..." class="sap-input px-2.5 py-1.5" />
          <img id="amStdImgPrev" src="${escapeAttr(_tempStdPhoto)}" class="${_tempStdPhoto ? '' : 'hidden'} h-28 w-full object-cover rounded border" />
        </div>
        <div class="flex gap-2">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Poin Standar</button>
          ${ptIdx >= 0 ? `<button type="button" onclick="amDeletePointStd('${escapeAttr(actId)}', ${ptIdx})" class="px-3 py-2.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.amSavePointStd = async function (e, actId, ptIdx) {
    e.preventDefault();
    const act = state.amConfig.activityTypes.find(a => a.id === actId);
    if (!act) return;
    if (!Array.isArray(act.points)) act.points = [];
    const name = document.getElementById('amPtName').value.trim();
    const urlVal = document.getElementById('amPtPhotoUrl').value.trim();
    const rec = {
      name, stdCond: document.getElementById('amPtStd').value.trim(),
      machineFilter: document.getElementById('amPtMachFilter').value.trim(),
      stdPhoto: urlVal || _tempStdPhoto || makeStdSvg(name, 'Kondisi Standar OK', '#107E3E', '#14532D')
    };
    if (ptIdx >= 0) act.points[ptIdx] = rec;
    else act.points.push(rec);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
    showToast('Poin pemeriksaan standar disimpan!');
  };

  window.amDeletePointStd = async function (actId, ptIdx) {
    const act = state.amConfig.activityTypes.find(a => a.id === actId);
    if (!act || !confirm('Hapus poin pemeriksaan ini?')) return;
    act.points.splice(ptIdx, 1);
    await saveAmConfig();
    closeActionModal();
    renderCurrentView();
  };

  window.amSaveGeneralParams = async function (e) {
    e.preventDefault();
    state.amConfig.okLabel = document.getElementById('amCfgOkLbl').value.trim() || 'OK';
    state.amConfig.ngLabel = document.getElementById('amCfgNgLbl').value.trim() || 'TIDAK OK';
    state.amConfig.actionOptions = document.getElementById('amCfgActionsTxt').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    state.amConfig.ticketParams = {
      mandatoryPhotoPerPoint: document.getElementById('amCfgMustPhoto').checked,
      mandatoryNoteOnNg: document.getElementById('amCfgMustNgNote').checked,
      autoCreateAbnOnNg: document.getElementById('amCfgAutoAbn').checked,
      gateByShiftHour: document.getElementById('amCfgGateHour').checked
    };
    await saveAmConfig();
    renderAll();
    showToast('Parameter Action & Jam Tayang Tiket AM disimpan!');
  };

  function parseCsvLineAm(line) {
    const out = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  window.amDownloadStdTemplateCsv = function (which) {
    let csv = '', fname = '';
    if (which === 'std') {
      const rows = ['KODE_KEGIATAN,NAMA_KEGIATAN,MODE,TARGET_ROLE,NAMA_POIN_BAGIAN,KONDISI_STANDAR,URL_FOTO_STANDAR,FILTER_MESIN'];
      state.amConfig.activityTypes.forEach(a => {
        if (a.mode === 'NOZZLE' || !(a.points || []).length) {
          const url = (a.stdPhoto || '').startsWith('data:') ? '' : (a.stdPhoto || '');
          rows.push(`"${a.id}","${a.label}","${a.mode}","${a.defaultTargetRole}","AUTO_NOZZLE","${(a.stdCondition || '').replace(/"/g, '""')}","${url}",""`);
        } else {
          a.points.forEach(p => {
            const url = (p.stdPhoto || '').startsWith('data:') ? '' : (p.stdPhoto || '');
            rows.push(`"${a.id}","${a.label}","POINTS","${a.defaultTargetRole}","${p.name.replace(/"/g, '""')}","${(p.stdCond || '').replace(/"/g, '""')}","${url}","${p.machineFilter || ''}"`);
          });
        }
      });
      csv = rows.join('\n'); fname = 'GSHEET_MASTER_STANDAR_AM.csv';
    } else {
      const rows = ['KODE_MESIN,ALIAS_PLANNING,NOZZLE_AKTIF_LIST,ORING_SHIFTLY,ROLLING_MINGGUAN,TEFLON_2MINGGUAN,BASIC_CONDITION'];
      state.amConfig.machines.forEach(m => {
        rows.push(`"${m.code}","${(m.alias || []).join(';')}","${(m.enabledNozzles || []).join(';')}","${m.oringShiftly ? 'YA' : 'TIDAK'}","${m.oringWeeklyMo ? 'YA' : 'TIDAK'}","${m.teflon2Weekly ? 'YA' : 'TIDAK'}","${m.basicInspection ? 'YA' : 'TIDAK'}"`);
      });
      csv = rows.join('\n'); fname = 'GSHEET_MASTER_MESIN_NOZZLE_AM.csv';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = fname; a.click();
  };

  window.amSyncFromGSheet = async function (which) {
    const url = document.getElementById(which === 'std' ? 'amGsStdUrl' : 'amGsMachUrl')?.value.trim();
    if (!url) return showToast('Tempel URL Publish CSV Google Sheet terlebih dahulu!', 'error');
    showToast('Menarik data parameter AM dari Google Sheet...', 'info');
    try {
      const txt = await (await fetch(url)).text();
      const lines = txt.split(/\r?\n/).filter(l => l.trim());
      if (which === 'std') {
        const mapAct = new Map();
        lines.forEach((l, idx) => {
          if (idx === 0 && /KODE_KEGIATAN/i.test(l)) return;
          const c = parseCsvLineAm(l);
          if (c.length < 6 || !c[0]) return;
          const id = c[0].toUpperCase();
          if (!mapAct.has(id)) {
            mapAct.set(id, {
              id, label: c[1] || id,
              mode: (c[2] || 'POINTS').toUpperCase() === 'NOZZLE' ? 'NOZZLE' : 'POINTS',
              defaultTargetRole: (c[3] || 'OP_MO').toUpperCase(),
              requireBeforeAfter: true, requirePartInput: /ORING|TEFLON|PART/i.test(id),
              stdCondition: c[5] || 'Sesuai standar.',
              stdPhoto: c[6] || makeStdSvg(c[1] || id, 'Standar AM'), points: []
            });
          }
          const entry = mapAct.get(id);
          if (entry.mode === 'POINTS' && c[4] && c[4] !== 'AUTO_NOZZLE') {
            entry.points.push({
              name: c[4], stdCond: c[5] || entry.stdCondition,
              stdPhoto: c[6] || makeStdSvg(c[4], 'Kondisi Standar OK'), machineFilter: c[7] || ''
            });
          }
        });
        if (!mapAct.size) throw new Error('Format CSV Standar AM tidak sesuai / kosong.');
        state.amConfig.activityTypes = [...mapAct.values()];
        state.amConfig.gsheetStdCsvUrl = url;
      } else {
        const machs = [];
        lines.forEach((l, idx) => {
          if (idx === 0 && /KODE_MESIN/i.test(l)) return;
          const c = parseCsvLineAm(l);
          if (c.length < 3 || !c[0]) return;
          const nozArr = String(c[2] || '').includes(';') ? c[2].split(';').map(Number).filter(Boolean) : makeNozArr(Number(c[2]) || 0);
          machs.push({
            code: c[0], alias: (c[1] || c[0]).split(';').map(x => x.trim()).filter(Boolean),
            enabledNozzles: nozArr, activeNozzles: nozArr.length,
            oringShiftly: /^YA|TRUE|1$/i.test(c[3] || ''), oringWeeklyMo: /^YA|TRUE|1$/i.test(c[4] || ''),
            teflon2Weekly: /^YA|TRUE|1$/i.test(c[5] || ''), basicInspection: !/^TIDAK|FALSE|0$/i.test(c[6] || 'YA')
          });
        });
        if (!machs.length) throw new Error('Format CSV Mesin AM kosong / salah.');
        state.amConfig.machines = machs;
        state.amConfig.gsheetMachCsvUrl = url;
      }
      await saveAmConfig();
      renderCurrentView();
      showToast('Sinkronisasi Google Sheet AM berhasil & tersimpan!');
    } catch (err) {
      showToast('Gagal sync GSheet: ' + (err.message || err), 'error');
    }
  };

  // =========================================================================
  // 9. RENDER UI SELURUH MENU AM (+ WADAH BARU: JADWAL ADMIN & FILTER HARI INI)
  // =========================================================================
  function amStatusBadge(st) {
    const map = {
      UNASSIGNED: ['Menunggu Assign Staff', 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]'],
      ASSIGNED: ['Ditugaskan', 'bg-[#EBF4FD] text-[#0A6ED1] border-[#B3D7FF]'],
      IN_PROGRESS: ['Dikerjakan', 'bg-[#F2EEFF] text-[#5D36FF] border-[#D5C9FF]'],
      WAITING_VERIFY: ['Verifikasi Staff', 'bg-[#FEF3E8] text-[#E9730C] border-[#FAD4B4]'],
      CLOSED: ['Closed', 'bg-[#EAF8F0] text-[#107E3E] border-[#BAE8CD]']
    };
    const [lbl, cls] = map[st] || [st, 'bg-slate-100 text-slate-600'];
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls} whitespace-nowrap">${lbl}</span>`;
  }

  function describeRuleFreq(r) {
    const dNames = { 0: 'Min', 1: 'Sen', 2: 'Sel', 3: 'Rab', 4: 'Kam', 5: 'Jum', 6: 'Sab' };
    if (r.freqType === 'PLAN_RUNNING_SHIFT') return `File Planning • Tiap Shift Mesin Jalan (${(r.shifts || []).join('/')})`;
    if (r.freqType === 'PLAN_PREP_NEXT') return `File Planning • Persiapan Sebelum Shift Berikutnya`;
    if (r.freqType === 'PLAN_KETERANGAN') return `File Planning • Baris KETERANGAN AM`;
    if (r.freqType === 'DAILY') return `Setiap Hari (${(r.daysOfWeek || []).map(d => dNames[d]).join(', ')}) • ${(r.shifts || []).join('/')}`;
    if (r.freqType === 'WEEKLY') return `Mingguan setiap ${(r.daysOfWeek || [1]).map(d => dNames[d]).join(', ')} • ${(r.shifts || []).join('/')}`;
    if (r.freqType === 'BIWEEKLY') return `2 Minggu Sekali (${(r.daysOfWeek || [1]).map(d => dNames[d]).join(', ')}) • ${(r.shifts || []).join('/')}`;
    if (r.freqType === 'MONTHLY_DATES') return `Setiap Tanggal ${(r.datesOfMonth || []).join(', ') || '-'} • ${(r.shifts || []).join('/')}`;
    return r.freqType;
  }

  // PENTING: Hitungan Badge Operasional HANYA menghitung tiket yang sudah masuk jam kerja hari ini!
  function getAmCounts() {
    const u = state.currentUser;
    if (!u) return { total: 0, staff: 0, op: 0, mo: 0, scheduledFuture: 0, scheduledAllActive: 0 };
    const role = getNormalizedRole(u);
    const myName = u.idUser;
    const myGrup = (u.grup || '').toUpperCase();

    const activeVisibleNow = state.amTickets.filter(t => t.status !== 'CLOSED' && isTicketVisibleForWorkNow(t));
    const futureHeld = state.amTickets.filter(t => t.status !== 'CLOSED' && !isTicketVisibleForWorkNow(t));

    const staffCnt = activeVisibleNow.filter(t =>
      (t.status === 'UNASSIGNED' || t.status === 'WAITING_VERIFY' || t.helpRequested) &&
      (role === 'ADMIN' || role === 'PLANNER' || t.grup === myGrup)
    ).length;

    const opCnt = activeVisibleNow.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      t.executorRole === 'OPERATOR' &&
      (role !== 'OPERATOR' ? (role === 'ADMIN' || t.grup === myGrup) : isUserExecutorOfTicket(u, t))
    ).length;

    const moCnt = activeVisibleNow.filter(t =>
      (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') &&
      (t.executorRole === 'MO' || (t.assistExecutors || []).includes(myName)) &&
      (role !== 'MO' ? (role === 'ADMIN' || t.grup === myGrup) : isUserExecutorOfTicket(u, t))
    ).length;

    let personalTotal = 0;
    if (role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER') personalTotal = staffCnt;
    else if (role === 'MO') personalTotal = moCnt;
    else personalTotal = opCnt;

    return {
      total: personalTotal,
      staff: staffCnt,
      op: opCnt,
      mo: moCnt,
      scheduledFuture: futureHeld.length,
      scheduledAllActive: state.amTickets.filter(t => t.status !== 'CLOSED').length
    };
  }

  function renderAmTicketCard(t, actionButtonsHtml, { showQuickMoSelect = false } = {}) {
    ensureTicketPointsReady(t);
    const pts = t.pointResults || [];
    const doneCnt = countCompletedPoints(pts);
    const okCnt = pts.filter(p => p.status === 'OK').length;
    const ngCnt = pts.filter(p => p.status === 'NG').length;
    const visibleNow = isTicketVisibleForWorkNow(t);
    const cands = showQuickMoSelect ? getCandidatesForGroupRole(t.grup, t.targetRole) : [];
    const curVal = t.executorName ? `${t.executorName}|${t.executorRole || 'MO'}` : '';

    return `
      <div class="sap-card rounded-xl overflow-hidden flex flex-col ${t.helpRequested ? 'border-2 border-[#BB0000]' : !visibleNow && t.status !== 'CLOSED' ? 'border-dashed border-[#5D36FF]' : ''}">
        <div class="px-3 py-2 bg-[#F8FAFC] border-b flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[11px] font-bold text-[#354A5F] tabular-nums">${escapeHtml(t.planDate)} • ${escapeHtml(t.shiftCode)} (Grup ${escapeHtml(t.grup)})</span>
            ${!visibleNow && t.status !== 'CLOSED' ? `<span class="px-1.5 py-0.5 rounded bg-[#F2EEFF] text-[#5D36FF] text-[9px] font-bold">⏳ Menunggu Hari/Shift</span>` : ''}
          </div>
          ${amStatusBadge(t.status)}
        </div>
        <div class="p-3.5 flex-1 space-y-2 text-xs">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-extrabold text-sm text-[#22262A]">${escapeHtml(t.machineName)}</div>
              <div class="text-[11px] font-bold text-[#E9730C]">${escapeHtml(t.typeLabel)}</div>
            </div>
            <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold text-[10px] shrink-0">
              ${doneCnt}/${pts.length} Poin Foto
            </span>
          </div>
          <p class="text-[#556B82] leading-snug">${escapeHtml(t.detail)}</p>

          ${showQuickMoSelect && t.status !== 'CLOSED' ? `
            <div class="bg-[#F8FAFC] border rounded-lg p-2 space-y-1">
              <div class="flex items-center justify-between text-[10px] font-bold text-[#354A5F]">
                <span>Pilih / Ganti Langsung Nama Eksekutor:</span>
                ${t.suggestedMo ? `<span class="text-[#5D36FF]">Rolling: ${escapeHtml(t.suggestedMo)}</span>` : ''}
              </div>
              <select onchange="amQuickAssignInline('${t.id}', this.value)" class="sap-input px-2 py-1.5 text-xs font-semibold">
                <option value="">-- Belum Di-Assign --</option>
                ${cands.map(c => {
                  const v = `${c.idUser}|${getNormalizedRole(c)}`;
                  return `<option value="${escapeAttr(v)}" ${v === curVal ? 'selected' : ''}>[${getNormalizedRole(c)}] ${escapeHtml(c.idUser)} ${c.idUser === t.suggestedMo ? '★' : ''}</option>`;
                }).join('')}
              </select>
              ${(t.assistExecutors || []).length ? `<div class="text-[11px] text-[#5D36FF] font-bold">+ MO Bantuan: ${escapeHtml(t.assistExecutors.join(', '))}</div>` : ''}
            </div>
          ` : t.executorName ? `
            <div class="text-[11px] bg-[#F3F5F7] px-2.5 py-1.5 rounded-lg space-y-0.5">
              <div>Eksekutor Utama: <strong class="text-brand">${escapeHtml(t.executorName)}</strong> (${escapeHtml(t.executorRole)})</div>
              ${(t.assistExecutors || []).length ? `<div class="text-[#5D36FF] font-bold">+ MO Bantuan: ${escapeHtml(t.assistExecutors.join(', '))}</div>` : ''}
            </div>
          ` : t.suggestedMo ? `
            <div class="text-[11px] bg-[#F2EEFF] text-[#5D36FF] px-2.5 py-1.5 rounded-lg font-semibold">
              🔄 Jadwal Rolling MO: <strong>${escapeHtml(t.suggestedMo)}</strong>
            </div>
          ` : ''}

          ${t.helpRequested ? `
            <div class="text-[11px] bg-[#FDECEC] border border-[#F5B7B7] text-[#BB0000] px-2.5 py-2 rounded-lg font-bold">
              🆘 Minta Tambah MO Bantuan: ${escapeHtml(t.helpNote)}
            </div>
          ` : t.helpNote ? `
            <div class="text-[11px] bg-[#FEF3E8] text-[#E9730C] px-2.5 py-1.5 rounded-lg font-semibold">
              📝 ${escapeHtml(t.helpNote)}
            </div>
          ` : ''}

          ${doneCnt > 0 ? `
            <div class="bg-[#EAF8F0] border border-[#BAE8CD] rounded-lg p-2.5 space-y-1.5 text-[11px]">
              <div class="flex items-center justify-between">
                <span>Hasil Cek: <strong class="text-[#107E3E]">${okCnt} OK</strong> ${ngCnt ? `• <strong class="text-[#BB0000]">${ngCnt} TIDAK OK</strong>` : ''}</span>
                <button type="button" onclick="amOpenDetailPointsModal('${t.id}')" class="text-brand font-bold underline">Lihat ${pts.length * 2} Foto</button>
              </div>
              ${t.sparepartUsed ? `<div><strong>Part:</strong> ${escapeHtml(t.sparepartUsed)}</div>` : ''}
            </div>
          ` : ''}
        </div>
        <div class="px-3 py-2.5 bg-[#F8FAFC] border-t flex flex-wrap gap-1.5">
          ${actionButtonsHtml}
        </div>
      </div>
    `;
  }

  function viewAmLauncher() {
    const role = getNormalizedRole();
    const cnt = getAmCounts();
    const isAdmOrStaff = role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER';
    const cards = [
      { id: 'aip_menu', label: 'AI Planning', desc: 'Input jadwal, validasi & generator tiket otomatis', icon: 'cpu', tint: 'bg-[#F2EEFF] text-[#5D36FF]', badge: 0, show: isAdmOrStaff },
      { id: 'am_admin', label: 'Input Schedule & Generator', desc: 'Upload Planning, Parameter Generator & Nozzle', icon: 'calendar', tint: 'bg-[#EBF4FD] text-[#0A6ED1]', badge: 0, show: isAdmOrStaff },
      { id: 'am_scheduled', label: 'Wadah Jadwal Admin', desc: `Daftar Tiket Terjadwal (${cnt.scheduledFuture} Besok/Mendatang) & Edit Isi`, icon: 'folder', tint: 'bg-[#F2EEFF] text-[#5D36FF]', badge: 0, show: isAdmOrStaff },
      { id: 'am_standards', label: 'Master Standar & Parameter', desc: 'Setting Poin Cek, Foto Std, Frekuensi & GSheet', icon: 'gear', tint: 'bg-[#ECEFF3] text-[#354A5F]', badge: 0, show: isAdmOrStaff },
      { id: 'am_staff', label: 'Wadah Tiket Staff (Hari Ini)', desc: 'Assign OP/MO, Ganti MO, +Bantuan & Verifikasi', icon: 'users', tint: 'bg-[#FEF3E8] text-[#E9730C]', badge: cnt.staff, show: true },
      { id: 'am_op', label: 'Wadah AM Operator (Hari Ini)', desc: 'Tugas AM Operator Jam Kerja Hari Ini', icon: 'check', tint: 'bg-[#EAF8F0] text-[#107E3E]', badge: cnt.op, show: role !== 'MO' },
      { id: 'am_mo', label: 'Wadah AM MO (Hari Ini)', desc: 'Tugas Dokumentasi Nozzle & Mesin Hari Ini', icon: 'wrench', tint: 'bg-[#E8F7FA] text-[#007799]', badge: cnt.mo, show: role !== 'OPERATOR' },
      { id: 'am_history', label: 'History & Laporan AM', desc: 'Arsip Lengkap Foto Poin & Export CSV', icon: 'history', tint: 'bg-[#F3F5F7] text-[#354A5F]', badge: 0, show: true }
    ];

    const shift = getActiveShiftInfo();
    const todayStr = localYmd();

    return `
      <div class="space-y-4">
        <div class="sap-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs text-[#556B82]">
            Hari Kerja Aktif: <strong>${todayStr}</strong> • Shift: <strong class="text-brand">${escapeHtml(shift.label)} (Grup ${escapeHtml(shift.activeGroup)})</strong>
            ${cnt.scheduledFuture > 0 ? `• <span class="text-[#5D36FF] font-bold">⏳ ${cnt.scheduledFuture} Tiket Terjadwal Menunggu Hari/Shift Berikutnya</span>` : ''}
          </div>
          ${isAdmOrStaff ? `<button type="button" onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tiket AM Manual</button>` : ''}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          ${cards.filter(c => c.show).map(c => `
            <button type="button" onclick="navigateTo('${c.id}')" class="relative sap-card rounded-xl p-3.5 text-left flex flex-col gap-2.5 active:scale-95 transition hover:border-[#0A6ED1]">
              ${waBadgeHtml(c.badge)}
              <div class="w-10 h-10 rounded-lg ${c.tint} flex items-center justify-center">${svgIcon(c.icon, 'w-5 h-5')}</div>
              <div>
                <div class="text-xs font-bold text-[#22262A]">${c.label}</div>
                <div class="text-[11px] text-[#6A6D70] leading-snug">${c.desc}</div>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  // WADAH BARU: WADAH JADWAL ADMIN (LIHAT & EDIT TIKET BESOK/MENDATANG MAUPUN HARI INI)
  function viewAmScheduledAdminBucket() {
    const todayStr = localYmd();
    const q = (amUi.schedSearch || '').toLowerCase();
    const allOpen = state.amTickets.filter(t => t.status !== 'CLOSED');
    const todayList = allOpen.filter(t => isTicketVisibleForWorkNow(t));
    const upcomingList = allOpen.filter(t => !isTicketVisibleForWorkNow(t));

    let base = allOpen;
    if (amUi.schedFilter === 'TODAY') base = todayList;
    else if (amUi.schedFilter === 'UPCOMING') base = upcomingList;

    const filtered = base.filter(t => {
      if (amUi.schedGrup !== 'ALL' && t.grup !== amUi.schedGrup) return false;
      if (q && !`${t.machineName} ${t.typeLabel} ${t.executorName} ${t.planDate} ${t.detail}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => (a.planDate || '').localeCompare(b.planDate || ''));

    return `
      <div class="space-y-4">
        <div class="bg-[#F2EEFF] border border-[#D5C9FF] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <div class="font-bold text-[#5D36FF]">📅 Wadah Jadwal Terpusat Admin &amp; Staff</div>
            <div class="text-[11px] text-[#22262A]">Tiket bertanggal besok/mendatang disimpan aman di wadah ini (tidak memenuhi wadah kerja OP/MO hari ini) dan otomatis turun tepat saat tanggal &amp; jam kerja shift-nya tiba. Anda bisa mengedit isi tiket atau mengganti nama MO kapan saja.</div>
          </div>
          <button type="button" onclick="amOpenManualModal()" class="px-3.5 py-2 rounded-lg bg-[#5D36FF] text-white font-bold shrink-0">+ Buat Jadwal Baru</button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick="amSetSchedFilter('UPCOMING')" class="px-3 py-1.5 rounded-full text-xs font-bold border ${amUi.schedFilter === 'UPCOMING' ? 'bg-[#5D36FF] text-white border-[#5D36FF]' : 'bg-white text-[#5D36FF]'}">⏳ Menunggu Hari / Shift Besok (${upcomingList.length})</button>
            <button type="button" onclick="amSetSchedFilter('TODAY')" class="px-3 py-1.5 rounded-full text-xs font-bold border ${amUi.schedFilter === 'TODAY' ? 'bg-[#107E3E] text-white border-[#107E3E]' : 'bg-white text-[#107E3E]'}">▶ Aktif Jam Kerja Hari Ini (${todayList.length})</button>
            <button type="button" onclick="amSetSchedFilter('ALL')" class="px-3 py-1.5 rounded-full text-xs font-bold border ${amUi.schedFilter === 'ALL' ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">Semua Jadwal Aktif (${allOpen.length})</button>
          </div>
          <div class="flex gap-2">
            <select onchange="window.amUi.schedGrup=this.value; renderCurrentView();" class="sap-input px-2.5 py-1.5 text-xs font-bold w-32">
              <option value="ALL" ${amUi.schedGrup === 'ALL' ? 'selected' : ''}>Semua Grup</option>
              ${['A', 'B', 'C', 'NS'].map(g => `<option value="${g}" ${amUi.schedGrup === g ? 'selected' : ''}>Grup ${g}</option>`).join('')}
            </select>
            <input type="text" value="${escapeAttr(amUi.schedSearch)}" oninput="window.amUi.schedSearch=this.value; renderCurrentView();" placeholder="Cari tanggal / mesin / MO..." class="sap-input px-3 py-1.5 text-xs w-48" />
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">
            Tidak ada tiket pada filter ini (${amUi.schedFilter === 'UPCOMING' ? 'Belum ada jadwal untuk besok/mendatang' : 'Kosong'}).
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${filtered.map(t => {
              const canEdit = canStaffManageAm(t.grup);
              return renderAmTicketCard(t, canEdit ? `
                <button type="button" onclick="amOpenAdminEditTicketModal('${t.id}')" class="flex-1 py-2 rounded-lg btn-brand text-xs font-bold">✎ Edit Isi / Tanggal / Mesin</button>
                <button type="button" onclick="amConfirmDeleteTicket('${t.id}')" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] bg-white text-xs font-bold">Hapus</button>
              ` : `<span class="text-[11px] text-[#6A6D70]">Terjadwal: ${escapeHtml(t.planDate)}</span>`, { showQuickMoSelect: canEdit });
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderGeneratorRulesTableHtml() {
    const rules = state.amConfig.generatorRules || [];
    return `
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 class="font-bold text-xs uppercase text-[#354A5F]">Parameter Aturan Generator Jadwal (Dapat Diatur Penuh oleh Admin)</h4>
            <p class="text-[11px] text-[#6A6D70]">Tentukan kegiatan apa saja yang diturunkan, apakah setiap hari, hari tertentu, atau tanggal tertentu (1–31).</p>
          </div>
          <button type="button" onclick="amOpenRuleModal('')" class="px-3 py-1.5 rounded-lg bg-[#5D36FF] text-white text-xs font-bold">+ Tambah Aturan Jadwal</button>
        </div>
        <div class="overflow-x-auto border rounded-xl bg-white">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
              <tr>
                <th class="p-2.5 text-center">Aktif</th>
                <th class="p-2.5">Nama Aturan &amp; Kegiatan</th>
                <th class="p-2.5">Frekuensi / Hari / Tanggal</th>
                <th class="p-2.5 text-center">Saat Upload File</th>
                <th class="p-2.5 text-center">Tombol Generator</th>
                <th class="p-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              ${rules.map(r => {
                const act = getActivityDef(r.activityId);
                const isCal = ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY_DATES'].includes(r.freqType);
                return `
                  <tr class="hover:bg-[#F8FAFC] ${r.enabled ? '' : 'opacity-50'}">
                    <td class="p-2.5 text-center">
                      <input type="checkbox" ${r.enabled ? 'checked' : ''} onchange="amToggleRuleEnabled('${escapeAttr(r.id)}', this.checked)" class="w-4 h-4 accent-[#107E3E] cursor-pointer" />
                    </td>
                    <td class="p-2.5">
                      <div class="font-bold text-[#22262A]">${escapeHtml(r.name)}</div>
                      <div class="text-[11px] text-[#E9730C] font-semibold">${escapeHtml(act?.label || r.activityId)} • Role: ${r.targetRole} ${r.autoAssignRollingMo ? '• <span class="text-[#5D36FF]">Auto-MO</span>' : ''}</div>
                    </td>
                    <td class="p-2.5 text-[11px] font-semibold text-brand">${escapeHtml(describeRuleFreq(r))}</td>
                    <td class="p-2.5 text-center">${r.includeInFileUpload ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${isCal && r.includeInRoutineBtn ? '✅' : '—'}</td>
                    <td class="p-2.5 text-right whitespace-nowrap space-x-1">
                      ${isCal ? `<button type="button" onclick="amRunAdminRuleGenerator('${escapeAttr(r.id)}')" class="px-2 py-1 rounded bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD] font-bold text-[11px]">Tarik Jadwal</button>` : ''}
                      <button type="button" onclick="amOpenRuleModal('${escapeAttr(r.id)}')" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Setting</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function viewAmStandardsAdmin() {
    const curAct = state.amConfig.activityTypes.find(a => a.id === amUi.selectedActId) || state.amConfig.activityTypes[0];
    const tp = state.amConfig.ticketParams || {};

    return `
      <div class="sap-card rounded-xl overflow-hidden">
        <div class="flex border-b bg-[#F5F6F7] p-1 gap-1 overflow-x-auto">
          <button type="button" onclick="amSelectStdTab('activities')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'activities' ? 'bg-white text-brand shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">1. Standar Kegiatan, Poin &amp; Foto Std</button>
          <button type="button" onclick="amSelectStdTab('rules')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'rules' ? 'bg-white text-[#E9730C] shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">2. Parameter Frekuensi Generator</button>
          <button type="button" onclick="amSelectStdTab('params')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'params' ? 'bg-white text-[#5D36FF] shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">3. Action, Label OK/NG &amp; Jam Tayang</button>
          <button type="button" onclick="amSelectStdTab('gsheet')" class="py-2 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${amUi.stdTab === 'gsheet' ? 'bg-white text-[#107E3E] shadow-sm' : 'text-[#6A6D70] hover:bg-white/60'}">4. Sync Google Sheet AM</button>
        </div>

        ${amUi.stdTab === 'activities' ? `
          <div class="p-4 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1.5">
                ${state.amConfig.activityTypes.map(a => `
                  <button type="button" onclick="amSelectActivity('${escapeAttr(a.id)}')"
                    class="px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition ${curAct.id === a.id ? 'bg-[#354A5F] text-white border-[#354A5F] shadow-sm' : 'bg-white text-[#354A5F] hover:border-[#0A6ED1]'}">
                    ${escapeHtml(a.label)} (${a.mode === 'NOZZLE' ? 'Auto-Nozzle' : (a.points?.length || 0) + ' Poin'})
                  </button>
                `).join('')}
              </div>
              <button type="button" onclick="amOpenActivityModal('')" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Jenis Kegiatan Baru</button>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-3.5 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
              <div class="flex gap-3 items-center min-w-0">
                ${curAct.stdPhoto ? `<img src="${escapeAttr(curAct.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(curAct.stdPhoto)}','${escapeAttr(curAct.label)}')" class="w-24 h-16 object-cover rounded-lg border shrink-0 cursor-zoom-in bg-white" />` : ''}
                <div class="min-w-0 space-y-0.5 text-xs">
                  <div class="font-extrabold text-sm text-[#22262A]">${escapeHtml(curAct.label)} <span class="text-[11px] font-mono text-brand">[${escapeHtml(curAct.id)}]</span></div>
                  <div class="text-[11px] text-[#556B82]"><strong>Kondisi Standar:</strong> ${escapeHtml(curAct.stdCondition)}</div>
                  <div class="text-[11px] text-[#6A6D70]">Mode Dokumentasi: <strong>${curAct.mode === 'NOZZLE' ? 'Mengikuti Nomor Nozzle Aktif Tiap Mesin' : `Daftar Poin Bagian (${(curAct.points || []).length} Bagian)`}</strong></div>
                </div>
              </div>
              <div class="flex flex-wrap gap-2 shrink-0">
                <button type="button" onclick="amOpenActivityModal('${escapeAttr(curAct.id)}')" class="px-3 py-1.5 rounded-lg border border-[#0A6ED1] text-brand bg-white text-xs font-bold">Edit Kegiatan &amp; Foto Std</button>
                ${curAct.mode === 'POINTS' ? `<button type="button" onclick="amOpenPointStdModal('${escapeAttr(curAct.id)}', -1)" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold">+ Tambah Poin Bagian</button>` : ''}
              </div>
            </div>

            ${curAct.mode === 'NOZZLE' ? `
              <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-4 text-xs text-[#22262A] space-y-2">
                <div class="font-bold text-brand">ℹ Mode Auto-Nozzle Aktif untuk "${escapeHtml(curAct.label)}"</div>
                <p>Jumlah kartu wajib Foto Before &amp; After mengikuti nomor <strong>Nozzle Aktif</strong> tiap mesin.</p>
                <div class="pt-1 flex flex-wrap gap-2">
                  <button type="button" onclick="amOpenActivityModal('${escapeAttr(curAct.id)}')" class="px-3 py-1.5 rounded-lg btn-brand font-bold">Ubah Foto Standar / Mode</button>
                  <button type="button" onclick="navigateTo('am_admin')" class="px-3 py-1.5 rounded-lg bg-white border border-[#0A6ED1] text-brand font-bold">Atur Nomor Nozzle Mesin</button>
                </div>
              </div>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${(curAct.points || []).map((pt, idx) => `
                  <div class="border rounded-xl p-3 bg-white flex gap-3 items-start justify-between">
                    <div class="flex gap-3 items-start min-w-0">
                      <img src="${escapeAttr(pt.stdPhoto || curAct.stdPhoto)}" onclick="viewPhotoLightbox('${escapeAttr(pt.stdPhoto || curAct.stdPhoto)}','${escapeAttr(pt.name)}')" class="w-20 h-16 object-cover rounded-lg border shrink-0 cursor-zoom-in bg-slate-50" />
                      <div class="min-w-0 space-y-0.5 text-xs">
                        <div class="font-bold text-[#22262A]">${escapeHtml(pt.name)}</div>
                        <div class="text-[11px] text-[#556B82] leading-snug">${escapeHtml(pt.stdCond)}</div>
                        ${pt.machineFilter ? `<span class="inline-block px-2 py-0.5 rounded bg-[#FEF3E8] text-[#E9730C] font-bold text-[10px]">Khusus: ${escapeHtml(pt.machineFilter)}</span>` : `<span class="inline-block text-[10px] text-[#107E3E] font-semibold">Berlaku Semua Mesin</span>`}
                      </div>
                    </div>
                    <button type="button" onclick="amOpenPointStdModal('${escapeAttr(curAct.id)}', ${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand text-[11px] font-bold shrink-0">Edit</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        ` : amUi.stdTab === 'rules' ? `
          <div class="p-4">
            ${renderGeneratorRulesTableHtml()}
          </div>
        ` : amUi.stdTab === 'params' ? `
          <form onsubmit="amSaveGeneralParams(event)" class="p-4 space-y-4 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] border rounded-xl p-3.5">
              <div>
                <label class="font-bold block mb-1">Teks Tombol Kondisi Sesuai Standar (OK)</label>
                <input id="amCfgOkLbl" required value="${escapeAttr(state.amConfig.okLabel)}" class="sap-input px-3 py-2 font-semibold text-[#107E3E]" />
              </div>
              <div>
                <label class="font-bold block mb-1">Teks Tombol Kondisi Tidak Standar (TIDAK OK)</label>
                <input id="amCfgNgLbl" required value="${escapeAttr(state.amConfig.ngLabel)}" class="sap-input px-3 py-2 font-semibold text-[#BB0000]" />
              </div>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-2">
              <label class="font-bold block text-[#354A5F] uppercase">Daftar Pilihan Action / Tindakan Standar (1 Baris = 1 Pilihan Dropdown)</label>
              <textarea id="amCfgActionsTxt" rows="5" class="sap-input p-2.5 font-mono text-xs">${escapeHtml((state.amConfig.actionOptions || []).join('\n'))}</textarea>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-3.5 space-y-2.5">
              <div class="font-bold text-[#354A5F] uppercase">Aturan Jam Tayang Tiket &amp; Validasi Dokumentasi</div>
              <label class="flex items-center gap-2 cursor-pointer font-semibold text-[#5D36FF]">
                <input id="amCfgGateHour" type="checkbox" ${tp.gateByShiftHour !== false ? 'checked' : ''} class="w-4 h-4 accent-[#5D36FF]" />
                <span>Tampilkan tiket di Wadah Staff/OP/MO HANYA saat tanggal &amp; jam kerja shift hari ini tiba (Tiket besok baru muncul besok)</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer font-semibold"><input id="amCfgMustPhoto" type="checkbox" ${tp.mandatoryPhotoPerPoint !== false ? 'checked' : ''} class="w-4 h-4 accent-[#107E3E]" /> <span>Wajib Foto Before &amp; Foto After di SETIAP Poin / Nozzle</span></label>
              <label class="flex items-center gap-2 cursor-pointer font-semibold"><input id="amCfgMustNgNote" type="checkbox" ${tp.mandatoryNoteOnNg !== false ? 'checked' : ''} class="w-4 h-4 accent-[#E9730C]" /> <span>Wajib pilih Action &amp; isi Catatan jika memilih TIDAK OK</span></label>
              <label class="flex items-center gap-2 cursor-pointer font-semibold"><input id="amCfgAutoAbn" type="checkbox" ${tp.autoCreateAbnOnNg ? 'checked' : ''} class="w-4 h-4 accent-[#0A6ED1]" /> <span>Otomatis terbitkan tiket Abnormality jika ada poin berstatus TIDAK OK</span></label>
            </div>

            <button type="submit" class="px-5 py-2.5 btn-brand rounded-lg font-bold">Simpan Semua Parameter &amp; Sinkronkan</button>
          </form>
        ` : `
          <div class="p-4 space-y-4 text-xs">
            <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-2.5">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div class="font-bold text-[#107E3E] uppercase">A. Google Sheet Master Kegiatan, Poin Cek &amp; URL Foto Standar</div>
                  <div class="text-[11px] text-[#6A6D70]">Kolom: <code>KODE_KEGIATAN, NAMA_KEGIATAN, MODE, TARGET_ROLE, NAMA_POIN_BAGIAN, KONDISI_STANDAR, URL_FOTO_STANDAR, FILTER_MESIN</code></div>
                </div>
                <button type="button" onclick="amDownloadStdTemplateCsv('std')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ Template CSV</button>
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="amGsStdUrl" type="url" value="${escapeAttr(state.amConfig.gsheetStdCsvUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" class="sap-input px-3 py-2 flex-1" />
                <button type="button" onclick="amSyncFromGSheet('std')" class="px-4 py-2 bg-[#107E3E] text-white rounded-lg font-bold shrink-0">↻ Sync Standar GSheet</button>
              </div>
            </div>

            <div class="bg-[#F8FAFC] border rounded-xl p-4 space-y-2.5">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div class="font-bold text-brand uppercase">B. Google Sheet Master Mesin, Nomor Nozzle Aktif &amp; Siklus AM</div>
                  <div class="text-[11px] text-[#6A6D70]">Kolom: <code>KODE_MESIN, ALIAS_PLANNING, NOZZLE_AKTIF_LIST (1;2;3...), ORING_SHIFTLY, ROLLING_MINGGUAN, TEFLON_2MINGGUAN, BASIC_CONDITION</code></div>
                </div>
                <button type="button" onclick="amDownloadStdTemplateCsv('mach')" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white font-bold text-[11px]">⬇ Template CSV</button>
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="amGsMachUrl" type="url" value="${escapeAttr(state.amConfig.gsheetMachCsvUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" class="sap-input px-3 py-2 flex-1" />
                <button type="button" onclick="amSyncFromGSheet('mach')" class="px-4 py-2 btn-brand rounded-lg font-bold shrink-0">↻ Sync Mesin GSheet</button>
              </div>
            </div>
          </div>
        `}
      </div>
    `;
  }

  function viewAmAdminSchedule() {
    const pv = amUi.parsedPreview;
    return `
      <div class="space-y-4">
        <!-- KOTAK 1: UPLOAD PLANNING & GENERATOR BERBASIS PARAMETER ADMIN -->
        <div class="sap-card rounded-xl p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-xs uppercase text-[#354A5F]">1. Upload File Planning (Excel/PDF) &amp; Generator Berbasis Parameter Admin</h3>
              <p class="text-[11px] text-[#6A6D70]">Menurunkan jadwal mengikuti tabel <strong>Parameter Aturan Generator</strong> di bawah. Tiket untuk besok/minggu depan otomatis muncul hanya ketika tanggal kerjanya tiba.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="navigateTo('am_scheduled')" class="px-3 py-1.5 rounded-lg bg-[#F2EEFF] border border-[#5D36FF] text-[#5D36FF] text-[11px] font-bold">📅 Lihat Wadah Jadwal Admin</button>
              <button type="button" onclick="amDownloadExcelTemplate()" class="px-3 py-1.5 rounded-lg bg-[#354A5F] text-white text-[11px] font-bold">⬇ Template CSV</button>
              <button type="button" onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-[11px] font-bold">+ Input Manual</button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
            <label class="md:col-span-2 border-2 border-dashed border-[#0A6ED1] bg-[#EBF4FD]/40 hover:bg-[#EBF4FD] rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer text-center transition">
              ${svgIcon('file', 'w-6 h-6 text-brand mb-1')}
              <span class="text-xs font-bold text-brand">Klik untuk Upload File Excel (.xlsx / .csv) atau PDF Planning</span>
              <span class="text-[11px] text-[#6A6D70]">Otomatis memproses seluruh sheet tanggal berdasarkan aturan yang dicentang "Saat Upload File" di bawah</span>
              <input type="file" accept=".xlsx,.xls,.csv,.pdf" class="hidden" onchange="amHandleScheduleFile(event)" />
            </label>

            <div class="bg-[#F8FAFC] border rounded-xl p-3 space-y-2 text-xs flex flex-col justify-between">
              <div class="grid grid-cols-2 gap-1.5">
                <div>
                  <label class="font-bold text-[10px] text-[#6A6D70] uppercase block mb-1">Dari Tanggal</label>
                  <input id="amPlanDateInput" type="date" value="${amUi.planDate}" onchange="window.amUi.planDate=this.value; if(window.amUi.planEndDate<this.value){window.amUi.planEndDate=this.value; document.getElementById('amPlanEndDateInput').value=this.value;}" class="sap-input px-2 py-1.5 text-xs" />
                </div>
                <div>
                  <label class="font-bold text-[10px] text-[#6A6D70] uppercase block mb-1">Sampai Tanggal</label>
                  <input id="amPlanEndDateInput" type="date" value="${amUi.planEndDate}" onchange="window.amUi.planEndDate=this.value" class="sap-input px-2 py-1.5 text-xs" />
                </div>
              </div>
              <button type="button" onclick="amRunAdminRuleGenerator('')" class="w-full py-2.5 rounded-lg bg-[#107E3E] text-white font-bold text-xs shadow">
                ⚡ Tarik &amp; Susun Jadwal Sesuai Parameter Admin
              </button>
            </div>
          </div>

          <!-- PREVIEW HASIL GENERATOR + DROPDOWN GANTI MO LANGSUNG -->
          ${pv ? `
            <div class="bg-[#FEF3E8] border-2 border-[#E9730C] rounded-xl p-3.5 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-xs font-bold text-[#E9730C]">Preview Sebelum Terbit: ${escapeHtml(pv.sourceFileName)} (${pv.tickets.length} Tiket)</div>
                  <div class="text-[11px] text-[#556B82]">Tanggal: <strong>${escapeHtml(pv.planDate)}</strong> • Anda dapat langsung memilih/mengganti Nama MO, Tanggal, atau Shift di setiap baris di bawah:</div>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" onclick="amApplyRollingMoToAllPreview()" class="px-3 py-1.5 rounded-lg bg-[#5D36FF] text-white text-[11px] font-bold">★ Isi Semua dengan Rolling MO</button>
                  <button type="button" onclick="amClearAllPreviewAssignee()" class="px-2.5 py-1.5 rounded-lg bg-white border text-[11px] font-bold">Kosongkan MO (Assign via Staff)</button>
                  <button type="button" onclick="window.amUi.parsedPreview=null; renderCurrentView();" class="px-2.5 py-1.5 rounded-lg bg-white border text-[#BB0000] text-[11px] font-bold">Batal</button>
                  <button type="button" onclick="amPublishDraftTickets()" class="px-4 py-1.5 rounded-lg bg-[#107E3E] text-white text-xs font-bold shadow">✓ Simpan &amp; Terbitkan (${pv.tickets.length})</button>
                </div>
              </div>
              <div class="max-h-96 overflow-y-auto bg-white rounded-lg border divide-y text-xs">
                ${pv.tickets.map((d, idx) => {
                  const cands = getCandidatesForGroupRole(d.grup, d.targetRole);
                  const willWait = d.planDate > localYmd();
                  return `
                    <div class="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F8FAFC]">
                      <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="flex items-center gap-1.5 flex-wrap">
                          <span class="font-extrabold text-[#22262A]">${escapeHtml(d.machineName)}</span>
                          <span class="text-[#E9730C] font-bold">— ${escapeHtml(d.typeLabel)}</span>
                          ${willWait ? `<span class="px-1.5 py-0.5 rounded bg-[#F2EEFF] text-[#5D36FF] text-[10px] font-bold">Tayang ${escapeHtml(d.planDate)}</span>` : `<span class="px-1.5 py-0.5 rounded bg-[#EAF8F0] text-[#107E3E] text-[10px] font-bold">Tayang Hari Ini</span>`}
                        </div>
                        <div class="text-[11px] text-[#556B82] truncate">${escapeHtml(d.detail)}</div>
                      </div>
                      <div class="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
                        <input type="date" value="${escapeAttr(d.planDate)}" onchange="amUpdateDraftField(${idx}, 'planDate', this.value)" class="border rounded px-2 py-1 text-[11px] font-semibold" />
                        <select onchange="amUpdateDraftField(${idx}, 'shiftCode', this.value)" class="border rounded px-1.5 py-1 text-[11px] font-bold">
                          ${['S1', 'S2', 'S3'].map(s => `<option value="${s}" ${d.shiftCode === s ? 'selected' : ''}>${s} (${getGroupForShiftOnDate(s, d.planDate)})</option>`).join('')}
                        </select>
                        <select onchange="amUpdateDraftField(${idx}, 'directAssignee', this.value)" class="border rounded px-2 py-1 text-[11px] font-semibold max-w-[185px] ${d.directAssignee ? 'bg-[#EBF4FD] border-[#0A6ED1] text-brand' : ''}">
                          <option value="">-- Staff Assign ${d.suggestedMo ? `(Rec: ${escapeHtml(d.suggestedMo)})` : ''} --</option>
                          ${cands.map(c => {
                            const v = `${c.idUser}|${getNormalizedRole(c)}`;
                            return `<option value="${escapeAttr(v)}" ${d.directAssignee === v ? 'selected' : ''}>[${getNormalizedRole(c)}] ${escapeHtml(c.idUser)} ${c.idUser === d.suggestedMo ? '★' : ''}</option>`;
                          }).join('')}
                        </select>
                        <button type="button" onclick="amRemoveDraftItem(${idx})" class="px-2 py-1 rounded text-[#BB0000] font-bold hover:bg-[#FDECEC]">✕</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <!-- TABEL PARAMETER ATURAN GENERATOR LANGSUNG DI HALAMAN INI -->
          <div class="border-t pt-3">
            ${renderGeneratorRulesTableHtml()}
          </div>
        </div>

        <!-- KOTAK 2: PENGATURAN NOMOR NOZZLE AKTIF PER MESIN -->
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-xs uppercase text-[#354A5F]">2. Pengaturan Fleksibel Nomor Nozzle Aktif (1–20) &amp; Kelompok Mesin</h3>
              <p class="text-[11px] text-[#6A6D70]">Jumlah nozzle aktif menentukan berapa pasang foto Before &amp; After yang wajib diambil MO.</p>
            </div>
            <div class="flex items-center gap-2">
              <div class="text-[11px] flex items-center gap-1 bg-[#F8FAFC] border rounded-lg px-2.5 py-1">
                <span>Patokan Senin Minggu-1:</span>
                <input type="date" value="${state.amConfig.anchorMonday}" onchange="state.amConfig.anchorMonday=this.value; window.saveAmConfig(); showToast('Patokan minggu disimpan!');" class="border rounded px-1.5 py-0.5 text-[11px] font-bold" />
              </div>
              <button type="button" onclick="amOpenMachineConfigModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Mesin AM</button>
            </div>
          </div>

          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                <tr>
                  <th class="p-2.5">Mesin</th>
                  <th class="p-2.5 text-center">Wajib Foto Nozzle</th>
                  <th class="p-2.5 text-center">O-Ring Shiftly</th>
                  <th class="p-2.5 text-center">Rolling MO</th>
                  <th class="p-2.5 text-center">Teflon 2 Mgg</th>
                  <th class="p-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                ${state.amConfig.machines.map((m, idx) => `
                  <tr class="hover:bg-[#F8FAFC]">
                    <td class="p-2.5 font-bold">${escapeHtml(m.code)}</td>
                    <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded-full bg-[#EBF4FD] text-brand font-bold text-[11px]">${m.activeNozzles || 0} Nozzle (${(m.activeNozzles || 0) * 2} Foto)</span></td>
                    <td class="p-2.5 text-center">${m.oringShiftly ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${m.oringWeeklyMo ? '✅' : '—'}</td>
                    <td class="p-2.5 text-center">${m.teflon2Weekly ? '✅' : '—'}</td>
                    <td class="p-2.5 text-right">
                      <button type="button" onclick="amOpenMachineConfigModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Setting Nozzle</button>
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

  const amGuard = (fn, action) => { const orig = window[fn]; window[fn] = async function (...args) {
    if (!isAdminNS()) { args[0]?.preventDefault?.(); return showToast('Khusus Admin.', 'error'); }
    const id = action === 'UPDATE' ? args[1] : args[0], find = () => JSON.parse(JSON.stringify(state.amTickets.find(t => t.id === id) || null));
    const before = find(); await orig.apply(this, args); const after = find();
    if (action && JSON.stringify(before) !== JSON.stringify(after)) window.aipAudit?.(action, 'TICKET', id, `${action} tiket ${before?.machineName}`, { before, after });
  }; };

  const amWeek = { date: '', f: {} };
  window.amWeekSet = (k, v) => { if (k === 'date') amWeek.date = v; else amWeek.f[k] = v; renderCurrentView(); };
  function amWeeklyTable() {
    const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const mon = new Date((amWeek.date || iso(new Date())) + 'T12:00:00'); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7);
    const sun = new Date(mon); sun.setDate(sun.getDate() + 6);
    const from = iso(mon), to = iso(sun), hours = getActiveShiftInfo(new Date()).activeHours || {}, e = v => escapeHtml(String(v || '-'));
    const heads = ['Tanggal','Kegiatan','Mesin','Shift','Start','End','MO','OP','Status','Keterangan'];
    const person = (t, op) => t.executorName && String(t.executorRole).startsWith('OP') === op ? t.executorName : 'Belum Ditugaskan';
    const all = state.amTickets.filter(t => t.planDate >= from && t.planDate <= to && (isAdminNS() || t.grup === state.currentUser?.grup))
      .sort((a, b) => (a.planDate + a.shiftCode).localeCompare(b.planDate + b.shiftCode))
      .map(t => [t.planDate, t.typeLabel, t.machineName, t.shiftCode, window.AIP?.rules?.shiftTriggers?.[t.shiftCode] || hours[t.shiftCode]?.[0], hours[t.shiftCode]?.[1], person(t, false), person(t, true), t.status, t.detail]);
    const rows = all.filter(r => Object.entries(amWeek.f).every(([i, v]) => !v || r[i] === v));
    const filters = [0,1,2,3,6,7,8].map(i => `<select onchange="amWeekSet('${i}',this.value)" class="border rounded p-1"><option value="">${heads[i]}: semua</option>${[...new Set(all.map(r => r[i]))].map(v => `<option ${amWeek.f[i] === v ? 'selected' : ''}>${e(v)}</option>`).join('')}</select>`).join('');
    return `<div class="sap-card rounded-xl p-3 mb-3 text-xs"><b>Jadwal Mingguan ${from} s/d ${to}</b>
      <div class="flex flex-wrap gap-1 my-2"><input type="date" value="${amWeek.date || from}" onchange="amWeekSet('date',this.value)" class="border rounded p-1">${filters}</div>
      <div class="overflow-x-auto"><table class="w-full whitespace-nowrap"><tr>${heads.map(h => `<th class="p-1 text-left">${h}</th>`).join('')}</tr>${rows.map(r => `<tr class="border-t">${r.map(c => `<td class="p-1">${e(c)}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="10" class="p-2">Tidak ada tiket pada filter ini.</td></tr>'}</table></div></div>`;
  }

  function viewAmStaffBucket() {
    const u = state.currentUser;
    const myGrup = (u.grup || '').toUpperCase();
    const curFilter = amUi.filterGrup === 'ALL' && getNormalizedRole(u) === 'STAFF' ? myGrup : amUi.filterGrup;

    // HANYA TAMPILKAN TIKET YANG SUDAH MASUK JAM KERJA HARI INI!
    const list = state.amTickets.filter(t =>
      t.status !== 'CLOSED' &&
      isTicketVisibleForWorkNow(t) &&
      (curFilter === 'ALL' || t.grup === curFilter)
    );
    const futureCnt = state.amTickets.filter(t => t.status !== 'CLOSED' && !isTicketVisibleForWorkNow(t) && (curFilter === 'ALL' || t.grup === curFilter)).length;

    const needHelp = list.filter(t => t.helpRequested && (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS'));
    const needVerify = list.filter(t => t.status === 'WAITING_VERIFY');
    const needAssign = list.filter(t => t.status === 'UNASSIGNED');
    const inProg = list.filter(t => !t.helpRequested && (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS'));

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1.5 overflow-x-auto pb-1">
            ${['ALL', 'A', 'B', 'C', 'NS'].map(g => `
              <button type="button" onclick="amSetFilterGrup('${g}')" class="px-3 py-1.5 rounded-full text-xs font-bold border ${curFilter === g ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">${g === 'ALL' ? 'Semua Grup' : 'Grup ' + g}</button>
            `).join('')}
          </div>
          <div class="flex gap-2">
            ${futureCnt > 0 && (getNormalizedRole(u) !== 'OPERATOR' && getNormalizedRole(u) !== 'MO') ? `
              <button type="button" onclick="amUi.schedFilter='UPCOMING'; navigateTo('am_scheduled')" class="px-3 py-1.5 rounded-lg bg-[#F2EEFF] border border-[#5D36FF] text-[#5D36FF] text-xs font-bold">⏳ ${futureCnt} Jadwal Besok/Mendatang</button>
            ` : ''}
            ${(getNormalizedRole(u) !== 'OPERATOR' && getNormalizedRole(u) !== 'MO') ? `<button type="button" onclick="amOpenManualModal()" class="px-3 py-1.5 rounded-lg btn-brand text-xs font-bold">+ Tiket Manual</button>` : ''}
          </div>
        </div>

        ${needHelp.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-[#BB0000]">🆘 Permintaan Bantuan Aktif — Tambah Personil MO (${needHelp.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needHelp.map(t => {
                const ok = canStaffManageAm(t.grup) || getNormalizedRole(u) === 'MO';
                return renderAmTicketCard(t, ok
                  ? `<button type="button" onclick="amOpenAddHelperModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#5D36FF] text-white text-xs font-bold shadow">+ Tambah MO Bantuan</button>
                     ${canStaffManageAm(t.grup) ? `<button type="button" onclick="amOpenAdminEditTicketModal('${t.id}')" class="px-2.5 py-2 rounded-lg border text-[11px] font-bold text-[#6A6D70]">Edit</button>` : ''}`
                  : `<span class="text-[11px] text-[#BB0000] font-semibold">Menunggu penambahan MO Bantuan</span>`,
                  { showQuickMoSelect: canStaffManageAm(t.grup) }
                );
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${needVerify.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-[#107E3E]">✔ Menunggu Verifikasi Dokumentasi Staff (${needVerify.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needVerify.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, `
                  <button type="button" onclick="amOpenDetailPointsModal('${t.id}')" class="px-3 py-2 rounded-lg border border-[#0A6ED1] text-brand bg-white text-xs font-bold">Cek Foto</button>
                  ${ok ? `
                    <button type="button" onclick="amVerifyTicket('${t.id}', false)" class="px-3 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] text-xs font-bold">Revisi</button>
                    <button type="button" onclick="amVerifyTicket('${t.id}', true)" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">Close</button>
                  ` : ''}
                `);
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="space-y-2">
          <div class="text-xs font-bold uppercase text-[#E9730C]">📋 Wajib Assign Hari Ini ke OP / MO (${needAssign.length})</div>
          ${needAssign.length === 0 ? `<div class="sap-card rounded-xl p-6 text-center text-xs text-[#6A6D70]">Tidak ada antrean tiket hari ini yang menunggu di-assign.</div>` : `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${needAssign.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, ok
                  ? `<button type="button" onclick="amOpenAssignModal('${t.id}')" class="flex-1 py-2 rounded-lg btn-brand text-xs font-bold">Assign OP/MO</button>
                     ${isAdminNS() ? `<button type="button" onclick="amOpenAdminEditTicketModal('${t.id}')" class="px-3 py-2 rounded-lg border text-xs font-bold">Edit</button>` : ''}`
                  : `<span class="text-[11px] text-[#6A6D70]">Menunggu Assign Staff Grup ${escapeHtml(t.grup)}</span>`,
                  { showQuickMoSelect: ok }
                );
              }).join('')}
            </div>
          `}
        </div>

        ${inProg.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase text-brand">🔧 Sedang Berjalan Hari Ini di OP / MO (${inProg.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${inProg.map(t => {
                const ok = canStaffManageAm(t.grup);
                return renderAmTicketCard(t, ok
                  ? `<button type="button" onclick="amOpenAddHelperModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#F2EEFF] border border-[#5D36FF] text-[#5D36FF] text-xs font-bold">+ Tambah MO</button>
                     <button type="button" onclick="amOpenAdminEditTicketModal('${t.id}')" class="px-3 py-2 rounded-lg border border-[#BFC6CE] text-[#556B82] bg-white text-[11px] font-bold">Edit</button>`
                  : `<span class="text-[11px] text-[#6A6D70]">Dikerjakan ${escapeHtml(t.executorName)}</span>`,
                  { showQuickMoSelect: ok }
                );
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function viewAmExecutorBucket(roleTarget) {
    const u = state.currentUser;
    const myRole = getNormalizedRole(u);
    // HANYA TAMPILKAN TIKET YANG SUDAH MASUK TANGGAL & JAM KERJA HARI INI!
    const list = state.amTickets.filter(t => {
      if (t.status !== 'ASSIGNED' && t.status !== 'IN_PROGRESS') return false;
      if (!isTicketVisibleForWorkNow(t)) return false;
      const isMyAssist = (t.assistExecutors || []).includes(u.idUser);
      if (t.executorRole !== roleTarget && !(roleTarget === 'MO' && isMyAssist)) return false;
      if (myRole === roleTarget) return isUserExecutorOfTicket(u, t);
      if (myRole === 'STAFF') return t.grup === u.grup;
      return true;
    });

    if (!list.length) {
      return `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada tugas AM aktif untuk jam kerja hari ini pada wadah ini.</div>`;
    }

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map(t => {
          const canExec = isUserExecutorOfTicket(u, t);
          const ptsLen = (t.pointResults || []).length;
          const btns = !canExec
            ? `<span class="text-[11px] text-[#6A6D70]">Ditugaskan ke ${escapeHtml(t.executorName)}</span>`
            : `
              ${t.status === 'ASSIGNED'
                ? `<button type="button" onclick="amStartWork('${t.id}')" class="flex-1 py-2 rounded-lg btn-brand text-xs font-bold">▶ Kerjakan (${ptsLen} Poin)</button>`
                : `<button type="button" onclick="amOpenExecuteModal('${t.id}')" class="flex-1 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold">📷 Isi ${ptsLen} Poin Foto &amp; Selesai</button>`}
              <button type="button" onclick="amOpenAddHelperModal('${t.id}')" class="px-2.5 py-2 rounded-lg border border-[#5D36FF] text-[#5D36FF] bg-[#F2EEFF] text-xs font-bold" title="Tambah Rekan MO">+ MO</button>
              <button type="button" onclick="amRequestHelp('${t.id}')" class="px-2.5 py-2 rounded-lg border border-[#BB0000] text-[#BB0000] bg-white text-xs font-bold">SOS</button>
            `;
          return renderAmTicketCard(t, btns);
        }).join('')}
      </div>
    `;
  }

  window.amExportCsv = function () {
    const h = ['ID', 'Tanggal_Plan', 'Shift', 'Grup', 'Mesin', 'Jenis_AM', 'Eksekutor_Utama', 'MO_Bantuan', 'Status', 'Total_Poin', 'Poin_OK', 'Poin_TIDAK_OK', 'Detail_Temuan', 'Part_Diganti', 'Verifikator'];
    const rows = state.amTickets.map(t => {
      const pts = t.pointResults || [];
      const okCnt = pts.filter(p => p.status === 'OK').length;
      const ngCnt = pts.filter(p => p.status === 'NG').length;
      const ngSummary = pts.filter(p => p.status === 'NG').map(p => `${p.name}:${p.actionTaken || ''} ${p.note || ''}`).join(' | ');
      return [
        t.id, t.planDate, t.shiftCode, t.grup, `"${t.machineName}"`, `"${t.typeLabel}"`,
        `"${t.executorName || ''}"`, `"${(t.assistExecutors || []).join('; ')}"`, t.status,
        pts.length, okCnt, ngCnt,
        `"${ngSummary.replace(/"/g, '""')}"`,
        `"${(t.sparepartUsed || '').replace(/"/g, '""')}"`,
        `"${t.verifiedBy || ''}"`
      ].join(',');
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[h.join(','), ...rows].join('\n')], { type: 'text/csv' }));
    a.download = `LUMAINT_AM_REPORT_${localYmd()}.csv`;
    a.click();
  };

  function viewAmHistory() {
    const q = (amUi.search || '').toLowerCase();
    // History fokus menampilkan yang sudah dikerjakan / selesai / aktif hari ini
    const rows = state.amTickets.filter(t =>
      (t.status === 'CLOSED' || t.status === 'WAITING_VERIFY' || isTicketVisibleForWorkNow(t)) &&
      (!q || `${t.machineName} ${t.typeLabel} ${t.executorName} ${(t.assistExecutors || []).join(' ')} ${t.grup} ${t.planDate}`.toLowerCase().includes(q))
    );
    return `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <input type="text" value="${escapeAttr(amUi.search)}" oninput="window.amUi.search=this.value; renderCurrentView();" placeholder="Cari mesin, MO, tanggal, grup..." class="sap-input px-3 py-2 text-xs max-w-xs" />
          <button type="button" onclick="amExportCsv()" class="px-3.5 py-2 rounded-lg bg-[#107E3E] text-white text-xs font-bold flex items-center gap-1.5">${svgIcon('dl', 'w-3.5 h-3.5')} Export CSV AM</button>
        </div>
        ${rows.length === 0 ? `<div class="sap-card rounded-xl p-8 text-center text-xs text-[#6A6D70]">Belum ada riwayat tiket AM.</div>` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${rows.map(t => renderAmTicketCard(t, `
              <button type="button" onclick="amOpenDetailPointsModal('${t.id}')" class="px-3 py-1.5 rounded-lg border border-[#0A6ED1] text-brand text-xs font-bold">Lihat Semua Foto Poin</button>
              <span class="text-[11px] text-[#6A6D70] self-center ml-auto">${t.verifiedBy ? `✓ ${escapeHtml(t.verifiedBy)}` : t.id}</span>
            `)).join('')}
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // 10. HOOK KE NAVIGASI UTAMA LUMAINT
  // =========================================================================
  const _origOpenMain = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'am') { navigateTo('am_menu'); return; }
    _origOpenMain(modId, label);
  };

  const _origGetBack = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'am_menu') return 'home';
    if (v && v.startsWith('am_')) return 'am_menu';
    return _origGetBack(v);
  };

  const _origBadgesAm = getAllBadges;
  getAllBadges = function () {
    const b = _origBadgesAm();
    b.am = getAmCounts().total;
    return b;
  };

  const _origIsEditingAm = isUserEditingForm;
  isUserEditingForm = function () {
    if (state.currentView === 'am_admin' || state.currentView === 'am_standards' || state.currentView === 'am_scheduled' || amExecDraft !== null) return true;
    return _origIsEditingAm();
  };

  const _origChromeAm = renderChrome;
  renderChrome = function () {
    _origChromeAm();
    if (!state.currentUser) return;
    const amTitles = {
      am_menu: ['Autonomous Maintenance (AM)', 'Generator Parameter, Jadwal Tayang Harian & Foto Standar'],
      am_admin: ['Input Schedule & Parameter Generator', 'Autonomous Maintenance'],
      am_scheduled: ['Wadah Jadwal Admin (Terjadwal & Edit Isi)', 'Autonomous Maintenance'],
      am_standards: ['Master Standar, Frekuensi & GSheet AM', 'Pengaturan Admin AM'],
      am_staff: ['Wadah Tiket Staff (Jam Kerja Hari Ini)', 'Autonomous Maintenance'],
      am_op: ['Wadah AM Operator (Hari Ini)', 'Autonomous Maintenance'],
      am_mo: ['Wadah AM Maintenance MO (Hari Ini)', 'Autonomous Maintenance'],
      am_history: ['History & Dokumentasi AM', 'Autonomous Maintenance']
    };
    if (amTitles[state.currentView]) {
      const [t, sub] = amTitles[state.currentView];
      const back = getBackTarget(state.currentView);
      document.getElementById('topBarLeft').innerHTML = `
        <button type="button" onclick="navigateTo('${back}')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('back', 'w-4 h-4')}</button>
        <button type="button" onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('home', 'w-4 h-4')}</button>
        <div class="min-w-0 leading-tight pl-1"><div class="font-bold text-sm truncate">${escapeHtml(t)}</div><div class="text-[10px] text-slate-300 truncate">${escapeHtml(sub)}</div></div>
      `;
      if (typeof applyBrandLogoToDom === 'function') applyBrandLogoToDom();
    }
  };

  const _origRenderViewAm = renderCurrentView;
  renderCurrentView = function () {
    const v = state.currentView;
    const el = document.getElementById('appContainer');
    if (state.currentUser && v && v.startsWith('am_')) {
      if (v === 'am_menu') el.innerHTML = viewAmLauncher();
      else if (v === 'am_admin') el.innerHTML = viewAmAdminSchedule();
      else if (v === 'am_scheduled') el.innerHTML = amWeeklyTable() + viewAmScheduledAdminBucket();
      else if (v === 'am_standards') el.innerHTML = viewAmStandardsAdmin();
      else if (v === 'am_staff') el.innerHTML = amWeeklyTable() + viewAmStaffBucket();
      else if (v === 'am_op') el.innerHTML = viewAmExecutorBucket('OPERATOR');
      else if (v === 'am_mo') el.innerHTML = viewAmExecutorBucket('MO');
      else if (v === 'am_history') el.innerHTML = viewAmHistory();
      return;
    }
    _origRenderViewAm();

    if (state.currentUser && v === 'home') {
      document.querySelectorAll('#appContainer button').forEach(btn => {
        if ((btn.getAttribute('onclick') || '').includes("'am'")) {
          btn.classList.remove('opacity-80');
          const sub = btn.querySelector('.text-\\[10px\\]');
          if (sub) sub.textContent = 'Jadwal, Nozzle & Foto B/A';
        }
      });
    }
  };

  setTimeout(() => {
    setupAmRealtime();
    pullAmTickets();
    renderAll();
  }, 400);
  amGuard('amOpenAdminEditTicketModal'); amGuard('amSaveAdminEditTicket', 'UPDATE'); amGuard('amConfirmDeleteTicket', 'DELETE');
  const assign = window.amConfirmAssign;
  window.amConfirmAssign = async function (ev, id) {
    const t = state.amTickets.find(x => x.id === id), before = { executorName: t?.executorName, status: t?.status };
    await assign.call(this, ev, id);
    window.aipAudit?.('ASSIGN', 'TICKET', id, `Penugasan ${t?.machineName}`, { before, after: { executorName: t?.executorName, status: t?.status } });
  };
  // Perbarui tiket yang sama (ID tetap) setelah planning baru di-Approve
  window.amRescheduleFromPlanning = async function (sch) {
    const t = state.amTickets.find(x => x.scheduleId === sch.id);
    if (!t || !isAdminNS()) return;
    if (!['UNASSIGNED', 'ASSIGNED'].includes(t.status)) throw new Error('Tiket sudah dikerjakan, tidak diubah');
    const reassign = t.grup !== sch.grup;
    Object.assign(t, { shiftCode: sch.shift_code, grup: sch.grup, suggestedMo: window.aipSuggestMo?.(sch).name || '' }, reassign ? { status: 'UNASSIGNED', executorName: '', executorRole: '', assignedBy: '' } : {});
    await pushAmTicket(t);
  };
  // Hak akses Role + Grup/Shift + penanggung jawab (Admin: semua)
  window.amCanSee = function (t) {
    if (isAdminNS()) return true;
    const u = state.currentUser; if (!u || !t) return false;
    const ov = state.rosterOverrides?.[u.idUser] || {};
    if (![u.grup, ov.status === 'OT' ? ov.otGrup : ''].filter(Boolean).map(g => g.toUpperCase()).includes(String(t.grup || '').toUpperCase())) return false;
    const role = getNormalizedRole(u);
    return (role !== 'MO' && role !== 'OPERATOR') || t.executorName === u.idUser || (t.assistExecutors || []).includes(u.idUser);
  };
  const scoped = fn => function (...args) {
    if (isAdminNS()) return fn.apply(this, args);
    const all = state.amTickets; state.amTickets = all.filter(amCanSee);
    try { return fn.apply(this, args); } finally { state.amTickets = all; }
  };
  renderCurrentView = scoped(renderCurrentView);
  if (window.amExportCsv) window.amExportCsv = scoped(window.amExportCsv);
  ['amOpenAssignModal', 'amConfirmAssign', 'amOpenExecuteModal', 'amVerifyTicket', 'amOpenDetailPointsModal', 'amOpenAddHelperModal', 'amConfirmAddHelper'].forEach(name => {
    const fn = window[name]; if (!fn) return;
    window[name] = function (...args) {
      const id = typeof args[0] === 'string' ? args[0] : args[1], t = state.amTickets.find(x => x.id === id);
      const picked = name === 'amConfirmAssign' ? document.getElementById('amSelExec')?.value.split('|')[0] : '';
      if ((t && !amCanSee(t)) || (picked && !isAdminNS() && !getCandidatesForGroupRole(t.grup, t.targetRole).some(c => c.idUser === picked))) {
        args[0]?.preventDefault?.(); return showToast('Di luar grup/shift Anda.', 'error');
      }
      return fn.apply(this, args);
    };
  });
})();