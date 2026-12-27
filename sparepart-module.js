// Build: 2026-12-26a Auto-Open Form Modal on Add Part
// =========================================================================
// LUMAINT — MODUL SPAREPART STD PT JEPANG (MOBILE-FIRST & ANTI-BLUR FIX)
// File: sparepart-module.js
// Fitur:
// 1. AI Sparepart (Bilingual ID/EN, 100% Grounded pada Master Google Sheets, Anti-Halusinasi)
// 2. Pencarian & Permintaan Sparepart (Live Filter Tanpa Kehilangan Fokus / Tanpa Keluar Keyboard HP)
// 3. History Permintaan Sparepart (User: milik sendiri, Atasan: bawahan langsung, Admin: semua)
// 4. Notifikasi WhatsApp Otomatis ke Atasan via Backend GAS (Tanpa Ekspos API Key di Frontend + Retry)
// 5. Layout Responsif HP & Desktop (Anti-Overflow, Anti-Auto-Zoom iOS/Android, Kartu Mobile & Tabel Desktop)
// =========================================================================
(function () {
  if (typeof state === 'undefined') return;

  const SP_KEYS = {
    MASTER: 'lumaint_sp_master_v1',
    HISTORY: 'lumaint_sp_history_v1',
    CONFIG: 'lumaint_sp_config_v1',
    SUPERVISORS: 'lumaint_sp_supervisors_v1',
    CART: 'lumaint_sp_cart_v1',
    CHAT: 'lumaint_sp_chat_v1'
  };

  const SP_ROLES = ['OPERATOR', 'MO', 'STAFF', 'PLANNER', 'ADMIN'];

  const SP_SUBMENUS_META = [
    { id: 'sp_ai', label: 'AI Sparepart', desc: 'Asisten pencarian MID & sparepart standar perusahaan', icon: 'bot', tint: 'bg-[#E8F7FA] text-[#007799]' },
    { id: 'sp_catalog', label: 'Pencarian & Permintaan', desc: 'Cari MID, pilih part & ajukan Permintaan Sparepart', icon: 'pkg', tint: 'bg-[#EBF4FD] text-[#0A6ED1]' },
    { id: 'sp_history', label: 'History Permintaan', desc: 'Riwayat permintaan & status notifikasi WA Atasan', icon: 'history', tint: 'bg-[#EAF8F0] text-[#107E3E]' },
    { id: 'sp_admin', label: 'Master & Konfigurasi', desc: 'GSheet, Master MID, Mapping Atasan & Webhook WA', icon: 'gear', tint: 'bg-[#FEF3E8] text-[#E9730C]', adminOnly: true }
  ];

  const SP_ACTIONS_META = [
    { id: 'sp_act_ai', label: 'Menggunakan "AI Sparepart"' },
    { id: 'sp_act_request', label: 'Tombol "Pilih Part & Ajukan Permintaan Sparepart"' },
    { id: 'sp_act_approve_status', label: 'Ubah Status Tindak Lanjut Permintaan (Atasan / Admin)' },
    { id: 'sp_act_retry_wa', label: 'Tombol "Kirim Ulang Notifikasi WhatsApp"' },
    { id: 'sp_act_export', label: 'Tombol "Export CSV History Permintaan"' },
    { id: 'sp_act_manage_master', label: 'Kelola Master Sparepart, GSheet & Mapping Atasan (Admin)' }
  ];

  const DEFAULT_SP_PERMS = {
    OPERATOR: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request']
    },
    MO: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request']
    },
    STAFF: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request', 'sp_act_approve_status', 'sp_act_retry_wa', 'sp_act_export']
    },
    PLANNER: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history'],
      spActions: ['sp_act_ai', 'sp_act_request', 'sp_act_approve_status', 'sp_act_export']
    },
    ADMIN: {
      spMenus: ['sp_ai', 'sp_catalog', 'sp_history', 'sp_admin'],
      spActions: ['sp_act_ai', 'sp_act_request', 'sp_act_approve_status', 'sp_act_retry_wa', 'sp_act_export', 'sp_act_manage_master']
    }
  };

  // Inject CSS pengaman khusus mobile agar tidak pernah meluber / auto-zoom kegedean di HP
  function injectSpMobileStyles() {
    if (document.getElementById('lumaintSpMobileCss')) return;
    const st = document.createElement('style');
    st.id = 'lumaintSpMobileCss';
    st.textContent = `
      .sp-shell-root, .sp-shell-root * { box-sizing: border-box; }
      .sp-shell-root { width: 100%; max-width: 100%; min-width: 0; overflow-x: clip; }
      .sp-no-scrollbar::-webkit-scrollbar { display: none; }
      .sp-no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      .sp-clamp-1 { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
      .sp-clamp-2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      @media (max-width: 639px) {
        .sp-mobile-input { font-size: 12.5px !important; line-height: 1.25 !important; }
      }
    `;
    document.head.appendChild(st);
  }
  injectSpMobileStyles();

  function makeSpPlaceholderSvg(mid, name) {
    const safeMid = String(mid || 'STD-MID').replace(/[<>&"']/g, '').slice(0, 18);
    const safeName = String(name || 'Sparepart Standar').replace(/[<>&"']/g, '').slice(0, 26);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240"><defs><linearGradient id="spg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#354A5F"/><stop offset="100%" stop-color="#1E293B"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#spg)"/><rect x="14" y="14" width="332" height="212" rx="12" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2" stroke-dasharray="6,4"/><text x="50%" y="42%" fill="#93C5FD" font-family="monospace" font-size="18" font-weight="bold" text-anchor="middle">MID: ${safeMid}</text><text x="50%" y="58%" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">${safeName}</text><text x="50%" y="74%" fill="#94A3B8" font-family="sans-serif" font-size="11" text-anchor="middle">SPAREPART STD PT JEPANG</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }
  window.spFallbackImg = function (imgEl, mid, name) {
    if (!imgEl || imgEl.dataset.fallbackApplied === '1') return;
    imgEl.dataset.fallbackApplied = '1';
    imgEl.src = makeSpPlaceholderSvg(mid, name);
  };

  const DEFAULT_MASTER_PARTS = [
    {
        "mid": "18041027",
        "partName": "19030015 Mim Rotary Valve Hsg APL-4S 6Ln",
        "description": "untuk housing rotary 6 line",
        "machine": "APL-4S 6L; APL4S 31 6L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19030015.GAMBAR.045816.jpg&appVersion=1.000044&signature=774f78ed04dc4617c1e7019523a89e7e65e5858dfd86d1ce4fbcc85abdeef3b2",
        "status": "AKTIF"
    },
    {
        "mid": "18041028",
        "partName": "19030016 Mim Rotary Valve Hsg APL-4S 8Ln",
        "description": "untuk housing rotary 8 line",
        "machine": "APL-4S 8L; APL4S 21 8L; APL4S 22 8L; APL4S 23 8L; APL4S 25 8L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19030016.GAMBAR.050616.jpg&appVersion=1.000044&signature=a1f7506f4264bcc2dc94ca3c84d31be17282389f13023a074438c832ef141f7f",
        "status": "AKTIF"
    },
    {
        "mid": "18041029",
        "partName": "19030017 Mim Rotary Valve Hsg APL-4S 12L",
        "description": "Untuk housing rotary apls 12 line",
        "machine": "APL-4S 12L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19030017.GAMBAR.050910.jpg&appVersion=1.000044&signature=71e277bfeca12fda1ab532761e14f1c1066663d11d44119000bcd807c21cd2d9",
        "status": "AKTIF"
    },
    {
        "mid": "18031281",
        "partName": "Valve Shaft 50x80mm Brs",
        "description": "untuk rotary apk",
        "machine": "APK; AR60PM2 18; AR60P 23",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19008272.GAMBAR.140347.jpg&appVersion=1.000044&signature=ac5aa8016afaa3511034fdd1b6c413b65201f340aa8d05853cbadd79a92c8768",
        "status": "AKTIF"
    },
    {
        "mid": "18040824",
        "partName": "19016019 Mim Part As Rotary Apls 12 Line",
        "description": "UNTUK AS ROTARY APLS 12 LINE SOK TEFLON",
        "machine": "APL-4S 12L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F18040824.GAMBAR.004608.jpg&appVersion=1.000044&signature=4c8781caede9b847f57c438a68707cf63fbddcdf78ad0372582e283fa95a3e38",
        "status": "AKTIF"
    },
    {
        "mid": "18035796",
        "partName": "Ring Plat 3Mm Ss",
        "description": "umum",
        "machine": "3M; CARTON SEALER",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004280.GAMBAR.214601.jpg&appVersion=1.000044&signature=b8f39b82e2f3359d6877c8a0d01ae3fe9027b1277c107e17a984f823c9b44f7a",
        "status": "AKTIF"
    },
    {
        "mid": "18035753",
        "partName": "Ring Plat 4Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004281.GAMBAR.214722.jpg&appVersion=1.000044&signature=cece93b613cda7c6e50c078d6eda7e927310ec76ea724c573a1a8a50103bc2ad",
        "status": "AKTIF"
    },
    {
        "mid": "18035755",
        "partName": "Ring Plat 5Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004282.GAMBAR.214737.jpg&appVersion=1.000044&signature=151e97fff16afb8390d1548904b15ec8f886a47a8c422360b8f1580276b45515",
        "status": "AKTIF"
    },
    {
        "mid": "18035756",
        "partName": "Ring Plat 6Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19004283.GAMBAR.211843.jpg&appVersion=1.000044&signature=df82c3f63f86d48839a4a3d2dba630e7b75454fee716e05cb4226ac288f63648",
        "status": "AKTIF"
    },
    {
        "mid": "18035757",
        "partName": "Ring Plat 8Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004284.GAMBAR.214801.jpg&appVersion=1.000044&signature=1c6c44ee03e537ec0b536e0821ce4469f7a00b5030d98d05874c24c496594575",
        "status": "AKTIF"
    },
    {
        "mid": "18035745",
        "partName": "Ring Plat 10Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004275.GAMBAR.214811.jpg&appVersion=1.000044&signature=5521f525ad073de39b576765fc4998e8e98203cd1f38e0f568d738e06713916c",
        "status": "AKTIF"
    },
    {
        "mid": "18035747",
        "partName": "Ring Plat 12Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004276.GAMBAR.214820.jpg&appVersion=1.000044&signature=3be0340d68a01848abfe7eff358a2bfdfa11036574364780a164eb8e2aed6017",
        "status": "AKTIF"
    },
    {
        "mid": "18035748",
        "partName": "Ring Plat 14Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004277.GAMBAR.214828.jpg&appVersion=1.000044&signature=95eea2e53947d72a86cc7e410ae6cc12a5f7412f8888224f18a695ca4fc1d0ef",
        "status": "AKTIF"
    },
    {
        "mid": "18035749",
        "partName": "Ring Plat 16Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004278.GAMBAR.214837.jpg&appVersion=1.000044&signature=4956dfc22078dd8aec5fef888c21835abe2530996c8ac0d50facbfc9db60be4e",
        "status": "AKTIF"
    },
    {
        "mid": "18035751",
        "partName": "Ring Plat 20Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004279.GAMBAR.214846.jpg&appVersion=1.000044&signature=5039f22430d0dd6ff417942f71224940f47ed3d760f466eae84e484c5e17e5ce",
        "status": "AKTIF"
    },
    {
        "mid": "18035718",
        "partName": "Ring Per 4Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004257.GAMBAR.214854.jpg&appVersion=1.000044&signature=bde13d56ece34377fe37965e577a60f2a56e20538253ed1d259db4e4a867cfdc",
        "status": "AKTIF"
    },
    {
        "mid": "18035710",
        "partName": "Ring Per 5Mm Ss304",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004258.GAMBAR.214904.jpg&appVersion=1.000044&signature=8620a44c3b4bf210c641084084254479abadb902b395cd5c27b1472dbb7d9164",
        "status": "AKTIF"
    },
    {
        "mid": "18035712",
        "partName": "Ring Per 6Mm Ss304",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004259.GAMBAR.012417.jpg&appVersion=1.000044&signature=4b8f2237e28f5e4120370d546c0c72b64d8b1ab466b8cb6b84bcaaa14dcfa761",
        "status": "AKTIF"
    },
    {
        "mid": "18035714",
        "partName": "Ring Per 8Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004260.GAMBAR.012514.jpg&appVersion=1.000044&signature=a6174a424a6bc0df7b36f10557e688f82d7cadeb758d400447236e86d8a1d527",
        "status": "AKTIF"
    },
    {
        "mid": "18035708",
        "partName": "Ring Per 10Mm Ss304",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004254.GAMBAR.012532.jpg&appVersion=1.000044&signature=d8d493c13d3d7bf362a1b86a5a96957a73cd711e3fb85ed1c1122c2a60fd29f6",
        "status": "AKTIF"
    },
    {
        "mid": "18035720",
        "partName": "Ring Per 12Mm Ss304",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004255.GAMBAR.012541.jpg&appVersion=1.000044&signature=39a7095fcc7a589943db15fe31601c785b449fff05608570d622e637d8a7367c",
        "status": "AKTIF"
    },
    {
        "mid": "18035716",
        "partName": "Ring Per 16Mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004256.GAMBAR.012613.jpg&appVersion=1.000044&signature=9171f528a489c415d5f0b957f9f8645d93339371067b75b3dcf7a62fad2400b0",
        "status": "AKTIF"
    },
    {
        "mid": "18014757",
        "partName": "Nut M3 0.5mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19021715.GAMBAR.012637.jpg&appVersion=1.000044&signature=dd15fb83e0f9695b9dbdeddea969b77d57ad57bb660c8d53ee41344615fb71c5",
        "status": "AKTIF"
    },
    {
        "mid": "18014759",
        "partName": "Nut M4 0.7mm Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19007248.GAMBAR.214201.jpg&appVersion=1.000044&signature=3d12ea5455fe9970c632aeb7e5a1ca4116fb6b122b59f818106324352a75f7d2",
        "status": "AKTIF"
    },
    {
        "mid": "18014770",
        "partName": "Nut M5 0.8mm Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F772.Gambar.123946.jpg&appVersion=1.000044&signature=2491bcd72ae67c0bf7c810573656c47912c0a60d642339a38cc16f36ce55db2a",
        "status": "AKTIF"
    },
    {
        "mid": "18014773",
        "partName": "Nut M6 1mm Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19003186.GAMBAR.012701.jpg&appVersion=1.000044&signature=ecd1c3e06980f8dcba7e8653fafe1129e08bc501cb7f69c37423b175c33679bd",
        "status": "AKTIF"
    },
    {
        "mid": "18014780",
        "partName": "Nut M8 1.25mm Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19003187.GAMBAR.012748.jpg&appVersion=1.000044&signature=1d85eaaf26c7bacb9a27cc81b3a9bd0fbfe804eac7110929441a6c9eccd2899d",
        "status": "AKTIF"
    },
    {
        "mid": "18014717",
        "partName": "Nut M10 1.5mm Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19003178.GAMBAR.012803.jpg&appVersion=1.000044&signature=18ed11b0fb55934cf933fb779d781158192e3f4422439a0cb0afd6409410d294",
        "status": "AKTIF"
    },
    {
        "mid": "18014724",
        "partName": "Nut M12 1.75mm Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19003179.GAMBAR.012832.jpg&appVersion=1.000044&signature=2485db46a8ecf60edfc2c949183304120f131269769954f9d52e8c4e4684cedd",
        "status": "AKTIF"
    },
    {
        "mid": "18014730",
        "partName": "Nut M14 2mm Stl Hdg R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19003155.GAMBAR.061229.jpg&appVersion=1.000044&signature=7e7b661bb60d2904b60271aba67a590e8c9b2fa4fa7007291decd0009bd09634",
        "status": "AKTIF"
    },
    {
        "mid": "18014761",
        "partName": "Nut 5/16in 18tpiTpi Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19003184.GAMBAR.012911.jpg&appVersion=1.000044&signature=167ce2d4b7882227018f3093ad122e86853fe4cec02684a637100ca49a6a39ee",
        "status": "AKTIF"
    },
    {
        "mid": "18014733",
        "partName": "Nut M16 2mm Ss Pass R",
        "description": "Untuk mur pompa apl4s 20mm",
        "machine": "APL-4S",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19003180.GAMBAR.012931.jpg&appVersion=1.000044&signature=a0fc82a35f8d4b4983958abebc028456683f573384ffc94766ffb8a924f8e871",
        "status": "AKTIF"
    },
    {
        "mid": "18014764",
        "partName": "Nut 5/8in 11tpiTpi Ss Pass R",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19014852.GAMBAR.145147.jpg&appVersion=1.000044&signature=b9eb2bac0d7834d86069d07cc18384e11f8e9e22d1f034ed4792dbe9406d2d9e",
        "status": "AKTIF"
    },
    {
        "mid": "18014746",
        "partName": "Nut M24 3mm Ss R",
        "description": "Untuk mesin apls",
        "machine": "APL-4S",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19019858.GAMBAR.021627.jpg&appVersion=1.000044&signature=b92bdf085a12352a6db4866858c40a14f49c2d3b14ecd575cb4a284d0aa4d1f0",
        "status": "AKTIF"
    },
    {
        "mid": "18013259",
        "partName": "Lock Nut 5mm",
        "description": "untuk penjepit apk",
        "machine": "APK; AR60PM2 18; AR60P 23",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19015018.GAMBAR.021643.jpg&appVersion=1.000044&signature=59263c2263141d09df444795a74e05909a0542a151566dddc7365d4ae3adbbe3",
        "status": "AKTIF"
    },
    {
        "mid": "18014772",
        "partName": "Lock Nut Ss M6 1mm",
        "description": "untuk penjepit apk",
        "machine": "APK; AR60PM2 18; AR60P 23",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19015056.GAMBAR.021701.jpg&appVersion=1.000044&signature=d57c4c2d1983b84a05a94331b9edb8cb5c03874d3c6c2b807f093a597171eab3",
        "status": "AKTIF"
    },
    {
        "mid": "18013258",
        "partName": "Lock Nut 8mm",
        "description": "untuk penjepit apk",
        "machine": "APK; AR60PM2 18; AR60P 23",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19007651.GAMBAR.021723.jpg&appVersion=1.000044&signature=6af1619965d1877f1d8f17f78d08eaed6dbe86992acf4471fade4ee1e2a2971f",
        "status": "AKTIF"
    },
    {
        "mid": "18014788",
        "partName": "Nut Acorn M8 1.25mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19007652.GAMBAR.211635.jpg&appVersion=1.000044&signature=046494e23bda78f44f2714a2117db3c48ebec3a65202bed783ff1649ddc980dc",
        "status": "AKTIF"
    },
    {
        "mid": "18003717",
        "partName": "Flat Bolt M3 0.5mm 8mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000441.GAMBAR.211726.jpg&appVersion=1.000044&signature=d3e9bd884c2c865c7f7d3a39012e0c3650fb8e3901227d77a770c5887f64def1",
        "status": "AKTIF"
    },
    {
        "mid": "18002735",
        "partName": "Pan Bolt M3 0.5mm 15mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000438.GAMBAR.211832.jpg&appVersion=1.000044&signature=fe983f5245cb9dcb2eccced1712f999efdf0a05c1c698393afa3aab7ba32110f",
        "status": "AKTIF"
    },
    {
        "mid": "18002738",
        "partName": "Pan Bolt M3 0.5mm 20mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000439.GAMBAR.211925.jpg&appVersion=1.000044&signature=97a1af8d4064b46759ac0d42ff1f39ff15e119eba2699c699086164c96e922dd",
        "status": "AKTIF"
    },
    {
        "mid": "18056684",
        "partName": "Bolt Jf M4 8mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000444.GAMBAR.212014.jpg&appVersion=1.000044&signature=2dbe0e0d9c8fa46bde900842248efa1779830f00d8e1c5941f02ddbfc0cabb34",
        "status": "AKTIF"
    },
    {
        "mid": "18002741",
        "partName": "Pan Bolt M4 0.7mm 10mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000442.GAMBAR.212056.jpg&appVersion=1.000044&signature=2ecc290298245bd450b33a012dfebf2c6b2e10d26356930f696bc404e8440f6b",
        "status": "AKTIF"
    },
    {
        "mid": "18002744",
        "partName": "Pan Bolt M4 0.7mm 20mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000443.GAMBAR.212129.jpg&appVersion=1.000044&signature=9372d10a9a7e3eeb79f253a87639114cca0ef2097bd9875928b94e9ae560f151",
        "status": "AKTIF"
    },
    {
        "mid": "18003458",
        "partName": "Pan Bolt M5 0.8mm 10mm Ss304 Cr Ftr",
        "description": "Baut Carton Sealer",
        "machine": "3M; CARTON SEALER",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19007064.GAMBAR.212444.jpg&appVersion=1.000044&signature=01adbbdacff614b7b324d07f8cf1abf10f87a4f78124db3b008065e1306a89d5",
        "status": "AKTIF"
    },
    {
        "mid": "18002747",
        "partName": "Pan Bolt M5 0.8mm 15mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000445.GAMBAR.212527.jpg&appVersion=1.000044&signature=ac2e3037b02e554a4f42fd7bc9a39b43996f7057934b9de6fc23563299edf843",
        "status": "AKTIF"
    },
    {
        "mid": "18002750",
        "partName": "Bolt JF M5 0.8mm 20mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000446.GAMBAR.212610.jpg&appVersion=1.000044&signature=c21b00a0714c6d5e14370e33c46b39cdc453ecf00b1f487f92945597edad3bb8",
        "status": "AKTIF"
    },
    {
        "mid": "18002753",
        "partName": "Bolt JF M6 1mm 10mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000447.GAMBAR.212644.jpg&appVersion=1.000044&signature=b8bad48a93b578641ac516b08cfdf9f8999c1be9b7067b59e8167b018ef61d54",
        "status": "AKTIF"
    },
    {
        "mid": "18002756",
        "partName": "Pan Bolt M6 1mm 15mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000448.GAMBAR.212722.jpg&appVersion=1.000044&signature=93170a9a34651413a49bac4d5a39589a4087ab4edbd95292dc5b02a05e9217bc",
        "status": "AKTIF"
    },
    {
        "mid": "18003362",
        "partName": "Flat Bolt M6 1mm 20mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000449.GAMBAR.213407.jpg&appVersion=1.000044&signature=eab305ae3f1bb601b7eccd6c248cdc26e13ae1db4fbc6e684b31e32281988d25",
        "status": "AKTIF"
    },
    {
        "mid": "18003455",
        "partName": "Pan Bolt M8 1.25mm 20mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19006838.GAMBAR.213525.jpg&appVersion=1.000044&signature=7bbfc04d1809c8ff04b7df6697acc9e22133e277081b9de31d948c7edc45df08",
        "status": "AKTIF"
    },
    {
        "mid": "18003822",
        "partName": "Soc Bolt M3 0.5mm 10mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000599.GAMBAR.213638.jpg&appVersion=1.000044&signature=f306b2749fdd26727276f23959d34e9cf0fdd16a50d97c03c1124edabe76fcc2",
        "status": "AKTIF"
    },
    {
        "mid": "18003824",
        "partName": "Soc Bolt M4 0.7mm 12mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000600.GAMBAR.214108.jpg&appVersion=1.000044&signature=449489439c6612ca79109f7c9af14e041ac1f75b51c2f40c059a171a78a450ab",
        "status": "AKTIF"
    },
    {
        "mid": "18003826",
        "partName": "Soc Bolt M5 0.8mm 10mm Ss304 Cr Ftr",
        "description": "Baut Carton Sealer, Baut Tape Head",
        "machine": "3M; CARTON SEALER",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000601.GAMBAR.214138.jpg&appVersion=1.000044&signature=78046f0daaa6fb22bda9d401c59db951dcd20bfd02bbddf777b3ee07d77fc099",
        "status": "AKTIF"
    },
    {
        "mid": "18003827",
        "partName": "Cts Bolt Ss304 M6 1x10mm Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000602.GAMBAR.214216.jpg&appVersion=1.000044&signature=38dea583316f69464465bafd6edc37d6e08372a36ca39d0eab0e4fb7534ed1c3",
        "status": "AKTIF"
    },
    {
        "mid": "18056671",
        "partName": "Soc Bolt Jf M6 25mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000603.GAMBAR.214504.jpg&appVersion=1.000044&signature=4ca05d9b61d815074a6338cf02ac0326e26f4bf55adba53e24fd7b009c95995a",
        "status": "AKTIF"
    },
    {
        "mid": "18003829",
        "partName": "Soc Bolt M8 1.25mm 15mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000604.GAMBAR.214537.jpg&appVersion=1.000044&signature=7ec85815c9c148af98f6ca17713f0d29fef8e1eff92db51bce67037e2dbec271",
        "status": "AKTIF"
    },
    {
        "mid": "18006459",
        "partName": "Belt Lacing (Kuku Mcn) Glv No.15",
        "description": "Part Conveyor Belt, Conveyor Belt APK",
        "machine": "APK; AR60PM2 18; AR60P 23",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002726.GAMBAR.032733.jpg&appVersion=1.000044&signature=6bf0812f375750953bf82d37ee75f835f1fe2aa5f84ab35e47b687ff9c72786b",
        "status": "AKTIF"
    },
    {
        "mid": "18006453",
        "partName": "Belt Lacing (Kuku Mcn) Ss x300mm Tiger",
        "description": "Part Conveyor Belt, Conveyor Belt APK",
        "machine": "APK; AR60PM2 18; AR60P 23",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002727.GAMBAR.032750.jpg&appVersion=1.000044&signature=58633f263a6da63b57fd547162ed8ab2f93d53181c11de354423c7437ede5ea9",
        "status": "AKTIF"
    },
    {
        "mid": "18000208",
        "partName": "Amplas Gerinda A80 4in",
        "description": "Mata gerinda amplas",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F18000208.GAMBAR.172412.jpg&appVersion=1.000044&signature=188b8176808eba1fd12eb3a5ba367e89b2cb5fe0fe2bf2282c677cd52d1a9893",
        "status": "AKTIF"
    },
    {
        "mid": "18011222",
        "partName": "Grind Whl Rnd 4In 6Mm",
        "description": "Mata Gerinda batu",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F18011222.GAMBAR.172346.jpg&appVersion=1.000044&signature=30ae3660af577d1349a49c464ea620acec70c33265f00e4e85dd720bf5f7a1ad",
        "status": "AKTIF"
    },
    {
        "mid": "18011226",
        "partName": "Grind Whl Btl Cyl 1In 6Mm",
        "description": "Mata Gerinda Botol",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19000403.GAMBAR.032840.jpg&appVersion=1.000044&signature=9e3cfa8567cadfeb92345cd685e4767194dcb4f7cb00a17355ea42114ff21317",
        "status": "AKTIF"
    },
    {
        "mid": "18011244",
        "partName": "Grind Whl Strght 4In 3/16In Wa60sbf",
        "description": "Mata Gerinda cutting",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19016610.GAMBAR.032911.jpg&appVersion=1.000044&signature=48f25f32c5b99be3086e57200d3ae8a088dd375ba650f745f76abac21b9f89a8",
        "status": "AKTIF"
    },
    {
        "mid": "18009570",
        "partName": "Wire Cup Brush 4in",
        "description": "Mata Gerinda Brush",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F15000530.GAMBAR.032934.jpg&appVersion=1.000044&signature=457abce898dda5f52553b63da2d719f2ca95dd4d41c928b4a8d31c7c84bd0eb6",
        "status": "AKTIF"
    },
    {
        "mid": "18030215",
        "partName": "Air Gun Dg-10 Stedic",
        "description": "untuk air gun apls",
        "machine": "APL-4S",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F864.Gambar.214701.jpg&appVersion=1.000044&signature=5cea7eceff6ad1f8e4ee2171ca25374779cff6876c7c2fc7ed18024fa058b2a0",
        "status": "AKTIF"
    },
    {
        "mid": "18000080",
        "partName": "Lem Pvc Astm D2564 Isarplas 45G",
        "description": "Lem PVC",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F865.Gambar.214715.jpg&appVersion=1.000044&signature=172ef788c0405a797e913ee8b42609ed812f7d77203bb2b81705aed86b8928c1",
        "status": "AKTIF"
    },
    {
        "mid": "18011756",
        "partName": "Scrapper 2in",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002581.GAMBAR.033017.jpg&appVersion=1.000044&signature=0f022c9934e1849b5a6875587e6df1926297833b0ea9729b784d236ea8a1af77",
        "status": "AKTIF"
    },
    {
        "mid": "18027116",
        "partName": "Kuas 2In",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002719.GAMBAR.033037.jpg&appVersion=1.000044&signature=0a1094e0e7df079ddc69a052883a9e56a686c727a50239c98394a013025d0315",
        "status": "AKTIF"
    },
    {
        "mid": "18000029",
        "partName": "Lem Pvc Isarplas 400G",
        "description": "Lem PVC",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19023604.GAMBAR.033056.jpg&appVersion=1.000044&signature=0521bf745db41730b88aa07bb90d7bc0f5e1bf444a226c442d30eb266fc58fde",
        "status": "AKTIF"
    },
    {
        "mid": "18000025",
        "partName": "Lem Besi Dextone 24G",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002897.GAMBAR.033115.jpg&appVersion=1.000044&signature=18dae89bbc722685355d8a6fa7bb4357e10b409a9538506183348478f005ad92",
        "status": "AKTIF"
    },
    {
        "mid": "18000079",
        "partName": "Lem Power Glue 5Ml",
        "description": "pelabelan label identitas ember mixing",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002903.GAMBAR.033144.jpg&appVersion=1.000044&signature=6f79e7c840eacdc57c5158bf0d9198cebf65e09f41c91e7202bc80b855a23b02",
        "status": "AKTIF"
    },
    {
        "mid": "18000157",
        "partName": "Seal Tape Ptfe Super Fuji",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19004418.GAMBAR.033207.jpg&appVersion=1.000044&signature=a006a75d057e7f98700330f411efefa609fd8a4cb4a701adf43e9705b19daae8",
        "status": "AKTIF"
    },
    {
        "mid": "18000043",
        "partName": "Lem Silicone T650 Dextone 70G Red",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19020182.GAMBAR.033230.jpg&appVersion=1.000044&signature=41a593724381705f37f1df4513f99f1b69dca90b2ccf604efcd22b09d2899d1f",
        "status": "AKTIF"
    },
    {
        "mid": "18000037",
        "partName": "Lem 271 Loctite 50Ml",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19012239.GAMBAR.033249.jpg&appVersion=1.000044&signature=9678aeb75e5d5a51e95ebd39a8fe47df4a52335c6c8f9222fa0e52fc4b919a77",
        "status": "AKTIF"
    },
    {
        "mid": "18000152",
        "partName": "Tape 973ul-S 1In Nitto",
        "description": "untuk heater",
        "machine": "SEALING / HEATER",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19002552.GAMBAR.033340.jpg&appVersion=1.000044&signature=eedaec04299b7b2119ec7730cd983ff2f932e415d059695721370f961e37616e",
        "status": "AKTIF"
    },
    {
        "mid": "18000153",
        "partName": "Tape Listrik Pvc 3/4In Nitto",
        "description": "Solasi, Isolasi",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F18002355.GAMBAR.033421.jpg&appVersion=1.000044&signature=948bb869a582557a56acd36acb8ed4d644300252450c07de403e7c7b6807d3b1",
        "status": "AKTIF"
    },
    {
        "mid": "18000148",
        "partName": "Tape Listrik Pvc Kecil Unibel",
        "description": "Solasi, Isolasi",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F18000466.GAMBAR.033504.jpg&appVersion=1.000044&signature=18c3268e3a330e8993ab7d8d79048c4d5ba3b2bdee3d9417cc378b216df21bd4",
        "status": "AKTIF"
    },
    {
        "mid": "18000166",
        "partName": "Double Tape Foam Green 1In Nippon",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19012145.GAMBAR.033525.jpg&appVersion=1.000044&signature=8f34338ef4de87f1dc93528c8da8689487e1aa273a2f5cc774aa44c4468b57cf",
        "status": "AKTIF"
    },
    {
        "mid": "18000090",
        "partName": "Lem 243 Loctite 50Ml",
        "description": "untuk wet wipes",
        "machine": "WET WIPES",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19019250.GAMBAR.215057.jpg&appVersion=1.000044&signature=c1910bfa27ba2817aa3df6ace33f8d87c0febae95416f56c6d17d46c30c59b18",
        "status": "AKTIF"
    },
    {
        "mid": "18000223",
        "partName": "Amplas 1000 Nikken",
        "description": "Untuk pemakaian umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19024832.GAMBAR.033551.jpg&appVersion=1.000044&signature=5f93f76818188dcc852a3626713c4a3ee050ed68547a53ff8a30eed7c1f49050",
        "status": "AKTIF"
    },
    {
        "mid": "18000209",
        "partName": "Amplas 2",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F18000209.GAMBAR.174705.jpg&appVersion=1.000044&signature=b5a096d9702744fe4a4ed8ed2f1e9c9c6d9525969d03efedf8cf6373b2ec516b",
        "status": "AKTIF"
    },
    {
        "mid": "18000069",
        "partName": "Lem Aibon 300G",
        "description": "untuk mesin apls dan apk",
        "machine": "APL-4S; APK",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19002894.GAMBAR.072858.jpg&appVersion=1.000044&signature=ab65d7ca576cd1bbd16af7fde22f3bb6344013612dba3adbc4774637e6353f2b",
        "status": "AKTIF"
    },
    {
        "mid": "18000204",
        "partName": "Amplas 220 Nikken",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F18000204.GAMBAR.174826.jpg&appVersion=1.000044&signature=0edfdbaa5213705f811d62ce47393cb784e80ca960da62c483041543b071de08",
        "status": "AKTIF"
    },
    {
        "mid": "18000087",
        "partName": "Lem 201 Aron 2G",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19012745.GAMBAR.034204.jpg&appVersion=1.000044&signature=71510aeec539cb290857827491acab806831f480266c587518e00d2bab5b2ff3",
        "status": "AKTIF"
    },
    {
        "mid": "18042809",
        "partName": "Kain 400 Mess Lbr 156cm Nylon",
        "description": "export",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F907.Gambar.115518.jpg&appVersion=1.000044&signature=08ed5f19c452cf18ec9910789479c414a92f9fb22a1c384a1758a533aec06187",
        "status": "AKTIF"
    },
    {
        "mid": "18042810",
        "partName": "Kain 60 Mess Lbr 156cm Nylon",
        "description": "untuk mixing cpkb",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F908.Gambar.115532.jpg&appVersion=1.000044&signature=4bd9bb3c5fdaa41a539dafdf5054c81b216f697e608bc82821bc6985e640fcf6",
        "status": "AKTIF"
    },
    {
        "mid": "18051159",
        "partName": "Filter Cartridge 20in 5 Micron",
        "description": "Filter mixing pemutih",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F909.Gambar.115607.jpg&appVersion=1.000044&signature=212a9823e5ba6fceb41137b96b7a42f0c2f4de8170d9db3a3864760639f8b16a",
        "status": "AKTIF"
    },
    {
        "mid": "18051355",
        "partName": "Filter Bag 33x28x15 Mesh 60",
        "description": "Filter Topi Mixing Mesh 60",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F910.Gambar.115650.jpg&appVersion=1.000044&signature=6f9dbb26362c43211a7f271b0b82c8ed23459ffdf3071034599b7c90d327c49e",
        "status": "AKTIF"
    },
    {
        "mid": "18051145",
        "partName": "Filter Bag 33x28x15 Mesh 40",
        "description": "Filter Topi Mixing",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F911.Gambar.115705.jpg&appVersion=1.000044&signature=1b713405605a4a120f47e38c57912d0ed56e5272858ba124a20642d6de2b7e10",
        "status": "AKTIF"
    },
    {
        "mid": "18043759",
        "partName": "Filter Bag 33x28x15",
        "description": "Filter Topi Mixing",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F912.Gambar.115720.jpg&appVersion=1.000044&signature=f912f47f93f781fec91456e125b0d6d7a24d23d20727e00a311ad549b59d349f",
        "status": "AKTIF"
    },
    {
        "mid": "18050848",
        "partName": "Filter Bag 33x28x15 Mesh100",
        "description": "Filter Topi Mixing",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=MAPPING_Images%2F19034249.GAMBAR.013517.jpg&appVersion=1.000044&signature=6ece5f14b60b3f63680c776dffa639d6f7effe54ec2425bec74a085f1bed1fad",
        "status": "AKTIF"
    },
    {
        "mid": "18051828",
        "partName": "Filter Bag 33x28x15 Mesh400",
        "description": "Untuk saring sfg luxury",
        "machine": "MIXING",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19037993.GAMBAR.134643.jpg&appVersion=1.000044&signature=9cb3d3925f61450d15b6e5e5993ddcd69dceb65ff07a0f4b2b1ad91696843ca2",
        "status": "AKTIF"
    },
    {
        "mid": "18041129",
        "partName": "19034503 Mim Part As Rotary Valve Apl4s",
        "description": "Rotari mesin APL4S 8L",
        "machine": "APL-4S 8L; APL4S 21 8L; APL4S 22 8L; APL4S 23 8L; APL4S 25 8L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19034503.GAMBAR.055013.jpg&appVersion=1.000044&signature=e03f12866200a12ad3db673458572170b04557491b0e8688f5adcf3ee42b95ca",
        "status": "AKTIF"
    },
    {
        "mid": "18041157",
        "partName": "19035159 Mim Part As Rotary Valve Ast-4s",
        "description": "Rotari mesin 16L",
        "machine": "APL-4S 6L; APL4S 31 6L",
        "photoUrl": "",
        "status": "AKTIF"
    },
    {
        "mid": "18041265",
        "partName": "19039046 Mim Part As Rotary Apl4s 6l Car",
        "description": "Rotary mesin APL4S 6L JUMBO",
        "machine": "APL-4S 6L; APL4S 31 6L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19039046.GAMBAR.060105.jpg&appVersion=1.000044&signature=eb74b9baedf2f3f948630f5b3d07993ebfeb557ac1c777e79835fb54cb2905ed",
        "status": "AKTIF"
    },
    {
        "mid": "18041267",
        "partName": "19039044 Mim Part As Rotary Apl4s 8l Car",
        "description": "Rotary mesin APL4S 8L carbon",
        "machine": "APL-4S 8L; APL4S 21 8L; APL4S 22 8L; APL4S 23 8L; APL4S 25 8L",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F18041267.GAMBAR.165111.jpg&appVersion=1.000044&signature=68496c32fc6db449d79d822262bdedc02eef6003cd56773b1d6176c1f11b512a",
        "status": "AKTIF"
    },
    {
        "mid": "18003556",
        "partName": "Pan Bolt M3 0.5mm 15mm Alloy Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000452.GAMBAR.214640.jpg&appVersion=1.000044&signature=29cbdfa95372a3e6489a331a8b568b0784aa9b4116a1ff97e22420a8517c575e",
        "status": "AKTIF"
    },
    {
        "mid": "18003562",
        "partName": "Pan Bolt M3 0.5mm 40mm Alloy Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000456.GAMBAR.214713.jpg&appVersion=1.000044&signature=c73d396a5df36171e21a8327e77fbc5e4b51df7f2c3e396f16d994bdadd6a808",
        "status": "AKTIF"
    },
    {
        "mid": "18003719",
        "partName": "Pan Bolt M4 0.7mm 8mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19008105.GAMBAR.214813.jpg&appVersion=1.000044&signature=ff779650aef8f2a1b205e38b9a73c5043b3faccc405784b0b244aa68c4be84f9",
        "status": "AKTIF"
    },
    {
        "mid": "18002765",
        "partName": "Pan Bolt M4 0.7mm 15mm Ni Ftr",
        "description": "Untuk adjuster lakban carton sealer",
        "machine": "3M; CARTON SEALER",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000458.GAMBAR.215244.jpg&appVersion=1.000044&signature=1f5ba13adfc6dadbc02c06dc5d5cb9f334223981ed5d43b583c48816c856e959",
        "status": "AKTIF"
    },
    {
        "mid": "18002786",
        "partName": "Pan Bolt M5 0.8mm 10mm Cr Ftr",
        "description": "untuk act valve huituo liq 2",
        "machine": "HUITUO 01",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000475.GAMBAR.215311.jpg&appVersion=1.000044&signature=e3b867ebc80c931a7dd7786782e1dc28dfcd1fb963074af75b69f28ea8eab67f",
        "status": "AKTIF"
    },
    {
        "mid": "18056657",
        "partName": "Bolt Jp M5 20mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000476.GAMBAR.215340.jpg&appVersion=1.000044&signature=9b6d71e0241f9c8488d11ea6d55789e5aee4f8603725233bcfca886e79891960",
        "status": "AKTIF"
    },
    {
        "mid": "18056658",
        "partName": "Bolt Jp M6 10mm Ss",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000477.GAMBAR.215406.jpg&appVersion=1.000044&signature=546b735107d786e7677c159f205c75ff4b2d330a5460098241eebe38037d3405",
        "status": "AKTIF"
    },
    {
        "mid": "18003851",
        "partName": "Soc Bolt M3 0.5mm 8mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19006839.GAMBAR.215501.jpg&appVersion=1.000044&signature=cd7806ee4139d1015828bd808f2d6e43ac4f4f22fd770105847311a616e3e81c",
        "status": "AKTIF"
    },
    {
        "mid": "18003503",
        "partName": "Soc Bolt M3 0.5mm 20mm Ss304 Cr Ftr",
        "description": "untuk embos tanggalan",
        "machine": "CODING / EMBOSS",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19015800.GAMBAR.215533.jpg&appVersion=1.000044&signature=d98be70b5532ae79edf81c972df18c134279fb5590ab6c5f9606e7e7c89b1621",
        "status": "AKTIF"
    },
    {
        "mid": "18002950",
        "partName": "Soc Bolt M4 0.7mm 10mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000617.GAMBAR.215607.jpg&appVersion=1.000044&signature=59d67910a4f944bdcd94dc210d5f57176f027a16290d04d6a783df443bf5419e",
        "status": "AKTIF"
    },
    {
        "mid": "18002953",
        "partName": "Soc Bolt M4 0.7mm 15mm Ss304 Cr Ftr",
        "description": "umum",
        "machine": "UMUM",
        "photoUrl": "https://www.appsheet.com/image/getimageurl?appName=DAILYREPORTADMING003S4HANA-172148482&tableName=E-CATALOG&fileName=SO%20INTERNAL_Images%2F19000618.GAMBAR.215625.jpg&appVersion=1.000044&signature=6a0494e088a1b432e3f1622260e776cb19e09d3d0badcfb84ac4ac31104fd481",
        "status": "AKTIF"
    }
];

  const DEFAULT_SP_CONFIG = {
    masterCsvUrl: 'https://docs.google.com/spreadsheets/d/13FA33x3ZTSSX9TifwakloaKgks4LXOlUVZywsarKm6o/edit?usp=drive_web',
    supervisorCsvUrl: '',
    gasBackendUrl: '',
    lastMasterSync: '',
    duplicateMids: [],
    machineAliases: {
      'IN LIST': ['INLIST', 'IN-LIST', 'LINE INLIST'],
      '3M': ['CARTON SEALER', '3M SEALER', 'MESIN 3M'],
      'PACKING': ['SUNPACK', 'CARTON SEALER', '3M', 'POUCH'],
      'APK': ['AR60PM2 18', 'AR60P 23', 'APK 18', 'APK 23', 'ARP60'],
      'APL4S': ['APLS', 'APL-4S', 'APL4S 21 8L', 'APL4S 22 8L', 'APL4S 23 8L', 'APL4S 24 8L', 'APL4S 25 8L', 'APL4S 27 8L', 'APL4S 29 8L', 'APL4S 02 8L', 'APL4S 31 6L']
    }
  };

  function buildDefaultSupervisorMap() {
    const map = {};
    const users = state.users || [];
    const staffsByGrup = {};
    const adminUser = users.find(u => isAdminNS(u)) || { idUser: 'Marhendra cahyo utomo', phone: '6282123260115' };
    users.forEach(u => {
      if ((u.role || '').toUpperCase() === 'STAFF') {
        staffsByGrup[(u.grup || '').toUpperCase()] = u;
      }
    });
    users.forEach(u => {
      const g = (u.grup || '').toUpperCase();
      const role = getNormalizedRole(u);
      if (role === 'ADMIN' || role === 'STAFF' || role === 'PLANNER') {
        map[u.idUser] = { supervisorId: adminUser.idUser, supervisorName: adminUser.idUser, supervisorWa: adminUser.phone || '' };
      } else {
        const stf = staffsByGrup[g] || adminUser;
        map[u.idUser] = { supervisorId: stf.idUser, supervisorName: stf.idUser, supervisorWa: stf.phone || adminUser.phone || '' };
      }
    });
    return map;
  }

  function extractMachineHintFromText(txt) {
    const up = String(txt || '').toUpperCase();
    if (/APL-?4S\s*6L|6\s*LINE/i.test(up)) return 'APL-4S 6L';
    if (/APL-?4S\s*8L|8\s*LINE/i.test(up)) return 'APL-4S 8L';
    if (/APL-?4S\s*12L|APLS\s*12/i.test(up)) return 'APL-4S 12L';
    if (/APL-?4S|APLS/i.test(up)) return 'APL-4S';
    if (/\bAPK\b|AR60/i.test(up)) return 'APK';
    if (/CARTON\s*SEALER|\b3M\b/i.test(up)) return '3M / CARTON SEALER';
    if (/IN\s*LIST|INLIST/i.test(up)) return 'IN LIST';
    if (/SUNPACK/i.test(up)) return 'SUNPACK';
    if (/XIANFEI/i.test(up)) return 'XIANFEI';
    if (/HUITUO/i.test(up)) return 'HUITUO';
    if (/MIXER/i.test(up)) return 'MIXER';
    return 'UMUM';
  }

  function normalizePartRow(raw) {
    const mid = String(raw.mid ?? raw.MID ?? '').trim();
    const partName = String(raw.partName ?? raw.PART_NAME ?? raw.DESCRIPTION ?? '').trim();
    const desc = String(raw.description ?? raw.DESCRIPTION_DETAIL ?? raw.KEGUNAAN ?? raw.DESCRIPTION ?? '').trim();
    const machine = String(raw.machine ?? raw.MACHINE ?? '').trim() || (desc ? extractMachineHintFromText(partName + ' ' + desc) : 'UMUM');
    const photoUrl = String(raw.photoUrl ?? raw.PHOTO_URL ?? raw.IMAGE ?? '').trim();
    const rawSt = String(raw.status ?? raw.STATUS ?? 'AKTIF').trim().toUpperCase();
    const isInactive = ['TIDAK AKTIF', 'NONAKTIF', 'INACTIVE', 'FALSE', '0', 'NO', 'OFF'].includes(rawSt);
    return {
      mid,
      partName: partName || mid,
      description: desc || '-',
      machine: machine || 'UMUM',
      photoUrl,
      status: isInactive ? 'TIDAK AKTIF' : 'AKTIF'
    };
  }

  function detectDuplicateMids(partsList) {
    const seen = new Map();
    const dups = new Set();
    (partsList || []).forEach(p => {
      const k = String(p.mid || '').toUpperCase().trim();
      if (!k) return;
      if (seen.has(k)) dups.add(p.mid);
      else seen.set(k, true);
    });
    return [...dups];
  }

    // === FLEXIBLE ADMIN COPY / GREETING CONFIG (SP_COPY) ===
  const SP_COPY_KEY = 'lumaint_sp_copy_v1';
  const DEFAULT_SP_COPY = {
    brandTitle: 'Sparepart STD PT Jepang',
    brandSubtitle: 'AI Sparepart, Katalog Standar MID & Permintaan Part',
    menuSpAi: 'AI Sparepart',
    menuSpCatalog: 'Pencarian & Permintaan',
    menuSpHistory: 'History Permintaan',
    menuSpAdmin: 'Master & Konfigurasi',
    descSpAi: 'Asisten pencarian MID & sparepart standar perusahaan',
    descSpCatalog: 'Cari MID, pilih part & ajukan Permintaan Sparepart',
    descSpHistory: 'Riwayat permintaan & status notifikasi WA Atasan',
    descSpAdmin: 'GSheet, Master MID, Mapping Atasan & Webhook WA',
    adminTabGsheet: '1. GSheet & WA',
    adminTabMaster: '2. Master ({masterCount})',
    adminTabSupervisors: '3. Mapping Atasan',
    adminTabCopy: '4. Display & Teks',
    aiHeaderTitle: 'AI Sparepart STD PT Jepang',
    aiHeaderSubtitle: 'Database resmi ({count} MID) • ID / EN',
    aiGreeting: 'Halo! Saya AI Sparepart STD PT Jepang. Tanyakan kode MID, nama sparepart, atau daftar sparepart standar mesin (dalam Bahasa Indonesia atau Inggris).',
    aiNotFoundText: 'Sparepart tidak ditemukan dalam database Sparepart STD PT Jepang.',
    catalogTitle: 'Pencarian & Permintaan Sparepart',
    catalogSubtitle: 'Sparepart STD PT Jepang',
    historyTitle: 'History Permintaan Sparepart',
    historySubtitle: 'Riwayat & Status Notifikasi WhatsApp',
    adminTitle: 'Master & Konfigurasi Sparepart',
    adminSubtitle: 'Admin Sparepart STD PT Jepang'
  };
  const INITIAL_SP_COPY = { ...DEFAULT_SP_COPY, ...(safeGet(SP_COPY_KEY, {}) || {}) };
  function spCopyText(key, vars = {}) {
    const copyObj = (window.SP && window.SP.copy) || INITIAL_SP_COPY;
    let tpl = (copyObj && copyObj[key]) || DEFAULT_SP_COPY[key] || '';
    Object.keys(vars).forEach(k => {
      tpl = tpl.split('{' + k + '}').join(String(vars[k]));
    });
    return tpl;
  }

window.SP = {
    master: (() => {
      const saved = safeGet(SP_KEYS.MASTER, null);
      if (!Array.isArray(saved) || (saved.length <= 8 && !safeGet('lumaint_sp_master_v107_seeded', false))) {
        safeSet('lumaint_sp_master_v107_seeded', true);
        const full = DEFAULT_MASTER_PARTS.map(normalizePartRow);
        safeSet(SP_KEYS.MASTER, full);
        return full;
      }
      return saved.map(normalizePartRow);
    })(),
    history: safeGet(SP_KEYS.HISTORY, []),
    config: (() => {
      const saved = safeGet(SP_KEYS.CONFIG, {}) || {};
      return { ...DEFAULT_SP_CONFIG, ...saved, masterCsvUrl: saved.masterCsvUrl || DEFAULT_SP_CONFIG.masterCsvUrl };
    })(),
    supervisors: { ...buildDefaultSupervisorMap(), ...(safeGet(SP_KEYS.SUPERVISORS, {}) || {}) },
    cart: safeGet(SP_KEYS.CART, []),
    chat: safeGet(SP_KEYS.CHAT, [
      {
        role: 'ai',
        time: new Date().toISOString(),
        text: spCopyText('aiGreeting'),
        cards: []
      }
    ]),
    ui: {
      searchQuery: '',
      machineFilter: 'ALL',
      viewMode: 'CARD', // CARD | TABLE
      requestReason: '',
      submitting: false,
      retryingReqNo: '',
      historySearch: '',
      historyWaFilter: 'ALL',
      adminSubTab: 'gsheet', // gsheet | master | supervisors
      masterSearch: '',
      catalogLimit: 60,
      masterLimit: 80,
      lastContextMachine: '',
      selectedSupervisorName: ''
    }
  };
  SP.config.duplicateMids = detectDuplicateMids(SP.master);
  SP.copy = { ...INITIAL_SP_COPY };

  if (Array.isArray(SP.chat) && SP.chat.length === 1 && SP.chat[0].role === 'ai' && !safeGet('lumaint_sp_copy_seeded', false)) {
    SP.chat[0].text = spCopyText('aiGreeting');
  }

  window.spSaveCopyConfig = async function (e) {
    if (e) e.preventDefault();
    if (!isAdminNS()) return showToast('Khusus Admin.', 'error');
    const prevGreeting = SP.copy.aiGreeting;
    SP.copy = {
      brandTitle: (document.getElementById('spCopyBrandTitle')?.value || '').trim() || DEFAULT_SP_COPY.brandTitle,
      brandSubtitle: (document.getElementById('spCopyBrandSubtitle')?.value || '').trim() || DEFAULT_SP_COPY.brandSubtitle,
      menuSpAi: (document.getElementById('spCopyMenuAi')?.value || '').trim() || DEFAULT_SP_COPY.menuSpAi,
      menuSpCatalog: (document.getElementById('spCopyMenuCatalog')?.value || '').trim() || DEFAULT_SP_COPY.menuSpCatalog,
      menuSpHistory: (document.getElementById('spCopyMenuHistory')?.value || '').trim() || DEFAULT_SP_COPY.menuSpHistory,
      menuSpAdmin: (document.getElementById('spCopyMenuAdmin')?.value || '').trim() || DEFAULT_SP_COPY.menuSpAdmin,
      descSpAi: (document.getElementById('spCopyDescAi')?.value || '').trim() || DEFAULT_SP_COPY.descSpAi,
      descSpCatalog: (document.getElementById('spCopyDescCatalog')?.value || '').trim() || DEFAULT_SP_COPY.descSpCatalog,
      descSpHistory: (document.getElementById('spCopyDescHistory')?.value || '').trim() || DEFAULT_SP_COPY.descSpHistory,
      descSpAdmin: (document.getElementById('spCopyDescAdmin')?.value || '').trim() || DEFAULT_SP_COPY.descSpAdmin,
      adminTabGsheet: (document.getElementById('spCopyTabGsheet')?.value || '').trim() || DEFAULT_SP_COPY.adminTabGsheet,
      adminTabMaster: (document.getElementById('spCopyTabMaster')?.value || '').trim() || DEFAULT_SP_COPY.adminTabMaster,
      adminTabSupervisors: (document.getElementById('spCopyTabSupervisors')?.value || '').trim() || DEFAULT_SP_COPY.adminTabSupervisors,
      adminTabCopy: (document.getElementById('spCopyTabCopy')?.value || '').trim() || DEFAULT_SP_COPY.adminTabCopy,
      aiHeaderTitle: (document.getElementById('spCopyAiTitle')?.value || '').trim() || DEFAULT_SP_COPY.aiHeaderTitle,
      aiHeaderSubtitle: (document.getElementById('spCopyAiSub')?.value || '').trim() || DEFAULT_SP_COPY.aiHeaderSubtitle,
      aiGreeting: (document.getElementById('spCopyGreeting')?.value || '').trim() || DEFAULT_SP_COPY.aiGreeting,
      aiNotFoundText: (document.getElementById('spCopyNotFound')?.value || '').trim() || DEFAULT_SP_COPY.aiNotFoundText,
      catalogTitle: (document.getElementById('spCopyCatTitle')?.value || '').trim() || DEFAULT_SP_COPY.catalogTitle,
      catalogSubtitle: (document.getElementById('spCopyCatSub')?.value || '').trim() || DEFAULT_SP_COPY.catalogSubtitle,
      historyTitle: (document.getElementById('spCopyHistTitle')?.value || '').trim() || DEFAULT_SP_COPY.historyTitle,
      historySubtitle: (document.getElementById('spCopyHistSub')?.value || '').trim() || DEFAULT_SP_COPY.historySubtitle,
      adminTitle: (document.getElementById('spCopyAdminTitle')?.value || '').trim() || DEFAULT_SP_COPY.adminTitle,
      adminSubtitle: (document.getElementById('spCopyAdminSub')?.value || '').trim() || DEFAULT_SP_COPY.adminSubtitle
    };
    safeSet(SP_COPY_KEY, SP.copy);
    safeSet('lumaint_sp_copy_seeded', true);
    if (Array.isArray(SP.chat) && SP.chat.length > 0 && SP.chat[0].role === 'ai' && SP.chat[0].text === prevGreeting) {
      SP.chat[0].text = SP.copy.aiGreeting;
      spSaveLocal();
    }
    await spSyncToSupabase('sp_copy', SP.copy);
    renderChrome();
    renderCurrentView();
    showToast('Tulisan & kalimat sapaan Sparepart berhasil disimpan!');
  };

  window.spResetCopyConfig = async function () {
    if (!isAdminNS()) return showToast('Khusus Admin.', 'error');
    SP.copy = { ...DEFAULT_SP_COPY };
    safeSet(SP_COPY_KEY, SP.copy);
    await spSyncToSupabase('sp_copy', SP.copy);
    renderChrome();
    renderCurrentView();
    showToast('Tulisan & kalimat sapaan direset ke default.', 'info');
  };

    // =========================================================================
  // 1. INTEGRASI RBAC & SINKRONISASI SUPABASE (ANTI-OVERWRITE PERMS LAMA)
  // =========================================================================
  function ensureSpPerms() {
    if (!state.perms) return;
    let changed = false;
    SP_ROLES.forEach(r => {
      if (!state.perms[r]) state.perms[r] = { main: [], abn: [], ewoMenus: [], ewoActions: [] };
      const def = DEFAULT_SP_PERMS[r] || DEFAULT_SP_PERMS.OPERATOR;
      if (!Array.isArray(state.perms[r].spMenus)) {
        state.perms[r].spMenus = [...def.spMenus];
        changed = true;
      }
      if (!Array.isArray(state.perms[r].spActions)) {
        state.perms[r].spActions = [...def.spActions];
        changed = true;
      }
    });
    if (state.perms.OPERATOR && Array.isArray(state.perms.OPERATOR.main) && !state.perms.OPERATOR.main.includes('sparepart') && !safeGet('lumaint_sp_perm_migrated', false)) {
      state.perms.OPERATOR.main.push('sparepart');
      safeSet('lumaint_sp_perm_migrated', true);
      changed = true;
    }
    if (changed && typeof KEYS !== 'undefined') {
      safeSet(KEYS.PERMS, state.perms);
    }
  }
  ensureSpPerms();

  window.canSpMenu = function (id, u = state.currentUser) {
    ensureSpPerms();
    if (id === 'sp_admin') return isAdminNS(u);
    const r = getNormalizedRole(u);
    return (state.perms[r]?.spMenus || []).includes(id);
  };

  window.canSpAction = function (id, u = state.currentUser) {
    ensureSpPerms();
    if (id === 'sp_act_manage_master') return isAdminNS(u);
    const r = getNormalizedRole(u);
    return (state.perms[r]?.spActions || []).includes(id);
  };

  function spSaveLocal() {
    SP.config.duplicateMids = detectDuplicateMids(SP.master);
    safeSet(SP_KEYS.MASTER, SP.master);
    safeSet(SP_KEYS.HISTORY, SP.history);
    safeSet(SP_KEYS.CONFIG, SP.config);
    safeSet(SP_KEYS.SUPERVISORS, SP.supervisors);
    safeSet(SP_KEYS.CART, SP.cart);
    safeSet(SP_KEYS.CHAT, SP.chat.slice(-30));
  }

  async function spSyncToSupabase(keyName, dataVal) {
    spSaveLocal();
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: keyName, value: dataVal });
    } else if (typeof sbClient !== 'undefined' && sbClient) {
      try {
        await sbClient.from('app_config').upsert({ key: keyName, updated_at: new Date().toISOString(), data: dataVal });
      } catch (err) {
        console.warn('Supabase Sparepart sync warning:', err);
      }
    }
  }

  function isAnyInputFocused() {
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = (ae.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable;
  }

  async function spLoadFromSupabase(silent = true) {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const { data, error } = await sbClient
        .from('app_config')
        .select('key, data')
        .in('key', ['sp_master', 'sp_history', 'sp_config', 'sp_supervisors', 'sp_copy']);
      if (error || !data) return;
      data.forEach(row => {
        if (row.key === 'sp_master' && Array.isArray(row.data) && row.data.length) {
          SP.master = row.data.map(normalizePartRow);
        } else if (row.key === 'sp_history' && Array.isArray(row.data)) {
          const map = new Map();
          row.data.forEach(r => { if (r && r.reqNo) map.set(r.reqNo, r); });
          SP.history.forEach(loc => { if (loc && loc.reqNo && !map.has(loc.reqNo)) map.set(loc.reqNo, loc); });
          SP.history = [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        } else if (row.key === 'sp_config' && row.data && typeof row.data === 'object') {
          SP.config = { ...DEFAULT_SP_CONFIG, ...row.data };
        } else if (row.key === 'sp_supervisors' && row.data && typeof row.data === 'object') {
          SP.supervisors = { ...buildDefaultSupervisorMap(), ...row.data };
        } else if (row.key === 'sp_copy' && row.data && typeof row.data === 'object') {
          SP.copy = { ...DEFAULT_SP_COPY, ...row.data };
        }
      });
      spSaveLocal();
      if (!silent) showToast('Data Sparepart STD berhasil disinkronkan!');
      // JANGAN me-render ulang jika user sedang mengetik di kolom input mana pun!
      if (String(state.currentView || '').startsWith('sp_') && !isAnyInputFocused() && !isUserEditingForm()) {
        renderCurrentView();
      }
    } catch (err) {
      if (!silent) showToast('Gagal memuat data Sparepart dari server.', 'error');
    }
  }
  window.spLoadFromSupabase = spLoadFromSupabase;

  if (typeof applyConfigEntry === 'function') {
    const _origApplySp = applyConfigEntry;
    applyConfigEntry = function (key, val) {
      if (key === 'sp_master' && Array.isArray(val)) { SP.master = val.map(normalizePartRow); spSaveLocal(); return; }
      if (key === 'sp_history' && Array.isArray(val)) {
        const map = new Map();
        val.forEach(r => { if (r && r.reqNo) map.set(r.reqNo, r); });
        SP.history.forEach(loc => { if (loc && loc.reqNo && !map.has(loc.reqNo)) map.set(loc.reqNo, loc); });
        SP.history = [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        spSaveLocal();
        return;
      }
      if (key === 'sp_config' && val && typeof val === 'object') { SP.config = { ...DEFAULT_SP_CONFIG, ...val }; spSaveLocal(); return; }
      if (key === 'sp_supervisors' && val && typeof val === 'object') { SP.supervisors = { ...buildDefaultSupervisorMap(), ...val }; spSaveLocal(); return; }
      if (key === 'sp_copy' && val && typeof val === 'object') { SP.copy = { ...DEFAULT_SP_COPY, ...val }; safeSet(SP_COPY_KEY, SP.copy); return; }
      _origApplySp(key, val);
      // Pastikan jika 'perms' lama dari server masuk, spMenus & spActions tetap terjaga!
      if (key === 'perms') ensureSpPerms();
    };
  }

  // =========================================================================
  // 2. FILTER DATA AKTIF & MESIN AI SPAREPART (100% GROUNDED, ANTI-HALUSINASI)
  // =========================================================================
  function getActiveParts() {
    return (SP.master || []).filter(p => p.mid && p.status === 'AKTIF');
  }

  const STOPWORDS_ID_EN = new Set([
    'apa', 'saja', 'berapa', 'carikan', 'cari', 'tolong', 'tampilkan', 'lihat', 'daftar', 'list',
    'sparepart', 'spare', 'part', 'parts', 'standar', 'standard', 'std', 'pt', 'jepang',
    'untuk', 'pada', 'di', 'ke', 'dari', 'yang', 'ini', 'itu', 'tersebut', 'nya', 'ada',
    'kode', 'code', 'nomor', 'number', 'no', 'mid', 'mesin', 'machine', 'mc', 'line',
    'what', 'is', 'are', 'the', 'for', 'of', 'in', 'on', 'show', 'find', 'me', 'all', 'please', 'can', 'you'
  ]);

  const PART_SYNONYMS = {
    'baut': ['bolt', 'screw', 'pan bolt', 'soc bolt', 'flat bolt'],
    'bolt': ['baut', 'pan bolt', 'soc bolt', 'flat bolt'],
    'mur': ['nut', 'lock nut', 'acorn'],
    'nut': ['mur', 'lock nut'],
    'ring': ['washer', 'ring plat', 'ring per'],
    'laher': ['bearing', 'klaher'],
    'bearing': ['laher', 'ball bearing', 'pillow block'],
    'sil': ['seal', 'oring', 'o-ring', 'mechanical seal', 'gasket'],
    'seal': ['oring', 'o-ring', 'gasket', 'packing'],
    'oring': ['o-ring', 'seal'],
    'klep': ['valve', 'rotary valve'],
    'valve': ['klep', 'rotary'],
    'as': ['shaft', 'as rotary'],
    'shaft': ['as', 'rotary'],
    'sensor': ['photoelectric', 'proximity', 'fiber', 'sensor']
  };

  function normalizeToken(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9./-]+/g, ' ').trim();
  }

  function expandMachineHints(rawQuery) {
    const qUp = String(rawQuery || '').toUpperCase();
    const hints = [];

    if (/TERSEBUT|ITU|TADI|THAT\s+MACHINE|THIS\s+MACHINE/i.test(qUp) && SP.ui.lastContextMachine) {
      hints.push(SP.ui.lastContextMachine);
    }

    const numMatch = qUp.match(/\b(?:MESIN|MACHINE|MC)\s*#?\s*(\d{1,3})\b/);
    if (numMatch) hints.push(numMatch[1]);

    const aliasCfg = SP.config.machineAliases || {};
    Object.entries(aliasCfg).forEach(([canon, arr]) => {
      const allTerms = [canon, ...(arr || [])];
      if (allTerms.some(t => t && qUp.includes(t.toUpperCase()))) {
        hints.push(canon, ...(arr || []));
      }
    });

    const activeMachines = new Set();
    getActiveParts().forEach(p => {
      String(p.machine || '').split(/[;,/]+/).map(x => x.trim()).filter(Boolean).forEach(m => activeMachines.add(m));
    });
    activeMachines.forEach(m => {
      const mUp = m.toUpperCase();
      if (mUp !== 'UMUM' && mUp.length >= 2 && qUp.includes(mUp)) hints.push(m);
    });

    return [...new Set(hints.map(h => h.toUpperCase().trim()).filter(Boolean))];
  }

  function runGroundedAiSearch(question) {
    const active = getActiveParts();
    const raw = String(question || '').trim();
    if (!raw || !active.length) return { found: false, items: [], detectedMachine: '', summary: '' };

    const qNorm = normalizeToken(raw);
    const rawTokens = qNorm.split(/\s+/).filter(Boolean);

    const exactMidHit = active.filter(p => {
      const pMid = String(p.mid).toLowerCase();
      return rawTokens.includes(pMid) || qNorm === pMid;
    });
    if (exactMidHit.length > 0) {
      SP.ui.lastContextMachine = exactMidHit[0].machine || SP.ui.lastContextMachine;
      return {
        found: true,
        items: exactMidHit,
        detectedMachine: exactMidHit[0].machine,
        summary: `Ditemukan ${exactMidHit.length} sparepart standar untuk kode MID tersebut:`
      };
    }

    const machineHints = expandMachineHints(raw);
    const contentTokens = rawTokens.filter(t => !STOPWORDS_ID_EN.has(t));
    const machineTokenParts = new Set(machineHints.flatMap(h => normalizeToken(h).split(/\s+/)).filter(Boolean));
    const partSpecificTokens = contentTokens.filter(t => !machineTokenParts.has(t));

    const expandedPartGroups = partSpecificTokens.map(tok => {
      const syns = PART_SYNONYMS[tok] || [];
      return [tok, ...syns.map(s => s.toLowerCase())];
    });

    const scored = [];
    active.forEach(p => {
      const hayMachine = ` ${normalizeToken(p.machine)} `;
      const hayName = ` ${normalizeToken(p.partName)} `;
      const hayDesc = ` ${normalizeToken(p.description)} `;
      const hayMid = ` ${String(p.mid).toLowerCase()} `;
      const hayFull = `${hayMid} ${hayName} ${hayDesc} ${hayMachine}`;

      let score = 0;

      if (machineHints.length > 0) {
        const machMatched = machineHints.some(mh => {
          const mhNorm = normalizeToken(mh);
          if (!mhNorm) return false;
          if (/^\d+$/.test(mhNorm)) {
            const re = new RegExp(`\\b${mhNorm}\\b`);
            return re.test(hayMachine) || re.test(hayName) || re.test(hayDesc);
          }
          return hayMachine.includes(mhNorm) || hayName.includes(mhNorm) || hayDesc.includes(mhNorm);
        });
        if (!machMatched) return;
        score += 15;
      }

      if (expandedPartGroups.length > 0) {
        let matchedGroups = 0;
        expandedPartGroups.forEach(grp => {
          const hit = grp.some(term => hayFull.includes(term));
          if (hit) {
            matchedGroups++;
            if (grp.some(term => hayName.includes(term))) score += 10;
            else if (grp.some(term => hayMid.includes(term))) score += 12;
            else score += 5;
          }
        });
        if (matchedGroups === 0) return;
        if (expandedPartGroups.length >= 2 && matchedGroups < expandedPartGroups.length) {
          score -= 6;
          if (score <= 0) return;
        }
      }

      if (machineHints.length === 0 && expandedPartGroups.length === 0) {
        const fallbackHit = rawTokens.filter(t => t.length >= 2 && !STOPWORDS_ID_EN.has(t)).some(t => hayFull.includes(t));
        if (!fallbackHit) return;
        score += 3;
      }

      if (score > 0) scored.push({ part: p, score });
    });

    scored.sort((a, b) => b.score - a.score || a.part.partName.localeCompare(b.part.partName));
    const results = scored.slice(0, 24).map(s => s.part);

    if (!results.length) return { found: false, items: [], detectedMachine: '', summary: '' };

    if (machineHints.length > 0) {
      SP.ui.lastContextMachine = machineHints[0];
    } else if (results[0].machine && results[0].machine.toUpperCase() !== 'UMUM') {
      SP.ui.lastContextMachine = results[0].machine.split(/[;,]/)[0].trim();
    }

    const isEn = /\b(what|which|find|show|part|parts|machine|code|for)\b/i.test(raw) && !/\b(apa|berapa|carikan|mesin|untuk)\b/i.test(raw);
    const summary = isEn
      ? `Found ${scored.length} standardized sparepart(s) in the Sparepart STD PT Jepang database${scored.length > 24 ? ' (showing top 24)' : ''}:`
      : `Ditemukan ${scored.length} sparepart standar dalam database Sparepart STD PT Jepang${scored.length > 24 ? ' (menampilkan 24 teratas)' : ''}:`;

    return { found: true, items: results, detectedMachine: SP.ui.lastContextMachine, summary };
  }

  window.spAskAi = function (e, presetText = '') {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!canSpAction('sp_act_ai')) return showToast('Akses AI Sparepart dikunci untuk role Anda.', 'error');
    const inp = document.getElementById('spAiInput');
    const question = (presetText || inp?.value || '').trim();
    if (!question) return;
    if (inp && !presetText) inp.value = '';

    SP.chat.push({ role: 'user', time: new Date().toISOString(), text: question, cards: [] });

    const res = runGroundedAiSearch(question);
    if (!res.found) {
      SP.chat.push({
        role: 'ai',
        time: new Date().toISOString(),
        notFound: true,
        text: spCopyText('aiNotFoundText'),
        cards: []
      });
    } else {
      SP.chat.push({
        role: 'ai',
        time: new Date().toISOString(),
        text: res.summary,
        cards: res.items.map(it => it.mid)
      });
    }

    spSaveLocal();
    const box = document.getElementById('spChatScrollBox');
    if (box) {
      box.innerHTML = renderAiChatMessagesInnerHtml();
      box.scrollTop = box.scrollHeight;
    } else {
      renderCurrentView();
    }
  };

  window.spClearChat = function () {
    SP.chat = [{
      role: 'ai',
      time: new Date().toISOString(),
      text: 'Riwayat percakapan dibersihkan. Silakan tanyakan kode MID, nama sparepart, atau sparepart standar mesin.',
      cards: []
    }];
    SP.ui.lastContextMachine = '';
    spSaveLocal();
    const box = document.getElementById('spChatScrollBox');
    if (box) box.innerHTML = renderAiChatMessagesInnerHtml();
    else renderCurrentView();
  };

  window.spPickFromAiToRequest = function (mid) {
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci untuk role Anda.', 'error');
    spAddToCart(mid, true, false);
    navigateTo('sp_catalog');
    setTimeout(() => spOpenQuickFormModal(), 120);
  };

  // =========================================================================
  // 3. KERANJANG, LIVE SEARCH TANPA KEHILANGAN FOKUS, & WHATSAPP ATASAN
  // =========================================================================
  window.spScrollToForm = function () {
    const el = document.getElementById('spRequestFormSection');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Update sebagian DOM saja saat mengetik / tambah part agar input pencarian di HP TIDAK kehilangan fokus!
  function refreshCatalogPartialDom() {
    const listBox = document.getElementById('spCatalogListContainer');
    const countBox = document.getElementById('spCatalogCountInfo');
    const cartBox = document.getElementById('spCartPanelContainer');
    const floatBar = document.getElementById('spMobileCartFloatBar');
    const navBadge = document.getElementById('spNavCartBadge');

    if (listBox) {
      const { filtered, active } = getFilteredCatalogParts();
      listBox.innerHTML = renderCatalogResultsInnerHtml(filtered);
      if (countBox) countBox.innerHTML = `Menampilkan <strong>${filtered.length}</strong> dari ${active.length} sparepart aktif standar perusahaan.`;
    }
    if (cartBox) {
      cartBox.innerHTML = renderCartFormInnerHtml();
    }
    if (floatBar) {
      floatBar.innerHTML = renderMobileFloatingCartBarInnerHtml();
    }
    const cartCount = SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0);
    if (navBadge) {
      navBadge.textContent = String(cartCount);
      navBadge.classList.toggle('hidden', cartCount <= 0);
    }
  }

  window.spOnCatalogSearch = function (val) {
    SP.ui.searchQuery = val;
    SP.ui.catalogLimit = 60;
    const clearBtn = document.getElementById('spCatalogClearBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !val);
    refreshCatalogPartialDom();
  };

  window.spClearCatalogSearch = function () {
    SP.ui.searchQuery = '';
    const inp = document.getElementById('spCatalogSearchInput');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    const clearBtn = document.getElementById('spCatalogClearBtn');
    if (clearBtn) clearBtn.classList.add('hidden');
    refreshCatalogPartialDom();
  };

  window.spOnMachineFilter = function (val) {
    SP.ui.machineFilter = val;
    SP.ui.catalogLimit = 60;
    refreshCatalogPartialDom();
  };

  window.spSetCatalogViewMode = function (mode) {
    SP.ui.viewMode = mode;
    const btnCard = document.getElementById('spBtnModeCard');
    const btnTbl = document.getElementById('spBtnModeTable');
    if (btnCard && btnTbl) {
      btnCard.className = `flex-1 sm:flex-none px-3 py-2 text-[11px] font-bold ${mode === 'CARD' ? 'bg-[#354A5F] text-white' : 'bg-white text-[#6A6D70]'}`;
      btnTbl.className = `flex-1 sm:flex-none px-3 py-2 text-[11px] font-bold ${mode === 'TABLE' ? 'bg-[#354A5F] text-white' : 'bg-white text-[#6A6D70]'}`;
    }
    refreshCatalogPartialDom();
  };

  window.spOnHistorySearch = function (val) {
    SP.ui.historySearch = val;
    const box = document.getElementById('spHistoryResultsContainer');
    const cnt = document.getElementById('spHistoryCountLabel');
    if (box) {
      const rows = getFilteredHistoryRows();
      box.innerHTML = renderHistoryRowsInnerHtml(rows);
      if (cnt) cnt.textContent = `History Permintaan Sparepart (${rows.length})`;
    }
  };

  window.spSetHistoryWaFilter = function (wf) {
    SP.ui.historyWaFilter = wf;
    renderCurrentView();
  };

  window.spOnMasterSearch = function (val) {
    SP.ui.masterSearch = val;
    SP.ui.masterLimit = 80;
    const box = document.getElementById('spAdminMasterResultsBox');
    if (box) box.innerHTML = renderAdminMasterListInnerHtml();
  };

  window.spOpenQuickFormModal = function () {
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci untuk role Anda.', 'error');
    const modal = document.getElementById('actionModal');
    const content = document.getElementById('actionModalContent');
    if (!modal || !content) return;

    const u = state.currentUser || {};
    const sup = getSelectedOrDefaultSupervisor(u);
    const totalQty = SP.cart.reduce((acc, it) => acc + (Number(it.qty) || 1), 0);

    content.innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">Form Permintaan Sparepart (${SP.cart.length} Item • Qty: ${totalQty})</span>
        <button type="button" onclick="closeActionModal()" class="px-2 shrink-0">✕</button>
      </div>
      <form onsubmit="spSubmitQuickFormModal(event)" class="p-4 space-y-3 text-xs">
        <div class="bg-[#F8FAFC] border rounded-lg px-3 py-2 text-[11px] space-y-1.5">
          <div class="flex flex-wrap justify-between gap-1">
            <span>Pemohon: <strong>${escapeHtml(u.idUser || '-')}</strong> (${escapeHtml(u.grup || '-')})</span>
          </div>
          <div>
            <label class="block font-bold text-[10.5px] text-[#354A5F] mb-1">Pilih Atasan WA (STAFF / ADMIN) *</label>
            <select id="spModalSupSelect" required onchange="spOnSelectSupervisor(this.value)" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs font-semibold w-full">
              ${renderSupervisorSelectOptionsHtml(sup.supervisorName)}
            </select>
          </div>
        </div>

        ${SP.cart.length === 0 ? `
          <div class="border border-dashed border-[#DDE2E7] rounded-lg p-4 text-center text-[#6A6D70] text-[11px]">
            Belum ada sparepart dipilih. Tutup form ini dan ketuk <strong>+ Pilih</strong> pada daftar sparepart.
          </div>
        ` : `
          <div class="divide-y border rounded-lg max-h-56 overflow-y-auto bg-white">
            ${SP.cart.map(it => `
              <div class="px-3 py-2 flex items-center justify-between gap-2">
                <div class="min-w-0 flex-1 leading-tight">
                  <div class="font-mono font-bold text-brand text-[10px]">MID: ${escapeHtml(it.mid)}</div>
                  <div class="font-bold text-[#22262A] text-[11.5px] break-words">${escapeHtml(it.partName)}</div>
                  <div class="text-[10px] text-[#6A6D70] truncate">${escapeHtml(it.machine || '-')}</div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="spStepCartQty('${escapeAttr(it.mid)}', -1); spOpenQuickFormModal();" class="w-6 h-6 rounded border bg-[#F8FAFC] font-extrabold text-xs flex items-center justify-center">-</button>
                  <input type="number" min="1" max="9999" value="${it.qty}"
                    onchange="spUpdateCartQty('${escapeAttr(it.mid)}', this.value); spOpenQuickFormModal();"
                    class="sap-input sp-mobile-input w-12 px-1 py-0.5 text-center font-bold tabular-nums text-[11px]" />
                  <button type="button" onclick="spStepCartQty('${escapeAttr(it.mid)}', 1); spOpenQuickFormModal();" class="w-6 h-6 rounded border bg-[#F8FAFC] font-extrabold text-xs flex items-center justify-center">+</button>
                  <button type="button" onclick="spRemoveFromCart('${escapeAttr(it.mid)}'); spOpenQuickFormModal();" class="text-[#BB0000] font-bold px-1.5 py-0.5 hover:bg-[#FDECEC] rounded">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}

        <div>
          <label class="block font-bold text-[11px] text-[#354A5F] mb-1">Problem / Kendala Permintaan Sparepart *</label>
          <textarea id="spModalReasonInput" required rows="3"
            oninput="SP.ui.requestReason=this.value; const side=document.getElementById('spReqReasonInput'); if(side) side.value=this.value;"
            placeholder="Jelaskan problem / kendala mesin atau alasan permintaan..."
            class="sap-input sp-mobile-input p-2.5 text-xs">${escapeHtml(SP.ui.requestReason || '')}</textarea>
        </div>

        <div class="flex flex-col sm:flex-row gap-2 pt-1">
          <button type="submit" ${SP.cart.length === 0 ? 'disabled' : ''}
            class="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wide shadow ${SP.cart.length === 0 ? 'bg-slate-200 text-slate-500 cursor-not-allowed' : 'bg-[#107E3E] hover:bg-[#0D6832] text-white'}">
            Lihat Ringkasan &amp; Ajukan
          </button>
          <button type="button" onclick="closeActionModal()"
            class="py-2.5 px-4 rounded-xl border border-[#BFC6CE] font-bold text-[#354A5F]">
            + Tambah Part Lagi
          </button>
        </div>
      </form>
    `;
    modal.classList.remove('hidden');
  };

  window.spSubmitQuickFormModal = function (e) {
    if (e) e.preventDefault();
    const reasonEl = document.getElementById('spModalReasonInput');
    if (reasonEl) {
      SP.ui.requestReason = reasonEl.value.trim();
      const side = document.getElementById('spReqReasonInput');
      if (side) side.value = SP.ui.requestReason;
    }
    if (!SP.ui.requestReason) {
      reasonEl?.focus();
      return showToast('Wajib mengisi problem / kendala permintaan sparepart!', 'error');
    }
    spOpenConfirmSummary(null);
  };

  window.spAddToCart = function (mid, silentRender = false, openFormPopup = true) {
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci untuk role Anda.', 'error');
    const part = getActiveParts().find(p => String(p.mid) === String(mid));
    if (!part) return showToast('Sparepart tidak ditemukan atau tidak aktif.', 'error');
    const existing = SP.cart.find(c => String(c.mid) === String(mid));
    if (existing) {
      existing.qty = Math.min(9999, (Number(existing.qty) || 1) + 1);
    } else {
      SP.cart.push({
        mid: part.mid,
        partName: part.partName,
        description: part.description,
        machine: part.machine,
        photoUrl: part.photoUrl,
        qty: 1
      });
    }
    spSaveLocal();
    if (!silentRender) refreshCatalogPartialDom();
    showToast(`[MID ${part.mid}] dipilih ke Permintaan Sparepart.`);
    if (openFormPopup && state.currentView === 'sp_catalog') {
      spOpenQuickFormModal();
    }
  };

  window.spStepCartQty = function (mid, delta) {
    const item = SP.cart.find(c => String(c.mid) === String(mid));
    if (!item) return;
    const next = (Number(item.qty) || 1) + delta;
    if (next <= 0) {
      SP.cart = SP.cart.filter(c => String(c.mid) !== String(mid));
    } else {
      item.qty = Math.min(9999, next);
    }
    spSaveLocal();
    refreshCatalogPartialDom();
  };

  window.spUpdateCartQty = function (mid, val) {
    const item = SP.cart.find(c => String(c.mid) === String(mid));
    if (!item) return;
    const n = parseInt(val, 10);
    if (isNaN(n) || n <= 0) {
      SP.cart = SP.cart.filter(c => String(c.mid) !== String(mid));
    } else {
      item.qty = Math.min(9999, n);
    }
    spSaveLocal();
    refreshCatalogPartialDom();
  };

  window.spRemoveFromCart = function (mid) {
    SP.cart = SP.cart.filter(c => String(c.mid) !== String(mid));
    spSaveLocal();
    refreshCatalogPartialDom();
  };

  function getSupervisorForUser(u = state.currentUser) {
    if (!u) return { supervisorName: '-', supervisorId: '', supervisorWa: '' };
    const mapped = SP.supervisors[u.idUser];
    if (mapped && mapped.supervisorName) {
      let wa = String(mapped.supervisorWa || '').replace(/[^0-9]/g, '');
      if (!wa) {
        const supUsr = (state.users || []).find(x => x.idUser === mapped.supervisorName);
        if (supUsr && supUsr.phone) wa = String(supUsr.phone).replace(/[^0-9]/g, '');
      }
      if (wa.startsWith('08')) wa = '62' + wa.slice(1);
      return {
        supervisorId: mapped.supervisorId || mapped.supervisorName,
        supervisorName: mapped.supervisorName,
        supervisorWa: wa
      };
    }
    const g = (u.grup || '').toUpperCase();
    const stf = (state.users || []).find(x => (x.role || '').toUpperCase() === 'STAFF' && (x.grup || '').toUpperCase() === g)
      || (state.users || []).find(x => isAdminNS(x));
    let wa = String(stf?.phone || '').replace(/[^0-9]/g, '');
    if (wa.startsWith('08')) wa = '62' + wa.slice(1);
    return {
      supervisorId: stf?.idUser || 'Admin',
      supervisorName: stf?.idUser || 'Admin',
      supervisorWa: wa
    };
  }

  function getStaffAdminCandidates() {
    return (state.users || []).filter(u => {
      const rawRole = String(u.role || '').toUpperCase().trim();
      const normRole = getNormalizedRole(u);
      return rawRole === 'STAFF' || rawRole === 'ADMIN' || normRole === 'STAFF' || normRole === 'ADMIN';
    });
  }

  function resolveWaForSupervisorName(supName) {
    if (!supName) return '';
    // Cari di mapping SP.supervisors terlebih dahulu (kalau admin pernah set nomor WA khusus)
    const mappedEntry = Object.values(SP.supervisors || {}).find(
      s => s && s.supervisorName === supName && s.supervisorWa
    );
    let wa = mappedEntry ? String(mappedEntry.supervisorWa) : '';
    if (!wa) {
      const usr = (state.users || []).find(x => x.idUser === supName);
      if (usr && usr.phone) wa = String(usr.phone);
    }
    wa = wa.replace(/[^0-9]/g, '');
    if (wa.startsWith('08')) wa = '62' + wa.slice(1);
    return wa;
  }

  function getSelectedOrDefaultSupervisor(u = state.currentUser) {
    const candidates = getStaffAdminCandidates();
    const chosen = (SP.ui.selectedSupervisorName || '').trim();
    if (chosen && candidates.some(c => c.idUser === chosen)) {
      return {
        supervisorId: chosen,
        supervisorName: chosen,
        supervisorWa: resolveWaForSupervisorName(chosen)
      };
    }
    const defSup = getSupervisorForUser(u);
    if (defSup && defSup.supervisorName && candidates.some(c => c.idUser === defSup.supervisorName)) {
      return defSup;
    }
    return { supervisorId: '', supervisorName: '', supervisorWa: '' };
  }

  window.spOnSelectSupervisor = function (supName) {
    SP.ui.selectedSupervisorName = String(supName || '').trim();
    const mSel = document.getElementById('spModalSupSelect');
    if (mSel && mSel.value !== SP.ui.selectedSupervisorName) mSel.value = SP.ui.selectedSupervisorName;
    const sSel = document.getElementById('spSideSupSelect');
    if (sSel && sSel.value !== SP.ui.selectedSupervisorName) sSel.value = SP.ui.selectedSupervisorName;
  };

  function renderSupervisorSelectOptionsHtml(selectedName) {
    const candidates = getStaffAdminCandidates();
    return `<option value="">-- Pilih Atasan WA (STAFF / ADMIN) --</option>` +
      candidates.map(s => {
        const wa = resolveWaForSupervisorName(s.idUser);
        const roleLbl = getNormalizedRole(s);
        return `<option value="${escapeAttr(s.idUser)}" ${selectedName === s.idUser ? 'selected' : ''}>${escapeHtml(s.idUser)} (${escapeHtml(roleLbl)})${wa ? ' • +' + escapeHtml(wa) : ''}</option>`;
      }).join('');
  }

  function generateNextReqNo() {
    let maxNum = 0;
    (SP.history || []).forEach(r => {
      const m = String(r.reqNo || '').match(/^REQ-(\d+)$/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return 'REQ-' + String(maxNum + 1).padStart(5, '0');
  }

  function formatWaMessageText(reqRecord) {
    const dtFormatted = new Date(reqRecord.createdAt).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const detailLines = (reqRecord.items || []).map(it =>
      `- MID: ${it.mid}\n  Nama Part: ${it.partName}\n  Jumlah: ${it.qty}`
    ).join('\n');

    return (
      `PERMINTAAN SPAREPART – LUMAINT\n` +
      `No. Pengajuan : ${reqRecord.reqNo}\n` +
      `Tanggal       : ${dtFormatted}\n` +
      `Pemohon       : ${reqRecord.requesterName} (${reqRecord.requesterRole} • Grup ${reqRecord.requesterGrup})\n` +
      `----------------------------------------\n` +
      `Detail Sparepart:\n${detailLines}\n` +
      `----------------------------------------\n` +
      `Problem / Kendala : ${reqRecord.reason}`
    );
  }

  window.spOpenConfirmSummary = function (e) {
    if (e) e.preventDefault();
    if (!canSpAction('sp_act_request')) return showToast('Akses pengajuan permintaan dikunci.', 'error');
    if (!SP.cart.length) return showToast('Pilih minimal 1 sparepart terlebih dahulu!', 'error');
    const reasonEl = document.getElementById('spReqReasonInput');
    if (reasonEl) SP.ui.requestReason = reasonEl.value.trim();
    if (!SP.ui.requestReason) {
      reasonEl?.focus();
      return showToast('Wajib mengisi alasan atau keperluan permintaan sparepart!', 'error');
    }

    const u = state.currentUser;
    const sup = getSelectedOrDefaultSupervisor(u);
    if (!sup.supervisorName) {
      return showToast('Pilih Atasan WA (STAFF / ADMIN) terlebih dahulu!', 'error');
    }
    const totalQty = SP.cart.reduce((acc, it) => acc + (Number(it.qty) || 1), 0);

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">Ringkasan &amp; Konfirmasi Permintaan</span>
        <button type="button" onclick="closeActionModal()" class="px-2 shrink-0">✕</button>
      </div>
      <div class="p-4 space-y-3.5 text-xs">
        <div class="bg-[#F3F5F7] border border-[#DDE2E7] rounded-xl p-3 space-y-1.5">
          <div class="flex flex-wrap justify-between gap-1"><span>Pemohon:</span><strong class="text-right break-words">${escapeHtml(u.idUser)} (NIK: ${escapeHtml(u.password)})</strong></div>
          <div class="flex flex-wrap justify-between gap-1"><span>Jabatan / Grup:</span><strong>${escapeHtml(u.role)} • Grup ${escapeHtml(u.grup)}</strong></div>
          <div class="flex flex-wrap justify-between gap-1"><span>Atasan Langsung:</span><strong class="text-brand text-right break-words">${escapeHtml(sup.supervisorName)} ${sup.supervisorWa ? `(WA: +${escapeHtml(sup.supervisorWa)})` : '(No. WA belum diatur)'}</strong></div>
        </div>

        <div class="border rounded-xl overflow-hidden">
          <div class="bg-[#F5F6F7] px-3 py-2 font-bold text-[11px] uppercase text-[#354A5F] border-b">
            Daftar Sparepart Diminta (${SP.cart.length} Item • Total Qty: ${totalQty})
          </div>
          <div class="divide-y max-h-52 overflow-y-auto">
            ${SP.cart.map(it => `
              <div class="p-2.5 flex items-start justify-between gap-2 bg-white">
                <div class="min-w-0 flex-1">
                  <div class="font-mono font-bold text-brand text-[11px]">MID: ${escapeHtml(it.mid)}</div>
                  <div class="font-bold text-[#22262A] break-words">${escapeHtml(it.partName)}</div>
                  <div class="text-[11px] text-[#6A6D70] break-words">${escapeHtml(it.description)} • Mesin: ${escapeHtml(it.machine)}</div>
                </div>
                <span class="px-2.5 py-1 rounded-lg bg-[#EBF4FD] text-brand font-extrabold tabular-nums shrink-0">x${it.qty}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-xl p-3">
          <div class="text-[10px] font-bold uppercase text-[#E9730C]">Alasan / Keperluan Permintaan:</div>
          <div class="text-[#22262A] font-medium mt-0.5 break-words">${escapeHtml(SP.ui.requestReason)}</div>
        </div>

        <div class="flex flex-col sm:flex-row gap-2 pt-1">
          <button id="spBtnFinalConfirm" type="button" onclick="spExecuteSubmitRequest()" class="flex-1 py-2.5 px-4 rounded-xl bg-[#107E3E] hover:bg-[#0D6832] text-white font-bold shadow flex items-center justify-center gap-2">
            <span>✓ Konfirmasi Permintaan Sparepart</span>
          </button>
          <button type="button" onclick="closeActionModal()" class="py-2.5 px-4 rounded-xl border border-[#BFC6CE] font-bold text-[#354A5F]">Kembali</button>
        </div>
      </div>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  async function invokeBackendSaveAndWa(reqRecord, actionMode = 'submit_request') {
    const gasUrl = (SP.config.gasBackendUrl || '').trim();
    const waMessage = formatWaMessageText(reqRecord);

    if (gasUrl && /^https:\/\/script\.google\.com\/macros\/s\//i.test(gasUrl)) {
      const resp = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: actionMode,
          request: reqRecord,
          waMessage
        })
      });
      const json = await resp.json();
      return {
        sheetSaved: Boolean(json.sheetSaved),
        waSent: Boolean(json.waSent),
        assignedReqNo: json.reqNo || reqRecord.reqNo,
        waError: json.waError || (json.waSent ? '' : 'Gagal mengirim WA dari server GAS')
      };
    }

    if (typeof sbClient !== 'undefined' && sbClient && SP.config.useSupabaseEdgeWa) {
      const { data, error } = await sbClient.functions.invoke('sparepart-notify', {
        body: { action: actionMode, request: reqRecord, waMessage }
      });
      if (error) throw error;
      return {
        sheetSaved: Boolean(data?.sheetSaved),
        waSent: Boolean(data?.waSent),
        assignedReqNo: data?.reqNo || reqRecord.reqNo,
        waError: data?.waError || ''
      };
    }

    return {
      sheetSaved: false,
      waSent: false,
      assignedReqNo: reqRecord.reqNo,
      waError: gasUrl ? 'URL Backend GAS tidak valid' : 'Endpoint Backend GSheet & WhatsApp belum dikonfigurasi oleh Admin'
    };
  }

  window.spExecuteSubmitRequest = async function () {
    if (SP.ui.submitting) return;
    if (!SP.cart.length || !SP.ui.requestReason) return;

    SP.ui.submitting = true;
    const btn = document.getElementById('spBtnFinalConfirm');
    if (btn) {
      btn.disabled = true;
      btn.classList.add('opacity-60', 'cursor-not-allowed');
      btn.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>Menyimpan &amp; Mengirim WA...</span>`;
    }

    try {
      await spLoadFromSupabase(true);

      const u = state.currentUser;
      const sup = getSelectedOrDefaultSupervisor(u);
      if (!sup.supervisorName) {
        return showToast('Pilih Atasan WA (STAFF / ADMIN) terlebih dahulu!', 'error');
      }
      const reqNo = generateNextReqNo();
      const nowIso = new Date().toISOString();

      const reqRecord = {
        reqNo,
        createdAt: nowIso,
        requesterName: u.idUser,
        requesterId: String(u.password || u.idUser),
        requesterRole: u.role || getNormalizedRole(u),
        requesterGrup: u.grup || '-',
        items: JSON.parse(JSON.stringify(SP.cart)),
        totalQty: SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0),
        reason: SP.ui.requestReason,
        supervisorId: sup.supervisorId,
        supervisorName: sup.supervisorName,
        supervisorWa: sup.supervisorWa,
        status: 'Terkirim ke Atasan (Proses SAP HANA)',
        sheetSaved: false,
        waStatus: 'PROSES',
        waNote: '',
        updatedAt: nowIso
      };

      SP.history.unshift(reqRecord);
      await spSyncToSupabase('sp_history', SP.history);

      if (typeof pushNotif === 'function') {
        pushNotif(
          `[PERMINTAAN SPAREPART ${reqRecord.reqNo}] ${u.idUser} mengajukan ${reqRecord.items.length} item part (${reqRecord.reason}).`,
          { targetUser: sup.supervisorName, targetGroup: u.grup }
        );
      }

      try {
        if (!sup.supervisorWa) {
          reqRecord.waStatus = 'GAGAL';
          reqRecord.waNote = 'Nomor WhatsApp atasan langsung belum diatur oleh Admin.';
        } else {
          const backendRes = await invokeBackendSaveAndWa(reqRecord, 'submit_request');
          reqRecord.sheetSaved = backendRes.sheetSaved;
          reqRecord.waStatus = backendRes.waSent ? 'TERKIRIM' : 'GAGAL';
          reqRecord.waNote = backendRes.waSent
            ? `Terkirim otomatis ke ${sup.supervisorName} (+${sup.supervisorWa})`
            : (backendRes.waError || 'Gagal mengirim notifikasi WhatsApp.');
        }
      } catch (waErr) {
        reqRecord.waStatus = 'GAGAL';
        reqRecord.waNote = 'Gagal koneksi server WA/GSheet: ' + (waErr.message || waErr);
      }

      reqRecord.updatedAt = new Date().toISOString();
      await spSyncToSupabase('sp_history', SP.history);

      SP.cart = [];
      SP.ui.requestReason = '';
      spSaveLocal();
      closeActionModal();
      navigateTo('sp_history');

      if (reqRecord.waStatus === 'TERKIRIM') {
        showToast(`Permintaan ${reqRecord.reqNo} disimpan & WA terkirim ke ${sup.supervisorName}!`);
      } else {
        showToast(`Permintaan ${reqRecord.reqNo} tersimpan di History, namun notifikasi WA gagal dikirim (bisa dikirim ulang).`, 'info');
      }
    } catch (err) {
      showToast('Gagal menyimpan permintaan: ' + (err.message || err), 'error');
    } finally {
      SP.ui.submitting = false;
    }
  };

  window.spRetryWhatsApp = async function (reqNo) {
    if (!canSpAction('sp_act_retry_wa') && !isAdminNS()) {
      return showToast('Pengiriman ulang WA hanya dapat dilakukan oleh Admin / Atasan berwenang.', 'error');
    }
    if (SP.ui.retryingReqNo) return;
    const rec = SP.history.find(r => r.reqNo === reqNo);
    if (!rec) return;

    const reqUser = (state.users || []).find(u => u.idUser === rec.requesterName) || { idUser: rec.requesterName, grup: rec.requesterGrup };
    const freshSup = getSupervisorForUser(reqUser);
    if (freshSup.supervisorWa) {
      rec.supervisorName = freshSup.supervisorName;
      rec.supervisorWa = freshSup.supervisorWa;
    }

    if (!rec.supervisorWa) {
      return showToast(`Nomor WA untuk atasan (${rec.supervisorName}) masih kosong. Atur dulu di tab Mapping Atasan!`, 'error');
    }

    SP.ui.retryingReqNo = reqNo;
    renderCurrentView();
    showToast(`Mengirim ulang notifikasi WhatsApp untuk ${reqNo}...`, 'info');

    try {
      const res = await invokeBackendSaveAndWa(rec, 'retry_wa');
      if (res.sheetSaved) rec.sheetSaved = true;
      rec.waStatus = res.waSent ? 'TERKIRIM' : 'GAGAL';
      rec.waNote = res.waSent
        ? `Terkirim ulang (${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}) ke +${rec.supervisorWa}`
        : (res.waError || 'Pengiriman ulang WA gagal');
      rec.updatedAt = new Date().toISOString();
      await spSyncToSupabase('sp_history', SP.history);

      if (rec.waStatus === 'TERKIRIM') showToast(`Notifikasi WA ${reqNo} berhasil dikirim ulang!`);
      else showToast(`WA ${reqNo} masih gagal: ${rec.waNote}`, 'error');
    } catch (err) {
      rec.waStatus = 'GAGAL';
      rec.waNote = 'Retry gagal: ' + (err.message || err);
      await spSyncToSupabase('sp_history', SP.history);
      showToast(rec.waNote, 'error');
    } finally {
      SP.ui.retryingReqNo = '';
      renderCurrentView();
    }
  };

  window.spUpdateRequestStatus = async function (reqNo, newStatus) {
    const rec = SP.history.find(r => r.reqNo === reqNo);
    if (!rec) return;
    const u = state.currentUser;
    const isDirectSup = u && (rec.supervisorName === u.idUser || rec.supervisorId === u.idUser);
    if (!isAdminNS(u) && !(isDirectSup && canSpAction('sp_act_approve_status'))) {
      return showToast('Hanya Atasan Langsung pemohon atau Admin yang berhak mengubah status tindak lanjut.', 'error');
    }
    rec.status = newStatus;
    rec.updatedAt = new Date().toISOString();
    rec.updatedBy = u.idUser;
    await spSyncToSupabase('sp_history', SP.history);

    if (typeof pushNotif === 'function') {
      pushNotif(`[STATUS SPAREPART ${rec.reqNo}] Diperbarui oleh ${u.idUser} menjadi: ${newStatus}`, { targetUser: rec.requesterName });
    }
    if (SP.config.gasBackendUrl) {
      invokeBackendSaveAndWa(rec, 'update_status').catch(() => {});
    }
    renderCurrentView();
    showToast(`Status ${reqNo} diperbarui menjadi "${newStatus}".`);
  };

  // =========================================================================
  // 4. HAK AKSES HISTORY (USER: SENDIRI, ATASAN: BAWAHANNYA, ADMIN: SEMUA)
  // =========================================================================
  function isUserSupervisorOfSomeone(u = state.currentUser) {
    if (!u) return false;
    return Object.values(SP.supervisors || {}).some(s => s && (s.supervisorName === u.idUser || s.supervisorId === u.idUser));
  }

  function getVisibleHistoryForCurrentUser() {
    const u = state.currentUser;
    if (!u) return [];
    if (isAdminNS(u)) return SP.history;

    const myName = (u.idUser || '').trim().toLowerCase();
    const myNik = String(u.password || '').trim();

    const mySubordinates = new Set();
    Object.entries(SP.supervisors || {}).forEach(([empName, supObj]) => {
      if (supObj && String(supObj.supervisorName || '').trim().toLowerCase() === myName) {
        mySubordinates.add(empName.trim().toLowerCase());
      }
    });

    return (SP.history || []).filter(r => {
      const isMine = String(r.requesterName || '').trim().toLowerCase() === myName || String(r.requesterId || '') === myNik;
      const isMySub = String(r.supervisorName || '').trim().toLowerCase() === myName || mySubordinates.has(String(r.requesterName || '').trim().toLowerCase());
      return isMine || isMySub;
    });
  }

  function getFilteredHistoryRows() {
    const visible = getVisibleHistoryForCurrentUser();
    const q = (SP.ui.historySearch || '').toLowerCase().trim();
    const wf = SP.ui.historyWaFilter || 'ALL';
    return visible.filter(r => {
      if (wf !== 'ALL' && r.waStatus !== wf) return false;
      if (!q) return true;
      const itemStr = (r.items || []).map(i => `${i.mid} ${i.partName} ${i.description}`).join(' ');
      return `${r.reqNo} ${r.requesterName} ${r.requesterId} ${r.supervisorName} ${r.reason} ${itemStr}`.toLowerCase().includes(q);
    });
  }

  // =========================================================================
  // 5. ADMIN: SYNC GOOGLE SHEETS MASTER, TEMPLATE CSV & MAPPING ATASAN
  // =========================================================================
  function parseCsvRowSp(line) {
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

  function parseCsvTextFull(csvText) {
    const lines = String(csvText || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    return lines.map(parseCsvRowSp);
  }

  function normalizeGSheetCsvUrl(rawUrl) {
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

  function parseMasterRowsToParts(rows) {
    if (!Array.isArray(rows) || rows.length < 2) {
      throw new Error('Data kosong atau kurang dari 2 baris.');
    }
    const hdr = rows[0].map(h => String(h ?? '').toUpperCase().replace(/[^A-Z0-9_]/g, '_').replace(/^_+|_+$/g, ''));
    const findCol = (...candidates) => hdr.findIndex(h => candidates.includes(h));

    const idxMid = findCol('MID', 'KODE_MID', 'MATERIAL_ID', 'PART_CODE');
    const idxName = findCol('PART_NAME', 'NAMA_PART', 'NAMA_SPAREPART');
    const idxDesc = findCol('DESCRIPTION', 'DESKRIPSI', 'SPESIFIKASI');
    const idxKegunaan = findCol('KEGUNAAN', 'FUNGSI', 'REMARK', 'CATATAN');
    const idxMach = findCol('MACHINE', 'MESIN', 'NAMA_MESIN', 'KODE_MESIN');
    const idxPhoto = findCol('PHOTO_URL', 'IMAGE', 'FOTO', 'GAMBAR', 'URL_FOTO');
    const idxStatus = findCol('STATUS', 'AKTIF');

    if (idxMid < 0) {
      throw new Error('Kolom MID tidak ditemukan! Pastikan baris pertama berisi header: MID, PART_NAME, DESCRIPTION, MACHINE, PHOTO_URL, STATUS.');
    }

    const parsedParts = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const midVal = String(r[idxMid] ?? '').trim();
      if (!midVal || midVal.toUpperCase() === 'MID') continue;

      const pName = idxName >= 0 ? String(r[idxName] ?? '') : (idxDesc >= 0 ? String(r[idxDesc] ?? '') : midVal);
      const pDesc = (idxName >= 0 && idxDesc >= 0)
        ? String(r[idxDesc] ?? '')
        : (idxKegunaan >= 0 ? String(r[idxKegunaan] ?? '') : (idxDesc >= 0 ? String(r[idxDesc] ?? '') : '-'));
      const pMach = idxMach >= 0 && String(r[idxMach] ?? '').trim()
        ? String(r[idxMach] ?? '')
        : extractMachineHintFromText(`${pName} ${pDesc}`);
      const pPhoto = idxPhoto >= 0 ? String(r[idxPhoto] ?? '') : '';
      const pStatus = idxStatus >= 0 && String(r[idxStatus] ?? '').trim() ? String(r[idxStatus] ?? '') : 'AKTIF';

      parsedParts.push(normalizePartRow({
        mid: midVal,
        partName: pName,
        description: pDesc,
        machine: pMach,
        photoUrl: pPhoto,
        status: pStatus
      }));
    }

    if (!parsedParts.length) throw new Error('Tidak ada baris sparepart valid yang terbaca.');
    return parsedParts;
  }

  async function applyNewMasterPartsList(parsedParts, sourceUrlOrLabel = '', silent = false) {
    const dups = detectDuplicateMids(parsedParts);
    SP.master = parsedParts;
    if (sourceUrlOrLabel && /^https?:\/\//i.test(sourceUrlOrLabel)) {
      SP.config.masterCsvUrl = sourceUrlOrLabel;
    }
    SP.config.lastMasterSync = new Date().toISOString();
    SP.config.duplicateMids = dups;
    safeSet('lumaint_sp_master_v107_seeded', true);

    await spSyncToSupabase('sp_master', SP.master);
    await spSyncToSupabase('sp_config', SP.config);

    if (!silent) {
      renderCurrentView();
      if (dups.length > 0) {
        showToast(`PERINGATAN: Ditemukan ${dups.length} kode MID duplikat (${dups.slice(0, 4).join(', ')})!`, 'error');
      } else {
        showToast(`Berhasil sinkron ${parsedParts.length} MID Sparepart ke seluruh perangkat (Supabase)!`);
      }
    }
  }

  window.spUploadMasterCsvFile = function (event) {
    if (!isAdminNS()) return showToast('Hanya Admin yang dapat mengunggah file CSV Master.', 'error');
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function (ev) {
      try {
        const text = String(ev.target?.result || '');
        const rows = parseCsvTextFull(text);
        const parsedParts = parseMasterRowsToParts(rows);
        await applyNewMasterPartsList(parsedParts, '', false);
      } catch (err) {
        showToast('Gagal membaca CSV: ' + (err.message || err), 'error');
      } finally {
        if (event.target) event.target.value = '';
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  async function fetchRowsViaGasUrl(gasUrl) {
    const sep = gasUrl.includes('?') ? '&' : '?';
    const resp = await fetch(`${gasUrl}${sep}action=master_json&_t=${Date.now()}`);
    if (!resp.ok) throw new Error('HTTP GAS ' + resp.status);
    const json = await resp.json();
    if (!json || !json.ok || !Array.isArray(json.rows)) {
      throw new Error(json?.error || 'Respons Web App GAS tidak berisi rows Master.');
    }
    return json.rows;
  }

  window.spSyncMasterFromGSheet = async function (silent = false) {
    if (!silent && !isAdminNS()) return showToast('Hanya Admin yang dapat melakukan sinkronisasi Google Sheets.', 'error');
    const inp = document.getElementById('spCfgMasterUrl');
    const gasInp = document.getElementById('spCfgGasUrl');
    const rawUrl = inp ? inp.value.trim() : (SP.config.masterCsvUrl || '').trim();
    const gasUrl = gasInp ? gasInp.value.trim() : (SP.config.gasBackendUrl || '').trim();

    if (!rawUrl && !gasUrl) {
      if (!silent) showToast('Masukkan URL Publish CSV, URL Web App Apps Script (/exec), atau gunakan tombol Upload File CSV!', 'error');
      return;
    }
    if (!silent) showToast('Menarik Master Data Sparepart...', 'info');

    try {
      let rows = null;
      const isDirectGas = /^https:\/\/script\.google\.com\/macros\/s\//i.test(rawUrl);

      if (isDirectGas) {
        rows = await fetchRowsViaGasUrl(rawUrl);
      } else if (rawUrl) {
        try {
          const fetchUrl = normalizeGSheetCsvUrl(rawUrl);
          const resp = await fetch(fetchUrl + (fetchUrl.includes('?') ? '&' : '?') + '_t=' + Date.now());
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          const txt = await resp.text();
          // Deteksi halaman login HTML Google akibat domain WINGS GROUP Restricted
          if (/^\s*<!doctype html>|^\s*<html/i.test(txt)) {
            throw new Error('DOMAIN_RESTRICTED_HTML');
          }
          rows = parseCsvTextFull(txt);
        } catch (csvErr) {
          // Fallback otomatis lewat Web App Google Apps Script jika tombol Share dikunci IT kantor (WINGS GROUP)
          if (gasUrl && /^https:\/\/script\.google\.com\/macros\/s\//i.test(gasUrl)) {
            rows = await fetchRowsViaGasUrl(gasUrl);
          } else {
            throw new Error('Akses link Sheet dibatasi domain kantor (WINGS GROUP). Gunakan link "File -> Share -> Publish to web (.csv)", pasang URL Web App Apps Script (/exec), atau klik tombol "Upload File CSV Master" di bawah.');
          }
        }
      } else if (gasUrl) {
        rows = await fetchRowsViaGasUrl(gasUrl);
      }

      const parsedParts = parseMasterRowsToParts(rows);
      if (gasUrl && /^https:\/\/script\.google\.com\/macros\/s\//i.test(gasUrl)) {
        SP.config.gasBackendUrl = gasUrl;
      }
      await applyNewMasterPartsList(parsedParts, rawUrl, silent);
    } catch (err) {
      if (!silent) showToast('Gagal sync GSheet: ' + (err.message || err), 'error');
    }
  };

  window.spSaveBackendConfig = async function (e) {
    e.preventDefault();
    if (!isAdminNS()) return showToast('Khusus Admin.', 'error');
    SP.config.masterCsvUrl = document.getElementById('spCfgMasterUrl')?.value.trim() || '';
    SP.config.gasBackendUrl = document.getElementById('spCfgGasUrl')?.value.trim() || '';
    await spSyncToSupabase('sp_config', SP.config);
    renderCurrentView();
    showToast('Konfigurasi Google Sheets & Endpoint Backend WA disimpan!');
  };

  window.spDownloadGSheetTemplate = function (which) {
    let csv = '', fname = '';
    if (which === 'master') {
      const header = 'MID,PART_NAME,DESCRIPTION,MACHINE,PHOTO_URL,STATUS';
      const rows = SP.master.map(p =>
        `"${String(p.mid).replace(/"/g, '""')}","${String(p.partName).replace(/"/g, '""')}","${String(p.description).replace(/"/g, '""')}","${String(p.machine).replace(/"/g, '""')}","${String(p.photoUrl).replace(/"/g, '""')}","${p.status}"`
      );
      csv = [header, ...rows].join('\n');
      fname = 'TEMPLATE_GSHEET_MASTER_SPAREPART_STD.csv';
    } else if (which === 'history') {
      csv = 'REQ_NO,TANGGAL_WAKTU,NAMA_PEMOHON,ID_PEMOHON,JABATAN_GRUP,KODE_MID,NAMA_DAN_DESKRIPSI_PART,JUMLAH_PERMINTAAN,ALASAN_PERMINTAAN,NAMA_ATASAN_LANGSUNG,STATUS_PERMINTAAN,STATUS_NOTIFIKASI_WA';
      fname = 'TEMPLATE_GSHEET_HISTORY_PERMINTAAN.csv';
    } else if (which === 'supervisors') {
      const header = 'ID_USER,NIK,ROLE,GRUP,NAMA_ATASAN_LANGSUNG,NO_WA_ATASAN';
      const rows = (state.users || []).map(u => {
        const sup = getSupervisorForUser(u);
        return `"${u.idUser}","${u.password}","${u.role}","${u.grup}","${sup.supervisorName}","${sup.supervisorWa}"`;
      });
      csv = [header, ...rows].join('\n');
      fname = 'TEMPLATE_GSHEET_MAPPING_ATASAN.csv';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = fname;
    a.click();
  };

  window.spOpenPartModal = function (idx = -1) {
    if (!isAdminNS()) return showToast('Hanya Admin yang berwenang mengubah Master Sparepart.', 'error');
    const p = idx >= 0 ? SP.master[idx] : { mid: '', partName: '', description: '', machine: '', photoUrl: '', status: 'AKTIF' };
    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-4 py-3 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">${idx >= 0 ? 'Edit Master — MID ' + escapeHtml(p.mid) : '+ Tambah Master Sparepart'}</span>
        <button type="button" onclick="closeActionModal()" class="px-2 shrink-0">✕</button>
      </div>
      <form onsubmit="spSavePartModal(event, ${idx})" class="p-4 space-y-3 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Kode MID *</label><input id="spFmMid" required value="${escapeAttr(p.mid)}" placeholder="18041027" class="sap-input sp-mobile-input px-3 py-2 font-mono font-bold" /></div>
          <div><label class="font-bold block mb-1">Status *</label><select id="spFmStatus" class="sap-input sp-mobile-input px-2.5 py-2 font-bold"><option value="AKTIF" ${p.status === 'AKTIF' ? 'selected' : ''}>AKTIF</option><option value="TIDAK AKTIF" ${p.status !== 'AKTIF' ? 'selected' : ''}>TIDAK AKTIF</option></select></div>
        </div>
        <div><label class="font-bold block mb-1">Nama Sparepart (PART_NAME) *</label><input id="spFmName" required value="${escapeAttr(p.partName)}" placeholder="Mim Rotary Valve Hsg APL-4S 8Ln" class="sap-input sp-mobile-input px-3 py-2" /></div>
        <div><label class="font-bold block mb-1">Deskripsi / Kegunaan (DESCRIPTION) *</label><textarea id="spFmDesc" required rows="2" class="sap-input sp-mobile-input p-2.5">${escapeHtml(p.description)}</textarea></div>
        <div><label class="font-bold block mb-1">Nama / Kode Mesin Terkait (MACHINE) *</label><input id="spFmMach" required value="${escapeAttr(p.machine)}" placeholder="Contoh: IN LIST, 3M, APL4S 25 8L, UMUM" class="sap-input sp-mobile-input px-3 py-2" /></div>
        <div><label class="font-bold block mb-1">Link Foto Sparepart (PHOTO_URL)</label><input id="spFmPhoto" type="url" value="${escapeAttr(p.photoUrl)}" placeholder="https://..." class="sap-input sp-mobile-input px-3 py-2 font-mono text-[11px]" /></div>
        <div class="flex flex-col sm:flex-row gap-2 pt-1">
          <button type="submit" class="flex-1 py-2.5 btn-brand rounded-lg font-bold">Simpan Data Master</button>
          ${idx >= 0 ? `<button type="button" onclick="spDeleteMasterPart(${idx})" class="py-2.5 px-3.5 rounded-lg border border-[#BB0000] text-[#BB0000] font-bold">Hapus</button>` : ''}
        </div>
      </form>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  window.spSavePartModal = async function (e, idx) {
    e.preventDefault();
    if (!isAdminNS()) return;
    const rec = normalizePartRow({
      mid: document.getElementById('spFmMid').value.trim(),
      partName: document.getElementById('spFmName').value.trim(),
      description: document.getElementById('spFmDesc').value.trim(),
      machine: document.getElementById('spFmMach').value.trim(),
      photoUrl: document.getElementById('spFmPhoto').value.trim(),
      status: document.getElementById('spFmStatus').value
    });
    const dupCheck = SP.master.findIndex((x, i) => i !== idx && String(x.mid).toUpperCase() === rec.mid.toUpperCase());
    if (dupCheck >= 0) {
      if (!confirm(`PERINGATAN: Kode MID "${rec.mid}" sudah digunakan oleh "${SP.master[dupCheck].partName}". Tetap simpan?`)) return;
    }
    if (idx >= 0) SP.master[idx] = rec;
    else SP.master.unshift(rec);

    await spSyncToSupabase('sp_master', SP.master);
    closeActionModal();
    renderCurrentView();
    showToast(`Master sparepart MID ${rec.mid} disimpan!`);
  };

  window.spDeleteMasterPart = async function (idx) {
    if (!isAdminNS()) return;
    const p = SP.master[idx];
    if (!p || !confirm(`Hapus MID ${p.mid} (${p.partName}) dari Master Data?`)) return;
    SP.master.splice(idx, 1);
    await spSyncToSupabase('sp_master', SP.master);
    closeActionModal();
    renderCurrentView();
    showToast(`MID ${p.mid} dihapus.`, 'info');
  };

  window.spSaveSupervisorsAll = async function () {
    if (!isAdminNS()) return showToast('Khusus Admin.', 'error');
    const allowedNames = new Set(
      (state.users || [])
        .filter(u => {
          const rawRole = String(u.role || '').toUpperCase().trim();
          const normRole = getNormalizedRole(u);
          return rawRole === 'STAFF' || rawRole === 'ADMIN' || normRole === 'STAFF' || normRole === 'ADMIN';
        })
        .map(u => u.idUser)
    );
    const nextMap = { ...SP.supervisors };
    document.querySelectorAll('[data-sp-user-row]').forEach(row => {
      const uid = row.getAttribute('data-sp-user-row');
      const rawSupName = row.querySelector('.sp-sup-name')?.value || '';
      const supName = allowedNames.has(rawSupName) ? rawSupName : '';
      let supWa = (row.querySelector('.sp-sup-wa')?.value || '').replace(/[^0-9]/g, '');
      if (supWa.startsWith('08')) supWa = '62' + supWa.slice(1);
      nextMap[uid] = { supervisorId: supName, supervisorName: supName, supervisorWa: supWa };
    });
    SP.supervisors = nextMap;
    await spSyncToSupabase('sp_supervisors', SP.supervisors);
    showToast('Hubungan Pemohon -> Atasan Langsung (STAFF/ADMIN) & Nomor WhatsApp berhasil disimpan!');
    renderCurrentView();
  };

  window.spAutoFillSupervisorWa = function (rowIdx, selectedSupName) {
    const usr = (state.users || []).find(u => u.idUser === selectedSupName);
    document.querySelectorAll(`.sp-sup-wa-idx-${rowIdx}`).forEach(waInp => {
      if (usr && usr.phone) {
        let clean = String(usr.phone).replace(/[^0-9]/g, '');
        if (clean.startsWith('08')) clean = '62' + clean.slice(1);
        waInp.value = clean;
      } else {
        waInp.value = '';
      }
    });
  };

  window.spExportHistoryCsv = function () {
    if (!canSpAction('sp_act_export') && !isAdminNS()) return showToast('Akses export dikunci.', 'error');
    const list = getVisibleHistoryForCurrentUser();
    const hdr = [
      'NOMOR_PERMINTAAN', 'TANGGAL_WAKTU', 'NAMA_PEMOHON', 'ID_PEMOHON', 'JABATAN_GRUP',
      'KODE_MID', 'NAMA_DAN_DESKRIPSI_SPAREPART', 'JUMLAH_PERMINTAAN', 'ALASAN_PERMINTAAN',
      'NAMA_ATASAN_LANGSUNG', 'STATUS_PERMINTAAN', 'STATUS_NOTIFIKASI_WA'
    ];
    const rows = [];
    list.forEach(r => {
      (r.items || []).forEach(it => {
        rows.push([
          r.reqNo,
          r.createdAt,
          `"${String(r.requesterName || '').replace(/"/g, '""')}"`,
          `"${String(r.requesterId || '').replace(/"/g, '""')}"`,
          `"${String(r.requesterRole || '')} - Grup ${String(r.requesterGrup || '')}"`,
          `"${String(it.mid || '').replace(/"/g, '""')}"`,
          `"${String((it.partName || '') + ' (' + (it.description || '') + ')').replace(/"/g, '""')}"`,
          it.qty,
          `"${String(r.reason || '').replace(/"/g, '""')}"`,
          `"${String(r.supervisorName || '').replace(/"/g, '""')}"`,
          `"${String(r.status || '').replace(/"/g, '""')}"`,
          `"${String(r.waStatus || '').replace(/"/g, '""')}"`
        ].join(','));
      });
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[hdr.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `HISTORY_PERMINTAAN_SPAREPART_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  // =========================================================================
  // 6. KOMPONEN UI & LAYOUT COMPACT ENTERPRISE (SAP FIORI HIGH-DENSITY)
  // =========================================================================
  function getSpNavMenus() {
    return SP_SUBMENUS_META.filter(m => canSpMenu(m.id));
  }

  function spMenuLabelById(id, fallback) {
    const map = {
      sp_ai: 'menuSpAi',
      sp_catalog: 'menuSpCatalog',
      sp_history: 'menuSpHistory',
      sp_admin: 'menuSpAdmin'
    };
    const k = map[id];
    if (k && SP.copy && SP.copy[k]) return SP.copy[k];
    return state.menuCms?.subMenus?.[id]?.label || fallback;
  }
  function spMenuDescById(id, fallback) {
    const map = {
      sp_ai: 'descSpAi',
      sp_catalog: 'descSpCatalog',
      sp_history: 'descSpHistory',
      sp_admin: 'descSpAdmin'
    };
    const k = map[id];
    if (k && SP.copy && SP.copy[k]) return SP.copy[k];
    return state.menuCms?.subMenus?.[id]?.desc || fallback;
  }

  function wrapSparepartShell(activeView, innerHtml) {
    const menus = getSpNavMenus();
    const cartCount = SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0);
    const dupWarn = isAdminNS() && (SP.config.duplicateMids || []).length > 0;

    return `
      <div class="sp-shell-root space-y-2 pb-14 lg:pb-3">
        <!-- Compact Single-Strip Segmented Tab Bar (Hemat Ruang Vertikal di HP) -->
        <div class="sap-card rounded-lg px-2 py-1.5 flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1 overflow-x-auto sp-no-scrollbar min-w-0 flex-1">
            ${menus.map(m => {
              const isAct = activeView === m.id;
              const customLbl = spMenuLabelById(m.id, m.label);
              const isCat = m.id === 'sp_catalog';
              return `
                <button type="button" onclick="navigateTo('${m.id}')"
                  class="px-2.5 py-1.5 rounded-md text-[11px] font-bold whitespace-nowrap flex items-center gap-1 transition shrink-0 ${isAct ? 'sap-shell text-white shadow-sm' : 'text-[#354A5F] hover:bg-[#F3F5F7]'}">
                  ${svgIcon(m.icon, 'w-3.5 h-3.5 shrink-0')}
                  <span>${escapeHtml(customLbl)}</span>
                  ${isCat ? `<span id="spNavCartBadge" class="${cartCount > 0 ? '' : 'hidden'} px-1.5 py-0.2 rounded-full bg-[#E9730C] text-white text-[9px] font-extrabold tabular-nums leading-tight">${cartCount}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>
          <div class="flex items-center gap-1.5 shrink-0 pl-1 border-l border-[#E5E9EF]">
            ${isAdminNS() ? `<button type="button" onclick="SP.ui.adminSubTab='copy'; navigateTo('sp_admin');" title="Setting Display & Teks Admin" class="px-2 py-1 rounded bg-[#E8F7FA] text-[#007799] border border-[#BAE6FD] text-[10px] font-bold whitespace-nowrap shrink-0">⚙ Display &amp; Teks</button>` : ''}
            <span class="text-[10px] text-[#6A6D70] whitespace-nowrap"><strong class="text-brand tabular-nums">${getActiveParts().length}</strong> MID</span>
            ${SP.config.masterCsvUrl ? `<button type="button" onclick="spSyncMasterFromGSheet(false)" title="Sync Google Sheets" class="px-2 py-1 rounded bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD] text-[10px] font-bold shrink-0">↻</button>` : ''}
          </div>
        </div>

        ${dupWarn ? `
          <div class="bg-[#FDECEC] border border-[#F5B7B7] rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-[#BB0000]">
            <div class="min-w-0 truncate"><strong>⚠ Duplikat MID:</strong> <code class="font-mono font-bold">${escapeHtml(SP.config.duplicateMids.join(', '))}</code></div>
            <button type="button" onclick="SP.ui.adminSubTab='master'; navigateTo('sp_admin');" class="px-2 py-0.5 rounded bg-[#BB0000] text-white text-[10px] font-bold shrink-0">Cek</button>
          </div>
        ` : ''}

        <div class="w-full max-w-full min-w-0">${innerHtml}</div>
      </div>
    `;
  }

  function renderPartPhotoHtml(part, cls = 'w-11 h-11') {
    const src = part.photoUrl ? part.photoUrl : makeSpPlaceholderSvg(part.mid, part.partName);
    return `
      <img src="${escapeAttr(src)}"
        alt="MID ${escapeAttr(part.mid)}"
        loading="lazy"
        onerror="spFallbackImg(this, '${escapeAttr(part.mid)}', '${escapeAttr(part.partName)}')"
        onclick="viewPhotoLightbox(this.src, 'MID ${escapeAttr(part.mid)} — ${escapeAttr(part.partName)}')"
        class="${cls} object-cover rounded-md border border-[#DDE2E7] bg-[#F8FAFC] cursor-zoom-in shrink-0" />
    `;
  }

  // Halaman Launcher Sparepart (sp_menu) — Compact KPI Strip + 2-Column Grid di HP
  function viewSpLauncher() {
    const menus = getSpNavMenus();
    const myHist = getVisibleHistoryForCurrentUser();
    const failedWa = myHist.filter(r => r.waStatus === 'GAGAL').length;

    return wrapSparepartShell('sp_menu', `
      <div class="space-y-2.5">
        <div class="grid grid-cols-4 gap-1.5 sm:gap-2.5">
          <div class="sap-card rounded-lg px-2.5 py-2 min-w-0">
            <div class="text-[10px] text-[#6A6D70] font-semibold truncate">MID Aktif</div>
            <div class="text-base sm:text-xl font-extrabold text-brand tabular-nums leading-tight mt-0.5">${getActiveParts().length}</div>
          </div>
          <div class="sap-card rounded-lg px-2.5 py-2 min-w-0">
            <div class="text-[10px] text-[#6A6D70] font-semibold truncate">Dipilih</div>
            <div class="text-base sm:text-xl font-extrabold text-[#E9730C] tabular-nums leading-tight mt-0.5">${SP.cart.length}</div>
          </div>
          <div class="sap-card rounded-lg px-2.5 py-2 min-w-0">
            <div class="text-[10px] text-[#6A6D70] font-semibold truncate">History</div>
            <div class="text-base sm:text-xl font-extrabold text-[#107E3E] tabular-nums leading-tight mt-0.5">${myHist.length}</div>
          </div>
          <div class="sap-card rounded-lg px-2.5 py-2 min-w-0">
            <div class="text-[10px] text-[#6A6D70] font-semibold truncate">WA Retry</div>
            <div class="text-base sm:text-xl font-extrabold ${failedWa > 0 ? 'text-[#BB0000]' : 'text-[#354A5F]'} tabular-nums leading-tight mt-0.5">${failedWa}</div>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
          ${menus.map(m => {
            const lbl = spMenuLabelById(m.id, m.label);
            const dsc = spMenuDescById(m.id, m.desc);
            return `
              <button type="button" onclick="navigateTo('${m.id}')" class="sap-card rounded-xl p-2.5 sm:p-3.5 text-left flex flex-col gap-1.5 hover:border-[#0A6ED1] active:scale-[0.98] transition min-w-0">
                <div class="w-8 h-8 sm:w-10 sm:h-10 rounded-lg ${m.tint} flex items-center justify-center shrink-0">${svgIcon(m.icon, 'w-4 h-4 sm:w-5 sm:h-5')}</div>
                <div class="min-w-0">
                  <div class="font-bold text-[11px] sm:text-xs text-[#22262A] leading-tight sp-clamp-1">${escapeHtml(lbl)}</div>
                  <div class="text-[10px] sm:text-[11px] text-[#6A6D70] leading-tight mt-0.5 sp-clamp-2">${escapeHtml(dsc)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `);
  }

  // SUB-MENU 1: AI SPAREPART (COMPACT CHAT + DENSE PART CARDS)
  function renderAiChatMessagesInnerHtml() {
    const activeMap = new Map(getActiveParts().map(p => [String(p.mid), p]));
    return SP.chat.map(msg => {
      if (msg.role === 'user') {
        return `
          <div class="flex justify-end">
            <div class="max-w-[85%] sm:max-w-md btn-brand text-white rounded-xl rounded-tr-xs px-2.5 py-1.5 text-[11.5px] leading-snug shadow-sm break-words">
              ${escapeHtml(msg.text)}
            </div>
          </div>
        `;
      }
      const resolvedCards = (msg.cards || []).map(mid => activeMap.get(String(mid))).filter(Boolean);
      return `
        <div class="flex justify-start min-w-0">
          <div class="w-full min-w-0 space-y-1.5">
            <div class="inline-block max-w-full rounded-xl rounded-tl-xs px-2.5 py-1.5 text-[11.5px] leading-snug border break-words ${msg.notFound ? 'bg-[#FEF3E8] border-[#FAD4B4] text-[#B45309] font-bold' : 'bg-white border-[#DDE2E7] text-[#22262A]'}">
              ${escapeHtml(msg.text)}
            </div>
            ${resolvedCards.length ? `
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 sm:gap-2">
                ${resolvedCards.map(p => `
                  <div class="sap-card rounded-lg p-2 flex items-center gap-2 bg-white min-w-0">
                    ${renderPartPhotoHtml(p, 'w-11 h-11 sm:w-12 sm:h-12')}
                    <div class="min-w-0 flex-1 leading-tight">
                      <div class="flex items-center gap-1 flex-wrap">
                        <span class="px-1.5 py-0.5 rounded bg-[#EBF4FD] text-brand font-mono font-extrabold text-[10px]">${escapeHtml(p.mid)}</span>
                        <span class="text-[9.5px] font-semibold text-[#556B82] bg-[#F3F5F7] px-1.5 py-0.5 rounded truncate max-w-[125px]">${escapeHtml(p.machine)}</span>
                      </div>
                      <div class="font-bold text-[11.5px] text-[#22262A] mt-0.5 sp-clamp-1" title="${escapeAttr(p.partName)}">${escapeHtml(p.partName)}</div>
                      <div class="text-[10.5px] text-[#6A6D70] sp-clamp-1">${escapeHtml(p.description)}</div>
                    </div>
                    ${canSpAction('sp_act_request') ? `
                      <button type="button" onclick="spPickFromAiToRequest('${escapeAttr(p.mid)}')"
                        class="px-2 py-1.5 rounded-md btn-brand text-[10.5px] font-bold shrink-0">
                        + Pilih
                      </button>
                    ` : ''}
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function viewSpAiAssistant() {
    const samplePrompts = [
      'Part mesin 3M?',
      'MID rotary APL-4S',
      'Part standar APK?',
      'Part mesin In List?'
    ];

    return wrapSparepartShell('sp_ai', `
      <div class="sap-card rounded-xl overflow-hidden flex flex-col w-full max-w-full min-w-0">
        <div class="px-3 py-2 bg-[#F8FAFC] border-b flex items-center justify-between gap-2 min-w-0">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-7 h-7 rounded-lg bg-[#E8F7FA] text-[#007799] flex items-center justify-center shrink-0">${svgIcon('bot', 'w-4 h-4')}</div>
            <div class="min-w-0 leading-tight">
              <div class="font-bold text-xs text-[#22262A] truncate">${escapeHtml(spCopyText('aiHeaderTitle'))}</div>
              <div class="text-[10px] text-[#6A6D70] truncate">${escapeHtml(spCopyText('aiHeaderSubtitle', { count: getActiveParts().length }))}</div>
            </div>
          </div>
          <button type="button" onclick="spClearChat()" class="px-2 py-1 rounded border bg-white text-[10px] font-semibold text-[#6A6D70] hover:text-[#BB0000] shrink-0">Reset</button>
        </div>

        <div class="px-2.5 py-1.5 bg-[#F3F5F7] border-b flex items-center gap-1 overflow-x-auto sp-no-scrollbar min-w-0">
          <span class="text-[9.5px] font-bold uppercase text-[#556B82] shrink-0">Cepat:</span>
          ${samplePrompts.map(q => `
            <button type="button" onclick="spAskAi(null, '${escapeAttr(q)}')"
              class="px-2 py-0.5 rounded-full bg-white border border-[#DDE2E7] hover:border-[#0A6ED1] text-[10.5px] font-medium text-[#354A5F] whitespace-nowrap shrink-0">
              ${escapeHtml(q)}
            </button>
          `).join('')}
        </div>

        <div id="spChatScrollBox" class="p-2.5 sm:p-3.5 space-y-2.5 overflow-y-auto max-h-[58vh] min-h-[260px] bg-[#FAFBFC] w-full min-w-0">
          ${renderAiChatMessagesInnerHtml()}
        </div>

        <form onsubmit="spAskAi(event)" class="p-2 bg-white border-t flex gap-1.5 min-w-0">
          <input id="spAiInput" type="text" autocomplete="off"
            placeholder="Ketik MID, nama part, atau mesin..."
            class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs flex-1 min-w-0" />
          <button type="submit" class="px-3 py-1.5 rounded-lg btn-brand text-[11px] font-bold shrink-0">Tanya</button>
        </form>
      </div>
    `);
  }

  // SUB-MENU 2: PENCARIAN & PERMINTAAN SPAREPART (HIGH-DENSITY COMPACT LIST: 6–8 PART TERLIHAT SEKALIGUS DI HP!)
  function getFilteredCatalogParts() {
    const active = getActiveParts();
    const q = (SP.ui.searchQuery || '').toLowerCase().trim();
    const mFilter = SP.ui.machineFilter || 'ALL';

    const filtered = active.filter(p => {
      if (mFilter !== 'ALL') {
        const pMachs = String(p.machine || '').split(/[;,]+/).map(s => s.trim().toUpperCase());
        if (!pMachs.includes(mFilter.toUpperCase())) return false;
      }
      if (!q) return true;
      const hay = `${p.mid} ${p.partName} ${p.description} ${p.machine}`.toLowerCase();
      return q.split(/\s+/).every(tok => hay.includes(tok));
    });
    return { active, filtered };
  }

  window.spLoadMoreCatalog = function (step = 100) {
    SP.ui.catalogLimit = (Number(SP.ui.catalogLimit) || 60) + step;
    refreshCatalogPartialDom();
  };
  window.spShowAllCatalog = function (total) {
    SP.ui.catalogLimit = Math.max(total || 10000, 10000);
    refreshCatalogPartialDom();
  };
  window.spLoadMoreMaster = function (step = 120) {
    SP.ui.masterLimit = (Number(SP.ui.masterLimit) || 80) + step;
    const box = document.getElementById('spAdminMasterResultsBox');
    if (box) box.innerHTML = renderAdminMasterListInnerHtml();
  };

  function renderCatalogResultsInnerHtml(filtered) {
    const inCartMap = new Map(SP.cart.map(c => [String(c.mid), c.qty]));

    if (filtered.length === 0) {
      return `
        <div class="sap-card rounded-lg p-5 text-center text-xs text-[#6A6D70] font-semibold">
          Sparepart tidak ditemukan dalam database Sparepart STD PT Jepang.
        </div>
      `;
    }

    // Mode Kartu Compact: Horizontal rapat di HP (foto 44x44 di kiri, info 2 baris padat di tengah, tombol Pilih langsung di kanan!)
    if (SP.ui.viewMode === 'CARD') {
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
          ${filtered.slice(0, SP.ui.catalogLimit || 60).map(p => {
            const pickedQty = inCartMap.get(String(p.mid)) || 0;
            return `
              <div class="sap-card rounded-lg px-2.5 py-2 flex items-center gap-2.5 min-w-0 ${pickedQty > 0 ? 'border-[#0A6ED1] bg-[#F5FAFF]' : 'bg-white'}">
                ${renderPartPhotoHtml(p, 'w-11 h-11 sm:w-14 sm:h-14')}
                <div class="min-w-0 flex-1 leading-tight">
                  <div class="flex items-center gap-1 flex-wrap">
                    <span class="px-1.5 py-0.5 rounded bg-[#EBF4FD] text-brand font-mono font-extrabold text-[10px]">MID ${escapeHtml(p.mid)}</span>
                    <span class="text-[9.5px] font-semibold text-[#354A5F] bg-[#F3F5F7] px-1.5 py-0.5 rounded truncate max-w-[130px]">${escapeHtml(p.machine)}</span>
                  </div>
                  <div class="font-bold text-[12px] text-[#22262A] mt-0.5 sp-clamp-1" title="${escapeAttr(p.partName)}">${escapeHtml(p.partName)}</div>
                  <div class="text-[10.5px] text-[#6A6D70] sp-clamp-1">${escapeHtml(p.description)}</div>
                </div>
                ${canSpAction('sp_act_request') ? `
                  <div class="shrink-0 flex flex-col items-end gap-1">
                    ${pickedQty > 0 ? `
                      <div class="flex items-center gap-0.5">
                        <button type="button" onclick="spStepCartQty('${escapeAttr(p.mid)}', -1)" class="w-6 h-6 rounded border bg-white text-xs font-extrabold flex items-center justify-center">-</button>
                        <span class="min-w-[22px] text-center font-extrabold text-[11px] text-brand tabular-nums">${pickedQty}</span>
                        <button type="button" onclick="spStepCartQty('${escapeAttr(p.mid)}', 1)" class="w-6 h-6 rounded btn-brand text-xs font-extrabold flex items-center justify-center">+</button>
                      </div>
                    ` : `
                      <button type="button" onclick="spAddToCart('${escapeAttr(p.mid)}')"
                        class="px-2.5 py-1.5 rounded-md btn-brand text-[11px] font-bold active:scale-95 transition whitespace-nowrap">
                        + Pilih
                      </button>
                    `}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
        ${filtered.length > (SP.ui.catalogLimit || 60) ? `
          <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] border rounded-lg px-3 py-2 text-[11px]">
            <span class="text-[#556B82]">Menampilkan <strong>${Math.min(filtered.length, SP.ui.catalogLimit || 60)}</strong> dari <strong>${filtered.length}</strong> part</span>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="spLoadMoreCatalog(100)" class="px-3 py-1 rounded-md btn-brand font-bold">↓ Tampilkan 100 Lagi</button>
              <button type="button" onclick="spShowAllCatalog(${filtered.length})" class="px-2.5 py-1 rounded-md border bg-white text-[#354A5F] font-bold">Semua (${filtered.length})</button>
            </div>
          </div>
        ` : ''}
      `;
    }

    // Mode Tabel Ultra-Padat (Ultra-Compact List di HP & Tabel Standar di Desktop)
    return `
      <div class="sap-card rounded-lg overflow-hidden min-w-0">
        <div class="sm:hidden divide-y divide-[#ECEFF3]">
          ${filtered.slice(0, SP.ui.catalogLimit || 60).map(p => {
            const pickedQty = inCartMap.get(String(p.mid)) || 0;
            return `
              <div class="px-2.5 py-1.5 flex items-center gap-2 min-w-0 ${pickedQty > 0 ? 'bg-[#F5FAFF]' : 'bg-white'}">
                ${renderPartPhotoHtml(p, 'w-9 h-9')}
                <div class="min-w-0 flex-1 leading-tight">
                  <div class="flex items-center gap-1">
                    <span class="font-mono font-extrabold text-[10px] text-brand">${escapeHtml(p.mid)}</span>
                    <span class="text-[9.5px] text-[#6A6D70] truncate">• ${escapeHtml(p.machine)}</span>
                  </div>
                  <div class="font-bold text-[11.5px] text-[#22262A] sp-clamp-1">${escapeHtml(p.partName)}</div>
                </div>
                ${canSpAction('sp_act_request') ? `
                  <button type="button" onclick="spAddToCart('${escapeAttr(p.mid)}')"
                    class="px-2 py-1 rounded ${pickedQty > 0 ? 'bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]' : 'btn-brand'} text-[10.5px] font-bold shrink-0">
                    ${pickedQty > 0 ? `${pickedQty} +` : '+ Pilih'}
                  </button>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>

        <div class="hidden sm:block overflow-x-auto w-full">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#F5F6F7] border-b text-[10.5px] uppercase text-[#556B82]">
              <tr><th class="py-2 px-2.5">Foto</th><th class="py-2 px-2.5">MID</th><th class="py-2 px-2.5">Nama &amp; Deskripsi</th><th class="py-2 px-2.5">Mesin</th><th class="py-2 px-2.5 text-right">Aksi</th></tr>
            </thead>
            <tbody class="divide-y">
              ${filtered.slice(0, SP.ui.catalogLimit || 60).map(p => {
                const pickedQty = inCartMap.get(String(p.mid)) || 0;
                return `
                  <tr class="hover:bg-[#F8FAFC]">
                    <td class="py-1.5 px-2.5">${renderPartPhotoHtml(p, 'w-10 h-10')}</td>
                    <td class="py-1.5 px-2.5 font-mono font-bold text-brand whitespace-nowrap">${escapeHtml(p.mid)}</td>
                    <td class="py-1.5 px-2.5 min-w-0"><div class="font-bold text-[#22262A] leading-tight">${escapeHtml(p.partName)}</div><div class="text-[11px] text-[#6A6D70] leading-tight">${escapeHtml(p.description)}</div></td>
                    <td class="py-1.5 px-2.5 text-[11px] font-semibold max-w-[180px] truncate">${escapeHtml(p.machine)}</td>
                    <td class="py-1.5 px-2.5 text-right whitespace-nowrap">
                      ${canSpAction('sp_act_request') ? `
                        <button type="button" onclick="spAddToCart('${escapeAttr(p.mid)}')" class="px-2.5 py-1 rounded-md ${pickedQty > 0 ? 'bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]' : 'btn-brand'} text-[11px] font-bold">
                          ${pickedQty > 0 ? `Dipilih (${pickedQty}) +` : '+ Pilih'}
                        </button>
                      ` : '-'}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${filtered.length > (SP.ui.catalogLimit || 60) ? `
          <div class="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] border-t px-3 py-2 text-[11px]">
            <span class="text-[#556B82]">Menampilkan <strong>${Math.min(filtered.length, SP.ui.catalogLimit || 60)}</strong> dari <strong>${filtered.length}</strong> part</span>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="spLoadMoreCatalog(100)" class="px-3 py-1 rounded-md btn-brand font-bold">↓ Tampilkan 100 Lagi</button>
              <button type="button" onclick="spShowAllCatalog(${filtered.length})" class="px-2.5 py-1 rounded-md border bg-white text-[#354A5F] font-bold">Semua (${filtered.length})</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderCartFormInnerHtml() {
    const sup = getSelectedOrDefaultSupervisor(state.currentUser);
    const totalQty = SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0);
    return `
      <div class="px-3 py-2 sap-shell text-white flex items-center justify-between gap-2">
        <span class="font-bold text-xs truncate">Form Permintaan Sparepart</span>
        <span class="px-2 py-0.5 rounded-full bg-white/15 text-[10.5px] font-bold tabular-nums shrink-0">${SP.cart.length} Item (${totalQty})</span>
      </div>
      <form onsubmit="spOpenConfirmSummary(event)" class="p-3 space-y-2.5 text-xs">
        <div class="bg-[#F8FAFC] border rounded-lg px-2.5 py-2 text-[10.5px] space-y-1.5 min-w-0">
          <div class="truncate">Pemohon: <strong>${escapeHtml(state.currentUser.idUser)}</strong> (${escapeHtml(state.currentUser.grup)})</div>
          <div>
            <label class="block font-bold text-[10px] text-[#354A5F] mb-1">Atasan WA (STAFF / ADMIN) *</label>
            <select id="spSideSupSelect" required onchange="spOnSelectSupervisor(this.value)" class="sap-input sp-mobile-input px-2 py-1 text-[11px] font-semibold w-full">
              ${renderSupervisorSelectOptionsHtml(sup.supervisorName)}
            </select>
          </div>
        </div>

        ${SP.cart.length === 0 ? `
          <div class="border border-dashed border-[#DDE2E7] rounded-lg p-3.5 text-center text-[#6A6D70] text-[11px]">
            Ketuk <strong>+ Pilih</strong> pada sparepart di daftar untuk mengajukan permintaan.
          </div>
        ` : `
          <div class="divide-y border rounded-lg max-h-52 overflow-y-auto bg-white">
            ${SP.cart.map(it => `
              <div class="px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0">
                <div class="min-w-0 flex-1 leading-tight">
                  <div class="font-mono font-bold text-brand text-[10px]">${escapeHtml(it.mid)}</div>
                  <div class="font-bold text-[#22262A] sp-clamp-1 text-[11px]">${escapeHtml(it.partName)}</div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="spStepCartQty('${escapeAttr(it.mid)}', -1)" class="w-6 h-6 rounded border bg-[#F8FAFC] font-extrabold text-xs flex items-center justify-center">-</button>
                  <input type="number" min="1" max="9999" value="${it.qty}"
                    onchange="spUpdateCartQty('${escapeAttr(it.mid)}', this.value)"
                    class="sap-input sp-mobile-input w-10 px-1 py-0.5 text-center font-bold tabular-nums text-[11px]" />
                  <button type="button" onclick="spStepCartQty('${escapeAttr(it.mid)}', 1)" class="w-6 h-6 rounded border bg-[#F8FAFC] font-extrabold text-xs flex items-center justify-center">+</button>
                  <button type="button" onclick="spRemoveFromCart('${escapeAttr(it.mid)}')" class="text-[#BB0000] font-bold px-1 py-0.5 hover:bg-[#FDECEC] rounded">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}

        <div>
          <label class="block font-bold text-[11px] text-[#354A5F] mb-1">Alasan / Keperluan Permintaan *</label>
          <textarea id="spReqReasonInput" required rows="2"
            oninput="SP.ui.requestReason=this.value; const m=document.getElementById('spModalReasonInput'); if(m) m.value=this.value;"
            placeholder="Contoh: Penggantian part aus mesin APL4S 21 8L..."
            class="sap-input sp-mobile-input p-2 text-xs">${escapeHtml(SP.ui.requestReason)}</textarea>
        </div>

        <button type="submit" ${SP.cart.length === 0 ? 'disabled' : ''}
          class="w-full py-2.5 rounded-lg font-bold text-xs uppercase tracking-wide shadow ${SP.cart.length === 0 ? 'bg-slate-200 text-slate-500 cursor-not-allowed' : 'bg-[#107E3E] hover:bg-[#0D6832] text-white'}">
          Ringkasan &amp; Konfirmasi Permintaan
        </button>
      </form>
    `;
  }

  function renderMobileFloatingCartBarInnerHtml() {
    if (SP.cart.length === 0) return '';
    const totalQty = SP.cart.reduce((a, b) => a + (Number(b.qty) || 1), 0);
    return `
      <div class="lg:hidden fixed bottom-2.5 left-3 right-3 z-30 sap-shell text-white rounded-xl px-3 py-2 shadow-2xl border border-white/20 flex items-center justify-between gap-2">
        <div class="min-w-0 leading-tight">
          <div class="text-[11.5px] font-extrabold truncate">${SP.cart.length} Part Dipilih (Qty: ${totalQty})</div>
          <div class="text-[10px] text-slate-300 truncate">Ketuk lanjut untuk isi alasan &amp; kirim</div>
        </div>
        <button type="button" onclick="spScrollToForm()" class="px-2.5 py-1.5 rounded-lg bg-[#107E3E] text-white text-[11px] font-bold shrink-0 shadow">
          Ajukan ↓
        </button>
      </div>
    `;
  }

  function viewSpCatalogAndRequest() {
    const { active, filtered } = getFilteredCatalogParts();
    const mFilter = SP.ui.machineFilter || 'ALL';

    const uniqMachines = [...new Set(
      active.flatMap(p => String(p.machine || 'UMUM').split(/[;,]+/).map(s => s.trim()).filter(Boolean))
    )].sort();
    const machineOptions = ['ALL', ...uniqMachines];

    return wrapSparepartShell('sp_catalog', `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start min-w-0 w-full">
        <!-- Kolom Kiri: Toolbar Pencarian 1 Blok Ringkas + Daftar Part -->
        <div class="lg:col-span-8 space-y-2 min-w-0 w-full">
          <div class="sap-card rounded-lg p-2.5 space-y-1.5 min-w-0">
            <div class="flex gap-1.5 items-center min-w-0">
              <div class="relative flex-1 min-w-0">
                <input id="spCatalogSearchInput" type="search" autocomplete="off"
                  value="${escapeAttr(SP.ui.searchQuery)}"
                  oninput="spOnCatalogSearch(this.value)"
                  placeholder="Cari MID, Nama Part, Deskripsi, Mesin..."
                  class="sap-input sp-mobile-input pl-2.5 pr-7 py-1.5 text-xs w-full" />
                <button id="spCatalogClearBtn" type="button" onclick="spClearCatalogSearch()"
                  class="${SP.ui.searchQuery ? '' : 'hidden'} absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center">
                  ✕
                </button>
              </div>
              <div class="flex border rounded-md overflow-hidden shrink-0">
                <button id="spBtnModeCard" type="button" onclick="spSetCatalogViewMode('CARD')" class="px-2 py-1.5 text-[10.5px] font-bold ${SP.ui.viewMode === 'CARD' ? 'bg-[#354A5F] text-white' : 'bg-white text-[#6A6D70]'}">Kartu</button>
                <button id="spBtnModeTable" type="button" onclick="spSetCatalogViewMode('TABLE')" class="px-2 py-1.5 text-[10.5px] font-bold ${SP.ui.viewMode === 'TABLE' ? 'bg-[#354A5F] text-white' : 'bg-white text-[#6A6D70]'}">Baris</button>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 min-w-0">
              <select onchange="spOnMachineFilter(this.value)" class="sap-input sp-mobile-input px-2 py-1 text-[11px] font-semibold flex-1 min-w-0 max-w-[230px]">
                ${machineOptions.map(m => {
                  const shortLbl = m.length > 28 ? m.slice(0, 28) + '...' : m;
                  return `<option value="${escapeAttr(m)}" ${mFilter === m ? 'selected' : ''}>${m === 'ALL' ? 'Semua Mesin (' + active.length + ')' : escapeHtml(shortLbl)}</option>`;
                }).join('')}
              </select>
              <div id="spCatalogCountInfo" class="text-[10.5px] text-[#6A6D70] truncate text-right">
                <strong>${filtered.length}</strong>/${active.length} part
              </div>
            </div>
          </div>

          <div id="spCatalogListContainer" class="min-w-0 w-full">
            ${renderCatalogResultsInnerHtml(filtered)}
          </div>
        </div>

        <!-- Kolom Kanan: Form Permintaan -->
        <div id="spRequestFormSection" class="lg:col-span-4 min-w-0 w-full lg:sticky lg:top-16">
          <div id="spCartPanelContainer" class="sap-card rounded-xl overflow-hidden min-w-0">
            ${renderCartFormInnerHtml()}
          </div>
        </div>
      </div>

      <div id="spMobileCartFloatBar">${renderMobileFloatingCartBarInnerHtml()}</div>
    `);
  }

  // SUB-MENU 3: HISTORY PERMINTAAN SPAREPART (COMPACT CARDS)
  function spWaBadgeHtml(waSt) {
    if (waSt === 'TERKIRIM') return `<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD] whitespace-nowrap">WA OK</span>`;
    if (waSt === 'GAGAL') return `<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[#FDECEC] text-[#BB0000] border border-[#F5B7B7] whitespace-nowrap">WA Gagal</span>`;
    return `<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[#FEF3E8] text-[#E9730C] border border-[#FAD4B4] whitespace-nowrap">${escapeHtml(waSt || 'Pending')}</span>`;
  }

  function spReqStatusBadgeHtml(st) {
    const up = String(st || '').toUpperCase();
    if (up.includes('DISETUJUI') || up.includes('SELESAI')) return `<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[#EAF8F0] text-[#107E3E] border border-[#BAE8CD]">${escapeHtml(st)}</span>`;
    if (up.includes('DITOLAK')) return `<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[#FDECEC] text-[#BB0000] border border-[#F5B7B7]">${escapeHtml(st)}</span>`;
    return `<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[#EBF4FD] text-brand border border-[#B3D7FF]">${escapeHtml(st || 'Terkirim ke Atasan')}</span>`;
  }

  window.spOpenRequestDetailModal = function (reqNo) {
    const r = getVisibleHistoryForCurrentUser().find(x => x.reqNo === reqNo);
    if (!r) return;
    const u = state.currentUser;
    const canFollowUp = isAdminNS(u) || ((r.supervisorName === u.idUser || r.supervisorId === u.idUser) && canSpAction('sp_act_approve_status'));
    const canRetry = r.waStatus === 'GAGAL' && (isAdminNS(u) || canSpAction('sp_act_retry_wa'));

    document.getElementById('actionModalContent').innerHTML = `
      <div class="px-3.5 py-2.5 sap-shell text-white flex justify-between items-center text-xs font-bold">
        <span class="truncate pr-2">Detail Permintaan — ${escapeHtml(r.reqNo)}</span>
        <button type="button" onclick="closeActionModal()" class="px-2 shrink-0">✕</button>
      </div>
      <div class="p-3.5 space-y-2.5 text-xs">
        <div class="grid grid-cols-2 gap-1.5 bg-[#F8FAFC] border rounded-lg p-2.5 text-[11px]">
          <div><span class="text-[9.5px] text-[#6A6D70] block">No. Permintaan</span><strong class="font-mono text-brand">${escapeHtml(r.reqNo)}</strong></div>
          <div><span class="text-[9.5px] text-[#6A6D70] block">Tanggal</span><strong>${fmtDate(r.createdAt)}</strong></div>
          <div><span class="text-[9.5px] text-[#6A6D70] block">Pemohon</span><strong class="break-words">${escapeHtml(r.requesterName)}</strong></div>
          <div><span class="text-[9.5px] text-[#6A6D70] block">ID / Grup</span><strong>${escapeHtml(r.requesterId)} (${escapeHtml(r.requesterGrup)})</strong></div>
          <div><span class="text-[9.5px] text-[#6A6D70] block">Atasan</span><strong class="break-words">${escapeHtml(r.supervisorName)}</strong></div>
          <div><span class="text-[9.5px] text-[#6A6D70] block">Notifikasi WA</span>${spWaBadgeHtml(r.waStatus)}</div>
        </div>

        ${r.waNote ? `<div class="text-[10.5px] px-2.5 py-1.5 rounded break-words ${r.waStatus === 'GAGAL' ? 'bg-[#FDECEC] text-[#BB0000]' : 'bg-[#EAF8F0] text-[#107E3E]'}"><strong>Log WA:</strong> ${escapeHtml(r.waNote)}</div>` : ''}

        <div class="border rounded-lg overflow-hidden">
          <div class="bg-[#F5F6F7] px-2.5 py-1.5 font-bold text-[10.5px] border-b">Daftar Sparepart (${(r.items || []).length} Jenis • Qty: ${r.totalQty || 0})</div>
          <div class="divide-y max-h-48 overflow-y-auto">
            ${(r.items || []).map(it => `
              <div class="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <div class="min-w-0 flex-1 leading-tight">
                  <div class="font-mono font-bold text-brand text-[10px]">MID: ${escapeHtml(it.mid)}</div>
                  <div class="font-bold text-[11.5px] text-[#22262A] break-words">${escapeHtml(it.partName)}</div>
                  <div class="text-[10px] text-[#6A6D70] break-words">${escapeHtml(it.description)}</div>
                </div>
                <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-extrabold tabular-nums text-[11px] shrink-0">x${it.qty}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-[#FEF3E8] border border-[#FAD4B4] rounded-lg px-2.5 py-2">
          <div class="text-[9.5px] font-bold uppercase text-[#E9730C]">Alasan Permintaan:</div>
          <div class="text-[11px] text-[#22262A] break-words">${escapeHtml(r.reason)}</div>
        </div>

        ${canFollowUp ? `
          <div class="border-t pt-2 space-y-1">
            <div class="text-[10.5px] font-bold text-[#354A5F]">Tindak Lanjut Atasan / Admin:</div>
            <div class="grid grid-cols-3 gap-1.5">
              <button type="button" onclick="spUpdateRequestStatus('${escapeAttr(r.reqNo)}', 'Disetujui Atasan'); closeActionModal();" class="py-1.5 rounded-md bg-[#107E3E] text-white font-bold text-[11px]">✓ Setujui</button>
              <button type="button" onclick="spUpdateRequestStatus('${escapeAttr(r.reqNo)}', 'Diproses Gudang'); closeActionModal();" class="py-1.5 rounded-md btn-brand font-bold text-[11px]">Diproses</button>
              <button type="button" onclick="spUpdateRequestStatus('${escapeAttr(r.reqNo)}', 'Ditolak / Revisi'); closeActionModal();" class="py-1.5 rounded-md border border-[#BB0000] text-[#BB0000] font-bold text-[11px]">Tolak</button>
            </div>
          </div>
        ` : ''}

        ${canRetry ? `
          <button type="button" onclick="closeActionModal(); spRetryWhatsApp('${escapeAttr(r.reqNo)}');" class="w-full py-2 rounded-lg bg-[#E9730C] text-white font-bold text-[11px]">
            ↻ Kirim Ulang Notifikasi WhatsApp
          </button>
        ` : ''}
      </div>
    `;
    document.getElementById('actionModal').classList.remove('hidden');
  };

  function renderHistoryRowsInnerHtml(rows) {
    if (rows.length === 0) {
      return `<div class="p-6 text-center text-xs text-[#6A6D70]">Belum ada riwayat Permintaan Sparepart.</div>`;
    }
    return `
      <div class="space-y-1.5">
        ${rows.map(r => {
          const canRetry = r.waStatus === 'GAGAL' && (isAdminNS() || canSpAction('sp_act_retry_wa'));
          const isRetrying = SP.ui.retryingReqNo === r.reqNo;
          return `
            <div class="border rounded-lg px-2.5 py-2 bg-white hover:bg-[#FAFBFC] space-y-1 text-xs min-w-0">
              <div class="flex items-center justify-between gap-1.5 flex-wrap">
                <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                  <span class="font-mono font-extrabold text-xs text-brand">${escapeHtml(r.reqNo)}</span>
                  <span class="text-[10px] text-[#6A6D70]">${fmtDate(r.createdAt)}</span>
                  ${spReqStatusBadgeHtml(r.status)}
                  ${spWaBadgeHtml(r.waStatus)}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  ${canRetry ? `
                    <button type="button" ${isRetrying ? 'disabled' : ''} onclick="spRetryWhatsApp('${escapeAttr(r.reqNo)}')"
                      class="px-2 py-0.5 rounded bg-[#FEF3E8] border border-[#E9730C] text-[#E9730C] font-bold text-[10px]">
                      ${isRetrying ? '...' : '↻ WA'}
                    </button>
                  ` : ''}
                  <button type="button" onclick="spOpenRequestDetailModal('${escapeAttr(r.reqNo)}')"
                    class="px-2 py-0.5 rounded border border-[#0A6ED1] text-brand font-bold text-[10px]">
                    Detail
                  </button>
                </div>
              </div>

              <div class="text-[10.5px] text-[#556B82] flex flex-wrap gap-x-2.5 gap-y-0.5">
                <span>Pemohon: <strong class="text-[#22262A]">${escapeHtml(r.requesterName)}</strong> (${escapeHtml(r.requesterGrup)})</span>
                <span>Atasan: <strong>${escapeHtml(r.supervisorName)}</strong></span>
                <span>Total: <strong>${r.totalQty || 0} pcs</strong></span>
              </div>

              <div class="flex flex-wrap gap-1 min-w-0">
                ${(r.items || []).map(it => `
                  <span class="px-1.5 py-0.5 rounded bg-[#F3F5F7] text-[#22262A] text-[10px] truncate max-w-full">
                    <strong class="font-mono text-brand">${escapeHtml(it.mid)}</strong> ${escapeHtml(it.partName)} <strong>(x${it.qty})</strong>
                  </span>
                `).join('')}
              </div>
              <div class="text-[10.5px] text-[#6A6D70] sp-clamp-1"><strong>Alasan:</strong> ${escapeHtml(r.reason)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function viewSpHistory() {
    const rows = getFilteredHistoryRows();
    const wf = SP.ui.historyWaFilter || 'ALL';
    const isSup = isUserSupervisorOfSomeone(state.currentUser);
    const scopeLabel = isAdminNS() ? 'Mode Admin (Semua)' : isSup ? 'Mode Atasan ( Anda & Bawahan)' : 'Riwayat Milik Anda';

    return wrapSparepartShell('sp_history', `
      <div class="sap-card rounded-xl p-2.5 sm:p-3.5 space-y-2 min-w-0">
        <div class="flex items-center justify-between gap-2 border-b pb-2">
          <div class="min-w-0 leading-tight">
            <h2 id="spHistoryCountLabel" class="font-bold text-xs sm:text-sm text-[#354A5F]">History Permintaan (${rows.length})</h2>
            <p class="text-[10px] text-[#6A6D70] truncate">${escapeHtml(scopeLabel)}</p>
          </div>
          ${(canSpAction('sp_act_export') || isAdminNS()) ? `
            <button type="button" onclick="spExportHistoryCsv()" class="px-2.5 py-1 rounded-md bg-[#107E3E] text-white text-[11px] font-bold flex items-center gap-1 shrink-0">
              ${svgIcon('dl', 'w-3 h-3')} <span>CSV</span>
            </button>
          ` : ''}
        </div>

        <div class="flex flex-col sm:flex-row gap-1.5 min-w-0">
          <input type="search" autocomplete="off" value="${escapeAttr(SP.ui.historySearch)}"
            oninput="spOnHistorySearch(this.value)"
            placeholder="Cari REQ-..., MID, Part, Pemohon..."
            class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs flex-1 min-w-0" />
          <div class="grid grid-cols-3 sm:flex gap-1 shrink-0">
            ${[['ALL', 'Semua'], ['TERKIRIM', 'WA OK'], ['GAGAL', 'WA Gagal']].map(([k, lbl]) => `
              <button type="button" onclick="spSetHistoryWaFilter('${k}')"
                class="px-2 py-1 rounded-md text-[10.5px] font-bold border text-center ${wf === k ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">
                ${lbl}
              </button>
            `).join('')}
          </div>
        </div>

        <div id="spHistoryResultsContainer" class="min-w-0">
          ${renderHistoryRowsInnerHtml(rows)}
        </div>
      </div>
    `);
  }

  // SUB-MENU 4: PANEL ADMIN SPAREPART (COMPACT MOBILE + DESKTOP)
  function renderAdminMasterListInnerHtml() {
    const mq = (SP.ui.masterSearch || '').toLowerCase().trim();
    const filteredMaster = SP.master
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => !mq || `${p.mid} ${p.partName} ${p.description} ${p.machine} ${p.status}`.toLowerCase().includes(mq));

    if (!filteredMaster.length) {
      return `<div class="p-5 text-center text-xs text-[#6A6D70] border rounded-lg">Tidak ada data master yang cocok.</div>`;
    }

    return `
      <div class="md:hidden divide-y border rounded-lg bg-white overflow-hidden">
        ${filteredMaster.slice(0, SP.ui.masterLimit || 80).map(({ p, idx }) => {
          const isDup = (SP.config.duplicateMids || []).includes(p.mid);
          return `
            <div class="px-2.5 py-1.5 flex items-center gap-2 min-w-0 ${isDup ? 'bg-[#FDECEC]/40' : ''}">
              ${renderPartPhotoHtml(p, 'w-10 h-10')}
              <div class="min-w-0 flex-1 leading-tight">
                <div class="flex items-center gap-1">
                  <span class="font-mono font-extrabold text-brand text-[10px]">${escapeHtml(p.mid)} ${isDup ? '⚠' : ''}</span>
                  <span class="px-1.5 py-0.2 rounded text-[9px] font-bold ${p.status === 'AKTIF' ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-slate-200 text-slate-600'}">${escapeHtml(p.status)}</span>
                </div>
                <div class="font-bold text-[11.5px] text-[#22262A] sp-clamp-1">${escapeHtml(p.partName)}</div>
                <div class="text-[10px] text-[#6A6D70] sp-clamp-1">${escapeHtml(p.machine)} • ${escapeHtml(p.description)}</div>
              </div>
              <button type="button" onclick="spOpenPartModal(${idx})" class="px-2 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[10.5px] shrink-0">Edit</button>
            </div>
          `;
        }).join('')}
      </div>

      <div class="hidden md:block overflow-x-auto border rounded-xl max-h-[60vh] overflow-y-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead class="bg-[#F5F6F7] border-b sticky top-0 text-[10.5px] uppercase text-[#556B82]">
            <tr><th class="py-2 px-2.5">Foto</th><th class="py-2 px-2.5">MID</th><th class="py-2 px-2.5">Nama Part &amp; Deskripsi</th><th class="py-2 px-2.5">Mesin</th><th class="py-2 px-2.5">Status</th><th class="py-2 px-2.5 text-right">Aksi</th></tr>
          </thead>
          <tbody class="divide-y">
            ${filteredMaster.slice(0, SP.ui.masterLimit || 80).map(({ p, idx }) => {
              const isDup = (SP.config.duplicateMids || []).includes(p.mid);
              return `
                <tr class="hover:bg-[#F8FAFC] ${isDup ? 'bg-[#FDECEC]/50' : ''}">
                  <td class="py-1.5 px-2.5">${renderPartPhotoHtml(p, 'w-10 h-10')}</td>
                  <td class="py-1.5 px-2.5 font-mono font-bold text-brand whitespace-nowrap">${escapeHtml(p.mid)} ${isDup ? '<span class="text-[#BB0000]">⚠</span>' : ''}</td>
                  <td class="py-1.5 px-2.5"><div class="font-bold">${escapeHtml(p.partName)}</div><div class="text-[11px] text-[#6A6D70]">${escapeHtml(p.description)}</div></td>
                  <td class="py-1.5 px-2.5 font-semibold max-w-[200px] truncate">${escapeHtml(p.machine)}</td>
                  <td class="py-1.5 px-2.5"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'AKTIF' ? 'bg-[#EAF8F0] text-[#107E3E]' : 'bg-slate-200 text-slate-600'}">${escapeHtml(p.status)}</span></td>
                  <td class="py-1.5 px-2.5 text-right"><button type="button" onclick="spOpenPartModal(${idx})" class="px-2.5 py-1 rounded border border-[#0A6ED1] text-brand font-bold text-[11px]">Edit</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function viewSpAdminConfig() {
    if (!isAdminNS()) {
      return wrapSparepartShell('sp_admin', `<div class="sap-card rounded-xl p-5 text-center text-xs text-[#BB0000] font-bold">Akses khusus Admin.</div>`);
    }
    const tab = SP.ui.adminSubTab || 'gsheet';
    const supervisorCandidates = (state.users || []).filter(u => {
      const rawRole = String(u.role || '').toUpperCase().trim();
      const normRole = getNormalizedRole(u);
      return rawRole === 'STAFF' || rawRole === 'ADMIN' || normRole === 'STAFF' || normRole === 'ADMIN';
    });

    return wrapSparepartShell('sp_admin', `
      <div class="sap-card rounded-xl overflow-hidden min-w-0">
        <div class="flex border-b bg-[#F5F6F7] p-1 gap-1 overflow-x-auto sp-no-scrollbar">
          <button type="button" onclick="SP.ui.adminSubTab='gsheet'; renderCurrentView();" class="py-1.5 px-2.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${tab === 'gsheet' ? 'bg-white text-brand shadow-sm' : 'text-[#6A6D70]'}">${escapeHtml(spCopyText('adminTabGsheet'))}</button>
          <button type="button" onclick="SP.ui.adminSubTab='master'; renderCurrentView();" class="py-1.5 px-2.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${tab === 'master' ? 'bg-white text-[#107E3E] shadow-sm' : 'text-[#6A6D70]'}">${escapeHtml(spCopyText('adminTabMaster', { masterCount: SP.master.length }))}</button>
          <button type="button" onclick="SP.ui.adminSubTab='supervisors'; renderCurrentView();" class="py-1.5 px-2.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${tab === 'supervisors' ? 'bg-white text-[#5D36FF] shadow-sm' : 'text-[#6A6D70]'}">${escapeHtml(spCopyText('adminTabSupervisors'))}</button>
          <button type="button" onclick="SP.ui.adminSubTab='copy'; renderCurrentView();" class="py-1.5 px-2.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${tab === 'copy' ? 'bg-white text-[#007799] shadow-sm' : 'text-[#6A6D70]'}">${escapeHtml(spCopyText('adminTabCopy'))}</button>
        </div>

        ${tab === 'gsheet' ? `
          <form onsubmit="spSaveBackendConfig(event)" class="p-3 space-y-3 text-xs min-w-0">
            <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-lg p-2.5 space-y-2 min-w-0">
              <div class="font-bold text-brand text-[11.5px]">Struktur Google Sheets &amp; Upload Cepat CSV Master (Tembus Domain Kantor)</div>
              <div class="text-[10.5px] text-[#354A5F] leading-snug">
                Jika tombol <strong>Share</strong> Google Sheets kantor Anda dikunci IT hanya pada <strong>Restricted / WINGS GROUP</strong>, Anda tetap bisa:
                (A) memakai link <strong>File → Share → Publish to web (.csv)</strong>,
                (B) menempelkan URL <strong>Apps Script (/exec)</strong>, atau
                (C) klik <strong>Upload CSV Master</strong> di bawah agar langsung tersinkron ke semua HP via Supabase!
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <label class="px-2.5 py-1.5 rounded-md bg-[#107E3E] hover:bg-[#0D6832] text-white font-bold text-[10.5px] cursor-pointer shadow-sm inline-flex items-center gap-1">
                  <span>📂 Upload CSV Master (Sync Semua HP)</span>
                  <input type="file" accept=".csv,.txt" onchange="spUploadMasterCsvFile(event)" class="hidden" />
                </label>
                <button type="button" onclick="spDownloadGSheetTemplate('master')" class="px-2.5 py-1.5 rounded-md bg-[#354A5F] text-white font-bold text-[10.5px]">⬇ CSV Master (${SP.master.length})</button>
                <button type="button" onclick="spDownloadGSheetTemplate('history')" class="px-2.5 py-1.5 rounded-md bg-[#354A5F] text-white font-bold text-[10.5px]">⬇ CSV History</button>
                <button type="button" onclick="spDownloadGSheetTemplate('supervisors')" class="px-2.5 py-1.5 rounded-md bg-[#354A5F] text-white font-bold text-[10.5px]">⬇ CSV Atasan</button>
              </div>
            </div>

            <div class="space-y-2.5 bg-[#F8FAFC] border rounded-lg p-3 min-w-0">
              <div>
                <label class="font-bold block mb-1 text-[11px]">URL Google Sheets Master Sparepart *</label>
                <div class="flex flex-col sm:flex-row gap-1.5">
                  <input id="spCfgMasterUrl" type="url" value="${escapeAttr(SP.config.masterCsvUrl || '')}"
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    class="sap-input sp-mobile-input px-2.5 py-1.5 flex-1 min-w-0 font-mono text-[11px]" />
                  <button type="button" onclick="spSyncMasterFromGSheet(false)" class="px-3 py-1.5 rounded-lg bg-[#107E3E] text-white font-bold text-[11px] shrink-0">↻ Sync Master</button>
                </div>
                ${SP.config.lastMasterSync ? `<div class="text-[10px] text-[#107E3E] mt-1 font-semibold">Sync terakhir: ${fmtDate(SP.config.lastMasterSync)}</div>` : ''}
              </div>

              <div class="border-t pt-2.5">
                <label class="font-bold block mb-1 text-[11px]">URL Web App Google Apps Script (History + WA Otomatis)</label>
                <input id="spCfgGasUrl" type="url" value="${escapeAttr(SP.config.gasBackendUrl || '')}"
                  placeholder="https://script.google.com/macros/s/XXXX/exec"
                  class="sap-input sp-mobile-input px-2.5 py-1.5 font-mono text-[11px] w-full" />
              </div>

              <button type="submit" class="w-full sm:w-auto px-4 py-2 rounded-lg btn-brand font-bold text-xs">Simpan Konfigurasi</button>
            </div>
          </form>
        ` : tab === 'master' ? `
          <div class="p-3 space-y-2.5 text-xs min-w-0">
            <div class="flex gap-1.5 items-center justify-between">
              <input type="search" autocomplete="off" value="${escapeAttr(SP.ui.masterSearch)}"
                oninput="spOnMasterSearch(this.value)"
                placeholder="Cari MID, Part, Mesin..."
                class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs flex-1 min-w-0 sm:max-w-xs" />
              <div class="flex items-center gap-1.5 shrink-0">
                <label class="px-2.5 py-1.5 rounded-lg bg-[#107E3E] text-white font-bold text-[11px] cursor-pointer shrink-0">
                  📂 Import CSV
                  <input type="file" accept=".csv,.txt" onchange="spUploadMasterCsvFile(event)" class="hidden" />
                </label>
                <button type="button" onclick="spOpenPartModal(-1)" class="px-3 py-1.5 rounded-lg btn-brand font-bold text-[11px] shrink-0">+ Part</button>
              </div>
            </div>
            <div id="spAdminMasterResultsBox" class="min-w-0">
              ${renderAdminMasterListInnerHtml()}
            </div>
          </div>
        ` : tab === 'supervisors' ? `
          <div class="p-3 space-y-2.5 text-xs min-w-0">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0 leading-tight">
                <div class="font-bold text-[#354A5F] text-[11.5px]">Mapping Atasan &amp; WA</div>
                <div class="text-[10px] text-[#6A6D70]">Format WA: <code>62812...</code></div>
              </div>
              <button type="button" onclick="spSaveSupervisorsAll()" class="px-3 py-1.5 rounded-lg btn-brand font-bold text-[11px] shrink-0">Simpan</button>
            </div>

            <div class="divide-y border rounded-lg bg-white overflow-hidden">
              ${(state.users || []).map((u, idx) => {
                const cur = getSupervisorForUser(u);
                return `
                  <div data-sp-user-row="${escapeAttr(u.idUser)}" class="p-2 grid grid-cols-1 md:grid-cols-12 gap-1.5 items-center min-w-0">
                    <div class="md:col-span-4 flex items-center justify-between md:block min-w-0">
                      <div class="font-bold text-[11.5px] text-[#22262A] truncate">${escapeHtml(u.idUser)}</div>
                      <span class="px-1.5 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold text-[9.5px] shrink-0">${escapeHtml(u.role)} • ${escapeHtml(u.grup)}</span>
                    </div>
                    <div class="md:col-span-8 grid grid-cols-2 gap-1.5 min-w-0">
                      <select onchange="spAutoFillSupervisorWa(${idx}, this.value)" class="sp-sup-name sap-input sp-mobile-input px-2 py-1 text-[11px] font-semibold w-full min-w-0">
                        <option value="">-- Pilih Atasan (STAFF / ADMIN) --</option>
                        ${supervisorCandidates.map(s => `<option value="${escapeAttr(s.idUser)}" ${cur.supervisorName === s.idUser ? 'selected' : ''}>${escapeHtml(s.idUser)} (${escapeHtml(getNormalizedRole(s))})</option>`).join('')}
                      </select>
                      <input type="tel" value="${escapeAttr(cur.supervisorWa || '')}" placeholder="62812..." class="sp-sup-wa sp-sup-wa-idx-${idx} sap-input sp-mobile-input px-2 py-1 text-[11px] font-mono w-full min-w-0" />
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : `
          <form onsubmit="spSaveCopyConfig(event)" class="p-3 space-y-2.5 text-xs min-w-0">
            <div class="bg-[#E8F7FA] border border-[#BAE6FD] rounded-lg px-3 py-2 text-[10.5px] text-[#005577]">
              Admin dapat mengganti judul modul, subjudul, dan kalimat sapaan AI secara fleksibel tanpa menyentuh kode lama. Gunakan <code>{count}</code> untuk jumlah MID aktif.
            </div>
            <div class="font-bold text-[11px] text-[#354A5F] uppercase">Header &amp; Judul Halaman</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="font-bold block mb-1 text-[11px]">Judul Modul Utama</label><input id="spCopyBrandTitle" value="${escapeAttr(spCopyText('brandTitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Subjudul Modul</label><input id="spCopyBrandSubtitle" value="${escapeAttr(spCopyText('brandSubtitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Judul Katalog</label><input id="spCopyCatTitle" value="${escapeAttr(spCopyText('catalogTitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Subjudul Katalog</label><input id="spCopyCatSub" value="${escapeAttr(spCopyText('catalogSubtitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Judul History</label><input id="spCopyHistTitle" value="${escapeAttr(spCopyText('historyTitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Subjudul History WA</label><input id="spCopyHistSub" value="${escapeAttr(spCopyText('historySubtitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Judul Admin</label><input id="spCopyAdminTitle" value="${escapeAttr(spCopyText('adminTitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Subjudul Admin</label><input id="spCopyAdminSub" value="${escapeAttr(spCopyText('adminSubtitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
            </div>
            <div class="font-bold text-[11px] text-[#354A5F] uppercase pt-1">Teks Menu &amp; Deskripsi Sparepart</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="font-bold block mb-1 text-[11px]">Menu 1 (AI)</label><input id="spCopyMenuAi" value="${escapeAttr(spCopyText('menuSpAi'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Deskripsi Menu 1</label><input id="spCopyDescAi" value="${escapeAttr(spCopyText('descSpAi'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Menu 2 (Katalog)</label><input id="spCopyMenuCatalog" value="${escapeAttr(spCopyText('menuSpCatalog'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Deskripsi Menu 2</label><input id="spCopyDescCatalog" value="${escapeAttr(spCopyText('descSpCatalog'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Menu 3 (History)</label><input id="spCopyMenuHistory" value="${escapeAttr(spCopyText('menuSpHistory'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Deskripsi Menu 3</label><input id="spCopyDescHistory" value="${escapeAttr(spCopyText('descSpHistory'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Menu 4 (Admin)</label><input id="spCopyMenuAdmin" value="${escapeAttr(spCopyText('menuSpAdmin'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Deskripsi Menu 4</label><input id="spCopyDescAdmin" value="${escapeAttr(spCopyText('descSpAdmin'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
            </div>
            <div class="font-bold text-[11px] text-[#354A5F] uppercase pt-1">Label Tab Admin &amp; AI</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="font-bold block mb-1 text-[11px]">Tab Admin 1</label><input id="spCopyTabGsheet" value="${escapeAttr(spCopyText('adminTabGsheet'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Tab Admin 2 (pakai {masterCount})</label><input id="spCopyTabMaster" value="${escapeAttr(spCopyText('adminTabMaster'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Tab Admin 3</label><input id="spCopyTabSupervisors" value="${escapeAttr(spCopyText('adminTabSupervisors'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Tab Admin 4</label><input id="spCopyTabCopy" value="${escapeAttr(spCopyText('adminTabCopy'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Judul Header AI Sparepart</label><input id="spCopyAiTitle" value="${escapeAttr(spCopyText('aiHeaderTitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
              <div><label class="font-bold block mb-1 text-[11px]">Subjudul AI (pakai {count})</label><input id="spCopyAiSub" value="${escapeAttr(spCopyText('aiHeaderSubtitle'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
            </div>
            <div><label class="font-bold block mb-1 text-[11px]">Kalimat Sapaan Awal AI</label><textarea id="spCopyGreeting" rows="2" class="sap-input sp-mobile-input p-2 text-xs">${escapeHtml(spCopyText('aiGreeting'))}</textarea></div>
            <div><label class="font-bold block mb-1 text-[11px]">Pesan Jika Part Tidak Ditemukan</label><input id="spCopyNotFound" value="${escapeAttr(spCopyText('aiNotFoundText'))}" class="sap-input sp-mobile-input px-2.5 py-1.5 text-xs" /></div>
            <div class="flex flex-wrap gap-2 pt-1">
              <button type="submit" class="px-4 py-2 rounded-lg btn-brand font-bold text-xs">Simpan Tulisan &amp; Sapaan</button>
              <button type="button" onclick="spResetCopyConfig()" class="px-3 py-2 rounded-lg border border-[#BFC6CE] text-[#354A5F] font-bold text-xs">Reset Default</button>
            </div>
          </form>
        `}
      </div>
    `);
  }

  // =========================================================================
  // 7. TABEL HAK AKSES ROLE SPAREPART DI ADMIN PANEL (ATURAN MENU & ROLE)
  // =========================================================================
  function renderSpRbacMatrixHtml() {
    ensureSpPerms();
    return `
      <div id="spRbacTablesBox" class="space-y-4">
        <div class="overflow-x-auto border rounded-lg">
          <table class="w-full text-xs text-left">
            <thead class="bg-[#EBF4FD] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Sub-Menu Sparepart STD PT Jepang</th>
                ${SP_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${SP_SUBMENUS_META.map(x => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(state.menuCms?.subMenus?.[x.id]?.label || x.label)} ${x.adminOnly ? '<span class="text-[10px] text-[#BB0000]">(Khusus Admin)</span>' : ''}</td>
                  ${SP_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox"
                        ${x.adminOnly ? (r === 'ADMIN' ? 'checked disabled' : 'disabled') : ((state.perms[r]?.spMenus || []).includes(x.id) ? 'checked' : '')}
                        onchange="togglePerm('${r}','spMenus','${x.id}',this.checked)"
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
            <thead class="bg-[#E8F7FA] border-b font-bold text-[#354A5F]">
              <tr>
                <th class="p-2.5">Tombol &amp; Hak Aksi Sparepart</th>
                ${SP_ROLES.map(r => `<th class="p-2 text-center">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y">
              ${SP_ACTIONS_META.map(a => `
                <tr>
                  <td class="p-2.5 font-semibold">${escapeHtml(a.label)}</td>
                  ${SP_ROLES.map(r => `
                    <td class="p-2 text-center">
                      <input type="checkbox"
                        ${a.id === 'sp_act_manage_master' ? (r === 'ADMIN' ? 'checked disabled' : 'disabled') : ((state.perms[r]?.spActions || []).includes(a.id) ? 'checked' : '')}
                        onchange="togglePerm('${r}','spActions','${a.id}',this.checked)"
                        class="w-4 h-4 accent-[#007799]" />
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

  if (typeof window.resetPermsDefault === 'function') {
    const _origResetSp = window.resetPermsDefault;
    window.resetPermsDefault = function () {
      _origResetSp();
      SP_ROLES.forEach(r => {
        if (state.perms[r] && DEFAULT_SP_PERMS[r]) {
          state.perms[r].spMenus = [...DEFAULT_SP_PERMS[r].spMenus];
          state.perms[r].spActions = [...DEFAULT_SP_PERMS[r].spActions];
        }
      });
      safeSet(KEYS.PERMS, state.perms);
      if (typeof pushToCloud === 'function') pushToCloud('set_config', { key: 'perms', value: state.perms });
      renderCurrentView();
    };
  }

  // =========================================================================
  // 8. HOOK NAVIGASI UTAMA, HEADER, BADGE & KUNCI FOKUS INPUT HP
  // =========================================================================
  const _origOpenMainSp = openMainModule;
  openMainModule = function (modId, label) {
    if (modId === 'sparepart') {
      navigateTo('sp_menu');
      spLoadFromSupabase(true);
      return;
    }
    _origOpenMainSp(modId, label);
  };

  const _origGetBackSp = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'sp_menu') return 'home';
    if (String(v || '').startsWith('sp_')) return 'sp_menu';
    return _origGetBackSp(v);
  };

  const _origNavSp = navigateTo;
  navigateTo = function (view, extra = null) {
    const v = String(view || '').trim();
    if (state.currentUser && SP_SUBMENUS_META.some(m => m.id === v) && !canSpMenu(v)) {
      return showToast('Akses sub-menu Sparepart ini tidak diaktifkan untuk role Anda.', 'error');
    }
    return _origNavSp(view, extra);
  };

  // Lindungi SEMUA halaman sp_* & semua input yang sedang fokus dari auto-rerender 5 detik!
  const _origIsEditingSp = isUserEditingForm;
  isUserEditingForm = function () {
    const v = state.currentView || '';
    if (v.startsWith('sp_') || isAnyInputFocused()) return true;
    return _origIsEditingSp();
  };

  const _origBadgesSp = getAllBadges;
  getAllBadges = function () {
    const b = _origBadgesSp();
    const u = state.currentUser;
    if (!u) return b;
    const myName = (u.idUser || '').trim().toLowerCase();
    const pendingForMeAsSup = (SP.history || []).filter(r =>
      String(r.supervisorName || '').trim().toLowerCase() === myName &&
      String(r.status || '').toUpperCase().includes('MENUNGGU')
    ).length;
    const failedWaForAdmin = isAdminNS(u) ? (SP.history || []).filter(r => r.waStatus === 'GAGAL').length : 0;
    b.sparepart = pendingForMeAsSup + failedWaForAdmin;
    return b;
  };

  const _origChromeSp = renderChrome;
  renderChrome = function () {
    _origChromeSp();
    if (!state.currentUser) return;
    const spTitles = {
      sp_menu: [spCopyText('brandTitle'), spCopyText('brandSubtitle')],
      sp_ai: [spCopyText('aiHeaderTitle'), spCopyText('aiHeaderSubtitle', { count: getActiveParts().length })],
      sp_catalog: [spCopyText('catalogTitle'), spCopyText('catalogSubtitle')],
      sp_history: [spCopyText('historyTitle'), spCopyText('historySubtitle')],
      sp_admin: [spCopyText('adminTitle'), spCopyText('adminSubtitle')]
    };
    if (spTitles[state.currentView]) {
      const [t, sub] = spTitles[state.currentView];
      const back = getBackTarget(state.currentView);
      document.getElementById('topBarLeft').innerHTML = `
        <button type="button" onclick="navigateTo('${back}')" title="Kembali" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('back', 'w-4 h-4')}</button>
        <button type="button" onclick="navigateTo('home')" title="Menu Utama" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">${svgIcon('home', 'w-4 h-4')}</button>
        <div class="min-w-0 leading-tight pl-1"><div class="font-bold text-sm truncate">${escapeHtml(t)}</div><div class="text-[10px] text-slate-300 truncate">${escapeHtml(sub)}</div></div>
      `;
      if (typeof applyBrandLogoToDom === 'function') applyBrandLogoToDom();
    }
  };

  const _origRenderSp = renderCurrentView;
  renderCurrentView = function () {
    const v = state.currentView || '';
    const el = document.getElementById('appContainer');
    if (state.currentUser && v.startsWith('sp_') && el) {
      if (v === 'sp_menu') el.innerHTML = viewSpLauncher();
      else if (v === 'sp_ai') el.innerHTML = viewSpAiAssistant();
      else if (v === 'sp_catalog') el.innerHTML = viewSpCatalogAndRequest();
      else if (v === 'sp_history') el.innerHTML = viewSpHistory();
      else if (v === 'sp_admin') el.innerHTML = viewSpAdminConfig();
      return;
    }
    _origRenderSp();

    if (state.currentUser && v === 'admin_panel' && state.adminTab === 'rules' && isAdminNS()) {
      const container = document.getElementById('appContainer');
      if (container && !document.getElementById('spRbacTablesBox')) {
        const resetBtn = container.querySelector('button[onclick*="resetPermsDefault"]');
        if (resetBtn) resetBtn.insertAdjacentHTML('beforebegin', renderSpRbacMatrixHtml());
      }
    }
  };

  setTimeout(async () => {
    await spLoadFromSupabase(true);
    if (SP.config.masterCsvUrl) {
      spSyncMasterFromGSheet(true);
    }
  }, 950);
})();
