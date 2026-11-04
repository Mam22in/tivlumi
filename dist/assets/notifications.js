window.LocalNotifications=(()=>{
  const role=location.pathname.startsWith('/teacher')?'teacher':location.pathname.startsWith('/parent')?'parent':'student';
  const readKey=`codesprout.notifications.read.${DemoSession.profile()?.id||role}.v1`;
  function items(){
    const sources=role==='teacher'?activities().map(a=>({base:a.baseId||a.id,title:a.lesson[0],current:a.id,student:a.student?.name})):
      FamilyFeedback.activities().map(a=>({base:a.baseId||a.id,title:a.title,current:a.id,student:a.student?.name}));
    return sources.flatMap(a=>Resubmissions.history(a.base).flatMap(h=>{
      if(role==='teacher')return h.number>1?[{id:`submission:${h.id}`,base:a.base,activity:h.id,current:a.current,title:a.title,date:h.completedAt,label:`${a.student||'A student'} resubmitted an exercise · Attempt ${h.number}`}]:[];
      if(!h.review)return [];
      return [{id:`review:${h.id}:${h.review.reviewedAt}:${h.review.feedback}`,base:a.base,title:a.title,date:h.review.reviewedAt,label:`Teacher feedback available · Attempt ${h.number}`}];
    })).concat(ScheduleNotices.items(role),AttendanceNotices.items(role)).sort((a,b)=>{const ar=Boolean(a.schedule&&!a.change),br=Boolean(b.schedule&&!b.change);return ar&&br?Date.parse(a.date)-Date.parse(b.date):ar!==br?(ar?-1:1):(Date.parse(b.date)||0)-(Date.parse(a.date)||0);});
  }
  const panel=document.createElement('details');panel.className='local-notifications';panel.id='notifications';
  panel.innerHTML='<summary>Notifications <span id="notification-badge"></span></summary><div class="notification-body"><p class="note">Lesson reminders cover the next 7 days. Updates stay in this browser; no emails or device alerts.</p><button class="btn light" id="notifications-read-all">Mark all as read</button><p id="notification-status" class="note" role="status" aria-live="polite"></p><p id="attendance-notification-note" class="note"></p><div id="notification-list"></div></div>';
  document.querySelector('main').prepend(panel);
  function mark(ids){const read=Classroom.records(readKey);ids.forEach(id=>read[id]=true);if(!Classroom.save(readKey,read)){panel.querySelector('#notification-status').textContent='Could not save read status. Please try again.';return false;}return true;}
  function render(){
    const list=items(),read=Classroom.records(readKey),unread=list.filter(n=>!read[n.id]).length,e=Classroom.escape;
    panel.querySelector('#attendance-notification-note').textContent=role==='teacher'?'Attendance reminders appear after lessons end and clear when all students are marked.':role==='parent'?'Absence notices appear when your child is marked absent and clear if the record is corrected.':'';
    panel.querySelector('#notification-badge').textContent=`${unread} unread`;
    panel.querySelector('#notification-status').textContent=unread?`${unread} unread ${unread===1?'notification':'notifications'}.`:'You’re all caught up.';
    panel.querySelector('#notifications-read-all').disabled=!unread;
    panel.querySelector('#notifications-read-all').onclick=()=>mark(list.map(n=>n.id));
    panel.querySelector('#notification-list').innerHTML=list.length?list.map((n,i)=>`<article class="notification-item ${read[n.id]?'':'notification-unread'}"><div><span class="notification-label">${read[n.id]?'Read':'Unread'} · ${e(n.label)}</span><h3>${e(n.title)}</h3><p class="note">${n.details?e(n.details):Number.isFinite(Date.parse(n.date))?e(new Date(n.date).toLocaleString()):'Date not recorded'}</p></div><div class="notification-actions"><button class="btn light" data-open-notice="${i}">${n.attendance?'View attendance':n.schedule?'View lesson':role==='teacher'&&n.activity===n.current?'Review exercise':'View history'}</button>${!read[n.id]?`<button class="text-button" data-read-notice="${i}">Mark as read</button>`:''}</div></article>`).join(''):'<p>No updates yet. Upcoming lessons, schedule changes, and feedback will appear here.</p>';
    panel.querySelectorAll('[data-open-notice]').forEach(button=>button.onclick=()=>{const n=list[Number(button.dataset.openNotice)];mark([n.id]);if(n.attendance){AttendanceNotices.open(n);return;}if(n.schedule){ScheduleNotices.open(n);return;}if(role==='teacher'&&n.activity===n.current)reviewActivity(n.activity);else Resubmissions.openHistory(n.base,n.title);});
    panel.querySelectorAll('[data-read-notice]').forEach(button=>button.onclick=()=>mark([list[Number(button.dataset.readNotice)].id]));
  }
  window.addEventListener('storage',render);window.addEventListener('classroom-change',render);window.addEventListener('focus',render);window.addEventListener('pageshow',render);render();setInterval(()=>{if(!document.hidden)render();},60000);
  return {items,readKey};
})();

