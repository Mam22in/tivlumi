window.LessonCalendar=(()=>{
 const teacher=location.pathname.startsWith('/teacher'),e=Classroom.escape;
 const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 let selected=key(new Date()),month=new Date(new Date().getFullYear(),new Date().getMonth(),1);
 const panel=document.createElement('section');panel.id='lesson-calendar';panel.className='panel lesson-calendar';panel.setAttribute('aria-labelledby','calendar-title');
 panel.innerHTML=`<div class="calendar-heading"><div><div class="overline">ROOM FOR LITTLE BREAKTHROUGHS</div><h2 id="calendar-title">Your lesson calendar</h2><p class="note">Device local time · Connected to lesson reminders</p></div>${teacher?'<button class="btn" id="calendar-add">Schedule a lesson +</button>':''}</div><div class="calendar-controls"><button class="btn light" id="calendar-prev" aria-label="Previous month">←</button><h3 id="calendar-month" aria-live="polite"></h3><button class="btn light" id="calendar-next" aria-label="Next month">→</button><button class="btn light" id="calendar-today">Today</button></div><div class="calendar-layout"><div><div class="calendar-weekdays" aria-hidden="true">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<span>${d}</span>`).join('')}</div><div id="calendar-days" class="calendar-days" role="group" aria-label="Choose a day"></div><p class="note">Dots show scheduled lessons. Select a day for details.</p></div><div class="calendar-agenda"><h3 id="calendar-day-title"></h3><p id="calendar-day-status" class="note" role="status"></p><div id="calendar-day-lessons"></div></div></div>`;
 document.querySelector('#notifications').after(panel);
 const lessons=()=>Classroom.schedule().filter(l=>teacher||l.students.includes(Ownership.studentId));
 function render(){
  const list=lessons(),today=key(new Date()),year=month.getFullYear(),m=month.getMonth();
  panel.querySelector('#calendar-month').textContent=month.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  const offset=(month.getDay()+6)%7,count=new Date(year,m+1,0).getDate();
  panel.querySelector('#calendar-days').innerHTML=Array.from({length:offset},()=>'<span class="calendar-blank" aria-hidden="true"></span>').join('')+Array.from({length:count},(_,i)=>{const date=new Date(year,m,i+1),id=key(date),n=list.filter(l=>key(new Date(l.date))===id&&l.status==='scheduled').length;return `<button class="calendar-day ${id===today?'calendar-current':''}" data-day="${id}" aria-pressed="${id===selected}" ${id===today?'aria-current="date"':''} aria-label="${e(date.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'}))}, ${n} scheduled ${n===1?'lesson':'lessons'}"><span>${i+1}</span><small>${n?`${n} ${n===1?'lesson':'lessons'}`:'&nbsp;'}</small>${n?'<span class="calendar-dot" aria-hidden="true"></span>':''}</button>`;}).join('');
  const dayLessons=list.filter(l=>key(new Date(l.date))===selected).sort((a,b)=>new Date(a.date)-new Date(b.date));
  panel.querySelector('#calendar-day-title').textContent=new Date(selected+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
  panel.querySelector('#calendar-day-status').textContent=dayLessons.length?`${dayLessons.length} ${dayLessons.length===1?'lesson':'lessons'} on this day.`:'No lessons on this day. Choose another date.';
  panel.querySelector('#calendar-day-lessons').innerHTML=dayLessons.map(l=>`<article class="calendar-lesson"><span class="calendar-pill">${l.status==='cancelled'?'Cancelled':new Date(l.date).getTime()+l.duration*60000<Date.now()?'Past lesson':'Scheduled'}</span><h4>${e(l.title)}</h4>${l.seriesId?`<p class="note">Weekly · Session ${l.seriesIndex} of ${l.seriesCount}</p>`:''}<p>${e(new Date(l.date).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))} · ${l.duration} minutes</p><p>${e(Classroom.names[l.course])}</p><button class="btn light" data-calendar-lesson="${e(l.id)}">${teacher?'Manage lesson':'View lesson'}</button></article>`).join('');
  panel.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{selected=b.dataset.day;render();panel.querySelector(`[data-day="${selected}"]`).focus();});
  panel.querySelectorAll('[data-calendar-lesson]').forEach(b=>b.onclick=()=>open(b.dataset.calendarLesson));
 }
 function open(id){
  const l=lessons().find(l=>l.id===id);if(!l)return;
  ScheduleNotices.open({lessonId:id,title:l.title});
  if(!teacher)return;
  const actions=document.createElement('div');actions.className='calendar-actions';actions.innerHTML=`<button class="btn" id="calendar-edit">${l.status==='cancelled'?'Restore & edit':'Edit lesson'}</button>${l.status==='scheduled'?'<button class="btn light" id="calendar-cancel">Cancel lesson</button>':''}`;
  document.querySelector('#modal-content').append(actions);if(l.seriesId){const group=document.createElement('div');group.className='calendar-actions';group.innerHTML='<button class="btn light" id="edit-series">Edit recurring series</button><button class="btn light" id="cancel-series">Cancel recurring series</button>';actions.after(group);group.querySelector('#edit-series').onclick=()=>SeriesManager.open(l.seriesId,'edit');group.querySelector('#cancel-series').onclick=()=>SeriesManager.open(l.seriesId,'cancel');}
  actions.querySelector('#calendar-edit').onclick=()=>editLesson(id);
  actions.querySelector('#calendar-cancel')?.addEventListener('click',()=>{
   show(`<h2 id="modal-title">Cancel this lesson?</h2><p>${e(l.title)}</p><p>The calendar and reminders will update for everyone. You can restore the lesson from this calendar.</p><button class="btn" id="calendar-confirm-cancel">Cancel lesson locally</button><p role="status" id="calendar-save-error"></p>`);
   document.querySelector('#calendar-confirm-cancel').onclick=()=>{const next=Classroom.schedule().map(x=>x.id===id?{...x,status:'cancelled'}:x);if(Classroom.save(Classroom.keys.schedule,next)){modal.close();renderTeacher();}else document.querySelector('#calendar-save-error').textContent='Could not save. Please try again.';};
  });
 }
 function focusLesson(id){const l=lessons().find(l=>l.id===id);if(!l)return;selected=key(new Date(l.date));month=new Date(new Date(l.date).getFullYear(),new Date(l.date).getMonth(),1);render();panel.scrollIntoView({block:'start'});panel.querySelector(`[data-day="${selected}"]`).focus();}
 panel.querySelector('#calendar-prev').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);selected=key(month);render();};
 panel.querySelector('#calendar-next').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);selected=key(month);render();};
 panel.querySelector('#calendar-today').onclick=()=>{selected=key(new Date());month=new Date(new Date().getFullYear(),new Date().getMonth(),1);render();};
 panel.querySelector('#calendar-add')?.addEventListener('click',()=>editLesson(undefined,selected+'T16:00'));
 window.addEventListener('storage',render);window.addEventListener('classroom-change',render);window.addEventListener('focus',render);render();
 return {focusLesson,render};
})();
