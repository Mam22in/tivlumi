'use strict';
const {randomUUID}=require('node:crypto');
const {createEngine,OfficeError,fail,isDate,DENIED,MISSING}=require('./engine.cjs');
const catalog=require('./catalog.cjs');
const {createFinance}=require('./finance.cjs'),{createAcademics}=require('./academics.cjs'),{createPayroll}=require('./payroll.cjs');

function createOffice(store){
 const e=createEngine(store),fin=createFinance(e),aca=createAcademics(e),pay=createPayroll(e);
 const {all,one,run,get,rows,settings,today,access,need,transaction,audit}=e;
 const has=(x,f,n=1)=>x.levels[f]>=n;

 function boot(a){
  if(a.role==='owner')return {role:'owner',name:a.name,csrf:a.csrf,scope:'owner:'+a.user_id,catalog:{groups:catalog.groups,features:catalog.features},schools:all('SELECT id,name,active FROM schools ORDER BY name').map(s=>({...s,switches:e.switches(s.id)}))};
  const x=access(a),features=e.schoolFeatures(a.school_id),family=['parent','student'].includes(a.role),visible=features.filter(f=>a.role==='admin'||(!family&&x.levels[f.key]));
  const cfg=settings(a.school_id);if(a.role!=='admin'&&!has(x,'payroll'))delete cfg.payroll;
  const entities={};if(!family)for(const f of visible)for(const id of f.entities)if(x.levels[f.key])entities[id]=e.definition(a.school_id,id);
  return {role:a.role,name:a.name,school:a.school_name,csrf:a.csrf,scope:a.school_id+':'+a.member_id,today:today(a.school_id),settings:cfg,levels:x.levels,switches:a.role==='admin'?x.switches:undefined,preset:x.preset,campus:x.campus,catalog:{groups:catalog.groups,features:visible,entities,options:catalog.options,countries:catalog.countries,presets:a.role==='admin'?e.roles(a.school_id):undefined,teacherLevels:a.role==='admin'?catalog.teacherLevels:undefined}};
 }
 // Only the figures this person may see.
 function summary(a){
  if(!a.school_id||['parent','student'].includes(a.role))fail(403,DENIED);
  const x=access(a),s=e.scoped(a,x,'*'),school=a.school_id,date=today(school),cards=[],alerts=[],see=(entity)=>rows(school,entity).filter(r=>e.visible(entity,r,s));
  if(has(x,'students'))cards.push({key:'students',value:see('student').filter(r=>r.status!=='withdrawn').length});
  if(has(x,'structure'))cards.push({key:'classes',value:see('class').length});
  if(has(x,'rollcall')){const r=aca.absences(a,date).rows;cards.push({key:'absentToday',value:new Set(r.filter(r=>r.status==='absent').map(r=>r.student_id)).size});}
  if(has(x,'reports')&&has(x,'payments')&&has(x,'fees')){const p=fin.payments(a),d=fin.arrears(a).rows;cards.push({key:'collectedMonth',money:p.total},{key:'lateFees',money:d.reduce((n,r)=>n+r.late,0)});}
  if(has(x,'reports')&&has(x,'expenses'))cards.push({key:'spentMonth',money:see('expense').filter(r=>r.date.startsWith(date.slice(0,7))&&r.approval==='approved').reduce((n,r)=>n+r.amount,0)});
  const count=(feature,entity,test)=>{if(!has(x,feature))return;const n=see(entity).filter(test).length;if(n)alerts.push({feature,entity,count:n});},soon=new Date(Date.parse(date)+30*86400000).toISOString().slice(0,10);
  count('leads','lead',r=>r.followUp&&r.followUp<=date&&!['won','lost'].includes(r.stage));count('applications','application',r=>r.decision==='pending');count('justifications','justification',r=>r.approval==='pending');count('leave','leave',r=>r.approval==='pending');count('expenses','expense',r=>r.approval==='pending');count('fees','discount',r=>r.approval==='pending');count('messages','message',r=>(r.messageState||'queued')==='queued');count('documents','studentDocument',r=>r.expires&&r.expires<=soon);count('safety','compliance',r=>r.expires<=soon);count('transport','vehicle',r=>r.expires&&r.expires<=soon);count('library','loan',r=>!r.returned&&r.due<date);count('assets','repair',r=>(r.progress||'open')==='open');count('tasks','task',r=>r.due&&r.due<date&&!['done','cancelled'].includes(r.progress));count('cheques','cheque',r=>r.due<=date&&(r.chequeState||'held')==='held');count('complaints','complaint',r=>(r.progress||'open')==='open');
  const setup=a.role==='admin'?[['settings',settings(school).configured],['year',rows(school,'year').length>0],['term',rows(school,'term').length>0],['class',rows(school,'class').length>0],['subject',rows(school,'subject').length>0],['employee',rows(school,'employee').length>0],['student',rows(school,'student').length>0],['enrolment',rows(school,'enrolment').length>0],['teaching',rows(school,'teaching').length>0]].map(([key,done])=>({key,done})):[];
  return {date,cards,alerts,setup};
 }
 // Prepares messages; it never sends anything by itself.
 function prepareMessages(a,input){
  const x=need(a,'messages',2),school=a.school_id,cfg=settings(school),date=isDate(input.date)?input.date:today(school);let targets=[];
  if(input.kind==='late')targets=fin.arrears(a).rows.filter(r=>r.type==='student'&&r.late>0).map(r=>({student:r.id,name:r.name,value:new Intl.NumberFormat('fr-FR',{minimumFractionDigits:cfg.digits}).format(r.late/10**cfg.digits)+' '+cfg.currency}));
  else if(input.kind==='absence')targets=[...new Map(aca.absences(a,date).rows.filter(r=>r.status==='absent'&&!r.justified).map(r=>[r.student_id,{student:r.student_id,name:r.name,value:date}])).values()];
  else if(input.kind==='class'){if(typeof input.body!=='string'||!input.body.trim()||input.body.length>1000)fail(400,'Write a message.|Rédigez un message.|اكتب رسالة.');const c=get(school,'class',input.class);if(!c||!e.visible('class',c,e.scope(a,x)))fail(404,MISSING);targets=aca.students(school,c.id).map(s=>({student:s.id,name:s.name}));}
  else fail(400,'Choose a message type.|Choisissez un type de message.|اختر نوع الرسالة.');
  const text=(lang,t)=>input.kind==='class'?input.body.trim():input.kind==='late'?[`Hello, an amount of ${t.value} is overdue for ${t.name}. Thank you. ${a.school_name}`,`Bonjour, un montant de ${t.value} est en retard pour ${t.name}. Merci. ${a.school_name}`,`السلام عليكم، يوجد مبلغ متأخر قدره ${t.value} يخص ${t.name}. شكرا. ${a.school_name}`][lang]:[`Hello, ${t.name} was absent on ${t.value}. Please contact the school. ${a.school_name}`,`Bonjour, ${t.name} était absent(e) le ${t.value}. Merci de contacter l’école. ${a.school_name}`,`السلام عليكم، تم تسجيل غياب ${t.name} يوم ${t.value}. يرجى الاتصال بالمدرسة. ${a.school_name}`][lang];
  const families=rows(school,'family'),existing=new Set(rows(school,'message').filter(m=>m.date===today(school)).map(m=>m.student+'|'+m.phone+'|'+m.body));
  return transaction(()=>{let created=0,noPhone=0;for(const t of targets){
    const links=families.filter(f=>f.student===t.student),chosen=links.filter(f=>f.paysFees).length&&input.kind==='late'?links.filter(f=>f.paysFees):links,people=chosen.map(f=>get(school,'guardian',f.guardian)).filter(g=>g&&!g.archived&&g.phone),student=get(school,'student',t.student);if(!people.length&&student?.phone)people.push(student);if(!people.length){noPhone++;continue;}
    for(const p of people){const wanted=String(p.language||cfg.language).toLowerCase(),lang=/^(ar|عرب)/.test(wanted)?2:/^(en|ang)/.test(wanted)?0:1,body=text(lang,t);if(existing.has(t.student+'|'+p.phone+'|'+body))continue;e.write(a,'message',randomUUID(),{person:p.name,phone:p.phone,channel:'whatsapp',body,student:t.student,messageState:'queued',date:today(school)},null,'create');created++;}}
   return {created,noPhone};});
 }
 function certificate(a,input){
  need(a,'certificates',2);const x=access(a),student=get(a.school_id,'student',input.student),template=get(a.school_id,'template',input.template);if(!student||!e.visible('student',student,e.scope(a,x))||!template||template.archived)fail(404,MISSING);
  const enrolment=rows(a.school_id,'enrolment').filter(m=>m.student===student.id).sort((p,q)=>(q.status==='active')-(p.status==='active'))[0],cls=get(a.school_id,'class',enrolment?.class),values={name:student.name,nameAr:student.nameAr||student.name,code:student.code||'',birthDate:student.birthDate||'',birthPlace:student.birthPlace||'',nationalId:student.nationalId||'',class:cls?.name||'',year:get(a.school_id,'year',cls?.year)?.name||'',programme:get(a.school_id,'programme',cls?.programme)?.name||'',hours:get(a.school_id,'programme',cls?.programme)?.hours??'',school:settings(a.school_id).legalName||a.school_name,date:today(a.school_id)};
  const missing=[],body=template.body.replace(/\{\{(\w+)\}\}/g,(m,k)=>{if(!Object.hasOwn(values,k)||values[k]===''){missing.push(k);return '';}return values[k];});if(missing.length)fail(400,`Missing details: ${[...new Set(missing)].join(', ')}.|Informations manquantes : ${[...new Set(missing)].join(', ')}.|معلومات ناقصة: ${[...new Set(missing)].join('، ')}.`);
  return e.save(a,'certificate',null,{student:student.id,title:template.title,body,date:today(a.school_id)});
 }
 // Families and students: a separate, read-only door that never touches the office registers.
 function portal(a){
  if(!['parent','student'].includes(a.role))fail(403,DENIED);const x=access(a),school=a.school_id,date=today(school);if(!has(x,'portal'))fail(403,DENIED);
  const ids=a.role==='student'?[a.student_id]:all('SELECT student_id FROM parent_children WHERE school_id=? AND member_id=?',school,a.member_id).map(r=>r.student_id);rows(school,'student');
  const children=ids.map(id=>{const s=get(school,'student',id);if(!s||s.archived)return null;const classes=rows(school,'enrolment').filter(m=>m.student===id&&m.status==='active').map(m=>get(school,'class',m.class)).filter(c=>c&&!c.archived),mine=new Set(classes.map(c=>c.id)),child={id,name:s.name,classes:classes.map(c=>c.name)};
   if(has(x,'payments')&&has(x,'fees')){const f=fin.account(school,'student',id);child.fees={billed:f.billed,paid:f.paid,balance:f.balance,late:f.late,instalments:f.instalments.filter(i=>i.open).map(({invoiceId,...i})=>i),payments:f.payments.map(p=>({number:p.number,date:p.date,amount:p.amount,method:p.method}))};}
   if(has(x,'rollcall')){const r=aca.attendance(school,id,date.slice(0,4)-1+'-07-01',date);child.attendance={...r,rows:r.rows.filter(r=>r.status!=='present').slice(0,60).map(({class_id,slot,...r})=>r)};}
   if(has(x,'reportcards'))child.reports=all('SELECT report FROM aca_reports WHERE school_id=? AND student_id=? ORDER BY published_at DESC',school,id).map(r=>JSON.parse(r.report));
   if(has(x,'timetable'))child.timetable=rows(school,'slot').filter(t=>mine.has(t.class)).map(t=>({weekday:t.weekday,from:t.from,to:t.to,subject:get(school,'subject',t.subject)?.name,teacher:get(school,'employee',t.employee)?.name||'',room:get(school,'room',t.room)?.name||'',link:t.link||''})).sort((p,q)=>p.weekday-q.weekday||p.from.localeCompare(q.from));
   if(has(x,'homework'))child.homework=rows(school,'homework').filter(h=>mine.has(h.class)&&h.published&&h.due>=date).map(h=>({title:h.title,description:h.description||'',due:h.due,subject:get(school,'subject',h.subject)?.name,link:h.link||''}));
   if(has(x,'onlineclass'))child.online=rows(school,'onlineClass').filter(h=>mine.has(h.class)&&h.date>=date).map(h=>({title:h.title,date:h.date,from:h.from,to:h.to,link:h.link}));
   child._classes=[...mine];return child;}).filter(Boolean);
  const mine=new Set(children.flatMap(c=>c._classes));for(const c of children)delete c._classes;
  return {children,announcements:has(x,'announcements')?rows(school,'announcement').filter(n=>n.published&&n.audience!=='staff'&&n.date<=date&&(!n.end||n.end>=date)&&(!n.class||mine.has(n.class))).sort((p,q)=>q.date.localeCompare(p.date)).slice(0,30).map(n=>({title:n.title,body:n.body,date:n.date})):[]};
 }
 function privacyExport(a,id){if(a.role!=='admin')fail(403,DENIED);const school=a.school_id,student=get(school,'student',id);if(!student)fail(404,MISSING);const related={};for(const entity of [...Object.keys(catalog.entities),...all('SELECT id FROM suite_custom_modules WHERE school_id=?',school).map(m=>m.id)]){const def=e.definition(school,entity),keys=(def?.fields||[]).filter(f=>f.type==='ref:student').map(f=>f.key);if(!keys.length)continue;const list=[...rows(school,entity),...rows(school,entity,true)].filter(r=>keys.some(k=>r[k]===id));if(list.length)related[entity]=list;}audit(a,'privacy-export',id);return {student,related,guardians:(related.family||[]).map(f=>get(school,'guardian',f.guardian)),fees:fin.account(school,'student',id),attendance:all('SELECT class_id,date,slot,status,minutes FROM aca_roll WHERE school_id=? AND student_id=?',school,id),marks:all('SELECT g.title,g.date,g.maximum,m.value,m.state FROM aca_marks m JOIN aca_assessments g ON g.school_id=m.school_id AND g.id=m.assessment_id WHERE m.school_id=? AND m.student_id=?',school,id),reports:all('SELECT report FROM aca_reports WHERE school_id=? AND student_id=?',school,id).map(r=>JSON.parse(r.report))};}

 const csvReply=(name,text)=>({raw:Buffer.from(text),type:'text/csv; charset=utf-8',name});
 const get_={
  '':a=>boot(a),'/summary':a=>summary(a),'/portal':a=>portal(a),'/people':a=>e.people(a),
  '/fees':a=>fin.overview(a),'/arrears':a=>fin.arrears(a),'/payments':(a,q)=>fin.payments(a,q),'/cash':(a,q)=>fin.cash(a,q.date),'/statement':(a,q)=>fin.statement(a,q.type||'student',q.id),'/journal':(a,q,l)=>csvReply('journal.csv',fin.journal(a,q,l)),
  '/roll':(a,q)=>aca.readRoll(a,q),'/absences':(a,q)=>aca.absences(a,q.date),'/gradebook':(a,q)=>aca.gradebook(a,q),'/reportcards':(a,q)=>aca.reportCards(a,q),'/annual':(a,q)=>aca.annual(a,q),'/payroll':(a,q)=>pay.read(a,q),
 };
 const post_={
  '/settings':(a,b)=>e.saveSettings(a,b),'/features':(a,b)=>e.setRule(a,b),'/customise':(a,b)=>e.customise(a,b),'/staff':(a,b)=>e.setStaff(a,b),'/roles':(a,b)=>e.saveRole(a,b),'/files':(a,b)=>e.addFile(a,b),
  '/invoices':(a,b)=>fin.createInvoice(a,b),'/invoices/bulk':(a,b)=>fin.bulkInvoice(a,b),'/payments':(a,b)=>fin.pay(a,b),'/roll':(a,b)=>aca.saveRoll(a,b),'/assessments':(a,b)=>aca.saveAssessment(a,b),'/marks':(a,b)=>aca.saveMarks(a,b),'/comments':(a,b)=>aca.comment(a,b),'/publish':(a,b)=>aca.publish(a,b),'/promote':(a,b)=>aca.promote(a,b),
  '/payroll/calculate':(a,b)=>pay.calculate(a,b),'/payroll/approve':(a,b)=>pay.approve(a,b),'/messages/prepare':(a,b)=>prepareMessages(a,b),'/certificates/issue':(a,b)=>certificate(a,b),
 };
 function handle(a,method,path,query,body,lang){
  try{
   let m;
   if(method==='GET'){
    if(Object.hasOwn(get_,path))return get_[path](a,query,lang);
    if(!a.school_id)fail(403,DENIED);
    if((m=path.match(/^\/records\/(\w+)$/)))return e.list(a,m[1],query);
    if((m=path.match(/^\/records\/(\w+)\/([\w-]+)$/)))return e.detail(a,m[1],m[2]);
    if((m=path.match(/^\/lookup\/(\w+)$/)))return {rows:e.lookup(a,m[1])};
    if((m=path.match(/^\/export\/(\w+)$/)))return csvReply(m[1]+'.csv',e.exportCsv(a,m[1],query,lang));
    if((m=path.match(/^\/invoices\/([\w-]+)$/)))return fin.readInvoice(a,m[1]);
    if((m=path.match(/^\/payments\/([\w-]+)$/)))return fin.readPayment(a,m[1]);
    if((m=path.match(/^\/privacy\/([\w-]+)$/)))return privacyExport(a,m[1]);
    if((m=path.match(/^\/files\/([\w-]+)$/))){const f=e.file(a,m[1]);return {raw:Buffer.from(f.content),type:f.mime,name:f.name};}
   }else{
    let action=Object.hasOwn(post_,path)?()=>post_[path](a,body):null;
    if((m=path.match(/^\/records\/(\w+)$/))){const id=m[1];action=()=>e.save(a,id,null,body.data);}
    else if((m=path.match(/^\/records\/(\w+)\/([\w-]+)$/))){const [,entity,id]=m;action=()=>e.save(a,entity,id,body.data,body.version);}
    else if((m=path.match(/^\/records\/(\w+)\/([\w-]+)\/archive$/))){const [,entity,id]=m;action=()=>e.archive(a,entity,id,body.archived,body.version);}
    else if((m=path.match(/^\/import\/(\w+)$/))){const id=m[1];action=()=>e.importRows(a,id,body);}
    else if((m=path.match(/^\/invoices\/([\w-]+)\/void$/))){const id=m[1];action=()=>fin.voidInvoice(a,id,body.reason);}
    else if((m=path.match(/^\/payments\/([\w-]+)\/reverse$/))){const id=m[1];action=()=>fin.reverse(a,id,body.reason);}
    if(action){if(!a.school_id&&path!=='/features')fail(403,DENIED);return e.once(a,body.requestId,action);}
   }
   fail(404,MISSING);
  }catch(err){
   if(err instanceof OfficeError)err.message=err.labels[lang]||err.labels[0];
   throw err;
  }
 }
 return {handle,engine:e,learningAllowed:a=>a.role==='owner'||e.switches(a.school_id).learning.on};
}
module.exports={createOffice};
