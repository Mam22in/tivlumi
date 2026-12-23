'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
module.exports=async function rehearse({req,owner,store,cmd,click,evalPage,delay,base,output}){
 for(const pack of [false,true]){
  const school=pack?'Pack Academy':'Independent Academy',slug=pack?'pack':'independent',email=role=>role+'@'+slug+'.test';
  const creds=await req(owner,'/schools',{name:school,adminName:'Partner Admin',email:email('admin'),plan:'starter',extraTeachers:0,curriculum:pack},201);
  const admin={};await req(admin,'/login',{email:creds.email,password:creds.password});
  let course;
  if(pack)course=(await req(admin,'/curriculum/import',{pack:'story-studio',version:1})).id;
  else {await req(admin,'/curriculum',null,403);course=(await req(admin,'/courses',{title:'First commands'},201)).id;await req(admin,'/courses/'+course+'/lessons',{title:'Greet',explanation:'Say Hello',starter:'say("Try")',solution:'say("Hello")',version:0});}
  const sc=await req(admin,'/members',{role:'student',email:email('student'),name:'Pupil '+slug,courseIds:[course]},201),student={};
  const child=(await req(student,'/login',{email:sc.email,password:sc.password})).students[0].id;
  async function invite(role){
   const link=await req(admin,'/invitations',{role,name:role+' '+slug,email:email(role),studentIds:[child],courseIds:role==='teacher'?[course]:[]},201);
   const pass='Local partner fixture '+role;await req({},'/account-links/redeem',{token:link.token,password:pass});
   const c={};await req(c,'/login',{email:email(role),password:pass});return {c,id:link.id};
  }
  const teacher=await invite('teacher'),parent=await invite('parent');
  if(pack)await req(admin,'/curriculum/publish',{course});else await req(admin,'/courses/'+course,{title:'First commands',published:true,version:1});
  const lesson=(await req(student,'/me')).courses.find(x=>x.id===course).lessons[0].id;
  const now=Date.now(),month=new Date(now).toISOString().slice(0,7);
  const slot=await req(admin,'/calendar',{lessonId:lesson,teacherId:teacher.id,studentIds:[child],startsAt:new Date(now+3600000).toISOString(),endsAt:new Date(now+7200000).toISOString()},201);
  store.db.prepare('UPDATE scheduled_lessons SET starts_at=?,ends_at=? WHERE school_id=? AND id=?').run(new Date(now-3600000).toISOString(),new Date(now-60000).toISOString(),creds.id,slot.id);
  const attempt=async code=>req(student,'/lessons/'+lesson+'/attempts',{code},201);
  await req(admin,'/calendar',{lessonId:lesson,teacherId:teacher.id,studentIds:[child],startsAt:new Date(now+86400000).toISOString(),endsAt:new Date(now+90000000).toISOString()},201);
  await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('tivlumi-language','en')"});const enter=async c=>{await cmd('Network.clearBrowserCookies');const [name,value]=c.cookie.split('=');await cmd('Network.setCookie',{name,value,url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(300);};
  const wait=async exp=>{for(let i=0;i<80;i++){if(await evalPage(exp))return;await delay(100);}throw Error('Expected '+exp);};
  await enter(student);await wait("document.querySelector('#student-learn')?.textContent==='Start lesson'");await click('#student-learn');await wait("!!document.querySelector('#exercise')");
  await evalPage("document.querySelector('.close').click()");
  const failed=await attempt('say("My saved draft")');assert(!failed.passed);
  await req(teacher.c,'/attempts/'+failed.id+'/review',{feedback:'Try the greeting in the exercise goal.',version:0});
  assert((await req(student,'/me')).notifications.some(n=>n.attemptId===failed.id));
  await enter(student);await wait("!!document.querySelector('#student-improve')");
  const width=pack?390:1440;await cmd('Emulation.setDeviceMetricsOverride',{width,height:pack?844:900,deviceScaleFactor:1,mobile:pack});await delay(200);
  assert(await evalPage("document.querySelector('#student-improve').getBoundingClientRect().bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth"));
  fs.writeFileSync(path.join(output,'student-'+width+'.png'),Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await click('#student-day');await wait("!!document.querySelector('#calendar-month')");await evalPage('history.back()');await wait("!!document.querySelector('#student-improve')");
  await click('#student-improve');await wait("!!document.querySelector('#exercise')");assert.equal(await evalPage("document.querySelector('#code').value"),'say("My saved draft")');assert((await evalPage("document.querySelector('#lesson-body').innerText")).includes('Try the greeting'));
  await evalPage("document.querySelector('#code').value+=' '");await click('[aria-label="Close dialog"]');assert(await evalPage("document.querySelector('dialog').open"));await evalPage("document.querySelector('#code').value="+JSON.stringify('say("My saved draft")'));
  const lessonShot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(output,'lesson-'+width+'.png'),Buffer.from(lessonShot.data,'base64'));

  const solution=(await req(teacher.c,'/lessons/'+lesson)).solution;await evalPage("document.querySelector('#code').value="+JSON.stringify(solution));await click('#exercise button');await wait("document.querySelector('#exercise-result')?.textContent.includes('completed attempt')");
  const saved=(await req(student,'/me')).attempts,again=saved.find(a=>a.attempt_no===2);assert(again.passed);assert.equal(saved.find(a=>a.id===failed.id).code,'say("My saved draft")');
  await enter(teacher.c);await wait("!!document.querySelector('[data-queue-review]')");assert(await evalPage("!!document.querySelector('[data-queue-review="+JSON.stringify(again.id)+"]')"));
  await cmd('Emulation.clearDeviceMetricsOverride');
  assert((await req(teacher.c,'/me')).notifications.some(n=>n.attemptId===again.id));
  await req(teacher.c,'/attempts/'+again.id+'/review',{feedback:'Nice second attempt at '+school,version:0});
  await req(teacher.c,'/calendar/'+slot.id+'/attendance',{studentId:child,status:'present',version:0});
  await cmd('Network.clearBrowserCookies');const [name,value]=parent.c.cookie.split('=');await cmd('Network.setCookie',{name,value,url:base,path:'/api',httpOnly:true});await cmd('Page.navigate',{url:base});await delay(250);
  await click('[data-section="notifications"]');await click('[data-open-notification="'+again.id+':feedback:1"]');await click('[id="activity-'+again.id+'"]');
  assert((await evalPage("document.querySelector('#content').innerText")).includes('Nice second attempt at '+school));
  await click('[data-section="reports"]');await click('[data-report="progress"]');await wait("!!document.querySelector('#progress-month')");await evalPage("document.querySelector('#progress-month').value="+JSON.stringify(month));await click('#report-pane form button');await click('#progress-pdf');
  const file=path.join(output,'tivlumi-progress-'+child+'-'+month+'.pdf');
  for(let i=0;i<150&&(!fs.existsSync(file)||!fs.readFileSync(file).subarray(-30).includes(Buffer.from('%%EOF')));i++)await delay(100);
  assert(fs.readFileSync(file).subarray(0,5).equals(Buffer.from('%PDF-')));fs.renameSync(file,path.join(output,slug+'-partner.pdf'));
  console.log(school+': invitation to first class, retry, feedback, attendance and parent PDF passed.');
 }
};
