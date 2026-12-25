// LUMAINT AI Planning: schedule validation -> canonical AM ticket.
// Existing AM module owns assignment, execution, verification, history and Abnormality.
(function () {
  let running = false;
  const esc = v => typeof escapeHtml === 'function' ? escapeHtml(String(v ?? '')) : String(v ?? '');
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const validDate = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    const d=new Date(s+'T00:00:00'); return !Number.isNaN(d.getTime()) && ymd(d)===s;
  };
  const validShift = s => ['S1','S2','S3'].includes(s);
  const validGroup = s => ['A','B','C','NS'].includes(String(s||'').toUpperCase());
  const eligible = s => s && s.status==='Tervalidasi' && !s.needs_verify && validDate(s.plan_date) && validShift(s.shift_code) && validGroup(s.grup) && s.machine_code && s.activity_id &&
    (AIP.activities || []).some(a=>a.id===s.activity_id && a.active) &&
    aipMachinesAll().some(m=>m.code===s.machine_code && m.activeAm===true) &&
    typeof aipDraftReasons==='function' && aipDraftReasons({...s,participation:s.data?.participation ?? (s.source==='MANUAL' ? true : null)}).length===0;
  window.aipRunGenerator = async function(options = {}) {
    const automatic=options.automatic===true;
    if (running) return {created:0,skipped:0,errors:[]};
    if (!automatic && !aipCanAdmin()) {showToast('Generator khusus Admin.','error');return;}
    if (automatic && !aipCanStaff()) return {created:0,skipped:0,errors:[]};
    if (!state.currentUser || !AIP.loaded || typeof amCreateFromAiSchedule!=='function') {
      if(!automatic) showToast('Data AM belum siap. Hubungkan Supabase dan coba lagi.','error');
      return {created:0,skipped:0,errors:[]};
    }
    running=true;
    let created=0,skipped=0; const errors=[];
    try {
      // All validated schedules are prepared as held tickets, including future dates.
      // Native AM date/shift gate controls visibility to Staff, MO and Operator.
      const rows=(AIP.schedules||[]).filter(s=>s.status==='Tervalidasi');
      for (const s of rows) {
        if (!eligible(s)) {
          skipped++; errors.push(`${s.id}: jadwal tidak lengkap atau mesin/kegiatan tidak aktif`);
          continue;
        }
        try {
          let prepared=s;
          if(s.activity_id==='ACT-ROLLING-MO' && !s.suggested_pic) {
            const candidates=(AIP.rollingCfg||[]).filter(m=>m.active && String(m.grup||'').toUpperCase()===String(s.grup).toUpperCase());
            const counts=new Map();
            for(const t of state.amTickets||[]) if(t.planDate===s.plan_date && t.suggestedMo) counts.set(t.suggestedMo,(counts.get(t.suggestedMo)||0)+1);
            candidates.sort((a,b)=>(counts.get(a.moName)||0)-(counts.get(b.moName)||0)||(Number(a.order)||0)-(Number(b.order)||0));
            const pick=candidates.find(m=>(counts.get(m.moName)||0)<(Number(m.capacity)||AIP.rules.moDailyCapacity||3));
            if(pick) prepared={...s,suggested_pic:pick.moName};
          }
          const result=await amCreateFromAiSchedule(prepared);
          if(result.created) {
            created++;
            await aipAudit('CREATE','TICKET',result.ticket.id,`AI Planning: ${s.machine_name} ${s.plan_date} ${s.shift_code}`);
          } else skipped++;
        } catch(err) { errors.push(`${s.id}: ${err.message||err}`); }
      }
      AIP.tickets=(state.amTickets||[]).filter(t=>t.scheduleId);
      if(!automatic) {
        if(state.currentView==='aip_generate') renderCurrentView();
        showToast(`Generator: ${created} dibuat, ${skipped} sudah ada/dilewati, ${errors.length} gagal.`,errors.length?'error':'info');
      }
      if(errors.length) console.warn('AI Planning generator:',errors);
      return {created,skipped,errors};
    } finally {running=false;}
  };
  // Keep old public entry points but delegate to native AM workflow.
  window.aipApproveTicket = (id) => { navigateTo('am_staff'); if(typeof amOpenAssignModal==='function') amOpenAssignModal(id); };
  window.aipSubmitResult = (id) => { navigateTo('am_mo'); if(typeof amOpenExecuteModal==='function') amOpenExecuteModal(id); };
  window.AIP_VIEWS.aip_generate = () => {
    if(!aipCanAdmin()) return '<div class="sap-card p-4">Akses khusus Admin.</div>';
    const rows=(AIP.schedules||[]).filter(s=>s.status==='Tervalidasi');
    return `<div class="sap-card rounded-xl p-4 space-y-3"><h2 class="font-bold">Generate Tiket AM</h2>
      <p class="text-xs">Hanya jadwal tervalidasi (${rows.length}) yang diproses. Tiket masuk Wadah Jadwal Admin dan turun ke Staff sesuai tanggal/jam shift. Jadwal duplikat tidak dibuat ulang.</p>
      <button onclick="aipRunGenerator()" class="btn-brand rounded-lg px-4 py-2 text-xs">Generate Tiket dari Jadwal Tervalidasi</button>
      <button onclick="navigateTo('am_scheduled')" class="border rounded-lg px-4 py-2 text-xs">Buka Wadah Jadwal Admin</button></div>`;
  };
  window.AIP_VIEWS.aip_monitor = () => {
    const role=aipRole();
    const tickets=(state.amTickets||[]).filter(t=>t.scheduleId && (role==='ADMIN'||role==='PLANNER'||t.grup===state.currentUser?.grup));
    const links=role==='ADMIN'||role==='STAFF'||role==='PLANNER'
      ? [['am_scheduled','Wadah Jadwal Admin'],['am_staff','Wadah Staff'],['am_history','History AM']]
      : role==='MO' ? [['am_mo','Wadah AM MO'],['am_history','History AM']] : [['am_op','Wadah AM Operator'],['am_history','History AM']];
    return `<div class="sap-card rounded-xl p-4 space-y-3"><h2 class="font-bold">Monitoring Tiket AI Planning</h2>
      <div class="flex flex-wrap gap-2">${links.map(([id,l])=>`<button onclick="navigateTo('${id}')" class="border rounded-lg px-3 py-2 text-xs">${l}</button>`).join('')}</div>
      ${tickets.length?tickets.map(t=>`<div class="border rounded-lg p-3 text-xs"><b>${esc(t.machineName)}</b> • ${esc(t.typeLabel)}<div>${esc(t.planDate)} ${esc(t.shiftCode)} • Grup ${esc(t.grup)}</div><div>Status: ${esc(t.status)}</div></div>`).join(''):'<p class="text-xs">Belum ada tiket AI Planning untuk grup ini.</p>'}</div>`;
  };
  // Sweep after login/sync; retry each minute while a client is open. Not a server cron.
  setInterval(()=>{ if(state.currentUser && AIP.loaded) aipRunGenerator({automatic:true}); },60000);
})();
