(()=>{
 const role=DemoSession.account(),identity=DemoSession.profile?.(),identityId=identity?.id;if(!role||role==='owner')return;const rawRead=Classroom.read,rawSave=Classroom.save,seedDirectory=AdminData.read(),initialSchedule=Classroom.schedule();
 const mapKey='codesprout.ownership.v1',directoryKey=AdminData.key,builderKey='codesprout.builder.v1',attendanceKey='codesprout.attendance.v1',progressKey='codesprout.builder-progress.v1';
 let links=rawRead(mapKey,null);
 if(!links){const built=Object.values(rawRead(builderKey,{})).filter(c=>c.release?.length).map(c=>Number(c.id));links={studentId:'alex',parentChildIds:['alex'],teacherId:'teacher-sam',teacherStudentIds:['alex','mia'],legacyEnrolments:{alex:built}};rawSave(mapKey,links);const lessons=initialSchedule.map(l=>!l.teacherId&&['maze-demo','dance-demo'].includes(l.id)?{...l,teacherId:'teacher-sam'}:l);rawSave(Classroom.keys.schedule,lessons);}
 const directory=()=>rawRead(directoryKey,seedDirectory),mapping=()=>rawRead(mapKey,links);
 const teacherId=()=>role==='teacher'?(identity?.profileId||mapping().teacherId):mapping().teacherId;
 const ownStudent=()=>identity?.profileId||mapping().studentId;
 const teacher=()=>directory().teachers.find(t=>t.id===teacherId()&&t.status==='active');
 const linkedIds=()=>directory().parents?.find(p=>p.id===(identity?.id||'parent-demo'))?.childIds??((!identity||identity.id==='parent-demo')?mapping().parentChildIds:[]);
 const linkedChildren=()=>directory().students.filter(s=>s.status==='active'&&linkedIds().includes(s.id)).map(s=>({id:s.id,name:s.name}));
 const selectedChild=()=>{const ids=linkedChildren().map(s=>s.id);if(location.pathname==='/parent/')return ids.includes('alex')?'alex':null;const requested=new URLSearchParams(location.search).get('child');return requested?(ids.includes(requested)?requested:null):ids[0]||null;};
 const studentIds=()=>role==='admin'?directory().students.map(s=>s.id):role==='teacher'?(teacher()?(teacher().studentIds??(teacherId()==='teacher-sam'?mapping().teacherStudentIds:[])):[]):role==='parent'?[selectedChild()].filter(Boolean):[ownStudent()];
 const enrolled=id=>[...new Set([...(directory().students.find(s=>s.id===id&&s.status!=='archived')?.courses||[]),...(mapping().legacyEnrolments?.[id]||[])])];
 const courseIds=()=>role==='admin'?directory().courses.map(c=>c.id):role==='teacher'?(teacher()?.courses||[]):[...new Set(studentIds().flatMap(enrolled))];
 const course=id=>courseIds().includes(Number(id));
 const student=id=>studentIds().includes(id)&&directory().students.some(s=>s.id===id&&s.status!=='archived');
 const work=(id)=>{const p=String(id).split(':'),built=p[0]==='builder',sid=p[built?1:0],cid=Number(p[built?2:1]);return student(sid)&&course(cid)&&enrolled(sid).includes(cid);};
 const schedule=()=>rawRead(Classroom.keys.schedule,initialSchedule);
 const lesson=l=>!!l&&course(l.course)&&(role==='teacher'?l.teacherId===teacherId():role==='admin'||l.students.some(student));
 function viewSchedule(list){return list.filter(lesson).map(l=>({...l,students:l.students.filter(student),_noticeHistory:(l._noticeHistory||[]).map(h=>({...h,before:h.before?{...h.before,students:(h.before.students||[]).filter(student)}:null,after:h.after?{...h.after,students:(h.after.students||[]).filter(student)}:null}))}));}
 const workKeys=[Classroom.keys.submissions,Classroom.keys.reviews,'codesprout.resubmissions.v1','codesprout.first-attempts.v1'];
 function recordAllowed(key,id,value){if(workKeys.includes(key))return work(id);if(key===builderKey)return course(id);if(key===progressKey||key.startsWith(progressKey+'.')){const sid=key===progressKey?'alex':key.slice(progressKey.length+1);return student(sid)&&course(value?.course)&&(!value.studentId||value.studentId===sid);}return true;}
 function filtered(key,value){if(role==='admin'||!value)return value;
  if(key===directoryKey)return {...value,students:value.students.filter(s=>student(s.id)).map(s=>({...s,courses:enrolled(s.id).filter(course),counts:s.counts?.map((n,i)=>course(i)?n:0)??null})),teachers:value.teachers.filter(t=>role==='teacher'?t.id===teacherId():t.courses.some(course)),courses:value.courses.filter(c=>course(c.id))};
  if(key===Classroom.keys.schedule)return viewSchedule(value);
  if(key===attendanceKey)return Object.fromEntries(Object.entries(value).flatMap(([id,marks])=>{const l=schedule().find(l=>l.id===id);if(role==='teacher'&&!lesson(l))return [];const rows=Object.fromEntries(Object.entries(marks).filter(([sid,r])=>student(sid)&&course(r.course??l?.course)));return Object.keys(rows).length?[[id,rows]]:[];}));
  if(workKeys.includes(key)||([builderKey,progressKey].includes(key)||key.startsWith(progressKey+'.')))return Object.fromEntries(Object.entries(value).filter(([id,v])=>recordAllowed(key,id,v)).map(([id,v])=>[id,key===builderKey&&['student','parent'].includes(role)?{...v,draft:[]}:v]));
  return value;
 }
 Classroom.read=(key,fallback)=>filtered(key,rawRead(key,fallback));
 Classroom.records=key=>{const data=Classroom.read(key,{});return data&&typeof data==='object'&&!Array.isArray(data)?data:{};};
 Classroom.schedule=()=>role==='admin'?schedule():viewSchedule(schedule());
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 Classroom.save=(key,value)=>{
  if(DemoSession.account()!==role||DemoSession.profile?.()?.id!==identityId)return false;
  if(role==='admin')return rawSave(key,value);
  if(!role)return false;
  const old=rawRead(key,key===Classroom.keys.schedule?initialSchedule:key===directoryKey?seedDirectory:{});
  if(key===directoryKey){if(role!=='teacher')return false;const visible=filtered(key,old),newCourses=value.courses.filter(c=>!old.courses.some(x=>x.id===c.id));if(!equal(value.students,visible.students)||!equal(value.teachers,visible.teachers)||value.courses.some(c=>old.courses.some(x=>x.id===c.id)&&!equal(c,old.courses.find(x=>x.id===c.id))))return false;const merged={...old,courses:[...old.courses,...newCourses],teachers:old.teachers.map(t=>t.id===teacherId()?{...t,courses:[...new Set([...t.courses,...newCourses.map(c=>c.id)])]}:t)};return rawSave(key,merged);}
  if(key===Classroom.keys.schedule){if(role!=='teacher'||!Array.isArray(value))return false;const visible=filtered(key,old),ids=new Set(visible.map(l=>l.id));const next=[];for(const proposed of value){const prior=old.find(l=>l.id===proposed.id);if(prior&&!ids.has(prior.id))return false;if(!course(proposed.course)||proposed.students.some(id=>!student(id)||!enrolled(id).includes(proposed.course)))return false;if(proposed.teacherId&&proposed.teacherId!==teacherId())return false;next.push({...proposed,_noticeHistory:(proposed._noticeHistory||[]).map(h=>prior?._noticeHistory?.find(old=>old.id===h.id)||{...h,before:h.before?{...h.before,students:[...new Set([...(h.before.students||[]),...(prior?.students.filter(id=>!student(id))||[])])]}:null,after:h.after?{...h.after,students:[...new Set([...(h.after.students||[]),...(prior?.students.filter(id=>!student(id))||[])])]}:null}),teacherId:teacherId(),students:[...new Set([...proposed.students,...(prior?.students.filter(id=>!student(id))||[])])]});}return rawSave(key,[...old.filter(l=>!ids.has(l.id)),...next]);}
  if(key===attendanceKey){if(role!=='teacher')return false;const next=structuredClone(old);for(const [id,marks] of Object.entries(value)){if(!lesson(schedule().find(l=>l.id===id)))return false;if(Object.keys(marks).some(s=>!student(s)||!schedule().find(l=>l.id===id).students.includes(s)))return false;next[id]={...old[id],...marks};}return rawSave(key,next);}
  if(workKeys.includes(key)||([builderKey,progressKey].includes(key)||key.startsWith(progressKey+'.'))){
   const writable=key===Classroom.keys.reviews?role==='teacher':key===builderKey?role==='teacher':role==='student';if(!writable)return false;
   for(const [id,v] of Object.entries(value)){if(!recordAllowed(key,id,v))return false;if(key===builderKey&&(!equal(v.release||[],old[id]?.release||[])||v.releasedAt!==old[id]?.releasedAt))return false;}
   const next=Object.fromEntries(Object.entries(old).filter(([id,v])=>!recordAllowed(key,id,v)));return rawSave(key,{...next,...value});
  }
  if(key.startsWith('codesprout.builder-draft.'))return role==='student'&&student(ownStudent())?rawSave(key,value):false;
  return rawSave(key,value);
 };
 window.Ownership={studentId:role==='parent'?selectedChild():role==='student'?ownStudent():'alex',teacherId,student,course,work,enrolled,studentIds,courseIds,linkedChildren,selectedChild};

 const progressStorage=id=>id==='alex'?'codesprout.student.demo.v1':'codesprout.student.demo.v1.'+id;
 const countsFor=(id=Ownership.studentId)=>{if(!student(id))return [0,0];const baseline=directory().students.find(s=>s.id===id)?.counts||(id==='alex'?[4,1]:[0,0]);const data=rawRead(progressStorage(id),baseline);return [8,6].map((max,i)=>Number.isInteger(data?.[i])?Math.max(0,Math.min(max,data[i])):0);};
 const builderProgressKey=(id=Ownership.studentId)=>progressKey+(id==='alex'?'':'.'+id);
 Object.assign(Ownership,{progressStorage,countsFor,builderProgressKey});
 Classroom.progress=()=>countsFor();
 Classroom.snapshot=(course,step,code)=>{if(role!=='student'||!Ownership.course(course))return false;const all=Classroom.records(Classroom.keys.submissions);all[`${Ownership.studentId}:${course}:${step}`]={code:String(code).slice(0,4000),completedAt:new Date().toISOString()};return Classroom.save(Classroom.keys.submissions,all);};
 if(role==='parent'&&location.pathname==='/parent/'&&!student('alex')){document.documentElement.style.visibility='hidden';location.replace('/parent-child/');}
 window.addEventListener('storage',event=>{if([directoryKey,mapKey].includes(event.key))location.reload();});
 // Reject lesson URLs outside the signed-in student's enrolments before lesson scripts run.
 if(role==='student'&&['/lesson/','/learn/'].includes(location.pathname)){const q=new URLSearchParams(location.search),id=location.pathname==='/learn/'?Number(q.get('course')):['game-makers','little-explorers'].indexOf(q.get('course')||'game-makers');if(!student(ownStudent())||!course(id)){document.documentElement.style.visibility='hidden';location.replace('/dashboard/?notice=course-access');}}
})();