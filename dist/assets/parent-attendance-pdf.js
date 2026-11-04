window.ParentAttendancePDF=(()=>{
 let month='',busy=false;
 const monthOf=value=>{const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
 const select=rows=>rows.filter(r=>!month||monthOf(r.record?.lessonDate||r.lesson.date)===month);
 function pdfRows(history){return history.map(({lesson:l,record:r})=>({studentId:'alex',student:'Alex',course:Classroom.names[r?.course??l.course]||'Course not recorded',title:(r?.title||l.title)+(l.status!=='scheduled'?` (${l.status}; historical record)`:r&&r.lessonDate!==l.date?' (original lesson time)':''),date:r?.lessonDate||l.date,status:['present','absent'].includes(r?.status)?r.status:'unmarked'}));}
 function decorate(host,all,refresh){
  const e=Classroom.escape,current=monthOf(new Date()),months=[...new Set([current,...all.map(r=>monthOf(r.record?.lessonDate||r.lesson.date))])].sort().reverse();
  const toolbar=document.createElement('div');toolbar.className='parent-attendance-tools';toolbar.innerHTML=`<label for="parent-attendance-month">Month<select id="parent-attendance-month"><option value="">All months</option>${months.map(m=>`<option value="${m}" ${m===month?'selected':''}>${e(new Date(m+'-01T12:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}))}</option>`).join('')}</select></label><button class="btn" id="parent-attendance-pdf" ${busy||!select(all).length?'disabled':''}>${busy?'Preparing PDF…':'Download Alex’s PDF'}</button><p class="note" role="status" id="parent-attendance-export-status">${select(all).length?'Downloads only Alex’s attendance for the selected month.':'No attendance history for this month yet.'}</p>`;
  host.querySelector('.dash-section-heading').after(toolbar);
  toolbar.querySelector('select').onchange=event=>{month=event.target.value;refresh();document.querySelector('#parent-attendance-month').focus();};
  toolbar.querySelector('button').onclick=async()=>{
   if(busy)return;const rows=pdfRows(select(Attendance.history())),selectedMonth=month;if(!rows.length)return;busy=true;refresh();
   try{const totals={name:'Alex',present:0,absent:0,unmarked:0,total:rows.length};rows.forEach(r=>totals[r.status]++);
    const bytes=await AttendancePDF.build({rows,groups:[totals],title:'Alex’s attendance history',filters:[['Student','Alex'],['Month',selectedMonth?new Date(selectedMonth+'-01T12:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}):'All months']],footer:'Local family report. Only Alex’s attendance is included. Unmarked lessons are not absences. Saved historical records use their original lesson date, including cancelled or removed lessons.'});
    const name=`codesprout-alex-attendance-${selectedMonth||'all-months'}.pdf`,url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);busy=false;refresh();document.querySelector('#parent-attendance-export-status').textContent=`PDF download started: ${name} (${rows.length} records).`;
   }catch{busy=false;refresh();document.querySelector('#parent-attendance-export-status').textContent='Could not create the PDF. Please try again.';}
  };
 }
 return {select,pdfRows,decorate};
})();
