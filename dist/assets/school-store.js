/* Local multi-school simulation. This is not a production security boundary. */
(()=>{
 const registry='codesprout.platform.schools.v1',context='codesprout.platform.context.v1';
 const session='codesprout.demo.account.v2',accounts='codesprout.demo.accounts.v1',directory='codesprout.directory.v1';
 const prefix=id=>'codesprout.school.'+id+'.';
 const parse=(key,fallback)=>{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);};
 const plans={starter:{label:'Starter',students:50,teachers:5},growth:{label:'Growth',students:200,teachers:15},scale:{label:'Scale',students:500,teachers:40}};
 const owner={id:'platform-owner',role:'owner',name:'Platform Owner',email:'owner@example.com',status:'active'};
 function schools(){return parse(registry,[]).map(s=>s.id==='codesprout'&&s.name==='CodeSprout School'?{...s,name:'Tivlumi School'}:s);}
 function seed(id,email){localStorage.setItem(prefix(id)+directory,JSON.stringify({students:[],teachers:[],courses:[],parents:[]}));localStorage.setItem(prefix(id)+accounts,JSON.stringify([{id:'admin-demo',role:'admin',name:'School admin',email,profileId:'admin-demo',status:'active'}]));localStorage.setItem(prefix(id)+'codesprout.schedule.v1','[]');localStorage.setItem(prefix(id)+'codesprout.ownership.v1',JSON.stringify({studentId:null,parentChildIds:[],teacherId:null,teacherStudentIds:[],legacyEnrolments:{}}));}
 // Copy first, commit the registry last. Originals remain as a recovery copy.
 if(localStorage.getItem(registry)===null){
  const originals=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key.startsWith('codesprout.')&&!key.startsWith('codesprout.school.')&&!key.startsWith('codesprout.platform.'))originals.push([key,localStorage.getItem(key)]);}
  originals.forEach(([key,value])=>localStorage.setItem(prefix('codesprout')+key,value));
  seed('test-school','admin@test-school.example');
  localStorage.setItem(registry,JSON.stringify([{id:'codesprout',name:'Tivlumi School',plan:'growth',extraTeachers:0,curriculum:true,status:'active'},{id:'test-school',name:'Willow Test School',plan:'starter',extraTeachers:0,curriculum:false,status:'active'}]));
 }
 const bound=localStorage.getItem(context)||'codesprout';
 const current=()=>schools().find(s=>s.id===bound);
 const isOwner=()=>bound==='platform'&&localStorage.getItem(prefix(bound)+session)===owner.id;
 const limits=s=>({students:plans[s.plan].students,teachers:plans[s.plan].teachers+s.extraTeachers});
 function usage(id){const d=parse(prefix(id)+directory,null);return d?{students:d.students.filter(p=>p.status==='active').length,teachers:d.teachers.filter(p=>p.status==='active').length}:{students:id==='codesprout'?3:0,teachers:id==='codesprout'?2:0};}
 function validateCapacity(id,d){const s=schools().find(s=>s.id===id),cap=limits(s);for(const role of ['students','teachers'])if(d[role].filter(p=>p.status==='active').length>cap[role])throw Error('This school has reached its '+role+' capacity ('+cap[role]+'). Ask the Platform Owner to update its plan.');}
 function assertContext(){if((localStorage.getItem(context)||'codesprout')!==bound)throw Error('Your school changed in another tab. Reload before continuing.');}
 const curriculumEnabled=()=>current()?.status==='active'&&current()?.curriculum===true;
 const curriculumView=c=>!c.curriculum||curriculumEnabled()?c:{...c,locked:true,draft:[],release:(c.release||[]).map(l=>({id:l.id,revision:l.revision,title:l.title}))};
 function curriculumWrite(key,value){
  const old=parse(prefix(bound)+'codesprout.builder.v1',{}),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(key==='codesprout.builder.v1'){
   const next=JSON.parse(value);
   for(const [id,c] of Object.entries(old)){if(!c.curriculum)continue;const n=next[id];if(!n){next[id]=c;continue;}if(!same(n.curriculum,c.curriculum))throw Error('Curriculum source and version must be retained.');if(!curriculumEnabled()){if(!same(n,c)&&!same(n,curriculumView(c)))throw Error('This curriculum requires the school add-on.');next[id]=c;}}
   if(!curriculumEnabled()&&Object.values(next).some(c=>c.curriculum&&!old[c.id]?.curriculum))throw Error('This curriculum requires the school add-on.');
   return JSON.stringify(next);
  }
  if(!curriculumEnabled()){
   const locked=Object.values(old).filter(c=>c.curriculum),ids=new Set(locked.map(c=>Number(c.id)));
   if(key.startsWith('codesprout.builder-draft.')&&locked.some(c=>[...(c.draft||[]),...(c.release||[])].some(l=>key.endsWith('.'+l.id+'.'+l.revision))))throw Error('This curriculum requires the school add-on.');
   if(key.startsWith('codesprout.builder-progress.v1')||key==='codesprout.resubmissions.v1'){
    const next=JSON.parse(value),before=parse(prefix(bound)+key,{});for(const [id,row] of Object.entries(next)){const cid=key.startsWith('codesprout.builder-progress')?row.course:id.startsWith('builder:')?Number(id.split(':')[2]):null;if(ids.has(Number(cid))&&!same(row,before[id]))throw Error('This curriculum requires the school add-on.');}
   }
  }
  return value;
 }
 const storage={getItem(key){return localStorage.getItem(prefix(bound)+key);},setItem(key,value){assertContext();value=curriculumWrite(key,value);if(key===directory)validateCapacity(bound,JSON.parse(value));if(![session,'codesprout.demo.session.v1'].includes(key)&&bound!=='platform'&&current()?.status!=='active')throw Error('This school is paused.');localStorage.setItem(prefix(bound)+key,value);},removeItem(key){assertContext();localStorage.removeItem(prefix(bound)+key);}};
 function installCurriculum(directoryValue,builderValue){
  assertContext();if(window.DemoSession?.account()!=='admin'||!curriculumEnabled())throw Error('A School Admin with the curriculum add-on is required.');
  validateCapacity(bound,directoryValue);const values={['codesprout.builder.v1']:curriculumWrite('codesprout.builder.v1',JSON.stringify(builderValue)),[directory]:JSON.stringify(directoryValue)};
  const before=Object.fromEntries(Object.keys(values).map(k=>[k,localStorage.getItem(prefix(bound)+k)]));
  try{for(const [k,v] of Object.entries(values))localStorage.setItem(prefix(bound)+k,v);}catch(error){for(const [k,v] of Object.entries(before)){if(v===null)localStorage.removeItem(prefix(bound)+k);else localStorage.setItem(prefix(bound)+k,v);}throw Error('Could not save the curriculum pack. No course was added.');}
  window.dispatchEvent(new Event('classroom-change'));
 }
 function select(id){if(id!=='platform'&&!schools().some(s=>s.id===id))throw Error('School not found.');localStorage.removeItem(prefix(bound)+session);localStorage.removeItem(prefix(id)+session);localStorage.setItem(context,id);}
 function saveSchool(input){assertContext();if(!isOwner())throw Error('Only the Platform Owner can manage schools.');const list=schools(),old=list.find(s=>s.id===input.id);const name=String(input.name||'').trim();if(!name||name.length>80)throw Error('Enter a school name of up to 80 characters.');if(!plans[input.plan]||!['active','paused'].includes(input.status)||!Number.isInteger(input.extraTeachers)||input.extraTeachers<0||input.extraTeachers>500)throw Error('Check the plan, status, and extra teacher seats.');const id=old?.id||'school-'+crypto.randomUUID(),row={id,name,plan:input.plan,status:input.status,extraTeachers:input.extraTeachers,curriculum:!!input.curriculum},used=old?usage(id):{students:0,teachers:0},cap=limits(row);if(used.students>cap.students||used.teachers>cap.teachers)throw Error('This plan is smaller than the school’s active profiles. Choose a larger plan or archive unused profiles first.');if(!old){const email=String(input.email||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid demo admin email.');seed(id,email);}localStorage.setItem(registry,JSON.stringify(old?list.map(s=>s.id===id?row:s):[...list,row]));return row;}
 window.SchoolStorage=storage;
 window.Schools={installCurriculum,curriculumEnabled,curriculumView,id:bound,current,schools,plans,limits,usage,select,saveSchool,isOwner,owner,contextKey:context,registryKey:registry};
 // Existing features receive only events for this school's logical keys.
 window.addEventListener('storage',event=>{if(event.schoolScoped)return;if(event.key===null||event.key===context||event.key===registry){location.reload();return;}if(event.key?.startsWith('codesprout.school.')){event.stopImmediatePropagation();if(event.key.startsWith(prefix(bound))){const scoped=new Event('storage');Object.assign(scoped,{key:event.key.slice(prefix(bound).length),oldValue:event.oldValue,newValue:event.newValue,schoolScoped:true});window.dispatchEvent(scoped);}}});
})();
