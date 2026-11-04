window.ScheduleNotices=(()=>{
  const save=Classroom.save;
  const fields=['title','course','date','duration','status','teacherId','students'];
  const snapshot=l=>Object.fromEntries(fields.map(k=>[k,l[k]??null]));
  const signature=l=>JSON.stringify(snapshot(l));
  Classroom.save=function(key,value){
    if(key===Classroom.keys.schedule&&Array.isArray(value)){
      const previous=Classroom.read(key,null);
      value=value.map(lesson=>{
        const old=Array.isArray(previous)?previous.find(l=>l.id===lesson.id):null;
        const history=old?._noticeHistory||[];
        if(!Array.isArray(previous)||old&&signature(old)===signature(lesson))return {...lesson,_noticeHistory:history};
        return {...lesson,_noticeHistory:[...history,{id:crypto.randomUUID(),date:new Date().toISOString(),before:old?snapshot(old):null,after:snapshot(lesson)}]};
      });
    }
    return save(key,value);
  };
  function items(role,now=Date.now()){
    const teacher=role==='teacher',list=Classroom.schedule(),notices=[];
    for(const lesson of list){
      const start=Date.parse(lesson.date),end=start+lesson.duration*60000;
      if(lesson.status==='scheduled'&&(teacher||lesson.students.includes(Ownership.studentId))&&end>now&&start<=now+7*86400000){
        const phase=start<=now?'In progress':start-now<=86400000?'Within 24 hours':'This week';
        notices.push({id:`lesson-reminder:${lesson.id}:${signature(lesson)}:${phase}`,lessonId:lesson.id,title:lesson.title,date:lesson.date,label:`Lesson reminder · ${phase}`,schedule:true,details:`${Classroom.dateLabel(lesson.date)} · ${lesson.duration} minutes · Device local time`});
      }
      for(const change of lesson._noticeHistory||[]){
        const before=change.before,after=change.after;
        if(!teacher&&!before?.students?.includes(Ownership.studentId)&&!after.students?.includes(Ownership.studentId))continue;
        const label=!before?'New lesson scheduled':after.status==='cancelled'?'Lesson cancelled':before.status==='cancelled'?'Lesson restored':!teacher&&before.students?.includes(Ownership.studentId)&&!after.students?.includes(Ownership.studentId)?'Removed from lesson':'Lesson schedule updated';
        notices.push({id:`schedule-change:${change.id}`,lessonId:lesson.id,title:after.title,date:change.date,label,schedule:true,change,details:before&&before.date!==after.date?`Moved from ${Classroom.dateLabel(before.date)} to ${Classroom.dateLabel(after.date)}`:`${Classroom.dateLabel(after.date)} · ${after.duration} minutes`});
      }
    }
    return notices;
  }
  function open(n){
    const e=Classroom.escape,lesson=Classroom.schedule().find(l=>l.id===n.lessonId);
    const describe=l=>`${l.seriesId?`<p class="note">Weekly series · Session ${l.seriesIndex} of ${l.seriesCount}</p>`:''}<p>${e(l.title)} · ${e(Classroom.names[l.course]||'Course')}</p><p>${e(Classroom.dateLabel(l.date))} · ${l.duration} minutes · Device local time</p><p>Status: ${e(l.status)} · Teacher: ${e(AdminData.read().teachers.find(t=>t.id===l.teacherId)?.name||'Not assigned')}</p><p>Students: ${(l.students||[]).map(id=>e(Classroom.students.find(s=>s.id===id)?.name||'Unknown student')).join(', ')}</p>`;
    show(`<div class="overline">LOCAL LESSON UPDATE</div><h2 id="modal-title">${e(n.title)}</h2>${n.change?`<h3>${e(n.label)}</h3>${n.change.before?`<h4>Before this change</h4>${describe(n.change.before)}`:''}<h4>After this change</h4>${describe(n.change.after)}<hr>`:''}<h3>Current schedule</h3>${lesson?describe(lesson):'<p>This lesson is no longer on the schedule.</p>'}<p class="note">Local testing only. No meeting links, invitations, or device alerts.</p>`);
    if(lesson&&window.LessonCalendar){const button=document.createElement('button');button.className='btn light';button.textContent='Show in calendar';button.onclick=()=>{modal.close();LessonCalendar.focusLesson(lesson.id);};document.querySelector('#modal-content').append(button);}
  }
  return {items,open};
})();
