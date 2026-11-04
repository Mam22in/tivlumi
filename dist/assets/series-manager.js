window.SeriesManager=(()=>{
 const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 function plan(all,seriesId,scope,action,values={},now=Date.now()){
  const targets=all.filter(l=>l.seriesId===seriesId&&(scope==='all'||Date.parse(l.date)>now)).sort((a,b)=>new Date(a.date)-new Date(b.date));
  if(!targets.length)throw Error('No sessions match this choice.');
  let changed;
  if(action==='cancel')changed=targets.map(l=>({...l,status:'cancelled'}));
  else{
   const first=new Date(targets[0].date),next=new Date(values.date);
   if(!values.title?.trim()||!Number.isFinite(next.getTime()))throw Error('Enter a title and valid date and time.');
   if(!Number.isInteger(values.duration)||values.duration<15||values.duration>120||values.duration%5)throw Error('Use 15–120 minutes, in steps of 5.');
   const offset=Math.round((Date.UTC(next.getFullYear(),next.getMonth(),next.getDate())-Date.UTC(first.getFullYear(),first.getMonth(),first.getDate()))/86400000);
   changed=targets.map(l=>{const date=new Date(l.date);date.setDate(date.getDate()+offset);date.setHours(next.getHours(),next.getMinutes(),0,0);
    if(date.getHours()!==next.getHours()||date.getMinutes()!==next.getMinutes())throw Error('A session falls in a daylight-saving clock change. Choose another time.');
    if(Date.parse(l.date)>now&&date.getTime()<=now)throw Error('An upcoming session would move into the past. Choose a later date.');
    return {...l,title:values.title.trim(),date:local(date),duration:values.duration};});
  }
  const replacements=new Map(changed.map(l=>[l.id,l])),result=all.map(l=>replacements.get(l.id)||l);
  if(action==='edit')for(const l of changed.filter(l=>l.status==='scheduled')){
   const start=Date.parse(l.date),end=start+l.duration*60000;
   if(result.some(other=>other.id!==l.id&&other.status==='scheduled'&&start<Date.parse(other.date)+other.duration*60000&&end>Date.parse(other.date)))throw Error(`Conflict on ${new Date(l.date).toLocaleString()}. No changes were saved.`);
  }
  return {result,changed};
 }
 function open(seriesId,action){
  const all=Classroom.schedule(),series=all.filter(l=>l.seriesId===seriesId).sort((a,b)=>new Date(a.date)-new Date(b.date)),e=Classroom.escape;
  if(!series.length)return;
  show(`<div class="overline">RECURRING LESSONS · LOCAL</div><h2 id="modal-title">${action==='cancel'?'Cancel recurring lessons':'Edit recurring lessons'}</h2><form class="teacher-form" id="series-form"><label for="series-scope">Which sessions?</label><select id="series-scope"><option value="future">Future sessions only</option><option value="all">Entire series, including past sessions</option></select><p class="note">Future means sessions that have not started. Past and in-progress sessions stay unchanged with this option.</p>${action==='edit'?'<label for="series-title">Lesson title</label><input id="series-title" maxlength="80" required><label for="series-date">New date and time for the first selected session</label><input id="series-date" type="datetime-local" required><p class="note">Other selected sessions move by the same number of days and use this local time. Cancelled sessions stay cancelled.</p><label for="series-duration">Duration in minutes</label><input id="series-duration" type="number" min="15" max="120" step="5" required>':'<p>Selected sessions will be marked cancelled. You can restore individual sessions from the calendar.</p>'}<div id="series-preview"></div><p class="form-error" id="series-error" role="alert"></p><button class="btn full" id="series-save" type="submit">${action==='cancel'?'Cancel selected sessions locally':'Save series changes locally'}</button></form>`);
  const $=s=>document.querySelector(s),scope=$('#series-scope');let baseline=JSON.stringify(all);
  function values(){return action==='edit'?{title:$('#series-title').value,date:$('#series-date').value,duration:Number($('#series-duration').value)}:{};}
  function preview(){try{const p=plan(all,seriesId,scope.value,action,values());$('#series-error').textContent='';$('#series-save').disabled=false;$('#series-preview').innerHTML=`<h3 style="font-size:22px">${p.changed.length} sessions selected</h3><ul>${p.changed.map(l=>`<li>${e(Classroom.dateLabel(l.date))} · ${l.duration} min · ${e(l.status)}</li>`).join('')}</ul>`;}catch(err){$('#series-error').textContent=err.message;$('#series-save').disabled=true;$('#series-preview').textContent='';}}
  function reset(){const first=series.find(l=>scope.value==='all'||Date.parse(l.date)>Date.now());if(action==='edit'&&first){$('#series-title').value=first.title;$('#series-date').value=first.date;$('#series-duration').value=first.duration;}preview();}
  scope.onchange=reset;if(action==='edit')for(const id of ['series-title','series-date','series-duration'])$('#'+id).oninput=preview;
  $('#series-form').onsubmit=event=>{event.preventDefault();try{const latest=Classroom.schedule();if(JSON.stringify(latest)!==baseline)throw Error('The schedule changed in another view. Close and reopen this form to review the latest sessions.');const p=plan(latest,seriesId,scope.value,action,values());if(!Classroom.save(Classroom.keys.schedule,p.result))throw Error('Could not save. Please try again.');modal.close();renderTeacher();announce(`${p.changed.length} recurring sessions ${action==='cancel'?'cancelled':'updated'} locally. Calendars and reminders are updated.`);}catch(err){$('#series-error').textContent=err.message;}};
  reset();
 }
 return {plan,open};
})();
