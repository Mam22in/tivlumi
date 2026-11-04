window.AttendanceReports=(()=>{
 const monthOf=date=>{const d=new Date(date);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
 function rows(schedule,records,directory,now=Date.now()){
  return schedule.filter(l=>l.status==='scheduled'&&Number.isFinite(Date.parse(l.date))&&Date.parse(l.date)+l.duration*60000<=now).flatMap(l=>[...new Set(l.students)].map(id=>{
   const saved=records[l.id]?.[id],record=saved?.lessonDate===l.date?saved:null;
   return {lessonId:l.id,title:l.title,date:l.date,month:monthOf(l.date),studentId:id,student:directory.students.find(s=>s.id===id)?.name||saved?.studentName||'Unknown student',courseId:String(l.course),course:directory.courses.find(c=>c.id===l.course)?.name||'Unknown course',status:['present','absent'].includes(record?.status)?record.status:'unmarked',updatedAt:record?.updatedAt};
  }));
 }
 function filter(list,filters){return list.filter(r=>(!filters.student||r.studentId===filters.student)&&(!filters.course||r.courseId===filters.course)&&(!filters.month||r.month===filters.month)&&(!filters.status||r.status===filters.status));}
 function summary(list,group){const groups=new Map();for(const row of list){const id=group==='student'?row.studentId:group==='course'?row.courseId:row.month,name=group==='student'?row.student:group==='course'?row.course:row.month;if(!groups.has(id))groups.set(id,{name,present:0,absent:0,unmarked:0,total:0});const s=groups.get(id);s[row.status]++;s.total++;}return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name));}
 function csv(matrix){
  const cell=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text)||/^[\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
  return '\uFEFF'+matrix.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
 }
 function exportRows(list){return csv([['Student ID','Student','Course ID','Course','Lesson ID','Lesson','Lesson date and time (device local)','Month','Attendance','Attendance updated at (UTC)'],...list.map(r=>[r.studentId,r.student,r.courseId,r.course,r.lessonId,r.title,r.date,r.month,r.status==='unmarked'?'Not marked':r.status==='present'?'Present':'Absent',r.updatedAt||''])]);}
 function exportSummary(list,group){return csv([[group==='student'?'Student':group==='course'?'Course':'Month','Present','Absent','Not marked','Total'],...summary(list,group).map(s=>[s.name,s.present,s.absent,s.unmarked,s.total])]);}
 const e=Classroom.escape,panel=document.createElement('section');panel.id='attendance-reports';panel.className='panel attendance-report';panel.setAttribute('aria-labelledby','attendance-report-title');
 panel.innerHTML='<div class="dash-section-heading"><div><div class="overline">EVERY LESSON COUNTS</div><h2 id="attendance-report-title">Attendance reports</h2></div></div><p class="note">One record per student per ended lesson. Future, in-progress, cancelled, and removed lessons are excluded. Attendance from an earlier rescheduled date does not mark the new session.</p><div class="report-filters"><label>Student<select id="report-student"></select></label><label>Course<select id="report-course"></select></label><label>Month<select id="report-month"></select></label><label>Attendance<select id="report-status"><option value="">All statuses</option><option value="present">Present</option><option value="absent">Absences only</option><option value="unmarked">Unmarked only</option></select></label><label>Group by<select id="report-group"><option value="student">Student</option><option value="course">Course</option><option value="month">Month</option></select></label><button class="btn light" id="report-reset">Reset filters</button></div><div class="report-export-actions"><button class="btn" id="report-export">Download filtered CSV</button><button class="btn light" id="report-export-summary">Download summary CSV</button><button class="btn" id="report-pdf">Download PDF</button><button class="btn light" id="report-print">Print / Save PDF</button></div><p class="note">Exports use the current filters. Summary CSV follows “Group by.” Dates use device local time unless marked UTC.</p><p id="report-export-status" class="note" role="status"></p><p id="report-result-count" class="note" role="status"></p><div id="report-totals" class="report-totals"></div><div id="report-summary"></div><h3 class="report-detail-heading">Lesson attendance</h3><div id="report-details"></div>';
 document.querySelector('main').append(panel);const $=id=>panel.querySelector('#'+id);let initialized=false;
 function options(id,list,all){const select=$(id),old=select.value;select.innerHTML=`<option value="">${all}</option>`+list.map(([v,n])=>`<option value="${e(v)}">${e(n)}</option>`).join('');if(list.some(([v])=>v===old))select.value=old;}
 function table(caption,headers,body){return `<div class="report-table-scroll" tabindex="0" role="region" aria-label="${caption}"><table><caption>${caption}</caption><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;}
 function render(){
  const directory=AdminData.read(),all=rows(Classroom.schedule(),Classroom.records('codesprout.attendance.v1'),directory),current=monthOf(new Date());
  options('report-student',directory.students.map(s=>[s.id,s.name]),'All students');options('report-course',directory.courses.map(c=>[String(c.id),c.name]),'All courses');options('report-month',[...new Set([current,...all.map(r=>r.month)])].sort().reverse().map(m=>[m,new Date(m+'-01T12:00').toLocaleDateString(undefined,{month:'long',year:'numeric'})]),'All months');if(!initialized){$('report-month').value=current;initialized=true;}
  const filters={student:$('report-student').value,course:$('report-course').value,month:$('report-month').value,status:$('report-status').value},list=filter(all,filters),totals={present:0,absent:0,unmarked:0};list.forEach(r=>totals[r.status]++);
  $('report-export').disabled=!list.length;$('report-export-summary').disabled=!list.length;$('report-pdf').disabled=!list.length;
  $('report-export-status').textContent=list.length?'':'No matching rows to export. Change the filters to download a report.';
  $('report-result-count').textContent=`${list.length} student-lesson ${list.length===1?'record':'records'} match these filters.`;
  $('report-totals').innerHTML=Object.entries(totals).map(([name,n])=>`<div><strong>${n}</strong><span>${name==='unmarked'?'Not marked':name==='absent'?'Absent':'Present'}</span></div>`).join('');
  const groups=summary(list,$('report-group').value);
  $('report-summary').innerHTML=groups.length?table('Attendance summary',['Group','Present','Absent','Not marked','Total'],groups.map(s=>`<tr><th scope="row">${e(s.name)}</th><td>${s.present}</td><td>${s.absent}</td><td>${s.unmarked}</td><td>${s.total}</td></tr>`).join('')):'<div class="report-empty"><h3>No attendance records match.</h3><p>Try another month or clear a filter. Ended lessons appear even when attendance has not been marked.</p></div>';
  $('report-details').innerHTML=list.length?table('Individual lesson records',['Student','Course / lesson','Date','Attendance','Details'],list.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map(r=>`<tr><th scope="row">${e(r.student)}</th><td>${e(r.course)}<br><small>${e(r.title)}</small></td><td>${e(Classroom.dateLabel(r.date))}</td><td>${r.status==='unmarked'?'Not marked':r.status==='absent'?'Absent':'Present'}</td><td><button class="btn light" data-report-lesson="${e(r.lessonId)}">View lesson</button></td></tr>`).join('')):'';
  panel.querySelectorAll('[data-report-lesson]').forEach(b=>b.onclick=()=>{const l=Classroom.schedule().find(l=>l.id===b.dataset.reportLesson);if(l)ScheduleNotices.open({lessonId:l.id,title:l.title});});
 }
 panel.querySelectorAll('select').forEach(s=>s.onchange=render);$('report-reset').onclick=()=>{panel.querySelectorAll('select').forEach(s=>s.selectedIndex=0);render();};
 function download(kind){
  render();
  const list=filter(rows(Classroom.schedule(),Classroom.records('codesprout.attendance.v1'),AdminData.read()),{student:$('report-student').value,course:$('report-course').value,month:$('report-month').value,status:$('report-status').value}).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  if(!list.length)return;
  const group=$('report-group').value,text=kind==='summary'?exportSummary(list,group):exportRows(list);
  const name=`codesprout-attendance-${kind==='summary'?'summary-by-'+group:'records'}-${$('report-month').value||'all-months'}-${$('report-status').value||'all-statuses'}.csv`;
  try{const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);$('report-export-status').textContent=`CSV download started: ${name} (${kind==='summary'?summary(list,group).length:list.length} rows).`;}catch{$('report-export-status').textContent='Could not start the download. Please try again.';}
 }
 $('report-pdf').onclick=()=>AttendancePDF.download(panel);
 $('report-print').onclick=()=>AttendancePrint.open(panel);
 $('report-export').onclick=()=>download('records');$('report-export-summary').onclick=()=>download('summary');
 window.addEventListener('storage',render);window.addEventListener('classroom-change',render);window.addEventListener('focus',render);render();
 return {rows,filter,summary,csv,exportRows,exportSummary,render};
})();
