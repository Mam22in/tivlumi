window.SproutProgress=(()=>{
 const saved=new Map();
 function presentation(r){
  const dt=t=>new Date(t).toLocaleDateString(Tr.locale,{dateStyle:'medium',timeZone:r.timeZone}),monthName=new Date(r.month+'-01T12:00:00').toLocaleDateString(Tr.locale,{month:'long',year:'numeric'});
  const sections=[
   {title:Tr('Course progress'),headers:[Tr('Course'),Tr('Lessons completed')],widths:[345,178],data:r.courses.map(c=>[c.title,Tr`${c.completed} of ${c.total}`]),empty:Tr('No published courses currently enrolled.')},
   {title:Tr('Completed activities'),headers:[Tr('Course'),Tr('Activity'),Tr('First completed')],widths:[170,210,143],data:r.activities.map(x=>[x.course,x.lesson,dt(x.date)]),empty:Tr('No activities were first completed this month.')},
   {title:Tr('Teacher feedback'),headers:[Tr('Course / lesson'),Tr('Teacher / reviewed'),Tr('Feedback')],widths:[140,125,258],data:r.feedback.map(x=>[x.course+' / '+x.lesson,x.teacher+' · '+dt(x.date),x.text]),empty:Tr('No current feedback was updated this month.')},
   {title:Tr('Attendance'),headers:[Tr('Present'),Tr('Absent'),Tr('Unmarked')],widths:[174,174,175],data:[[r.attendance.present,r.attendance.absent,r.attendance.unmarked]]}
  ];
  const note=Tr('Progress counts lessons completed through the selected month against the current course outline. Activities count the first successful submission per lesson. Feedback uses the latest saved review date. Attendance counts started, non-cancelled lessons.');
  return {sections,monthName,note};
 }
 async function download(r,school,b){const {sections,monthName,note}=presentation(r);
    const bytes=await AttendancePDF.build({includeAttendance:false,title:Tr('Monthly progress report'),reportLabel:r.savedAt?Tr('SAVED FAMILY SNAPSHOT'):Tr('LOCAL FAMILY REPORT'),filters:[[Tr('School'),school],[Tr('Child'),r.child.name],[Tr('Month'),monthName],[Tr('Time zone'),r.timeZone],...(r.savedAt?[[Tr('Snapshot saved'),Tr.time(r.savedAt)]]:[])],sections,footer:note});
    if(!b.isConnected)return;
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),link=document.createElement('a');link.href=url;link.download=(r.savedAt?'tivlumi-snapshot-':'tivlumi-progress-')+r.child.id+'-'+r.month+'.pdf';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 }
 function courseSummary(items,course,from,to){
  const totals=new Map(),missing=new Set();
  for(const item of items){
   if(item.month<from||item.month>to)continue;
   for(const c of item.courses){
    if(course&&c.id!==course)continue;
    const counts=[c.activities,c.feedback,c.attendance?.present,c.attendance?.absent,c.attendance?.unmarked];
    if(!counts.every(n=>Number.isSafeInteger(n)&&n>=0)){missing.add(item.month);continue;}
    // Items are newest first: retain the latest saved title and aggregate by stable ID.
    if(!totals.has(c.id))totals.set(c.id,[c.title,0,0,0,0,0]);
    const row=totals.get(c.id);counts.forEach((v,i)=>row[i+1]+=v);
   }
  }
  return {title:Tr('Summary by course'),headers:[Tr('Course'),Tr('Activities'),Tr('Feedback'),Tr('Present'),Tr('Absent'),Tr('Unmarked')],widths:[178,73,73,63,63,73],
   data:[...totals.values()].sort((a,b)=>a[0].localeCompare(b[0])),
   note:Tr('Totals cover completed activities, teacher reviews and attendance marks in the selected saved months.')+(missing.size?Tr(' Incomplete course breakdowns were excluded for: ')+[...missing].sort().map(Tr.month).join(', ')+Tr('. Their totals are not treated as zero.'):''),
   empty:Tr('No saved course breakdowns are available for this selection.')};
 }
 function periodComparison(items,course,from,to){
  const index=m=>Number(m.slice(0,4))*12+Number(m.slice(5))-1;
  const key=n=>String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0');
  const start=index(from),end=index(to),length=end-start+1,prior=start-length;
  const span=(a,b)=>a===b?Tr.month(key(a)):Tr.month(key(a))+Tr(' through ')+Tr.month(key(b));
  const byMonth=new Map(items.map(x=>[index(x.month),new Map(x.courses.map(c=>[c.id,c]))]));
  function ranges(list){const chunks=[];for(let i=0;i<list.length;i++){const a=list[i];while(i+1<list.length&&list[i+1]===list[i]+1)i++;chunks.push(span(a,list[i]));}return chunks.join(', ');}
  const ids=new Map();for(const item of items){const n=index(item.month);if(n>=prior&&n<=end)for(const c of item.courses)if((!course||course===c.id)&&!ids.has(c.id))ids.set(c.id,c.title);}
  const absent=[];for(let n=prior;n<=end;n++)if(!byMonth.has(n))absent.push(n);
  const notes=[Tr('Selected: ')+span(start,end)+Tr('. Previous: ')+span(prior,start-1)+'.'];
  if(absent.length)notes.push(Tr('Missing snapshots: ')+ranges(absent)+'.');
  const records=[],data=[];
  for(const [id,name] of [...ids].sort((a,b)=>a[1].localeCompare(b[1]))){
   const gaps=[];
   function total(a,b){let complete=true;const sum=[0,0,0,0,0];for(let n=a;n<=b;n++){const m=byMonth.get(n),c=m?.get(id),v=[c?.activities,c?.feedback,c?.attendance?.present,c?.attendance?.absent,c?.attendance?.unmarked];if(!v.every(x=>Number.isSafeInteger(x)&&x>=0)){complete=false;if(m)gaps.push(n);continue;}v.forEach((x,i)=>sum[i]+=x);}return complete?sum:null;}
   const prev=total(prior,start-1),curr=total(start,end);if(gaps.length)notes.push(name+Tr(' has no full course breakdown for ')+ranges(gaps)+'.');
   const lines=[Tr('Completed activities'),Tr('Teacher feedback'),Tr('Present'),Tr('Absent'),Tr('Unmarked')].map((label,i)=>{const d=curr&&prev?curr[i]-prev[i]:null;return [label,prev?prev[i]:Tr('Unavailable'),curr?curr[i]:Tr('Unavailable'),d===null?'—':d>0?'+'+d:String(d)];});
   records.push({name,lines});for(const row of lines)data.push([name,...row]);
  }
  if(absent.length||records.some(x=>x.lines[0][3]==='—'))notes.push(Tr('Changes are shown only when both periods have complete records.'));
  return {records,title:Tr('Previous-period comparison'),headers:[Tr('Course'),Tr('Measure'),Tr('Previous'),Tr('Selected'),Tr('Change')],widths:[116,132,99,99,77],data,note:notes.join(' '),empty:Tr('No course records for these periods.')};
 }
 function trendPanel(panel,items,r,school,E,verify){
  if(!items.length){panel.innerHTML=Tr('<h3>Learning and attendance trends</h3><p>Save a monthly snapshot to see the first point in your chart.</p>');return;}
  const months=items.map(x=>x.month).sort(),names=new Map();
  for(const item of items)for(const c of item.courses)if(!names.has(c.id))names.set(c.id,c.title);
  const opts=months.map(m=>`<option>${E(m)}</option>`).join('');
  panel.innerHTML=Tr`<h3>Learning and attendance trends</h3><p>Compare saved months for ${E(r.child.name)}. Months without a saved report are omitted.</p><div class="pilot-form pilot-report-filters"><label>Course<select name="course"><option value="">All courses</option>${[...names].map(([id,title])=>`<option value="${E(id)}">${E(title)}</option>`).join('')}</select></label><label>From month<select name="from">${opts}</select></label><label>Through month<select name="to">${opts}</select></label></div><div class="trend-output" aria-live="polite"></div><section class="course-summary" aria-live="polite"></section><section class="period-comparison" aria-live="polite"></section><button class="btn light" data-trend-pdf>Download trends PDF</button><p role="status" class="trend-status"></p>`;
  const [course,from,to]=panel.querySelectorAll('select'),out=panel.querySelector('.trend-output'),button=panel.querySelector('button'),status=panel.querySelector('.trend-status');to.value=months.at(-1);
  let rows,note,summary,comparison;
  function draw(){
   rows=[];let unavailable=0;status.textContent='';
   for(const x of [...items].reverse()){
    if(x.month<from.value||x.month>to.value)continue;
    const c=course.value?x.courses.find(c=>c.id===course.value):null;
    if(course.value&&!c)continue;
    if(c&&!c.attendance){unavailable++;continue;}
    const v=c?{done:c.completed,total:c.total,activities:c.activities,feedback:c.feedback,...c.attendance}:x;
    rows.push({...v,month:x.month,savedAt:x.savedAt,percent:v.total?Math.round(100*v.done/v.total):null});
   }
   note=(course.value?names.get(course.value):Tr('All courses'))+' · '+Tr.month(from.value)+Tr(' through ')+Tr.month(to.value)+Tr('. Saved months only.')+(unavailable?' '+unavailable+Tr(' older snapshots omitted because attendance by course was not captured. Select All courses to include them.'):'');
   const max=Math.max(1,...rows.map(x=>x.present+x.absent+x.unmarked));button.disabled=!rows.length;
   out.innerHTML=from.value>to.value?Tr('<p>Choose an end month on or after the start month.</p>'):`<p class="note">${E(note)}</p>`+(!rows.length?Tr('<p>No snapshots match these filters.</p>'):rows.map(x=>Tr`<article class="pilot-row"><h4>${E(x.month)}</h4><p>Learning: ${x.done} of ${x.total} lessons · ${x.percent===null?Tr('No lessons'):x.percent+'%'}</p><progress aria-label="Lesson completion" value="${x.percent||0}" max="100"></progress><div class="trend-attendance">${['present','absent','unmarked'].map(k=>`<label>${Tr.word(k)}: ${x[k]} <progress value="${x[k]}" max="${max}"></progress></label>`).join('')}</div><p>${x.activities} completed activities · ${x.feedback} teacher reviews</p></article>`).join(''));
   summary=courseSummary(items,course.value,from.value,to.value);
   panel.querySelector('.course-summary').innerHTML=from.value>to.value?'':Tr`<h4>Summary by course</h4><p class="note">${E(summary.note)}</p>${summary.data.map(([title,activities,feedback,present,absent,unmarked])=>Tr`<div class="pilot-row"><strong>${E(title)}</strong><p>Completed activities: ${activities} · Teacher reviews: ${feedback}</p><p>Present: ${present} · Absent: ${absent} · Unmarked: ${unmarked}</p></div>`).join('')||`<p>${E(summary.empty)}</p>`}`;

   comparison=from.value<=to.value?periodComparison(items,course.value,from.value,to.value):null;
   panel.querySelector('.period-comparison').innerHTML=comparison?Tr`<h4>Previous-period comparison</h4><p class="note">${E(comparison.note)}</p>${comparison.records.map(x=>`<div class="pilot-row"><strong>${E(x.name)}</strong><table class="period-values"><thead><tr>${comparison.headers.slice(1).map(v=>`<th scope="col">${E(v)}</th>`).join('')}</tr></thead><tbody>${x.lines.map(([metric,...values])=>`<tr><th scope="row">${E(metric)}</th>${values.map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')||E(comparison.empty)}`:'';
   button.disabled=!comparison||(!rows.length&&!comparison.records.length);

  }
  course.onchange=from.onchange=to.onchange=draw;draw();
  button.onclick=async()=>{button.disabled=true;[course,from,to].forEach(s=>s.disabled=true);try{if(JSON.stringify(await verify())!==JSON.stringify(items))throw Error(Tr('Your saved reports changed. Reopen Monthly progress before downloading.'));if(!button.isConnected)return;
   const bytes=await AttendancePDF.build({includeAttendance:false,title:Tr('Progress trends'),reportLabel:Tr('LOCAL FAMILY REPORT'),filters:[[Tr('School'),school],[Tr('Child'),r.child.name],[Tr('Selection'),note]],sections:[summary,{title:Tr('Monthly activity'),headers:[Tr('Month'),Tr('Completed activities'),Tr('Teacher reviews')],widths:[163,180,180],data:rows.map(x=>[x.month,x.activities,x.feedback])}],trends:{rows,note,comparison},footer:Tr('Based on saved monthly reports for this child.')});
   if(!button.isConnected)return;const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download='tivlumi-trends-'+r.child.id+'-'+from.value+'-'+to.value+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent=Tr('Trends PDF download started.');
  }catch(err){status.textContent=err.message;}finally{button.disabled=false;[course,from,to].forEach(s=>s.disabled=false);}};
 }
 async function mount(host,{api,E,school,memberId}){
  const now=new Date(),query=saved.get(memberId)||{month:now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
  const fetchReport=q=>api('/progress-report?'+new URLSearchParams(q));let r;
  host.innerHTML=Tr('<section class="platform-card"><h2>Monthly progress</h2><p role="status">Loading report…</p></section>');
  try{r=await fetchReport(query);}catch(err){saved.delete(memberId);if(host.isConnected){host.innerHTML='<section class="platform-card"><p role="alert">'+E(err.message)+Tr('</p><button class="btn light">Reload linked children</button></section>');host.querySelector('button').onclick=()=>mount(host,{api,E,school,memberId});}return;}
  if(!host.isConnected)return;
  if(!r.child){host.innerHTML=Tr('<section class="platform-card"><h2>Monthly progress</h2><p>No children are linked to your account. Contact your school if you expected to see a report.</p></section>');return;}
  const {sections,monthName,note}=presentation(r);
  host.innerHTML=Tr`<section class="platform-card"><h2>Monthly progress</h2><form class="pilot-form pilot-report-filters"><div><label for="progress-child">Child</label><select id="progress-child" name="child">${r.children.map(c=>`<option value="${E(c.id)}" ${c.id===r.child.id?'selected':''}>${E(c.name)}</option>`).join('')}</select></div><div><label for="progress-month">Month</label><input id="progress-month" name="month" type="month" required value="${E(r.month)}"></div><button class="btn light">Apply filters</button></form><div class="pilot-card-title"><h3>${E(r.child.name)} · ${E(monthName)}</h3><button class="btn" id="progress-pdf">Download progress PDF</button></div><p class="note">${E(note)}</p><p role="status" id="progress-status"></p>${sections.map(s=>`<section class="pilot-row"><h3>${E(s.title)}</h3>${s.data.map(row=>`<p>${row.map((v,i)=>`<bdi><strong>${E(s.headers[i])}${Tr.colon}</strong> <bdi>${E(v)}</bdi></bdi>`).join(' · ')}</p>`).join('')||`<p>${E(s.empty)}</p>`}</section>`).join('')}</section>`;
  const archive=document.createElement('section');archive.className='platform-card';host.append(archive);
  const archiveUrl='/progress-snapshots?'+new URLSearchParams({child:r.child.id});
  async function history(){
   archive.innerHTML=Tr('<h2>Saved monthly reports</h2><p role="status">Loading snapshots…</p>');
   let items;try{items=await api(archiveUrl);}catch(err){archive.innerHTML='<p role="alert">'+E(err.message)+'</p>';return;}
   if(!archive.isConnected)return;
   const exists=items.some(x=>x.month===r.month);
   const options=items.map(x=>`<option value="${E(x.month)}">${E(x.month)}</option>`).join('');
   archive.innerHTML=Tr`<h2>Saved monthly reports for ${E(r.child.name)}</h2><p>Save one copy per month. Later changes to lessons, feedback or attendance won’t change it.</p><button class="btn" id="save-snapshot" ${exists?'disabled':''}>${exists?Tr('Snapshot saved for'):Tr('Save snapshot for')} ${E(monthName)}</button><p role="status" id="archive-status"></p>${items.length>1?Tr`<h3>Compare two months</h3><div class="pilot-form pilot-report-filters"><label>Earlier month<select id="older">${options}</select></label><label>Later month<select id="newer">${options}</select></label></div><div id="comparison" aria-live="polite"></div>`:''}${items.map(x=>Tr`<article class="pilot-row"><h3>${E(x.month)}</h3><p>Saved ${E(Tr.time(x.savedAt))} · ${x.done} of ${x.total} lessons completed</p><button class="btn light" data-snapshot="${E(x.month)}">Download ${E(Tr.month(x.month))} PDF</button></article>`).join('')||Tr('<p>No snapshots yet. Save this report to start a history.</p>')}`;
   const panel=document.createElement('section');panel.className='pilot-row';archive.querySelector('#archive-status').after(panel);trendPanel(panel,items,r,school,E,()=>api(archiveUrl));
   const message=archive.querySelector('#archive-status');
   archive.querySelector('#save-snapshot').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await api('/progress-snapshots',{child:r.child.id,month:r.month,timeZone:r.timeZone});await history();}catch(err){message.textContent=err.message;b.disabled=false;}};
   if(items.length>1){const older=archive.querySelector('#older'),newer=archive.querySelector('#newer'),out=archive.querySelector('#comparison');older.value=items[1].month;
    const compare=()=>{const a=items.find(i=>i.month===older.value),b=items.find(i=>i.month===newer.value);if(a.month>=b.month){out.textContent=Tr('Choose two different months in chronological order.');return;}out.innerHTML=[[Tr('Course progress'),a.done+' / '+a.total,b.done+' / '+b.total],...Object.entries({activities:Tr('Completed activities'),feedback:Tr('Teacher reviews'),present:Tr('Present'),absent:Tr('Absent'),unmarked:Tr('Unmarked')}).map(([k,label])=>[label,a[k],b[k]])].map(([label,x,y])=>`<p><strong>${label}${Tr.colon}</strong> ${E(Tr.month(a.month))}: ${x} · ${E(Tr.month(b.month))}: ${y}</p>`).join('');};older.onchange=newer.onchange=compare;compare();}
   archive.querySelectorAll('[data-snapshot]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const snap=await api(archiveUrl+'&month='+encodeURIComponent(b.dataset.snapshot));await download(snap,snap.school,b);message.textContent=Tr('Saved PDF download started.');}catch(err){message.textContent=err.message;}finally{b.disabled=false;}});
  }
  history();
  host.querySelector('form').onsubmit=e=>{e.preventDefault();saved.set(memberId,{child:e.target.elements.child.value,month:e.target.elements.month.value,timeZone:r.timeZone});mount(host,{api,E,school,memberId});};
  host.querySelector('#progress-pdf').onclick=async e=>{
   const b=e.currentTarget,status=host.querySelector('#progress-status');b.disabled=true;
   try{const fresh=await fetchReport({child:r.child.id,month:r.month,timeZone:r.timeZone});if(JSON.stringify(fresh)!==JSON.stringify(r))throw Error(Tr('This report has changed. Apply filters again before downloading.'));
    await download(r,school,b);status.textContent=Tr('PDF download started.');
   }catch(err){status.textContent=err.message;}finally{b.disabled=false;}
  };
 }
 return {mount,selectChild(member,child){const d=new Date();saved.set(member,{child,month:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});}};
})();
