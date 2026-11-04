window.AttendanceNotices=(()=>{
 function items(role,now=Date.now()){
  const data=Classroom.records('codesprout.attendance.v1'),schedule=Classroom.schedule();
  if(role==='parent')return Object.entries(data).flatMap(([lessonId,students])=>{
   const record=students[Ownership.studentId];if(record?.status!=='absent')return [];
   const lesson=schedule.find(l=>l.id===lessonId),historical=!lesson||lesson.status==='cancelled'||lesson.date!==record.lessonDate;
   return [{id:`absence:${lessonId}:${Ownership.studentId}:${record.updatedAt}`,attendance:true,lessonId,title:record.title||lesson?.title||'Lesson',date:record.updatedAt,label:(Classroom.students.find(s=>s.id===Ownership.studentId)?.name||'Your child')+' was marked absent',record,details:`${Classroom.dateLabel(record.lessonDate)}${historical?' · Historical attendance record':''}`}];
  });
  if(role!=='teacher')return [];
  return schedule.flatMap(lesson=>{
   if(lesson.status!=='scheduled'||Date.parse(lesson.date)+lesson.duration*60000>now)return [];
   const missing=lesson.students.filter(id=>{const r=data[lesson.id]?.[id];return !r||r.lessonDate!==lesson.date||!['present','absent'].includes(r.status);});
   if(!missing.length)return [];
   return [{id:`attendance-due:${lesson.id}:${lesson.date}:${[...missing].sort().join(',')}`,attendance:true,lessonId:lesson.id,title:lesson.title,date:lesson.date,label:'Attendance needs marking',details:`${missing.length} ${missing.length===1?'student':'students'} not marked · ${Classroom.dateLabel(lesson.date)}`}];
  });
 }
 function open(n){
  if(Classroom.schedule().some(l=>l.id===n.lessonId)){ScheduleNotices.open(n);document.querySelector('.attendance-detail')?.scrollIntoView({block:'nearest'});return;}
  const e=Classroom.escape;show(`<h2 id="modal-title">${e(n.title)}</h2><p>${e(n.label)}.</p><p>${e(Classroom.dateLabel(n.record.lessonDate))}</p><p class="note">This lesson is no longer on the schedule. The saved attendance record is retained in parent history.</p>`);
 }
 return {items,open};
})();
