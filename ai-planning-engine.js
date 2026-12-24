// =========================================================================
// LUMAINT — AI PLANNING ENGINE (FULL MODULE)
// =========================================================================
(function () {
  // 1. REGISTRASI SEMUA SUBMENU
  window.AIP_VIEWS = {
    aip_input: () => viewAipInput(),
    aip_activities: () => viewAipActivities(),
    aip_params: () => viewAipParams(),
    aip_shift: () => viewAipShift(),
    aip_rolling: () => viewAipRolling(),
    aip_generate: () => viewAipGenerate(),
    aip_monitor: () => viewAipMonitor(),
    aip_gsheet: () => viewAipGSheet()
  };

  // 2. FUNGSI LOGIKA (Generator)
  window.aipRunGenerator = async function () {
    const today = aipToday();
    const activeMachines = aipMachinesAll().filter(m => m.activeAm);
    let created = 0;
    activeMachines.forEach(m => {
      AIP.activities.filter(a => a.active).forEach(act => {
        const scheduled = AIP.schedules.find(s => s.plan_date === today && s.machine_code === m.code && s.activity_id === act.id && s.status !== 'Cancelled');
        if (scheduled && scheduled.status === 'Tervalidasi') {
          const ticket = {
            id: aipUid('AM'), schedule_id: scheduled.id, plan_date: today, shift_code: scheduled.shift_code,
            grup: scheduled.grup, machine_code: m.code, machine_name: m.name, activity_id: act.id,
            target_role: act.targetRole, status: 'Menunggu Approval Staff',
            recommended_executor: scheduled.suggested_pic || '', assigned_to: '', approved_by: '', generated_abn_id: '',
            data: { notes: scheduled.notes, checklist: [] }
          };
          AIP.tickets.unshift(ticket);
          created++;
        }
      });
    });
    aipSaveConfig('am_tickets', AIP.tickets, `Generate ${created} tiket AM`);
    showToast(`Berhasil generate ${created} tiket AM!`);
    renderCurrentView();
  };

  // 3. FUNGSI TAMPILAN (Views)
  window.viewAipInput = () => `<div class="p-6 text-center text-sm font-bold">Fitur Input Jadwal (PDF/Excel) sedang diproses...</div>`;
  window.viewAipActivities = () => `<div class="p-6 text-center text-sm font-bold">Master Kegiatan AM</div>`;
  window.viewAipParams = () => `<div class="p-6 text-center text-sm font-bold">Parameter & Checklist</div>`;
  window.viewAipShift = () => `<div class="p-6 text-center text-sm font-bold">Pengaturan Shift</div>`;
  window.viewAipRolling = () => `<div class="p-6 text-center text-sm font-bold">Rolling MO</div>`;
  
  window.viewAipGenerate = () => `
    <div class="sap-card rounded-xl p-6 text-center space-y-4">
      <h3 class="font-bold text-sm">Generate Tiket AM Otomatis</h3>
      <p class="text-xs text-slate-500">Klik untuk memproses semua jadwal tervalidasi menjadi tiket tugas.</p>
      <button onclick="aipRunGenerator()" class="px-6 py-2 btn-brand rounded-lg font-bold text-xs">Generate Tiket Sekarang</button>
    </div>`;

  window.viewAipMonitor = () => `
    <div class="sap-card rounded-xl p-4">
      <h3 class="font-bold text-sm mb-4">Monitoring Tiket AM</h3>
      <div class="space-y-2">
        ${AIP.tickets.length ? AIP.tickets.map(t => `
          <div class="p-3 border rounded-lg flex justify-between items-center text-xs">
            <div><div class="font-bold">${esc(t.machine_name)}</div><div>${aipActName(t.activity_id)} • ${t.status}</div></div>
          </div>`).join('') : '<p class="text-xs text-slate-500 text-center">Belum ada tiket.</p>'}
      </div>
    </div>`;

  window.viewAipGSheet = () => `<div class="p-6 text-center text-sm font-bold">Integrasi Google Sheets</div>`;
  
  // Refresh UI setelah load engine
  renderCurrentView();
})();