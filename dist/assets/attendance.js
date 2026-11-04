window.Attendance=(()=>{
 const key='codesprout.attendance.v1',role=location.pathname.startsWith('/teacher')?'teacher':location.pathname.startsWith('/parent')?'parent':'student',e=Classroom.escape;
 const records=()=>Classroom.records(key);
 function save(lessonId,marks,now=Date.now()){
  const lesson=Classroom.schedule().find(l=>l.id===lessonId);
  if(!lesson||lesson.status!=='scheduled')return 'Attendance is unavailable for a cancelled or removed lesson.';
  if(Date.parse(lesson.date)>now)return 'Attendance can be marked once the lesson starts.';
  if(Object.keys(marks).some(id=>!lesson.students.includes(id)||!['present','absent','unmarked'].includes(marks[id])))return 'The student list changed. Reopen attendance and try again.';
  const all=records(),previous=all[lessonId]||{};
  all[lessonId]={...previous};
  for(const [id,status] of Object.entries(marks)){if(previous[id]?.status===status&&previous[id]?.lessonDate===lesson.date)continue;all[lessonId][id]={status,updatedAt:new Date(now).toISOString(),lessonDate:lesson.date,title:lesson.title,course:lesson.course,studentName:Classroom.students.find(s=>s.id===id)?.name||'Student'};}
  return Classroom.save(key,all)?'':'Could not save attendance in this browser. Please try again.';
 }
 const label=status=>status==='present'?'Present':status==='absent'?'Absent':'Not marked';
 function attach(lessonId){
  const lesson=Classroom.schedule().find(l=>l.id===lessonId);if(!lesson||role==='student')return;
  const current=records()[lessonId]||{},started=Date.parse(lesson.date)<=Date.now(),editable=started&&lesson.status==='scheduled';
  const section=document.createElement('section');section.className='attendance-detail';section.innerHTML=`<h3>Attendance</h3>${!started?'<p class="note">Attendance opens when the lesson starts. Future sessions are not counted as absences.</p>':''}${lesson.status==='cancelled'?'<p class="note">This lesson is cancelled. Any earlier attendance records are kept for reference.</p>':''}`;
  if(role==='teacher'){
   const form=document.createElement('form');form.className='teacher-form';form.innerHTML=lesson.students.map(id=>`<label for="attendance-${e(id)}">${e(Classroom.students.find(s=>s.id===id)?.name||'Unknown student')}</label><select id="attendance-${e(id)}" data-attendance-student="${e(id)}" ${editable?'':'disabled'}>${['unmarked','present','absent'].map(status=>`<option value="${status}" ${(current[id]?.lessonDate===lesson.date?current[id].status:'unmarked')===status?'selected':''}>${label(status)}</option>`).join('')}</select>`).join('')+`<button class="btn" type="submit" ${editable?'':'disabled'}>Save attendance locally</button><p role="status" id="attendance-save-status" class="note"></p>`;
   form.onsubmit=event=>{event.preventDefault();const marks=Object.fromEntries([...form.querySelectorAll('[data-attendance-student]')].map(s=>[s.dataset.attendanceStudent,s.value]));const error=save(lessonId,marks);form.querySelector('[role=status]').textContent=error||'Attendance saved. Parent history is updated.';};section.append(form);
  }else if(lesson.students.includes('alex')||current.alex){section.insertAdjacentHTML('beforeend',`<p><strong>Alex: ${label(current.alex?.status)}</strong></p>${current.alex?`<p class="note">Last updated ${e(new Date(current.alex.updatedAt).toLocaleString())}</p>`:''}`);}
  document.querySelector('#modal-content').append(section);
 }
 const originalOpen=ScheduleNotices.open;ScheduleNotices.open=n=>{originalOpen(n);attach(n.lessonId);};
 function history(){
  const data=records(),schedule=Classroom.schedule(),rows=[];
  for(const lesson of schedule){const record=data[lesson.id]?.alex;if(record||lesson.students.includes('alex')&&lesson.status==='scheduled'&&Date.parse(lesson.date)<=Date.now())rows.push({lesson,record});}
  for(const [id,students] of Object.entries(data))if(students.alex&&!schedule.some(l=>l.id===id))rows.push({lesson:{id,title:students.alex.title,date:students.alex.lessonDate,status:'removed'},record:students.alex});
  return rows.sort((a,b)=>Date.parse(b.record?.lessonDate||b.lesson.date)-Date.parse(a.record?.lessonDate||a.lesson.date));
 }
 function render(){const host=document.querySelector('#attendance-history');if(!host)return;const all=history(),rows=window.ParentAttendancePDF?ParentAttendancePDF.select(all):all,present=rows.filter(r=>r.record?.status==='present').length,absent=rows.filter(r=>r.record?.status==='absent').length;
  host.innerHTML=`<div class="dash-section-heading"><h2>Alex’s attendance</h2><span>${present} present · ${absent} absent · ${rows.length-present-absent} not marked</span></div><p class="note">Only recorded attendance counts. Past lessons without a record stay “Not marked.”</p>${rows.length?rows.map(({lesson:l,record:r})=>`<article class="attendance-row"><div><h3>${e(r?.title||l.title)}</h3><p>${e(Classroom.dateLabel(r?.lessonDate||l.date))}</p>${r&&r.lessonDate!==l.date?'<p class="note">Recorded for the original lesson time; the schedule has since changed.</p>':''}${l.status!=='scheduled'?`<p class="note">Lesson ${e(l.status)} · Historical record</p>`:''}</div><strong class="attendance-label">${label(r?.status)}</strong>${l.status!=='removed'?`<button class="btn light" data-attendance-lesson="${e(l.id)}">View lesson</button>`:''}</article>`).join(''):'<div class="attendance-empty"><h3>Every lesson is a little step.</h3><p>Attendance history will appear here once lessons begin and your teacher marks attendance.</p></div>'}`;
  if(window.ParentAttendancePDF)ParentAttendancePDF.decorate(host,all,render);
  host.querySelectorAll('[data-attendance-lesson]').forEach(b=>b.onclick=()=>{const l=Classroom.schedule().find(l=>l.id===b.dataset.attendanceLesson);if(l)ScheduleNotices.open({lessonId:l.id,title:l.title});});
 }
 if(role==='parent'){const panel=document.createElement('section');panel.className='panel attendance-panel';panel.id='attendance-history';document.querySelector('#parent-course-list').closest('section').after(panel);render();}
 window.addEventListener('storage',render);window.addEventListener('classroom-change',render);window.addEventListener('focus',render);return {key,save,history};
})();
