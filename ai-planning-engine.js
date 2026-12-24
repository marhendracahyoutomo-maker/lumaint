// =========================================================================
// LUMAINT — AI PLANNING ENGINE (BAGIAN 2: Generate, Approval, Abnormality-Link)
// =========================================================================
(function () {
  // 1. GENERATE TIKET (ENGINE OTOMATIS)
  window.aipRunGenerator = async function () {
    const today = aipToday();
    const activeMachines = aipMachinesAll().filter(m => m.activeAm);
    let created = 0;

    activeMachines.forEach(m => {
      AIP.activities.filter(a => a.active).forEach(act => {
        // Logic: Jika jadwal manual/excel sudah ada di AIP.schedules, jangan buat tiket duplikat
        const scheduled = AIP.schedules.find(s => s.plan_date === today && s.machine_code === m.code && s.activity_id === act.id && s.status !== 'Cancelled');
        if (scheduled && scheduled.status === 'Tervalidasi') {
          // Buat Tiket AM
          const ticket = {
            id: aipUid('AM'),
            schedule_id: scheduled.id,
            plan_date: today,
            shift_code: scheduled.shift_code,
            grup: scheduled.grup,
            machine_code: m.code,
            machine_name: m.name,
            activity_id: act.id,
            target_role: act.targetRole,
            status: 'Menunggu Approval Staff',
            recommended_executor: scheduled.suggested_pic || '',
            assigned_to: '', approved_by: '', generated_abn_id: '',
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

  // 2. APPROVAL STAFF
  window.aipApproveTicket = async (id, executor) => {
    const t = AIP.tickets.find(x => x.id === id);
    if (!t) return;
    t.status = 'Assigned';
    t.assigned_to = executor;
    t.approved_by = state.currentUser.idUser;
    t.approved_at = new Date().toISOString();
    await aipSaveConfig('am_tickets', AIP.tickets, `Approval tiket ${id} ke ${executor}`);
    renderCurrentView(); showToast('Tiket telah di-assign!');
  };

  // 3. EKSEKUSI & LINK KE ABNORMALITY
  window.aipSubmitResult = async (id, data, isNotOk) => {
    const t = AIP.tickets.find(x => x.id === id);
    t.status = 'Completed';
    t.data.checklist = data;
    
    // AUTO-CREATE ABNORMALITY JIKA NOT OK
    if (isNotOk) {
      const abnId = nextAbnId();
      const abn = {
        id: abnId, createdAt: new Date().toISOString(), reporterName: state.currentUser.idUser,
        grup: t.grup, jabatan: state.currentUser.role, jenisMesin: 'AM_MESIN',
        bagianMesin: `${t.machine_name} - ${t.activity_id}`,
        jenisKerusakan: 'AM_CHECK_FAIL', deskripsi: `Hasil AM Not OK: ${data.notes || 'Parameter tidak sesuai standar'}`,
        kategori: 'Major (Red Tag)', status: 'OPEN', isProject: false
      };
      state.abnTickets.unshift(abn);
      safeSet(KEYS.ABN_TICKETS, state.abnTickets);
      await pushToCloud('upsert_abn', abn);
      t.status = 'Abnormality Generated';
      t.generated_abn_id = abnId;
    }
    
    await aipSaveConfig('am_tickets', AIP.tickets, `Selesai tiket ${id}`);
    renderCurrentView(); showToast('Hasil AM tersimpan!');
  };

  // 4. TAB MONITORING
  window.AIP_VIEWS.aip_monitor = () => {
    const list = AIP.tickets.filter(t => t.status !== 'Cancelled');
    return `
      <div class="sap-card rounded-xl p-4 space-y-3">
        <h2 class="font-bold text-sm">Monitoring Tiket AM</h2>
        <div class="space-y-2">
          ${list.map(t => `
            <div class="p-3 border rounded-lg flex justify-between items-center text-xs">
              <div><div class="font-bold">${esc(t.machine_name)}</div><div>${aipActName(t.activity_id)} • ${t.status}</div></div>
              ${t.status === 'Menunggu Approval Staff' && aipCanStaff() ? `<button onclick="openAssignModal('${t.id}')" class="btn-brand px-3 py-1 rounded">Assign</button>` : ''}
            </div>`).join('')}
        </div>
      </div>
    `;
  };
})();