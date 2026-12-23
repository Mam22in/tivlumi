'use strict';
const {randomUUID}=require('node:crypto');
const {fail,isDate,DENIED,MISSING}=require('./engine.cjs');
const catalog=require('./catalog.cjs');
const round=n=>Math.round((n+Number.EPSILON)*100)/100;

function createAcademics(e){
 const {all,one,run,transaction,audit,settings,today,get,rows,need,scope,visible}=e;
 const students=(school,cls)=>rows(school,'enrolment').filter(m=>m.class===cls&&m.status==='active').map(m=>({id:m.student,name:get(school,'student',m.student)?.name||'—',code:get(school,'student',m.student)?.code||''})).sort((a,b)=>a.name.localeCompare(b.name));
 function classFor(a,x,id){const c=get(a.school_id,'class',id);if(!c||c.archived||!visible('class',c,scope(a,x)))fail(404,MISSING);return c;}
 function subjectFor(a,x,cls,subject){const s=scope(a,x);if(a.role==='teacher'&&!s.subjects.has(cls+'|'+subject))fail(403,'You do not teach this subject in this class.|Vous n’enseignez pas cette matière dans cette classe.|لا تدرّس هذه المادة في هذا القسم.');if(!rows(a.school_id,'teaching').some(t=>t.class===cls&&t.subject===subject))fail(400,'Assign this subject to the class first.|Affectez d’abord cette matière à la classe.|أسند هذه المادة إلى القسم أولا.');}

 // ---------- attendance ----------
 function readRoll(a,q){
  const x=need(a,'rollcall'),c=classFor(a,x,q.class),date=isDate(q.date)?q.date:today(a.school_id),slot=String(q.slot||'');
  const saved=new Map(all('SELECT * FROM aca_roll WHERE school_id=? AND class_id=? AND date=? AND slot=?',a.school_id,c.id,date,slot).map(r=>[r.student_id,r]));
  const day=new Date(date+'T00:00:00Z').getUTCDay(),slots=rows(a.school_id,'slot').filter(s=>s.class===c.id&&s.weekday===day).sort((p,q)=>p.from.localeCompare(q.from)).map(s=>({id:s.id,label:s.from+'–'+s.to+' · '+(get(a.school_id,'subject',s.subject)?.name||'')}));
  return {class:c.id,date,slot,slots,saved:!!saved.size,students:students(a.school_id,c.id).map(s=>({...s,status:saved.get(s.id)?.status||'present',minutes:saved.get(s.id)?.minutes||0}))};
 }
 function saveRoll(a,input){
  const x=need(a,'rollcall',2),c=classFor(a,x,input.class);if(!isDate(input.date)||input.date>today(a.school_id))fail(400,'Attendance cannot be taken for a future date.|L’appel ne peut être fait pour une date future.|لا يمكن تسجيل الحضور لتاريخ قادم.');
  const slot=String(input.slot||'');if(slot&&get(a.school_id,'slot',slot)?.class!==c.id)fail(404,MISSING);
  const members=new Set(students(a.school_id,c.id).map(s=>s.id));if(!Array.isArray(input.students)||!input.students.length||input.students.length>500||new Set(input.students.map(s=>s.id)).size!==input.students.length)fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');
  return transaction(()=>{for(const s of input.students){const minutes=s.status==='late'?Number(s.minutes||0):0;if(!members.has(s.id)||!['present','absent','late','excused'].includes(s.status)||!Number.isInteger(minutes)||minutes<0||minutes>600)fail(400,'The class list changed. Refresh and try again.|La liste a changé. Actualisez.|تغيرت قائمة القسم. حدّث الصفحة.');
   run('INSERT INTO aca_roll VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(school_id,class_id,date,slot,student_id) DO UPDATE SET status=excluded.status,minutes=excluded.minutes,updated_by=excluded.updated_by,updated_at=excluded.updated_at',a.school_id,c.id,input.date,slot,s.id,s.status,minutes,a.user_id,e.now());}audit(a,'roll-call',c.id+':'+input.date);return {saved:input.students.length};});
 }
 function justified(school,student,date){return rows(school,'justification').some(j=>j.student===student&&j.approval==='approved'&&j.start<=date&&j.end>=date);}
 function attendance(school,student,from,to){const list=all('SELECT date,class_id,slot,status,minutes FROM aca_roll WHERE school_id=? AND student_id=? AND date BETWEEN ? AND ? ORDER BY date DESC',school,student,from,to).map(r=>({...r,status:r.status==='absent'&&justified(school,student,r.date)?'excused':r.status}));const count=s=>list.filter(r=>r.status===s).length;return {present:count('present'),absent:count('absent'),late:count('late'),excused:count('excused'),rows:list};}
 function absences(a,date){const x=need(a,'rollcall'),s=scope(a,x);date=isDate(date)?date:today(a.school_id);return {date,rows:all("SELECT DISTINCT student_id,class_id,status,minutes FROM aca_roll WHERE school_id=? AND date=? AND status IN ('absent','late')",a.school_id,date).filter(r=>!s||s.students.has(r.student_id)).map(r=>({...r,name:get(a.school_id,'student',r.student_id)?.name,class:get(a.school_id,'class',r.class_id)?.name,justified:justified(a.school_id,r.student_id,date)}))};}

 // ---------- marks ----------
 const published=(school,cls,term)=>one('SELECT published_at FROM aca_reports WHERE school_id=? AND class_id=? AND term_id=? LIMIT 1',school,cls,term)?.published_at||null;
 const unlocked=(school,cls,term)=>{if(published(school,cls,term))fail(409,'Report cards are published. Withdraw them before changing marks.|Les bulletins sont publiés. Retirez-les avant de modifier les notes.|تم نشر الكشوف. اسحبها قبل تعديل العلامات.');};
 function gradebook(a,q){
  const x=need(a,'marks'),c=classFor(a,x,q.class),s=scope(a,x),term=get(a.school_id,'term',q.term),subjects=rows(a.school_id,'teaching').filter(t=>t.class===c.id&&(a.role!=='teacher'||s.subjects.has(c.id+'|'+t.subject))).map(t=>({id:t.subject,name:get(a.school_id,'subject',t.subject)?.name,coefficient:t.coefficient}));
  if(!q.subject||!term)return {subjects};subjectFor(a,x,c.id,q.subject);
  const assessments=all('SELECT * FROM aca_assessments WHERE school_id=? AND class_id=? AND subject_id=? AND term_id=? ORDER BY date,title',a.school_id,c.id,q.subject,term.id),marks={};for(const g of assessments)for(const m of all('SELECT student_id,value,state FROM aca_marks WHERE school_id=? AND assessment_id=?',a.school_id,g.id))(marks[m.student_id]??={})[g.id]={value:m.value,state:m.state};
  const scale=c.scale||settings(a.school_id).scale,list=students(a.school_id,c.id);return {subjects,assessments,marks,scale,locked:!!published(a.school_id,c.id,term.id),students:list.map(s=>({...s,average:subjectAverage(assessments,marks[s.id]||{},scale)}))};
 }
 function saveAssessment(a,input){
  const x=need(a,'marks',2),c=classFor(a,x,input.class),term=get(a.school_id,'term',input.term);if(!term||term.archived||term.year!==c.year)fail(400,'Choose a term from the class’s school year.|Choisissez une période de l’année de la classe.|اختر فصلا من السنة الدراسية للقسم.');subjectFor(a,x,c.id,input.subject);unlocked(a.school_id,c.id,term.id);
  const type=input.type,weight=Number(input.weight||settings(a.school_id).typeWeights[type]),maximum=Number(input.maximum||c.scale||settings(a.school_id).scale),title=typeof input.title==='string'?input.title.trim():'';
  if(!title||title.length>120||!catalog.options.assessmentType.some(o=>o.value===type)||!(weight>0&&weight<=100)||!(maximum>0&&maximum<=1000)||!isDate(input.date))fail(400,'Check the assessment.|Vérifiez l’évaluation.|تحقق من التقويم.');
  return transaction(()=>{const id=input.id||randomUUID();if(input.id){const old=one('SELECT * FROM aca_assessments WHERE school_id=? AND id=?',a.school_id,id);if(!old||old.class_id!==c.id||old.subject_id!==input.subject||old.term_id!==term.id)fail(404,MISSING);if(one('SELECT MAX(value) v FROM aca_marks WHERE school_id=? AND assessment_id=?',a.school_id,id).v>maximum)fail(409,'Existing marks are above this maximum.|Des notes dépassent ce maximum.|توجد علامات أعلى من هذا الحد.');run('UPDATE aca_assessments SET title=?,type=?,weight=?,maximum=?,date=? WHERE school_id=? AND id=?',title,type,weight,maximum,input.date,a.school_id,id);}else run('INSERT INTO aca_assessments VALUES(?,?,?,?,?,?,?,?,?,?,?)',a.school_id,id,c.id,input.subject,term.id,title,type,weight,maximum,input.date,a.user_id);audit(a,'save-assessment',id);return {id};});
 }
 function saveMarks(a,input){
  const x=need(a,'marks',2),g=one('SELECT * FROM aca_assessments WHERE school_id=? AND id=?',a.school_id,String(input.assessment));if(!g)fail(404,MISSING);classFor(a,x,g.class_id);subjectFor(a,x,g.class_id,g.subject_id);unlocked(a.school_id,g.class_id,g.term_id);
  const members=new Set(students(a.school_id,g.class_id).map(s=>s.id));if(!Array.isArray(input.marks)||input.marks.length>500)fail(400,'Check the marks.|Vérifiez les notes.|تحقق من العلامات.');
  return transaction(()=>{for(const m of input.marks){if(!members.has(m.student))fail(400,'The class list changed. Refresh and try again.|La liste a changé. Actualisez.|تغيرت قائمة القسم. حدّث الصفحة.');
    if(m.state==='scored'&&(m.value===''||m.value==null)){run('DELETE FROM aca_marks WHERE school_id=? AND assessment_id=? AND student_id=?',a.school_id,g.id,m.student);continue;}
    const value=m.state==='scored'?Number(String(m.value).replace(',','.')):null;if(!['scored','absent','excused'].includes(m.state)||(value!==null&&!(value>=0&&value<=g.maximum)))fail(400,`Marks must be between 0 and ${g.maximum}.|Les notes doivent être entre 0 et ${g.maximum}.|يجب أن تكون العلامات بين 0 و ${g.maximum}.`);
    run('INSERT INTO aca_marks VALUES(?,?,?,?,?,?,?) ON CONFLICT(school_id,assessment_id,student_id) DO UPDATE SET value=excluded.value,state=excluded.state,updated_by=excluded.updated_by,updated_at=excluded.updated_at',a.school_id,g.id,m.student,value,m.state,a.user_id,e.now());}audit(a,'save-marks',g.id);return {ok:true};});
 }
 // Each mark is brought to the class scale, then weighted. Unexcused absence counts as 0; excused absence is left out.
 function subjectAverage(assessments,marks,scale){let sum=0,weights=0;for(const g of assessments){const m=marks[g.id];if(!m||m.state==='excused')continue;sum+=(m.state==='absent'?0:m.value/g.maximum*scale)*g.weight;weights+=g.weight;}return weights?round(sum/weights):null;}
 function results(school,cls,termId){
  const c=get(school,'class',cls),scale=c.scale||settings(school).scale,teaching=rows(school,'teaching').filter(t=>t.class===cls),assessments=all('SELECT * FROM aca_assessments WHERE school_id=? AND class_id=? AND term_id=?',school,cls,termId),marks={};
  for(const g of assessments)for(const m of all('SELECT * FROM aca_marks WHERE school_id=? AND assessment_id=?',school,g.id))(marks[m.student_id]??={})[g.id]=m;
  const list=students(school,cls).map(s=>{const subjects=teaching.map(t=>({id:t.subject,name:get(school,'subject',t.subject)?.name,nameAr:get(school,'subject',t.subject)?.nameAr||'',teacher:get(school,'employee',t.employee)?.name||'',coefficient:t.coefficient,average:subjectAverage(assessments.filter(g=>g.subject_id===t.subject),marks[s.id]||{},scale)}));const counted=subjects.filter(t=>t.average!==null),w=counted.reduce((n,t)=>n+t.coefficient,0);return {...s,subjects,average:w?round(counted.reduce((n,t)=>n+t.average*t.coefficient,0)/w):null,missing:subjects.length-counted.length};});
  const ranked=list.filter(s=>s.average!==null);for(const s of list)s.rank=s.average===null?null:1+ranked.filter(o=>o.average>s.average).length;
  const averages=ranked.map(s=>s.average);for(const t of teaching){const v=list.map(s=>s.subjects.find(z=>z.id===t.subject).average).filter(n=>n!==null);for(const s of list){const z=s.subjects.find(z=>z.id===t.subject);z.classAverage=v.length?round(v.reduce((n,k)=>n+k,0)/v.length):null;}}
  return {scale,passMark:c.passMark??scale/2,students:list,classAverage:averages.length?round(averages.reduce((n,k)=>n+k,0)/averages.length):null,highest:averages.length?Math.max(...averages):null,lowest:averages.length?Math.min(...averages):null};
 }
 function reportCards(a,q){
  const x=need(a,'reportcards'),c=classFor(a,x,q.class),term=get(a.school_id,'term',q.term);if(!term||term.year!==c.year)fail(400,'Choose a term from the class’s school year.|Choisissez une période de l’année de la classe.|اختر فصلا من السنة الدراسية للقسم.');
  const at=published(a.school_id,c.id,term.id);if(at)return {published:at,cards:all('SELECT report FROM aca_reports WHERE school_id=? AND class_id=? AND term_id=?',a.school_id,c.id,term.id).map(r=>JSON.parse(r.report)).sort((p,q)=>(p.rank||1e9)-(q.rank||1e9))};
  return {published:null,cards:cards(a.school_id,c,term)};
 }
 function cards(school,c,term){const r=results(school,c.id,term.id),comments=all('SELECT * FROM aca_comments WHERE school_id=? AND class_id=? AND term_id=?',school,c.id,term.id),of=(s,t)=>comments.find(k=>k.student_id===s&&k.subject_id===t)?.body||'';
  return r.students.map(s=>{const att=attendance(school,s.id,term.start,term.end),{rows:_r,...counts}=att,f=get(school,'student',s.id);return {student:s.id,name:s.name,nameAr:f?.nameAr||'',code:s.code,birthDate:f?.birthDate||'',class:c.name,classId:c.id,term:term.name,termId:term.id,year:get(school,'year',c.year)?.name||'',scale:r.scale,passMark:r.passMark,average:s.average,rank:s.rank,size:r.students.length,classAverage:r.classAverage,highest:r.highest,lowest:r.lowest,missing:s.missing,attendance:counts,comment:of(s.id,''),subjects:s.subjects.map(t=>({...t,comment:of(s.id,t.id)}))};}).sort((p,q)=>(p.rank||1e9)-(q.rank||1e9));}
 function comment(a,input){const x=need(a,input.subject?'marks':'reportcards',2),c=classFor(a,x,input.class),term=get(a.school_id,'term',input.term);if(!term)fail(404,MISSING);if(input.subject)subjectFor(a,x,c.id,input.subject);unlocked(a.school_id,c.id,term.id);if(!students(a.school_id,c.id).some(s=>s.id===input.student)||typeof input.body!=='string'||input.body.length>1000)fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');run('INSERT INTO aca_comments VALUES(?,?,?,?,?,?,?) ON CONFLICT(school_id,class_id,term_id,student_id,subject_id) DO UPDATE SET body=excluded.body,updated_by=excluded.updated_by',a.school_id,c.id,term.id,input.student,String(input.subject||''),input.body.trim(),a.user_id);audit(a,'report-comment',input.student);return {ok:true};}
 // Publishing freezes a copy. Families only ever see the frozen copy.
 function publish(a,input){
  const x=need(a,'reportcards',3),c=classFor(a,x,input.class),term=get(a.school_id,'term',input.term);if(!term||term.year!==c.year)fail(404,MISSING);
  return transaction(()=>{if(input.publish===false){run('DELETE FROM aca_reports WHERE school_id=? AND class_id=? AND term_id=?',a.school_id,c.id,term.id);audit(a,'withdraw-reports',c.id+':'+term.id);return {published:0};}
   unlocked(a.school_id,c.id,term.id);const list=cards(a.school_id,c,term).filter(s=>s.average!==null);if(!list.length)fail(409,'There are no marks to publish yet.|Aucune note à publier.|لا توجد علامات للنشر.');for(const s of list)run('INSERT INTO aca_reports VALUES(?,?,?,?,?,?,?)',a.school_id,c.id,term.id,s.student,JSON.stringify(s),e.now(),a.user_id);audit(a,'publish-reports',c.id+':'+term.id);return {published:list.length};});
 }
 function annual(a,q){const x=need(a,'reportcards'),c=classFor(a,x,q.class),terms=rows(a.school_id,'term').filter(t=>t.year===c.year).sort((p,q)=>p.order-q.order),by=terms.map(t=>results(a.school_id,c.id,t.id)),pass=c.passMark??(c.scale||settings(a.school_id).scale)/2;
  const list=students(a.school_id,c.id).map(s=>{const averages=by.map(r=>r.students.find(o=>o.id===s.id)?.average??null),v=averages.filter(n=>n!==null),average=v.length?round(v.reduce((n,k)=>n+k,0)/v.length):null;return {...s,averages,average,complete:v.length===terms.length,passed:average===null?null:average>=pass};});return {terms:terms.map(t=>t.name),passMark:pass,students:list.sort((p,q)=>(q.average??-1)-(p.average??-1))};}
 // Year end: moves chosen students into next year's class and keeps the old class list as history.
 function promote(a,input){need(a,'structure',3);const x=e.access(a),from=classFor(a,x,input.from),to=classFor(a,x,input.to);if(from.id===to.id||!Array.isArray(input.students)||!input.students.length||input.students.length>500)fail(400,'Choose two classes and at least one student.|Choisissez deux classes et au moins un élève.|اختر قسمين وتلميذا واحدا على الأقل.');
  return transaction(()=>{for(const id of new Set(input.students)){const old=rows(a.school_id,'enrolment').find(m=>m.class===from.id&&m.student===id&&m.status==='active');if(!old)fail(400,'The class list changed. Refresh and try again.|La liste a changé. Actualisez.|تغيرت قائمة القسم. حدّث الصفحة.');const end=today(a.school_id);e.save(a,'enrolment',old.id,{status:'completed',...(old.start&&old.start>end?{}:{end})},old.version);e.save(a,'enrolment',null,{student:id,class:to.id,start:end,status:'active'});}return {moved:new Set(input.students).size};});}
 return {readRoll,saveRoll,attendance,absences,gradebook,saveAssessment,saveMarks,results,reportCards,comment,publish,annual,promote,students};
}
module.exports={createAcademics};
