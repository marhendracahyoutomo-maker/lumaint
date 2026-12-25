// =========================================================================
// LUMAINT — PENGATURAN MENU ADMIN, DYNAMIC SEO METADATA, & HALAMAN 404
// File: menu-seo-404.js
// Terisolasi penuh: TIDAK mengubah ID teknis, database tiket, maupun RBAC.
// =========================================================================
(function () {
  const MENU_CMS_KEY = 'lumaint_app_menu_cms_v1';

  // Daftar seluruh rute/view resmi yang terdaftar di LUMAINT
  const VALID_VIEWS = new Set([
    'login', 'home', 'abnormality', 'abn_input', 'abn_queue', 'abn_queue_group',
    'abn_womo', 'abn_woproj', 'abn_status', 'abn_history',
    'ewo_menu', 'ewo_input', 'ewo_queue', 'ewo_mywo', 'ewo_resource', 'ewo_confirm', 'ewo_status', 'ewo_tv',
    'admin_panel', 'menu_settings', 'coming_soon',
    'am_menu', 'am_admin', 'am_scheduled', 'am_standards', 'am_staff', 'am_op', 'am_mo', 'am_history',
    'aip_menu', 'aip_input', 'aip_activities', 'aip_params', 'aip_shift', 'aip_rolling', 'aip_generate', 'aip_monitor', 'aip_gsheet',
    'not_found_404'
  ]);

  // Skema default seluruh Menu Utama, Submenu, dan Judul Halaman
  const DEFAULT_MENU_CMS = {
    seo: {
      siteTitle: 'LUMAINT — Sistem Manajemen Maintenance Terpadu',
      siteDescription: 'LUMAINT adalah aplikasi manajemen maintenance industri terpadu untuk pelaporan Abnormality, Emergency Work Order (EWO), Autonomous Maintenance (AM), AI Planning, dan monitoring Andon produksi real-time.',
      ogImage: 'og-lumaint.png'
    },
    pages: {
      home: { title: 'LUMAINT', subtitle: 'Menu Utama Aplikasi Maintenance', sectionHeading: 'Menu Aplikasi Maintenance' },
      abnormality: { title: 'Abnormality', subtitle: 'Temuan & JO Project' },
      ewo_menu: { title: 'EWO (Breakdown)', subtitle: 'Breakdown & Auto-Shift' },
      am_menu: { title: 'Autonomous Maintenance (AM)', subtitle: 'Generator Parameter, Jadwal Tayang Harian & Foto Standar' },
      aip_menu: { title: 'AI Planning', subtitle: 'Input Jadwal, Validasi & Generator Tiket Otomatis' },
      admin_panel: { title: 'Admin, Sync & Master', subtitle: 'Pengaturan Sistem Terpusat' },
      menu_settings: { title: 'Pengaturan Menu', subtitle: 'Kustomisasi Nama Halaman, Menu Utama & Submenu (Khusus Admin)' }
    },
    mainMenus: {
      abnormality: { label: 'ABNORMALITY', desc: 'Temuan & JO Project', pageTitle: 'Abnormality', pageSubtitle: 'Temuan & JO Project' },
      ewo: { label: 'EWO', desc: 'Breakdown & Auto-Shift', pageTitle: 'EWO (Breakdown)', pageSubtitle: 'Breakdown & Auto-Shift' },
      am: { label: 'AM', desc: 'Autonomous Maintenance & AI Planning', pageTitle: 'Autonomous Maintenance (AM)', pageSubtitle: 'Generator Parameter, Jadwal Tayang Harian & Foto Standar' },
      sparepart: { label: 'SPAREPART', desc: 'Stok & Permintaan Part', pageTitle: 'Sparepart', pageSubtitle: 'Stok & Permintaan Part' },
      engineering: { label: 'ENGINEERING', desc: 'Modifikasi & Drawing', pageTitle: 'Engineering', pageSubtitle: 'Modifikasi & Drawing' },
      mo_project: { label: 'MO PROJECT', desc: 'Antrean Project NS', pageTitle: 'WO Project (NS)', pageSubtitle: 'Antrean Admin NS' },
      ai_lumi: { label: 'AI LUMI', desc: 'Asisten Maintenance', pageTitle: 'AI Lumi', pageSubtitle: 'Asisten Maintenance' },
      admin_sync_tile: { label: 'ADMIN & SYNC', desc: 'Cloud, Shift & Master', pageTitle: 'Admin, Sync & Master', pageSubtitle: 'Pengaturan Sistem' },
      menu_settings_tile: { label: 'PENGATURAN MENU', desc: 'Ubah Nama Menu & Halaman', pageTitle: 'Pengaturan Menu', pageSubtitle: 'Khusus Admin' }
    },
    subMenus: {
      // Submenu Abnormality
      abn_input: { group: 'Abnormality', label: 'Input Notifikasi', desc: 'Lapor temuan', pageTitle: 'Input Notifikasi', pageSubtitle: 'Abnormality' },
      abn_queue: { group: 'Abnormality', label: 'Daftar Temuan', desc: 'Antrean & JO Staff', pageTitle: 'Daftar Temuan', pageSubtitle: 'Abnormality' },
      abn_womo: { group: 'Abnormality', label: 'Work Order MO', desc: 'Tugas perbaikan MO', pageTitle: 'Work Order MO', pageSubtitle: 'Abnormality' },
      abn_woproj: { group: 'Abnormality', label: 'WO Project', desc: 'Antrean Admin NS', pageTitle: 'WO Project (NS)', pageSubtitle: 'Abnormality' },
      abn_status: { group: 'Abnormality', label: 'Status Tiket', desc: 'Pantau progres', pageTitle: 'Status Tiket', pageSubtitle: 'Abnormality' },
      abn_history: { group: 'Abnormality', label: 'Riwayat', desc: 'Arsip & export', pageTitle: 'Riwayat', pageSubtitle: 'Abnormality' },

      // Submenu EWO
      ewo_input: { group: 'EWO', label: 'Notifikasi Kerusakan', desc: 'Panggil MO / Breakdown', pageTitle: 'Notifikasi Kerusakan', pageSubtitle: 'EWO' },
      ewo_queue: { group: 'EWO', label: 'Antrean & Operan Shift', desc: 'Ambil Job, Handover & Staff', pageTitle: 'Antrean & Operan Shift', pageSubtitle: 'EWO' },
      ewo_mywo: { group: 'EWO', label: 'Work Order Saya', desc: 'Kerjakan, Handover & Selesai', pageTitle: 'Work Order Saya', pageSubtitle: 'EWO' },
      ewo_resource: { group: 'EWO', label: 'Status Resource Teknisi', desc: 'Jadwal Turun Shift & TV', pageTitle: 'Status Resource Teknisi', pageSubtitle: 'EWO' },
      ewo_confirm: { group: 'EWO', label: 'Konfirmasi Pekerjaan', desc: 'Verifikasi selesai Operator', pageTitle: 'Konfirmasi Pekerjaan', pageSubtitle: 'EWO' },
      ewo_status: { group: 'EWO', label: 'KPI, Evaluasi & Sparepart', desc: 'MTTR, Repeat Trouble & Part', pageTitle: 'KPI, Evaluasi & Sparepart', pageSubtitle: 'EWO' },

      // Submenu Autonomous Maintenance (AM)
      am_scheduled: { group: 'AM', label: 'Wadah Jadwal Admin', desc: 'Daftar Tiket Terjadwal & Edit Isi', pageTitle: 'Wadah Jadwal Admin (Terjadwal & Edit Isi)', pageSubtitle: 'Autonomous Maintenance' },
      am_admin: { group: 'AM', label: 'Input Schedule & Generator', desc: 'Upload Planning & Parameter', pageTitle: 'Input Schedule & Parameter Generator', pageSubtitle: 'Autonomous Maintenance' },
      am_standards: { group: 'AM', label: 'Master Standar & GSheet AM', desc: 'Standar Kegiatan, Poin & Foto', pageTitle: 'Master Standar, Frekuensi & GSheet AM', pageSubtitle: 'Pengaturan Admin AM' },
      am_staff: { group: 'AM', label: 'Wadah Tiket Staff (Hari Ini)', desc: 'Assign OP/MO, Ganti MO, +Bantuan & Verifikasi', pageTitle: 'Wadah Tiket Staff (Jam Kerja Hari Ini)', pageSubtitle: 'Autonomous Maintenance' },
      am_op: { group: 'AM', label: 'Wadah AM Operator (Hari Ini)', desc: 'Tugas AM Operator Jam Kerja Hari Ini', pageTitle: 'Wadah AM Operator (Hari Ini)', pageSubtitle: 'Autonomous Maintenance' },
      am_mo: { group: 'AM', label: 'Wadah AM MO (Hari Ini)', desc: 'Tugas Dokumentasi Nozzle & Mesin Hari Ini', pageTitle: 'Wadah AM Maintenance MO (Hari Ini)', pageSubtitle: 'Autonomous Maintenance' },
      am_history: { group: 'AM', label: 'History & Laporan AM', desc: 'Arsip Lengkap Foto Poin & Export CSV', pageTitle: 'History & Dokumentasi AM', pageSubtitle: 'Autonomous Maintenance' },

      // Submenu AI Planning
      aip_input: { group: 'AI Planning', label: 'Input Jadwal', desc: 'Manual, Foto/PDF AI, Excel, GSheet', pageTitle: 'Input Jadwal AM', pageSubtitle: 'AI Planning' },
      aip_activities: { group: 'AI Planning', label: 'Master Kegiatan AM', desc: 'Frekuensi, prioritas & template', pageTitle: 'Master Kegiatan AM', pageSubtitle: 'AI Planning' },
      aip_params: { group: 'AI Planning', label: 'Parameter & Checklist', desc: 'Nozzle, Checklist & Basic Cond', pageTitle: 'Parameter & Checklist', pageSubtitle: 'AI Planning' },
      aip_shift: { group: 'AI Planning', label: 'Pengaturan Shift', desc: 'Jam shift & jam trigger tiket', pageTitle: 'Pengaturan Shift & Trigger', pageSubtitle: 'AI Planning' },
      aip_rolling: { group: 'AI Planning', label: 'Pengaturan Rolling MO', desc: 'Daftar MO, rotasi & kapasitas', pageTitle: 'Pengaturan Rolling MO', pageSubtitle: 'AI Planning' },
      aip_generate: { group: 'AI Planning', label: 'Generate Tiket Otomatis', desc: 'Simulasi, anti-bentrok & log', pageTitle: 'Generate Tiket Otomatis', pageSubtitle: 'AI Planning' },
      aip_monitor: { group: 'AI Planning', label: 'Monitoring & Approval', desc: 'Dashboard, approval & eksekusi', pageTitle: 'Monitoring & Approval', pageSubtitle: 'AI Planning' },
      aip_gsheet: { group: 'AI Planning', label: 'Integrasi Google Sheets', desc: 'Sync 2-arah & template CSV', pageTitle: 'Integrasi Google Sheets', pageSubtitle: 'AI Planning' }
    }
  };

  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }

  function mergeMenuCms(saved) {
    const base = cloneObj(DEFAULT_MENU_CMS);
    if (!saved || typeof saved !== 'object') return base;
    if (saved.seo) base.seo = { ...base.seo, ...saved.seo };
    if (saved.pages) {
      Object.keys(base.pages).forEach(k => {
        if (saved.pages[k]) base.pages[k] = { ...base.pages[k], ...saved.pages[k] };
      });
    }
    if (saved.mainMenus) {
      Object.keys(base.mainMenus).forEach(k => {
        if (saved.mainMenus[k]) base.mainMenus[k] = { ...base.mainMenus[k], ...saved.mainMenus[k] };
      });
    }
    if (saved.subMenus) {
      Object.keys(base.subMenus).forEach(k => {
        if (saved.subMenus[k]) base.subMenus[k] = { ...base.subMenus[k], ...saved.subMenus[k] };
      });
    }
    return base;
  }

  // Sanitasi & validasi teks label agar tidak kosong, tidak terlalu panjang, dan aman dari konflik navigasi
  function sanitizeText(val, fallback, maxLen = 60) {
    const clean = String(val ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return fallback;
    return clean.slice(0, maxLen);
  }

  state.menuCms = mergeMenuCms(safeGet(MENU_CMS_KEY, null));
  let internalNavCount = 0;
  let requestedInvalidPath = '';
  let menuFilterGroup = 'ALL';

  // Terapkan label kustom ke struktur array bawaan tanpa mengubah ID teknis
  function syncLabelsToStructures() {
    const mc = state.menuCms;
    if (typeof MAIN_MODULES !== 'undefined' && Array.isArray(MAIN_MODULES)) {
      MAIN_MODULES.forEach(m => {
        const cfg = mc.mainMenus[m.id];
        if (cfg) {
          m.label = sanitizeText(cfg.label, m.label, 40);
          m.desc = sanitizeText(cfg.desc, m.desc, 80);
        }
      });
    }
    if (typeof ABN_SUBMENUS !== 'undefined' && Array.isArray(ABN_SUBMENUS)) {
      ABN_SUBMENUS.forEach(s => {
        const cfg = mc.subMenus[s.id];
        if (cfg) {
          s.label = sanitizeText(cfg.label, s.label, 45);
          s.desc = sanitizeText(cfg.desc, s.desc, 80);
        }
      });
    }
    if (state.themeCms) {
      if (!state.themeCms.menuLabels) state.themeCms.menuLabels = {};
      ['ewo_input', 'ewo_queue', 'ewo_mywo', 'ewo_resource', 'ewo_confirm', 'ewo_status'].forEach(id => {
        const cfg = mc.subMenus[id];
        if (cfg) {
          state.themeCms.menuLabels[id] = {
            label: sanitizeText(cfg.label, id, 45),
            desc: sanitizeText(cfg.desc, '', 80)
          };
        }
      });
    }
  }

  async function persistMenuCms() {
    syncLabelsToStructures();
    safeSet(MENU_CMS_KEY, state.menuCms);
    safeSet(KEYS.THEME, state.themeCms);
    if (typeof pushToCloud === 'function') {
      pushToCloud('set_config', { key: 'menuCms', value: state.menuCms });
    }
    if (typeof sbClient !== 'undefined' && sbClient) {
      try {
        await sbClient.from('app_config').upsert({
          key: 'menu_cms',
          updated_at: new Date().toISOString(),
          data: state.menuCms
        });
      } catch (err) {
        console.warn('Supabase menu_cms sync:', err);
      }
    }
  }

  async function loadMenuCmsFromSupabase() {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
      const { data, error } = await sbClient.from('app_config').select('data').eq('key', 'menu_cms').maybeSingle();
      if (!error && data?.data) {
        state.menuCms = mergeMenuCms(data.data);
        safeSet(MENU_CMS_KEY, state.menuCms);
        syncLabelsToStructures();
        if (!isUserEditingForm()) renderAll();
      }
    } catch {}
  }

  if (typeof applyConfigEntry === 'function') {
    const _origApplyCfgMenu = applyConfigEntry;
    applyConfigEntry = function (key, val) {
      if ((key === 'menuCms' || key === 'menu_cms') && val && typeof val === 'object') {
        state.menuCms = mergeMenuCms(val);
        safeSet(MENU_CMS_KEY, state.menuCms);
        syncLabelsToStructures();
        return;
      }
      _origApplyCfgMenu(key, val);
    };
  }

  // =========================================================================
  // SEO & OPEN GRAPH METADATA UPDATER (REAL DOM <HEAD> TAGS)
  // =========================================================================
  function ensureMetaTag(attrName, attrValue) {
    let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrValue);
      document.head.appendChild(el);
    }
    return el;
  }

  function resolveAbsoluteUrl(relOrAbs) {
    const raw = String(relOrAbs || 'og-lumaint.png').trim();
    if (/^https?:\/\//i.test(raw)) return raw;
    try {
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        return new URL(raw, location.origin + location.pathname.replace(/[^/]*$/, '')).href;
      }
    } catch {}
    return 'https://lumaint.app/' + raw.replace(/^\.?\//, '');
  }

  function getCurrentPageHeading(view) {
    const mc = state.menuCms;
    if (view === 'not_found_404') {
      return {
        title: '404 — Halaman Tidak Ditemukan',
        subtitle: 'Alamat atau halaman yang Anda tuju tidak tersedia di aplikasi LUMAINT.'
      };
    }
    if (view === 'login') {
      return {
        title: mc.pages.home?.title || state.themeCms.appTitle || 'LUMAINT',
        subtitle: state.themeCms.appSubtitle || 'Sistem Manajemen Maintenance Terpadu'
      };
    }
    if (mc.pages[view]) {
      return { title: mc.pages[view].title, subtitle: mc.pages[view].subtitle };
    }
    if (mc.subMenus[view]) {
      return {
        title: mc.subMenus[view].pageTitle || mc.subMenus[view].label,
        subtitle: mc.subMenus[view].pageSubtitle || mc.subMenus[view].group
      };
    }
    if (view === 'abn_queue_group') {
      return {
        title: `${mc.subMenus.abn_queue?.pageTitle || 'Daftar Temuan'} — Grup ${state.selectedGroupQueue}`,
        subtitle: mc.mainMenus.abnormality?.pageTitle || 'Abnormality'
      };
    }
    if (view === 'coming_soon') {
      return { title: state.comingSoonTitle || 'Modul Maintenance', subtitle: 'Modul Tahap Berikutnya' };
    }
    return {
      title: mc.seo.siteTitle || 'LUMAINT',
      subtitle: mc.seo.siteDescription
    };
  }

  function updateDocumentSeoMeta() {
    const v = state.currentView || 'home';
    const mc = state.menuCms;
    const heading = getCurrentPageHeading(v);
    const appName = sanitizeText(mc.pages.home?.title || state.themeCms.appTitle || 'LUMAINT', 'LUMAINT', 40);
    const baseDesc = sanitizeText(mc.seo.siteDescription, DEFAULT_MENU_CMS.seo.siteDescription, 240);

    const fullTitle = (v === 'home' || v === 'login')
      ? sanitizeText(mc.seo.siteTitle, `${appName} — Sistem Manajemen Maintenance Terpadu`, 90)
      : `${heading.title} | ${appName}`;

    const fullDesc = (v === 'home' || v === 'login')
      ? baseDesc
      : `${heading.title} (${heading.subtitle}) — ${baseDesc}`.slice(0, 240);

    const ogImgUrl = resolveAbsoluteUrl(mc.seo.ogImage || 'og-lumaint.png');
    const curUrl = (location.protocol === 'http:' || location.protocol === 'https:')
      ? location.href
      : 'https://lumaint.app/';

    document.title = fullTitle;
    ensureMetaTag('name', 'description').setAttribute('content', fullDesc);
    ensureMetaTag('property', 'og:title').setAttribute('content', fullTitle);
    ensureMetaTag('property', 'og:description').setAttribute('content', fullDesc);
    ensureMetaTag('property', 'og:image').setAttribute('content', ogImgUrl);
    ensureMetaTag('property', 'og:type').setAttribute('content', 'website');
    ensureMetaTag('property', 'og:url').setAttribute('content', curUrl);
    ensureMetaTag('name', 'twitter:card').setAttribute('content', 'summary_large_image');
    ensureMetaTag('name', 'twitter:title').setAttribute('content', fullTitle);
    ensureMetaTag('name', 'twitter:description').setAttribute('content', fullDesc);
    ensureMetaTag('name', 'twitter:image').setAttribute('content', ogImgUrl);

    const canon = document.getElementById('canonicalLink');
    if (canon) canon.setAttribute('href', curUrl);
  }

  // =========================================================================
  // HALAMAN 404 KHUSUS & TOMBOL KEMBALI DENGAN FALLBACK AMAN
  // =========================================================================
  window.lumaintGoBackFrom404 = function () {
    const targetHome = state.currentUser ? 'home' : 'login';
    if (internalNavCount > 0 && window.history.length > 1) {
      window.history.back();
      return;
    }
    if (document.referrer) {
      try {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin === location.origin && window.history.length > 1) {
          window.history.back();
          return;
        }
      } catch {}
    }
    // Fallback ke halaman utama aplikasi jika tidak ada riwayat sebelumnya
    requestedInvalidPath = '';
    if (location.hash) {
      history.replaceState({ view: targetHome }, '', location.pathname + location.search);
    }
    state.currentView = targetHome;
    renderAll();
  };

  function viewNotFound404() {
    const badRoute = requestedInvalidPath || location.hash || location.pathname;
    return `
      <div class="flex-1 flex items-center justify-center py-8 px-3">
        <div class="sap-card rounded-2xl max-w-md w-full overflow-hidden shadow-lg text-center">
          <div class="sap-shell text-white px-6 py-7 space-y-2">
            <div class="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold tracking-widest uppercase">
              Error 404
            </div>
            <div class="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums">404</div>
            <h1 class="text-base sm:text-lg font-bold">Halaman Tidak Ditemukan</h1>
          </div>
          <div class="p-6 space-y-4">
            <p class="text-xs sm:text-[13px] text-[#556B82] leading-relaxed">
              Maaf, halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL yang dimasukkan salah.
            </p>
            ${badRoute ? `
              <div class="bg-[#F3F5F7] border border-[#DDE2E7] rounded-lg px-3 py-2 text-[11px] text-[#6A6D70] font-mono break-all">
                URL: ${escapeHtml(String(badRoute))}
              </div>
            ` : ''}
            <div class="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button type="button" onclick="lumaintGoBackFrom404()"
                class="flex-1 py-2.5 px-4 rounded-xl btn-brand font-bold text-xs flex items-center justify-center gap-2 shadow active:scale-95 transition">
                ${svgIcon('back', 'w-4 h-4')}
                <span>Kembali</span>
              </button>
              <button type="button" onclick="requestedInvalidPath=''; history.replaceState({view: state.currentUser ? 'home' : 'login'}, '', location.pathname); state.currentView = state.currentUser ? 'home' : 'login'; renderAll();"
                class="py-2.5 px-4 rounded-xl bg-[#F3F5F7] hover:bg-[#E5E8EC] text-[#354A5F] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition">
                ${svgIcon('home', 'w-4 h-4')}
                <span>Halaman Utama</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // HALAMAN & PANEL ADMIN: PENGATURAN MENU (KHUSUS ADMIN)
  // =========================================================================
  window.setMenuCmsFilter = function (grp) {
    menuFilterGroup = grp;
    renderCurrentView();
  };

  window.saveMenuCmsForm = async function (e) {
    if (e) e.preventDefault();
    if (!isAdminNS()) {
      showToast('Akses ditolak! Pengaturan Menu hanya dapat diubah oleh Admin.', 'error');
      return;
    }

    const mc = cloneObj(state.menuCms);

    // 1. Simpan SEO & Identitas Halaman Utama
    const elSiteTitle = document.getElementById('mc_seo_title');
    const elSiteDesc = document.getElementById('mc_seo_desc');
    const elOgImg = document.getElementById('mc_seo_ogimg');
    if (elSiteTitle) mc.seo.siteTitle = sanitizeText(elSiteTitle.value, DEFAULT_MENU_CMS.seo.siteTitle, 90);
    if (elSiteDesc) mc.seo.siteDescription = sanitizeText(elSiteDesc.value, DEFAULT_MENU_CMS.seo.siteDescription, 240);
    if (elOgImg) mc.seo.ogImage = sanitizeText(elOgImg.value, DEFAULT_MENU_CMS.seo.ogImage, 200);

    // 2. Simpan Judul Halaman Utama
    Object.keys(mc.pages).forEach(pk => {
      const tEl = document.getElementById(`mc_pg_t_${pk}`);
      const sEl = document.getElementById(`mc_pg_s_${pk}`);
      if (tEl) mc.pages[pk].title = sanitizeText(tEl.value, DEFAULT_MENU_CMS.pages[pk].title, 60);
      if (sEl) mc.pages[pk].subtitle = sanitizeText(sEl.value, DEFAULT_MENU_CMS.pages[pk].subtitle, 90);
    });
    const secEl = document.getElementById('mc_pg_home_sec');
    if (secEl) mc.pages.home.sectionHeading = sanitizeText(secEl.value, DEFAULT_MENU_CMS.pages.home.sectionHeading, 60);

    // 3. Validasi & Simpan Menu Utama (cegah nama duplikat yang membingungkan navigasi)
    const usedMainNames = new Set();
    for (const mk of Object.keys(mc.mainMenus)) {
      const lEl = document.getElementById(`mc_mm_l_${mk}`);
      const dEl = document.getElementById(`mc_mm_d_${mk}`);
      const ptEl = document.getElementById(`mc_mm_pt_${mk}`);
      if (lEl) {
        const cleanLbl = sanitizeText(lEl.value, DEFAULT_MENU_CMS.mainMenus[mk].label, 40);
        const normKey = cleanLbl.toUpperCase();
        if (usedMainNames.has(normKey)) {
          showToast(`Konflik nama menu utama: "${cleanLbl}" digunakan lebih dari satu kali!`, 'error');
          lEl.focus();
          return;
        }
        usedMainNames.add(normKey);
        mc.mainMenus[mk].label = cleanLbl;
      }
      if (dEl) mc.mainMenus[mk].desc = sanitizeText(dEl.value, DEFAULT_MENU_CMS.mainMenus[mk].desc, 80);
      if (ptEl) mc.mainMenus[mk].pageTitle = sanitizeText(ptEl.value, DEFAULT_MENU_CMS.mainMenus[mk].pageTitle, 60);
    }

    // sinkronkan judul halaman modul utama dengan pageTitle menu utama terkait
    if (mc.mainMenus.abnormality) mc.pages.abnormality.title = mc.mainMenus.abnormality.pageTitle;
    if (mc.mainMenus.ewo) mc.pages.ewo_menu.title = mc.mainMenus.ewo.pageTitle;
    if (mc.mainMenus.am) mc.pages.am_menu.title = mc.mainMenus.am.pageTitle;
    if (mc.mainMenus.menu_settings_tile) mc.pages.menu_settings.title = mc.mainMenus.menu_settings_tile.pageTitle;

    // 4. Validasi & Simpan Submenu (cegah duplikat dalam 1 grup modul yang sama)
    const groupUsed = {};
    for (const sk of Object.keys(mc.subMenus)) {
      const item = mc.subMenus[sk];
      const lEl = document.getElementById(`mc_sm_l_${sk}`);
      const dEl = document.getElementById(`mc_sm_d_${sk}`);
      const ptEl = document.getElementById(`mc_sm_pt_${sk}`);
      const grp = item.group || 'LAINNYA';
      if (!groupUsed[grp]) groupUsed[grp] = new Set();

      const finalLbl = lEl ? sanitizeText(lEl.value, DEFAULT_MENU_CMS.subMenus[sk].label, 45) : item.label;
      const normSub = finalLbl.toUpperCase();
      if (groupUsed[grp].has(normSub)) {
        showToast(`Nama submenu "${finalLbl}" duplikat pada modul ${grp}!`, 'error');
        if (lEl) lEl.focus();
        return;
      }
      groupUsed[grp].add(normSub);
      item.label = finalLbl;
      if (dEl) item.desc = sanitizeText(dEl.value, DEFAULT_MENU_CMS.subMenus[sk].desc, 80);
      if (ptEl) item.pageTitle = sanitizeText(ptEl.value, DEFAULT_MENU_CMS.subMenus[sk].pageTitle, 65);
    }

    state.menuCms = mc;
    await persistMenuCms();
    renderAll();
    showToast('Pengaturan Nama Menu, Submenu & Judul Halaman berhasil disimpan!');
  };

  window.resetMenuCmsDefault = async function () {
    if (!isAdminNS()) return;
    if (!confirm('Kembalikan seluruh nama menu, submenu, dan judul halaman ke bawaan awal?')) return;
    state.menuCms = cloneObj(DEFAULT_MENU_CMS);
    await persistMenuCms();
    renderAll();
    showToast('Nama menu & judul halaman dikembalikan ke default.', 'info');
  };

  function renderMenuSettingsContent() {
    if (!isAdminNS()) {
      return `
        <div class="sap-card rounded-xl p-8 text-center space-y-2 max-w-md mx-auto">
          <div class="w-11 h-11 mx-auto rounded-xl bg-[#FDECEC] text-[#BB0000] flex items-center justify-center">${svgIcon('lock', 'w-5 h-5')}</div>
          <div class="font-bold text-sm text-[#BB0000]">Akses Dibatasi (Khusus Admin)</div>
          <p class="text-xs text-[#6A6D70]">Anda hanya memiliki akses melihat menu. Pengaturan perubahan nama menu dan halaman hanya dapat diakses oleh Admin.</p>
          <button type="button" onclick="navigateTo('home')" class="mt-2 px-4 py-2 rounded-lg btn-brand text-xs font-bold">Kembali ke Halaman Utama</button>
        </div>
      `;
    }

    const mc = state.menuCms;
    const subGroups = ['ALL', 'Abnormality', 'EWO', 'AM', 'AI Planning'];
    const subEntries = Object.entries(mc.subMenus).filter(([, v]) => menuFilterGroup === 'ALL' || v.group === menuFilterGroup);

    return `
      <form onsubmit="saveMenuCmsForm(event)" class="space-y-4 text-xs">
        <div class="bg-[#EBF4FD] border border-[#B3D7FF] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <div class="font-bold text-brand text-xs">Pengaturan Nama Menu, Submenu, Judul Halaman &amp; SEO</div>
            <div class="text-[11px] text-[#556B82]">Mengubah teks tampilan secara langsung tanpa mengubah fungsi, rute URL, database, maupun hak akses role.</div>
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="resetMenuCmsDefault()" class="px-3 py-1.5 rounded-lg bg-white border border-[#BFC6CE] font-bold text-[#354A5F]">Reset Default</button>
            <button type="submit" class="px-4 py-1.5 rounded-lg btn-brand font-bold shadow">Simpan Semua Perubahan</button>
          </div>
        </div>

        <!-- 1. PENGATURAN JUDUL HALAMAN & SEO WEBSITE -->
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="font-bold text-xs uppercase text-[#354A5F] border-b pb-2">1. Judul Halaman Utama &amp; Metadata SEO Website</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="font-semibold block mb-1">Judul Tab Browser &amp; OG Title Utama *</label>
              <input id="mc_seo_title" required maxlength="90" value="${escapeAttr(mc.seo.siteTitle)}" class="sap-input px-3 py-2" />
            </div>
            <div>
              <label class="font-semibold block mb-1">URL / Path Gambar OG Thumbnail *</label>
              <input id="mc_seo_ogimg" required maxlength="200" value="${escapeAttr(mc.seo.ogImage)}" class="sap-input px-3 py-2 font-mono text-[11px]" />
            </div>
            <div class="sm:col-span-2">
              <label class="font-semibold block mb-1">Meta Description &amp; OG Description *</label>
              <textarea id="mc_seo_desc" required rows="2" maxlength="240" class="sap-input p-2.5">${escapeHtml(mc.seo.siteDescription)}</textarea>
            </div>
            <div>
              <label class="font-semibold block mb-1">Judul Brand di Header Utama *</label>
              <input id="mc_pg_t_home" required maxlength="60" value="${escapeAttr(mc.pages.home.title)}" class="sap-input px-3 py-2 font-bold" />
            </div>
            <div>
              <label class="font-semibold block mb-1">Judul Seksi Daftar Menu Beranda *</label>
              <input id="mc_pg_home_sec" required maxlength="60" value="${escapeAttr(mc.pages.home.sectionHeading)}" class="sap-input px-3 py-2" />
            </div>
          </div>
        </div>

        <!-- 2. PENGATURAN MENU UTAMA -->
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="font-bold text-xs uppercase text-[#354A5F] border-b pb-2">2. Nama Menu Utama &amp; Judul Halaman Modul</div>
          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-left border-collapse">
              <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                <tr>
                  <th class="p-2.5">ID Sistem (Tetap)</th>
                  <th class="p-2.5">Label Menu Utama *</th>
                  <th class="p-2.5">Subteks / Deskripsi Kartu</th>
                  <th class="p-2.5">Judul Header Halaman *</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                ${Object.entries(mc.mainMenus).map(([id, item]) => `
                  <tr class="hover:bg-[#F8FAFC]">
                    <td class="p-2.5 font-mono text-[11px] text-[#6A6D70]">${escapeHtml(id)}</td>
                    <td class="p-2"><input id="mc_mm_l_${id}" required maxlength="40" value="${escapeAttr(item.label)}" class="sap-input px-2.5 py-1.5 font-bold" /></td>
                    <td class="p-2"><input id="mc_mm_d_${id}" maxlength="80" value="${escapeAttr(item.desc)}" class="sap-input px-2.5 py-1.5" /></td>
                    <td class="p-2"><input id="mc_mm_pt_${id}" required maxlength="60" value="${escapeAttr(item.pageTitle)}" class="sap-input px-2.5 py-1.5 font-semibold text-brand" /></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- 3. PENGATURAN SUBMENU & JUDUL MASING-MASING SUBMENU -->
        <div class="sap-card rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <div class="font-bold text-xs uppercase text-[#354A5F]">3. Nama Submenu &amp; Judul Halaman Submenu (${subEntries.length})</div>
            <div class="flex flex-wrap gap-1">
              ${subGroups.map(g => `
                <button type="button" onclick="setMenuCmsFilter('${g}')"
                  class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${menuFilterGroup === g ? 'bg-[#354A5F] text-white border-[#354A5F]' : 'bg-white text-[#354A5F]'}">
                  ${g === 'ALL' ? 'Semua Modul' : g}
                </button>
              `).join('')}
            </div>
          </div>
          <div class="overflow-x-auto border rounded-xl">
            <table class="w-full text-left border-collapse">
              <thead class="bg-[#F5F6F7] border-b text-[11px] uppercase text-[#556B82]">
                <tr>
                  <th class="p-2.5">Modul / ID</th>
                  <th class="p-2.5">Label Submenu *</th>
                  <th class="p-2.5">Deskripsi Submenu</th>
                  <th class="p-2.5">Judul Header Saat Dibuka *</th>
                </tr>
              </thead>
              <tbody class="divide-y">
                ${subEntries.map(([id, item]) => `
                  <tr class="hover:bg-[#F8FAFC]">
                    <td class="p-2.5 whitespace-nowrap">
                      <span class="px-2 py-0.5 rounded bg-[#EBF4FD] text-brand font-bold text-[10px]">${escapeHtml(item.group)}</span>
                      <div class="font-mono text-[10px] text-[#6A6D70] mt-0.5">${escapeHtml(id)}</div>
                    </td>
                    <td class="p-2"><input id="mc_sm_l_${id}" required maxlength="45" value="${escapeAttr(item.label)}" class="sap-input px-2.5 py-1.5 font-bold" /></td>
                    <td class="p-2"><input id="mc_sm_d_${id}" maxlength="80" value="${escapeAttr(item.desc)}" class="sap-input px-2.5 py-1.5" /></td>
                    <td class="p-2"><input id="mc_sm_pt_${id}" required maxlength="65" value="${escapeAttr(item.pageTitle)}" class="sap-input px-2.5 py-1.5 font-semibold text-brand" /></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <!-- Input tersembunyi untuk submenu yang sedang terfilter agar tetap ikut tersimpan utuh -->
          ${Object.entries(mc.subMenus)
            .filter(([, v]) => menuFilterGroup !== 'ALL' && v.group !== menuFilterGroup)
            .map(([id, item]) => `
              <input type="hidden" id="mc_sm_l_${id}" value="${escapeAttr(item.label)}" />
              <input type="hidden" id="mc_sm_d_${id}" value="${escapeAttr(item.desc)}" />
              <input type="hidden" id="mc_sm_pt_${id}" value="${escapeAttr(item.pageTitle)}" />
            `).join('')}
        </div>

        <div class="flex justify-end gap-2">
          <button type="submit" class="px-5 py-2.5 rounded-xl btn-brand font-bold shadow">Simpan Semua Pengaturan Menu</button>
        </div>
      </form>
    `;
  }

  // =========================================================================
  // HOOK NAVIGASI, ROUTE GUARD 404, RENDER VIEW & DOM LABEL PATCHER
  // =========================================================================
  const _origGetBackMenu = getBackTarget;
  getBackTarget = function (v) {
    if (v === 'menu_settings') return 'home';
    if (v === 'not_found_404') return state.currentUser ? 'home' : null;
    return _origGetBackMenu(v);
  };

  const _origIsEditingMenu = isUserEditingForm;
  isUserEditingForm = function () {
    if (state.currentView === 'menu_settings' || (state.currentView === 'admin_panel' && state.adminTab === 'menu_cms')) {
      return true;
    }
    return _origIsEditingMenu();
  };

  const _origNavigateMenu = navigateTo;
  navigateTo = function (view, extra = null) {
    const cleanView = String(view || '').trim();

    // Validasi rute: jika rute tidak dikenal -> arahkan ke Halaman 404 khusus
    if (!VALID_VIEWS.has(cleanView)) {
      requestedInvalidPath = cleanView || '(rute-kosong)';
      internalNavCount++;
      state.currentView = 'not_found_404';
      try { history.pushState({ view: 'not_found_404' }, '', `#/404`); } catch {}
      renderAll();
      return;
    }

    // Proteksi ketat RBAC: pengguna non-Admin dilarang membuka Pengaturan Menu
    if (cleanView === 'menu_settings' && !isAdminNS()) {
      showToast('Akses ditolak: Menu Pengaturan Menu khusus untuk Admin.', 'error');
      return;
    }

    requestedInvalidPath = '';
    internalNavCount++;
    try {
      const targetHash = cleanView === 'home' ? '#/' : `#/${cleanView}`;
      if (location.hash !== targetHash) {
        history.pushState({ view: cleanView, extra }, '', targetHash);
      }
    } catch {}
    _origNavigateMenu(cleanView, extra);
  };

  // Terapkan kustomisasi teks ke kartu AM, AI Planning, Home, dan Header TopBar
  function applyCustomLabelsToRenderedDom() {
    const v = state.currentView;
    const mc = state.menuCms;
    const container = document.getElementById('appContainer');

    // 1. Update TopBar Header Title & Subtitle sesuai menuCms
    if (state.currentUser && v !== 'ewo_tv') {
      const topLeft = document.getElementById('topBarLeft');
      if (topLeft) {
        const titleEl = topLeft.querySelector('.font-bold.text-sm');
        const subEl = topLeft.querySelector('.text-\\[10px\\]');
        const heading = getCurrentPageHeading(v);
        if (titleEl && heading.title) titleEl.textContent = heading.title;
        if (subEl && v !== 'home' && heading.subtitle) subEl.textContent = heading.subtitle;
      }
    }

    if (!container) return;

    // 2. Halaman Home: sesuaikan judul seksi, kartu Admin & Sync, serta tambahkan kartu "Pengaturan Menu" khusus Admin
    if (state.currentUser && v === 'home') {
      const secHeading = container.querySelector('.uppercase.tracking-wider');
      if (secHeading && mc.pages.home?.sectionHeading) {
        secHeading.textContent = mc.pages.home.sectionHeading;
      }

      // Update label deskripsi AM agar memakai pengaturan Admin (menimpa hardcode am-module.js)
      container.querySelectorAll('button[onclick*="openMainModule"]').forEach(btn => {
        const oc = btn.getAttribute('onclick') || '';
        const m = oc.match(/openMainModule\('([^']+)'/);
        if (m && mc.mainMenus[m[1]]) {
          const cfg = mc.mainMenus[m[1]];
          const lblEl = btn.querySelector('.text-xs.font-bold');
          const dscEl = btn.querySelector('.text-\\[10px\\]');
          if (lblEl) lblEl.textContent = cfg.label;
          if (dscEl) dscEl.textContent = cfg.desc;
        }
      });

      const adminTile = container.querySelector('button[onclick*="admin_panel"]');
      if (adminTile && mc.mainMenus.admin_sync_tile) {
        const lblEl = adminTile.querySelector('.text-xs.font-bold');
        const dscEl = adminTile.querySelector('.text-\\[10px\\]');
        if (lblEl) lblEl.textContent = mc.mainMenus.admin_sync_tile.label;
        if (dscEl) dscEl.textContent = mc.mainMenus.admin_sync_tile.desc;
      }

      // Tambahkan Menu Khusus "Pengaturan Menu" HANYA untuk Admin
      const grid = container.querySelector('.grid.grid-cols-2');
      if (grid && isAdminNS() && !document.getElementById('tileMenuSettingsAdmin')) {
        const cfgTile = mc.mainMenus.menu_settings_tile || DEFAULT_MENU_CMS.mainMenus.menu_settings_tile;
        grid.insertAdjacentHTML('beforeend', `
          <button id="tileMenuSettingsAdmin" type="button" onclick="navigateTo('menu_settings')"
            class="relative sap-shell text-white rounded-xl p-3.5 flex flex-col items-center justify-center gap-2 active:scale-95 transition hover:ring-2 hover:ring-[#0A6ED1]">
            <div class="w-12 h-12 rounded-xl bg-white/15 text-sky-300 flex items-center justify-center">${svgIcon('palette', 'w-6 h-6')}</div>
            <div class="text-center">
              <div class="text-xs font-bold">${escapeHtml(cfgTile.label)}</div>
              <div class="text-[10px] text-slate-300">${escapeHtml(cfgTile.desc)}</div>
            </div>
          </button>
        `);
      }
    }

    // 3. Halaman AM Menu & AI Planning: terapkan nama submenu kustom ke setiap tombol navigasi
    if (state.currentUser && (v === 'am_menu' || v.startsWith('aip_'))) {
      container.querySelectorAll('button[onclick*="navigateTo"]').forEach(btn => {
        const oc = btn.getAttribute('onclick') || '';
        const match = oc.match(/navigateTo\('([^']+)'\)/);
        if (!match) return;
        const targetId = match[1];
        const subCfg = targetId === 'aip_menu'
          ? { label: mc.pages.aip_menu?.title, desc: mc.pages.aip_menu?.subtitle }
          : mc.subMenus[targetId];
        if (!subCfg) return;

        // Sidebar button di AI Planning
        const spanOnly = btn.querySelector('span');
        if (spanOnly && btn.children.length === 2 && v.startsWith('aip_') && v !== 'aip_menu') {
          spanOnly.textContent = subCfg.label;
          return;
        }
        // Kartu launcher di AM / AI Planning Home
        const titleNode = btn.querySelector('.font-bold.text-xs');
        const descNode = btn.querySelector('.text-\\[11px\\]');
        if (titleNode && subCfg.label) titleNode.textContent = subCfg.label;
        if (descNode && subCfg.desc && !targetId.includes('am_scheduled')) descNode.textContent = subCfg.desc;
      });
    }

    // 4. Sisipkan juga tab "Pengaturan Menu" di dalam Admin Panel khusus Admin
    if (state.currentUser && v === 'admin_panel' && isAdminNS()) {
      const card = container.querySelector('.sap-card');
      const tabBar = card?.querySelector('.flex.border-b');
      if (tabBar && !document.getElementById('tabBtnMenuSettings')) {
        const tabLabel = mc.mainMenus.menu_settings_tile?.pageTitle || 'Pengaturan Menu';
        tabBar.insertAdjacentHTML('beforeend', `
          <button id="tabBtnMenuSettings" type="button" onclick="state.adminTab='menu_cms'; renderCurrentView();"
            class="py-2 px-3 rounded-lg text-xs font-bold whitespace-nowrap ${state.adminTab === 'menu_cms' ? 'bg-white text-brand shadow-sm' : 'text-[#6A6D70]'}">
            ⚙ ${escapeHtml(tabLabel)}
          </button>
        `);
      }
      if (state.adminTab === 'menu_cms' && card && tabBar) {
        while (tabBar.nextElementSibling) tabBar.nextElementSibling.remove();
        card.insertAdjacentHTML('beforeend', `<div class="p-4">${renderMenuSettingsContent()}</div>`);
      }
    }
  }

  const _origRenderViewMenu = renderCurrentView;
  renderCurrentView = function () {
    syncLabelsToStructures();
    const el = document.getElementById('appContainer');
    const v = state.currentView;

    if (v === 'not_found_404') {
      if (el) el.innerHTML = viewNotFound404();
      updateDocumentSeoMeta();
      return;
    }

    if (v === 'menu_settings') {
      if (!state.currentUser) {
        _origRenderViewMenu();
        updateDocumentSeoMeta();
        return;
      }
      if (el) el.innerHTML = renderMenuSettingsContent();
      applyCustomLabelsToRenderedDom();
      updateDocumentSeoMeta();
      return;
    }

    if (!VALID_VIEWS.has(v)) {
      requestedInvalidPath = v;
      state.currentView = 'not_found_404';
      if (el) el.innerHTML = viewNotFound404();
      updateDocumentSeoMeta();
      return;
    }

    _origRenderViewMenu();
    applyCustomLabelsToRenderedDom();
    updateDocumentSeoMeta();
  };

  const _origRenderChromeMenu = renderChrome;
  renderChrome = function () {
    syncLabelsToStructures();
    _origRenderChromeMenu();
    const topLeft = document.getElementById('topBarLeft');
    if (state.currentUser && topLeft && state.currentView !== 'ewo_tv') {
      const heading = getCurrentPageHeading(state.currentView);
      const titleEl = topLeft.querySelector('.font-bold.text-sm');
      const subEl = topLeft.querySelector('.text-\\[10px\\]');
      if (titleEl && heading.title) titleEl.textContent = heading.title;
      if (subEl && state.currentView !== 'home' && heading.subtitle) subEl.textContent = heading.subtitle;
    }
    updateDocumentSeoMeta();
  };

  // =========================================================================
  // DETEKSI URL / HASH TIDAK TERDAFTAR SAAT LOAD & POPSTATE BROWSER
  // =========================================================================
  function evaluateUrlRouteOnLoadOrPop() {
    // 1. Cek query ?404=... dari redirect 404.html statis
    const params = new URLSearchParams(location.search);
    if (params.get('notfound')) {
      requestedInvalidPath = params.get('notfound');
      state.currentView = 'not_found_404';
      renderAll();
      return;
    }

    // 2. Cek pathname jika bukan root / index.html
    const pathClean = location.pathname.replace(/\/+$/, '');
    const lastSeg = pathClean.split('/').pop() || '';
    if (lastSeg && !/\.(html?|php)$/i.test(lastSeg) && lastSeg !== '') {
      // Izinkan jika sedang berada di subfolder proyek yang memang memuat index.html,
      // namun jika hash kosong dan segmennya tidak valid saat dipanggil via SPA rewrite:
      if (window.__LUMAINT_FORCE_404__) {
        requestedInvalidPath = location.pathname;
        state.currentView = 'not_found_404';
        renderAll();
        return;
      }
    }

    // 3. Cek hash route (#/nama_view)
    const rawHash = location.hash.replace(/^#\/?/, '').split('?')[0].trim();
    if (!rawHash) return;

    if (rawHash === '404') {
      state.currentView = 'not_found_404';
      renderAll();
      return;
    }

    if (!VALID_VIEWS.has(rawHash)) {
      requestedInvalidPath = location.hash;
      state.currentView = 'not_found_404';
      renderAll();
      return;
    }

    if (rawHash === 'menu_settings' && !isAdminNS()) {
      state.currentView = state.currentUser ? 'home' : 'login';
      showToast('Halaman Pengaturan Menu khusus Admin.', 'error');
      renderAll();
      return;
    }

    if (state.currentUser) {
      state.currentView = rawHash;
      renderAll();
    }
  }

  window.addEventListener('hashchange', evaluateUrlRouteOnLoadOrPop);
  window.addEventListener('popstate', evaluateUrlRouteOnLoadOrPop);

  // Inisialisasi awal
  syncLabelsToStructures();
  evaluateUrlRouteOnLoadOrPop();
  renderAll();
  setTimeout(loadMenuCmsFromSupabase, 900);
})();