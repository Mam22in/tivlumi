window.SproutReports=(()=>{
 const saved=new Map();
 function download(bytes,type,name){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 async function mount(host,{api,E,school,memberId,role}){
  const parent=role==='parent';
  const ticket=(host.reportTicket||0)+1;host.reportTicket=ticket;
  const filters=saved.get(memberId)||{student:'',course:'',month:new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0'),status:'all'};
  saved.set(memberId,filters);
  host.innerHTML=Tr('<section class="platform-card"><h2>Attendance reports</h2><p role="status">Loading your report…</p></section>');
  let report;
  try{report=await api('/attendance-report?'+new URLSearchParams({...filters,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}));}
  catch(error){if(host.isConnected)host.innerHTML=Tr`<section class="platform-card"><h2>Attendance reports</h2><p role="alert">${E(error.message)}</p></section>`;return;}
  if(!host.isConnected||host.reportTicket!==ticket)return;
  const selected=(key,value)=>filters[key]===value?'selected':'';
  const choices=(key,items,label)=>`<label for="report-${key}">${Tr(label)}</label><select id="report-${key}" name="${key}"><option value="">${{Child:Tr('All linked children'),Student:Tr('All students'),Course:Tr('All courses')}[label]}</option>${filters[key]&&!items.some(x=>x.id===filters[key])?Tr`<option value="${E(filters[key])}" selected>Previous selection (unavailable)</option>`:''}${items.map(x=>`<option value="${E(x.id)}" ${selected(key,x.id)}>${E(x.name)}</option>`).join('')}</select>`;
  const date=value=>new Date(value).toLocaleString(Tr.locale,{timeZone:report.filters.timeZone,dateStyle:'medium',timeStyle:'short'}).replaceAll('\u200f','');
  const labels=[[Tr('School'),school],[parent?Tr('Child'):Tr('Student'),filters.student?(report.students.find(x=>x.id===filters.student)?.name||(parent?Tr('Unavailable child'):Tr('Unavailable student'))):(parent?Tr('All linked children'):Tr('All students'))],[Tr('Course'),filters.course?(report.courses.find(x=>x.id===filters.course)?.name||Tr('Unavailable course')):Tr('All courses')],[Tr('Month'),filters.month||Tr('All months')],[Tr('Status'),filters.status==='all'?Tr('All statuses'):Tr.word(filters.status)],[Tr('Time zone'),report.filters.timeZone]];
  const totals=Tr`Records: ${report.rows.length} · Present: ${report.totals.present} · Absent: ${report.totals.absent} · Unmarked: ${report.totals.unmarked}`;
  host.innerHTML=Tr`<section class="platform-card"><div class="pilot-card-title"><h2>Attendance reports</h2><button class="btn light" id="refresh-report">Refresh report</button></div><p>${parent?Tr('Only your currently linked children appear here. '):''}One record per student per started lesson. Upcoming and cancelled lessons are excluded. Unmarked is not counted as absent. Times use ${E(report.filters.timeZone)}.</p><form id="report-filters" class="pilot-report-filters pilot-form"><div>${choices('student',report.students,parent?'Child':'Student')}</div><div>${choices('course',report.courses,'Course')}</div><div><label for="report-month">Month (leave blank for all)</label><input type="month" id="report-month" name="month" value="${E(filters.month)}" min="2000-01" max="2100-12"></div>${parent?'':Tr`<div><label for="report-status">Attendance status</label><select id="report-status" name="status">${['all','present','absent','unmarked'].map(s=>`<option value="${s}" ${selected('status',s)}>${s==='all'?Tr('All statuses'):Tr.word(s)}</option>`).join('')}</select></div>`}<div class="pilot-actions"><button class="btn" type="submit">Apply filters</button><button class="btn light" type="button" id="reset-report">Reset filters</button></div></form><p class="pilot-stat" role="status">Filtered totals · ${E(totals)}</p><div class="pilot-actions">${parent?'':Tr('<button class="btn light" id="report-csv">Download CSV</button>')}<button class="btn" id="report-pdf">Download PDF</button></div><p class="note">Downloads use the applied filters and results below. Apply any filter changes before downloading.</p><p id="report-result" role="status"></p><div class="pilot-list">${report.rows.map(r=>Tr`<article class="pilot-row"><span class="pilot-status">${E(Tr.word(r.status))}</span><h3>${E(r.student)} · ${E(r.lesson)}</h3><p>${E(r.course)} · ${E(date(r.startsAt))}</p><p>Teacher: ${E(r.teacher)}</p><p class="note">${r.updatedAt?Tr('Last marked ')+E(date(r.updatedAt)):Tr('Not marked yet')}</p></article>`).join('')||Tr('<p>No attendance records match these filters. Try another month or reset the filters.</p>')}</div></section>`;
  const redraw=()=>mount(host,{api,E,school,memberId,role});
  host.querySelector('#report-filters').onsubmit=e=>{e.preventDefault();for(const key of ['student','course','month','status'])filters[key]=e.target.elements[key]?.value||(key==='status'?'all':'');redraw();};
  host.querySelector('#refresh-report').onclick=redraw;
  host.querySelector('#reset-report').onclick=()=>{Object.assign(filters,{student:'',course:'',month:'',status:'all'});redraw();};
  // Export the exact loaded snapshot. Recheck authorization before releasing a file.
  const exportReport=async(kind)=>{
   const result=host.querySelector('#report-result'),buttons=[...host.querySelectorAll('#report-csv,#report-pdf')];buttons.forEach(b=>b.disabled=true);result.textContent=Tr('Preparing download…');
   try{
    const fresh=await api('/attendance-report?'+new URLSearchParams(report.filters));
    if(JSON.stringify(fresh.rows)!==JSON.stringify(report.rows))throw Error(Tr('Attendance or your access changed. Refresh the report before downloading.'));
    const name=(parent?'tivlumi-family-attendance-':'tivlumi-attendance-')+(report.filters.month||'all-months')+'-'+report.filters.status;
    if(kind==='csv'){
     const data=[[Tr('Tivlumi attendance report')],...labels,[Tr('Generated'),report.generatedAt],[Tr('Filtered records'),report.rows.length],[Tr('Present'),report.totals.present],[Tr('Absent'),report.totals.absent],[Tr('Unmarked'),report.totals.unmarked],[],[Tr('Student'),Tr('Course'),Tr('Lesson'),Tr('Teacher'),Tr('Lesson date (')+report.filters.timeZone+')',Tr('Attendance'),Tr('Last marked (UTC)'),Tr('Session ID')],...report.rows.map(r=>[r.student,r.course,r.lesson,r.teacher,date(r.startsAt),Tr.word(r.status),r.updatedAt||'',r.sessionId])];
     download('\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8',name+'.csv');
    }else{
     const bytes=await window.AttendancePDF.build({includeAttendance:false,title:Tr('Attendance report'),reportLabel:parent?Tr('LOCAL FAMILY REPORT'):Tr('LOCAL SCHOOL REPORT'),generatedAt:date(report.generatedAt),filters:labels,sections:[{title:Tr('Filtered totals'),headers:[Tr('Records'),Tr('Present'),Tr('Absent'),Tr('Unmarked')],widths:[133,130,130,130],data:[[report.rows.length,report.totals.present,report.totals.absent,report.totals.unmarked]]},{title:Tr('Attendance details'),headers:[Tr('Student / teacher'),Tr('Course / lesson'),Tr('Lesson date'),Tr('Status')],widths:[125,185,135,78],data:report.rows.map(r=>[r.student+Tr('\nTeacher: ')+r.teacher,r.course+'\n'+r.lesson,date(r.startsAt),Tr.word(r.status)]),empty:Tr('No attendance records match these filters.')}],footer:Tr('Local report. One record per student per started lesson. Upcoming and cancelled lessons are excluded. Unmarked is not counted as absent.')});
     download(bytes,'application/pdf',name+'.pdf');
    }
    result.textContent=kind.toUpperCase()+Tr(' download started · ')+report.rows.length;
   }catch(error){result.textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}
  };
  host.querySelector('#report-csv')?.addEventListener('click',()=>exportReport('csv'));host.querySelector('#report-pdf').onclick=()=>exportReport('pdf');
 }
 return {mount};
})();
