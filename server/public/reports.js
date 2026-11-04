window.SproutReports=(()=>{
 const saved=new Map();
 function download(bytes,type,name){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 async function mount(host,{api,E,school,memberId,role}){
  const parent=role==='parent';
  const ticket=(host.reportTicket||0)+1;host.reportTicket=ticket;
  const filters=saved.get(memberId)||{student:'',course:'',month:new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0'),status:'all'};
  saved.set(memberId,filters);
  host.innerHTML='<section class="platform-card"><h2>Attendance reports</h2><p role="status">Loading your report…</p></section>';
  let report;
  try{report=await api('/attendance-report?'+new URLSearchParams({...filters,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}));}
  catch(error){if(host.isConnected)host.innerHTML=`<section class="platform-card"><h2>Attendance reports</h2><p role="alert">${E(error.message)}</p></section>`;return;}
  if(!host.isConnected||host.reportTicket!==ticket)return;
  const selected=(key,value)=>filters[key]===value?'selected':'';
  const choices=(key,items,label)=>`<label for="report-${key}">${label}</label><select id="report-${key}" name="${key}"><option value="">${label==='Child'?'All linked children':'All '+label.toLowerCase()+'s'}</option>${filters[key]&&!items.some(x=>x.id===filters[key])?`<option value="${E(filters[key])}" selected>Previously selected ${label.toLowerCase()} (unavailable)</option>`:''}${items.map(x=>`<option value="${E(x.id)}" ${selected(key,x.id)}>${E(x.name)}</option>`).join('')}</select>`;
  const date=value=>new Date(value).toLocaleString(undefined,{timeZone:report.filters.timeZone,dateStyle:'medium',timeStyle:'short'});
  const labels=[['School',school],[parent?'Child':'Student',filters.student?(report.students.find(x=>x.id===filters.student)?.name||(parent?'Unavailable child':'Unavailable student')):(parent?'All linked children':'All students')],['Course',filters.course?(report.courses.find(x=>x.id===filters.course)?.name||'Unavailable course'):'All courses'],['Month',filters.month||'All months'],['Status',filters.status],['Time zone',report.filters.timeZone]];
  const totals=`${report.rows.length} ${report.rows.length===1?'record':'records'} · ${report.totals.present} present · ${report.totals.absent} absent · ${report.totals.unmarked} unmarked`;
  host.innerHTML=`<section class="platform-card"><div class="pilot-card-title"><h2>Attendance reports</h2><button class="btn light" id="refresh-report">Refresh report</button></div><p>${parent?'Only your currently linked children appear here. ':''}One record per student per started lesson. Upcoming and cancelled lessons are excluded. Unmarked is not counted as absent. Times use ${E(report.filters.timeZone)}.</p><form id="report-filters" class="pilot-report-filters pilot-form"><div>${choices('student',report.students,parent?'Child':'Student')}</div><div>${choices('course',report.courses,'Course')}</div><div><label for="report-month">Month (leave blank for all)</label><input type="month" id="report-month" name="month" value="${E(filters.month)}" min="2000-01" max="2100-12"></div>${parent?'':`<div><label for="report-status">Attendance status</label><select id="report-status" name="status">${['all','present','absent','unmarked'].map(s=>`<option value="${s}" ${selected('status',s)}>${s==='all'?'All statuses':s[0].toUpperCase()+s.slice(1)}</option>`).join('')}</select></div>`}<div class="pilot-actions"><button class="btn" type="submit">Apply filters</button><button class="btn light" type="button" id="reset-report">Reset filters</button></div></form><p class="pilot-stat" role="status">Filtered totals · ${E(totals)}</p><div class="pilot-actions">${parent?'':'<button class="btn light" id="report-csv">Download CSV</button>'}<button class="btn" id="report-pdf">Download PDF</button></div><p class="note">Downloads use the applied filters and results below. Apply any filter changes before downloading.</p><p id="report-result" role="status"></p><div class="pilot-list">${report.rows.map(r=>`<article class="pilot-row"><span class="pilot-status">${E(r.status[0].toUpperCase()+r.status.slice(1))}</span><h3>${E(r.student)} · ${E(r.lesson)}</h3><p>${E(r.course)} · ${E(date(r.startsAt))}</p><p>Teacher: ${E(r.teacher)}</p><p class="note">${r.updatedAt?'Last marked '+E(date(r.updatedAt)):'Not marked yet'}</p></article>`).join('')||'<p>No attendance records match these filters. Try another month or reset the filters.</p>'}</div></section>`;
  const redraw=()=>mount(host,{api,E,school,memberId,role});
  host.querySelector('#report-filters').onsubmit=e=>{e.preventDefault();for(const key of ['student','course','month','status'])filters[key]=e.target.elements[key]?.value||(key==='status'?'all':'');redraw();};
  host.querySelector('#refresh-report').onclick=redraw;
  host.querySelector('#reset-report').onclick=()=>{Object.assign(filters,{student:'',course:'',month:'',status:'all'});redraw();};
  // Export the exact loaded snapshot. Recheck authorization before releasing a file.
  const exportReport=async(kind)=>{
   const result=host.querySelector('#report-result'),buttons=[...host.querySelectorAll('#report-csv,#report-pdf')];buttons.forEach(b=>b.disabled=true);result.textContent='Preparing download…';
   try{
    const fresh=await api('/attendance-report?'+new URLSearchParams(report.filters));
    if(JSON.stringify(fresh.rows)!==JSON.stringify(report.rows))throw Error('Attendance or your access changed. Refresh the report before downloading.');
    const name=(parent?'codesprout-family-attendance-':'codesprout-attendance-')+(report.filters.month||'all-months')+'-'+report.filters.status;
    if(kind==='csv'){
     const data=[['CodeSprout attendance report'],...labels,['Generated',report.generatedAt],['Filtered records',report.rows.length],['Present',report.totals.present],['Absent',report.totals.absent],['Unmarked',report.totals.unmarked],[],['Student','Course','Lesson','Teacher','Lesson date ('+report.filters.timeZone+')','Attendance','Last marked (UTC)','Session ID'],...report.rows.map(r=>[r.student,r.course,r.lesson,r.teacher,date(r.startsAt),r.status,r.updatedAt||'',r.sessionId])];
     download('\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8',name+'.csv');
    }else{
     const bytes=await window.AttendancePDF.build({includeAttendance:false,title:'Attendance report',reportLabel:parent?'LOCAL FAMILY REPORT':'LOCAL SCHOOL REPORT',generatedAt:date(report.generatedAt),filters:labels,sections:[{title:'Filtered totals',headers:['Records','Present','Absent','Unmarked'],widths:[133,130,130,130],data:[[report.rows.length,report.totals.present,report.totals.absent,report.totals.unmarked]]},{title:'Attendance details',headers:['Student / teacher','Course / lesson','Lesson date','Status'],widths:[125,185,135,78],data:report.rows.map(r=>[r.student+'\nTeacher: '+r.teacher,r.course+'\n'+r.lesson,date(r.startsAt),r.status]),empty:'No attendance records match these filters.'}],footer:'Local report. One record per student per started lesson. Upcoming and cancelled lessons are excluded. Unmarked is not counted as absent.'});
     download(bytes,'application/pdf',name+'.pdf');
    }
    result.textContent=kind.toUpperCase()+' download started · '+report.rows.length+(report.rows.length===1?' record.':' records.');
   }catch(error){result.textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}
  };
  host.querySelector('#report-csv')?.addEventListener('click',()=>exportReport('csv'));host.querySelector('#report-pdf').onclick=()=>exportReport('pdf');
 }
 return {mount};
})();
