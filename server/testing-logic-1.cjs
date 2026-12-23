/* Local full-day integration test: fresh in-memory database, two schools, real browser PDF downloads. */
const {createApp}=require('./server.cjs'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const {store,server}=createApp(':memory:');let browser;const output=fs.mkdtempSync(path.join(__dirname,'../testing-logic-1-'));
 try{
 await store.seed();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 async function req(c,url,body,status=200){const res=await fetch(base+'/api'+url,{method:body?'POST':'GET',headers:{Origin:base,'Content-Type':'application/json',Cookie:c.cookie||''},body:body?JSON.stringify({csrf:c.csrf,...body}):undefined});const d=await res.json();assert.equal(res.status,status,url+': '+JSON.stringify(d.error||''));if(res.headers.has('set-cookie'))c.cookie=res.headers.get('set-cookie').split(';')[0];if(d.csrf)c.csrf=d.csrf;return d;}
 const teams=[],now=Date.now(),month=new Date(now).toISOString().slice(0,7),archive='/progress-snapshots?child=alex&month='+month;
 for(const school of ['sprout','willow']){
 const t={school,name:school==='sprout'?'Alex':'Casey',mark:school==='sprout'?'present':'absent',note:'Saved feedback for '+school+' only'};teams.push(t);
 for(const role of ['admin','teacher','student','parent']){t[role]={};await req(t[role],'/login',{email:role+'@'+school+'.test',password:'LocalSprout!2026'});}
 const assign=(role,data,version=0)=>req(t.admin,'/members/'+school+'-'+role+'/assignments',{version,...data});
 await assign('student',{courseIds:[]});await assign('student',{courseIds:['hello']},1);
 await assign('teacher',{studentIds:['alex'],courseIds:['hello']});await assign('parent',{studentIds:['alex']});
 const slot=await req(t.teacher,'/calendar',{teacherId:school+'-teacher',lessonId:'hello-one',studentIds:['alex'],startsAt:new Date(now+3600000).toISOString(),endsAt:new Date(now+7200000).toISOString()},201);t.session=slot.id;
 // Advance just this synthetic lesson to earlier today; all actual attendance writes use the API.
 store.db.prepare('UPDATE scheduled_lessons SET starts_at=?,ends_at=? WHERE school_id=? AND id=?').run(new Date(now-3600000).toISOString(),new Date(now-60000).toISOString(),school,t.session);
 await req(t.student,'/lessons/hello-one');
 const submit=code=>req(t.student,'/lessons/hello-one/attempts',{code},201);
 const first=await submit('say("Not yet")');assert(!first.passed);await req(t.teacher,'/attempts/'+first.id+'/review',{feedback:'Try Hello, '+t.name,version:0});
 assert((await req(t.student,'/me')).attempts.some(a=>a.id===first.id&&a.feedback.includes(t.name)));
 const retry=await submit('say("Hello")');assert(retry.passed);t.attempt=retry.id;await req(t.teacher,'/attempts/'+retry.id+'/review',{feedback:t.note,version:0});
 await req(t.teacher,'/calendar/'+t.session+'/attendance',{studentId:'alex',status:t.mark,version:0});
 const report=await req(t.parent,'/progress-report?child=alex&timeZone=UTC&month='+month);assert.equal(report.child.name,t.name);assert.equal(report.activities.length,1);assert.equal(report.feedback.length,2);assert.equal(report.attendance[t.mark],1);assert.equal(report.courses[0].completed,1);
 // Before Willow saves, its same child/month key must not retrieve Sprout's saved report.
 if(school==='willow')await req(t.parent,archive,null,404);
 await req(t.parent,'/progress-snapshots',{child:'alex',month,timeZone:'UTC'},201);
 await req(t.teacher,'/attempts/'+retry.id+'/review',{feedback:'AFTER-CAPTURE '+school,version:1});
 assert((await req(t.parent,'/progress-report?child=alex&timeZone=UTC&month='+month)).feedback.some(r=>r.text==='AFTER-CAPTURE '+school));
 }
 for(const t of teams){const other=teams.find(x=>x!==t);
 for(const role of ['student','parent','teacher','admin']){const d=await req(t[role],'/me');assert(d.attempts.some(a=>a.id===t.attempt));assert(!d.attempts.some(a=>a.id===other.attempt));assert(d.calendar.sessions.some(s=>s.id===t.session));assert(!d.calendar.sessions.some(s=>s.id===other.session));}
 await req(t.teacher,'/attempts/'+other.attempt+'/review',{feedback:'Not allowed',version:1},404);
 await req(t.admin,'/calendar/'+other.session+'/attendance',{studentId:'alex',status:'present',version:1},404);
 const rows=(await req(t.admin,'/attendance-report?school_id='+other.school)).rows;assert.equal(rows.length,1);assert.equal(rows[0].sessionId,t.session);
 const snap=await req(t.parent,archive+'&school_id='+other.school);assert.equal(snap.child.name,t.name);assert(snap.feedback.some(x=>x.text===t.note));assert(!JSON.stringify(snap).includes(other.note));
 await req(t.student,archive,null,403);await req({},archive,null,401);
 await req(t.admin,'/members/'+t.school+'-parent/assignments',{studentIds:[],version:1});
 await req(t.parent,archive,null,404);await req(t.parent,'/progress-snapshots?child=alex',null,404);
 await req(t.admin,'/members/'+t.school+'-parent/assignments',{studentIds:['alex'],version:2});
 }
 console.log('Both full-day flows, frozen data and bidirectional authorization checks passed.');
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sprout-qa-'));browser=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-background-networking','--disable-sync','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await delay(100);
 const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0];const page=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');
 const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail;});let id=0;const pending=new Map();let confirmRevoke=false,confirmCount=0;ws.onmessage=e=>{const d=JSON.parse(e.data);if(d.method==='Page.javascriptDialogOpening'){const named=d.params.message.includes('Invited Parent (invite-browser@starter.test)');if(named)confirmCount++;cmd('Page.handleJavaScriptDialog',{accept:named&&confirmRevoke});}if(pending.has(d.id)){const [ok,fail]=pending.get(d.id);pending.delete(d.id);d.error?fail(Error(d.error.message)):ok(d.result);}};
 const cmd=(method,params={})=>new Promise((ok,fail)=>{pending.set(++id,[ok,fail]);ws.send(JSON.stringify({id,method,params}));});
 const evalPage=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 const click=async selector=>{for(let i=0;i<100;i++){if(await evalPage('Boolean(document.querySelector('+JSON.stringify(selector)+'))')){await evalPage('document.querySelector('+JSON.stringify(selector)+').click()');return;}await delay(100);}throw Error('Missing '+selector+' '+await evalPage('document.body.innerText.slice(0,1300)'));};
 for(const t of teams)await req(t.parent,'/progress-snapshots',{child:'alex',month:'2000-01',timeZone:'UTC'},201);
 // Give the historical chart fixture a second course and non-zero counts to distinguish sums from last-month values.
 for(const t of teams){
  const row=store.db.prepare('SELECT report FROM progress_snapshots WHERE school_id=? AND month=?').get(t.school,'2000-01');
  const report=JSON.parse(row.report),c=report.courses.find(c=>c.id==='hello');
  Object.assign(c,{activities:3,feedback:4,attendance:{present:2,absent:1,unmarked:3}});
  report.courses.push({...c,id:'legacy-only',title:'Archive course',activities:undefined,attendance:undefined});
  store.db.prepare('UPDATE progress_snapshots SET report=? WHERE school_id=? AND month=?').run(JSON.stringify(report),t.school,'2000-01');
 }
 const previousDate=new Date(month+'-01T12:00:00Z');previousDate.setUTCMonth(previousDate.getUTCMonth()-1);const previousMonth=previousDate.toISOString().slice(0,7);
 for(const t of teams)await req(t.parent,'/progress-snapshots',{child:'alex',month:previousMonth,timeZone:'UTC'},201);
 await cmd('Page.enable');await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('tivlumi-language','en')"});
 await cmd('Page.setDownloadBehavior',{behavior:'allow',downloadPath:output});
 for(const t of teams){await cmd('Network.clearBrowserCookies');const cookie=t.parent.cookie.split('=');await cmd('Network.setCookie',{name:cookie[0],value:cookie[1],url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(250);
 if(await evalPage('Boolean(document.querySelector('+JSON.stringify('#sample')+'))')){await evalPage('document.querySelector('+JSON.stringify('#sample')+').value='+JSON.stringify('parent@'+t.school+'.test'));await click('#fill');await click('#login button[type=submit]');} await click('[data-section="reports"]');await click('[data-report="progress"]');await click('[data-snapshot="'+month+'"]');
 const file=path.join(output,'tivlumi-snapshot-alex-'+month+'.pdf');for(let i=0;i<150&&(!fs.existsSync(file)||!fs.readFileSync(file).subarray(-30).includes(Buffer.from('%%EOF')));i++)await delay(100);assert(fs.readFileSync(file).subarray(0,5).equals(Buffer.from('%PDF-')));fs.renameSync(file,path.join(output,t.school+'.pdf'));console.log(t.school+' browser download passed.');
 assert((await evalPage("document.querySelector('.course-summary').innerText")).includes('Incomplete course breakdowns were excluded for: 2000-01'));
 await evalPage("const c=document.querySelector('.trend-output').parentElement.querySelector('[name=course]');c.value='hello';c.onchange()");
 const chart=await evalPage("document.querySelector('.trend-output').innerText");assert(chart.includes('2000-01')&&chart.includes(month));assert(chart.includes('Learning: 1 of 1 lessons'));assert(chart.includes(t.mark==='present'?'Present: 1':'Absent: 1'));
 assert((await evalPage("document.querySelector('.period-comparison').innerText")).includes('Missing snapshots:'));
 assert((await evalPage("document.querySelector('.period-values tbody tr td:last-child').innerText"))==='—');
 const sum=await evalPage("document.querySelector('.course-summary').innerText");assert(sum.includes('Completed activities: 4 · Teacher reviews: 6'));assert(sum.includes(t.mark==='present'?'Present: 3 · Absent: 1 · Unmarked: 3':'Present: 2 · Absent: 2 · Unmarked: 3'));assert(!sum.includes('Incomplete course'));
 await evalPage("const f=document.querySelector('.trend-output').parentElement.querySelector('[name=from]');f.value="+JSON.stringify(month)+";f.onchange()");assert.equal(await evalPage("document.querySelectorAll('.trend-output article').length"),1);
 assert((await evalPage("document.querySelector('.course-summary').innerText")).includes('Completed activities: 1 · Teacher reviews: 2'));
 assert.deepEqual(await evalPage("Array.from(document.querySelectorAll('.period-values tbody tr:first-child td'),x=>x.innerText)"),['0','1','+1']);
 assert.deepEqual(await evalPage("Array.from(document.querySelectorAll('.period-values tbody tr:nth-child(2) td'),x=>x.innerText)"),['0','2','+2']);
 await click('[data-trend-pdf]');const trend=path.join(output,'tivlumi-trends-alex-'+month+'-'+month+'.pdf');for(let i=0;i<150&&(!fs.existsSync(trend)||!fs.readFileSync(trend).subarray(-30).includes(Buffer.from('%%EOF')));i++)await delay(100);assert(fs.readFileSync(trend).subarray(0,5).equals(Buffer.from('%PDF-')));fs.renameSync(trend,path.join(output,t.school+'-trends.pdf'));console.log(t.school+' course and range chart plus trends PDF passed.');

 }
 for(const t of teams){
  const next=await req(t.student,'/lessons/hello-one/attempts',{code:'say("Hello")'},201);
  for(const role of ['teacher','student','parent']){
   await cmd('Network.clearBrowserCookies');const [name,value]=t[role].cookie.split('=');
   await cmd('Network.setCookie',{name,value,url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(250);
   await click('[data-section="notifications"]');
   const attempt=role==='teacher'?next.id:t.attempt,alert=attempt+(role==='teacher'?':resubmitted':':feedback:2');
   await click('[data-open-notification="'+alert+'"]');
   let focused=false;for(let i=0;i<60;i++){focused=await evalPage('document.activeElement.id==='+JSON.stringify('activity-'+attempt));if(focused)break;await delay(100);}assert(focused,'Alert must focus its own attempt');
   if(role!=='teacher'){
    await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await click('#activity-'+attempt+' summary');
    assert(await evalPage("document.querySelector('#activity-"+attempt+" details').open && document.documentElement.scrollWidth<=innerWidth"));
    assert((await evalPage("document.querySelector('#activity-"+attempt+" .feedback').innerText")).includes('AFTER-CAPTURE '+t.school));
    await cmd('Emulation.clearDeviceMetricsOverride');
   }
   assert((await req(t[role],'/me')).notifications.find(n=>n.id===alert).read);
  }
  console.log(t.school+' teacher, student and parent exercise notification links passed.');
 }
 for(const t of teams){
  const scheduleAt=async h=>req(t.teacher,'/calendar',{teacherId:t.school+'-teacher',lessonId:'hello-one',studentIds:['alex'],startsAt:new Date(Date.now()+h*3600000).toISOString(),endsAt:new Date(Date.now()+(h+1)*3600000).toISOString()},201);
  await req(t.student,'/lessons/hello-one/attempts',{code:'say("Hello again")'},201);
  store.db.prepare('UPDATE scheduled_lessons SET starts_at=?,ends_at=? WHERE school_id=? AND id=?').run(new Date(Date.now()-1000).toISOString(),new Date(Date.now()+60000).toISOString(),t.school,t.session);
  await scheduleAt(48);const firstClass=await scheduleAt(24);
  await cmd('Network.clearBrowserCookies');const [name,value]=t.teacher.cookie.split('=');await cmd('Network.setCookie',{name,value,url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(250);
  const pending=(await req(t.teacher,'/me')).attempts.find(a=>!a.review_version);assert(pending);
  for(const width of [1440,768,390]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390});await delay(120);
   const geo=await evalPage("(()=>{const item=document.querySelector('[data-queue-review]'),next=document.querySelector('#open-class-day');return [item?.getBoundingClientRect().bottom,next?.getBoundingClientRect().bottom,document.documentElement.scrollWidth,innerHeight,innerWidth]})()");
   assert(geo[0]>0&&geo[0]<=geo[3]&&geo[1]<=geo[3]&&geo[2]<=geo[4],JSON.stringify(geo));
   if(t.school==='sprout'){const shot=await cmd('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(output,'teacher-'+width+'.png'),Buffer.from(shot.data,'base64'));console.log('Teacher overview '+width+'px: review action bottom '+Math.round(geo[0])+'px.');}
  }
  await click('#open-class-day');assert((await evalPage("document.querySelector('#calendar-heading')?.innerText||document.querySelector('#content').innerText")).includes('Lesson')||await evalPage("!!document.querySelector('#calendar-month')"));
  await click('.today-agenda [data-attendance]');assert((await evalPage("document.querySelector('.roster-summary').innerText")).includes('1 '+t.mark));
  await evalPage("document.querySelector('[data-student-attendance] select').value='unmarked'");await click('[data-student-attendance] button');
  for(let i=0;i<50&&!await evalPage("document.querySelector('.roster-summary').innerText.includes('1 unmarked')");i++)await delay(80);
  assert(await evalPage("document.querySelector('.roster-summary').innerText.includes('1 unmarked')"));
  await click('dialog .close');await click('[data-section="overview"]');await click('[data-queue-review="'+pending.id+'"]');
  await evalPage("document.querySelector('#queue-feedback').value='Reviewed from teaching desk'");await click('.review-toggle button');await click('.review-toggle button:last-child');
  assert(await evalPage("document.querySelector('#queue-feedback').value==='Reviewed from teaching desk' && document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth"));
  await click('#queue-form [value="next"]');
  for(let i=0;i<60&&await evalPage("document.querySelector('#queue-feedback').value!==''");i++)await delay(100);
  assert.equal(await evalPage("document.querySelector('#queue-feedback').value"),'');
  await evalPage("document.querySelector('#queue-feedback').value='Queue complete'");await click('#queue-form button');
  await cmd('Emulation.clearDeviceMetricsOverride');
  for(let i=0;i<80&&await evalPage("!!document.querySelector('[data-queue-review]')");i++)await delay(100);
  assert((await evalPage("document.querySelector('.review-queue').innerText")).includes('up to date'));assert.equal((await req(t.parent,'/me')).attempts.find(a=>a.id===pending.id).feedback,'Reviewed from teaching desk');
 }
 {
  const t=teams[0];store.db.prepare('INSERT INTO parent_children VALUES(?,?,?)').run(t.school,t.school+'-parent','mia');
  store.db.prepare('DELETE FROM enrolments WHERE school_id=? AND student_id=? AND course_id=?').run(t.school,'mia','hello');
  store.db.prepare('INSERT INTO teacher_students VALUES(?,?,?)').run(t.school,t.school+'-teacher','mia');store.db.prepare('INSERT INTO teacher_courses VALUES(?,?,?)').run(t.school,t.school+'-teacher','robot');
  await req(t.teacher,'/calendar',{teacherId:t.school+'-teacher',lessonId:'robot-one',studentIds:['mia'],startsAt:new Date(Date.now()+8*3600000).toISOString(),endsAt:new Date(Date.now()+9*3600000).toISOString()},201);
  await cmd('Network.clearBrowserCookies');const [name,value]=t.parent.cookie.split('=');await cmd('Network.setCookie',{name,value,url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(350);
  const familyText=()=>evalPage("document.querySelector('.family-home').innerText");
  const choose=async id=>evalPage("(()=>{const s=document.querySelector('#family-child');s.value="+JSON.stringify(id)+";s.dispatchEvent(new Event('change'))})()");
  await choose('alex');let text=await familyText();assert(text.includes('Say hello')&&text.includes('Queue complete')&&text.includes('1 of 1 lessons completed'));assert(!text.includes('Reach the launch pad'));
  for(const width of [1440,768,390]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390});await delay(120);
   assert(await evalPage("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.family-progress strong').getBoundingClientRect().bottom<=innerHeight"));
   const shot=await cmd('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(output,'family-'+width+'.png'),Buffer.from(shot.data,'base64'));
  }
  await click('#family-review');for(let i=0;i<80&&!await evalPage("document.activeElement.id.startsWith('activity-')");i++)await delay(100);assert((await evalPage("document.activeElement.innerText")).includes('Queue complete'));await cmd('Emulation.clearDeviceMetricsOverride');await click('[data-section="overview"]');
  await choose('mia');text=await familyText();assert(text.includes('Reach the launch pad')&&text.includes('No teacher feedback yet')&&text.includes('0 of 1 lessons completed'));assert(!text.includes('Friendly beginnings'));
  await click('#family-report');for(let i=0;i<80&&!await evalPage("!!document.querySelector('#progress-child')");i++)await delay(100);
  assert.equal(await evalPage("document.querySelector('#progress-child').value"),'mia');await click('[data-section="overview"]');await click('#family-day');assert((await evalPage("document.querySelector('#content').innerText")).includes('Reach the launch pad'));
  store.db.prepare('DELETE FROM parent_children WHERE school_id=? AND member_id=? AND student_id=?').run(t.school,t.school+'-parent','mia');
  console.log('Family overview: sibling-specific lessons, latest feedback, progress, linked actions and three viewport sizes passed.');
 }
 for(const t of teams){
  await req(t.admin,'/members/'+t.school+'-parent',{active:false});
  await cmd('Network.clearBrowserCookies');const [name,value]=t.admin.cookie.split('=');
  await cmd('Network.setCookie',{name,value,url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(250);await click('[data-section="accounts"]');
  await evalPage("document.querySelector('#account-search').value="+JSON.stringify(t.name)+";document.querySelector('#account-type').value='parent';document.querySelector('#account-status').value='Disabled'");await click('#account-filters [type=submit]');
  assert.equal(await evalPage("document.querySelectorAll('[data-edit]').length"),1);
  for(const kind of ['csv','pdf']){
   await click('[data-export="'+kind+'"]');const file=path.join(output,'tivlumi-accounts.'+kind);for(let i=0;i<120&&(!fs.existsSync(file)||!fs.statSync(file).size||(kind==='pdf'&&!fs.readFileSync(file).subarray(-30).includes(Buffer.from('%%EOF'))));i++)await delay(100);
   const bytes=fs.readFileSync(file);if(kind==='csv'){const csv=bytes.toString();assert(csv.includes('parent@'+t.school+'.test'));assert(!csv.includes('parent@'+teams.find(x=>x!==t).school+'.test'));assert(csv.includes('"Parent","0","1","1"'));assert(csv.includes('"Disabled","'+t.name+'"'));}else assert(bytes.subarray(0,5).equals(Buffer.from('%PDF-')));
   fs.renameSync(file,path.join(output,t.school+'-accounts.'+kind));
  }
  await evalPage("document.querySelector('#account-status').value='Active'");await click('#account-filters [type=submit]');assert.equal(await evalPage("document.querySelectorAll('[data-edit]').length"),0);await click('#clear-account-filters');assert.equal(await evalPage("document.querySelectorAll('[data-edit]').length"),3);
  console.log(t.school+' account filters, summary, reset and both downloads passed.');
 }
 // Fresh-school onboarding through the admin UI; all records live in the disposable database.
 const owner={};await req(owner,'/login',{email:'owner@platform.test',password:'LocalSprout!2026'});
 const fresh=await req(owner,'/schools',{name:'Starter School',adminName:'Starter Admin',email:'fresh-admin@starter.test',plan:'starter',extraTeachers:0,curriculum:true},201);
 await cmd('Network.clearBrowserCookies');await cmd('Page.navigate',{url:base});
 const waitFor=async test=>{for(let i=0;i<100;i++){if(await evalPage(test))return;await delay(100);}throw Error('Onboarding expected state not reached: '+test);};
 const field=async(sel,value)=>evalPage('document.querySelector('+JSON.stringify(sel)+').value='+JSON.stringify(value));
 await waitFor("!!document.querySelector('#email')");await field('#email',fresh.email);await field('#password',fresh.password);await click('#login [type=submit]');
 await waitFor("document.querySelector('#content')?.innerText.includes('0 of 6 steps complete')");
 const setup=()=>click('[data-section="setup"]');
 await click('[data-setup="library"]');await click('[data-pack="story-studio"] [data-action="import"]');await waitFor("document.body.innerText.includes('Imported draft')");
 await setup();
 async function addPerson(role){
  await click('[data-setup="'+role+'"]');assert.equal(await evalPage("document.querySelector('#account-role').value"),role);
  assert(await evalPage("!!document.querySelector('#account-form [name=courseIds]:checked')"));
  await field('#account-name','First '+role);await field('#account-email',role+'@starter.test');await click('#account-form [type=submit]');await waitFor("!!document.querySelector('#created-email')");await click('[aria-label="Close dialog"]');
 }
 await addPerson('teacher');await click('[data-setup="publish"]');await click('[data-pack="story-studio"] [data-action="publish"]');await waitFor("document.querySelector('[data-action=publish]')===null && document.body.innerText.includes('Ready for student enrolment')");
 await setup();await addPerson('student');await click('[data-setup="link"]');await click('#account-form [name=studentIds]');await click('#account-form [type=submit]');await waitFor("document.querySelector('#content')?.innerText.includes('5 of 6 steps complete')");
 await click('[data-setup="schedule"]');await click('#schedule-students [name=studentIds]');await click('#schedule-form [type=submit]');await waitFor("document.querySelector('#content')?.innerText.includes('6 of 6 steps complete')");
 console.log('Fresh school: admin sign-in, pack import, teacher assignment, publication, student enrolment, roster link and first scheduled lesson passed in browser.');
 await click('[data-section="accounts"]');await click('#invite-member');assert(!await evalPage("document.querySelector('#account-role option[value=student]')"));
 await field('#account-name','Invited Parent');await field('#account-email','invite-browser@starter.test');await click('#account-form [type=submit]');await waitFor("!!document.querySelector('dialog[open] #access-url')");
 await click('[aria-label="Close dialog"]');await waitFor("!!document.querySelector('[data-revoke-invite]')");
 const inviteCard=await evalPage("document.querySelector('[data-revoke-invite]').dataset.revokeInvite");await click('[data-revoke-invite="'+inviteCard+'"]');assert.equal(confirmCount,1);assert(await evalPage("document.querySelector('[data-invite-status]').innerText.includes('pending')"));confirmRevoke=true;await click('[data-revoke-invite="'+inviteCard+'"]');assert.equal(confirmCount,2);
 await waitFor("document.querySelector('[data-invite-status]')?.innerText.includes('revoked')");
 await click('[data-access="'+inviteCard+'"]');await waitFor("!!document.querySelector('dialog[open] #access-url')");
 const invitationUrl=await evalPage("document.querySelector('#access-url').value");assert(invitationUrl.startsWith(base+'/access#'));
 const browserPass='Local fixture password A';await cmd('Page.navigate',{url:invitationUrl});await waitFor("!!document.querySelector('#claim')");await field('#pass',browserPass);await field('#repeat',browserPass);await click('#claim button');await waitFor("document.querySelector('#result')?.innerText.includes('Password saved')");
 const claimed={};await req(claimed,'/login',{email:'invite-browser@starter.test',password:browserPass});
 await cmd('Page.navigate',{url:base});await click('[data-section="accounts"]');
 await waitFor("document.querySelector('[data-invite-status]')?.innerText.includes('accepted')");
 const invited=(await req(claimed,'/me')).memberId;await click('[data-access="'+invited+'"]');await waitFor("!!document.querySelector('dialog[open] #access-url')");const resetUrl=await evalPage("document.querySelector('#access-url').value");
 await cmd('Page.navigate',{url:resetUrl});await waitFor("!!document.querySelector('#claim')");await field('#pass',browserPass+'2');await field('#repeat',browserPass+'2');await click('#claim button');await waitFor("document.querySelector('#result')?.innerText.includes('Password saved')");
 await req(claimed,'/me',null,401);await req({},'/login',{email:'invite-browser@starter.test',password:browserPass+'2'});
 console.log('Browser invitation acceptance, recovery link, password reset and old session revocation passed.');
 const filterAdmin={};await req(filterAdmin,'/login',{email:fresh.email,password:fresh.password});
 const inviteIds={accepted:invited};
 for(const type of ['pending','expired','revoked']){
  const m=await req(filterAdmin,'/invitations',{role:'parent',name:'Filter '+type,email:type+'@filter.test'},201);inviteIds[type]=m.id;
  if(type==='expired')store.db.prepare('UPDATE account_links SET expires_at=? WHERE member_id=?').run(Date.now()-1000,m.id);
  if(type==='revoked'){const info=(await req(filterAdmin,'/me')).accounts.find(a=>a.id===m.id).invitation;await req(filterAdmin,'/members/'+m.id+'/revoke-invite',{revision:info.revision});}
 }
 await cmd('Page.navigate',{url:base});await click('[data-section="accounts"]');
 for(const [type,id] of Object.entries(inviteIds)){
  await field('#account-invite-status',type);await click('#account-filters [type=submit]');
  assert.deepEqual(await evalPage("Array.from(document.querySelectorAll('[data-edit]'),b=>b.dataset.edit)"),[id]);assert((await evalPage("document.querySelector('#content').innerText")).includes('1 matching account'));
 }
 await cmd('Page.reload');await waitFor("document.querySelector('#account-invite-status')?.value==='revoked'");assert.equal(await evalPage("document.querySelectorAll('[data-edit]').length"),1);
 await evalPage('history.back()');await waitFor("document.querySelector('#account-invite-status')?.value==='expired'");assert.deepEqual(await evalPage("Array.from(document.querySelectorAll('[data-edit]'),b=>b.dataset.edit)"),[inviteIds.expired]);
 await field('#account-type','teacher');await click('#account-filters [type=submit]');assert.equal(await evalPage("document.querySelectorAll('[data-edit]').length"),0);
 await click('#clear-account-filters');assert.equal(await evalPage("document.querySelector('#account-invite-status').value"),'');assert(await evalPage("document.querySelectorAll('[data-edit]').length>4"));
 console.log('Browser invitations: four status filters, combined empty result and reset passed.');
 await require('./partner-rehearsal.cjs')({req,owner,store,cmd,click,evalPage,delay,base,output});
 ws.close();console.log('Evidence:',output);
 }finally{if(browser)browser.kill();server.close();store.db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
