'use strict';
const {randomUUID}=require('node:crypto');
const catalog=require('./catalog.cjs');

// Office messages carry English | French | Arabic; the API picks the reader's language.
class OfficeError extends Error{constructor(status,labels){const list=labels.split('|');super(list[0]);this.status=status;this.labels=list;}}
const fail=(status,labels)=>{throw new OfficeError(status,labels);};
const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const isTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isMonth=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const overlaps=(a,b)=>a.from<b.to&&b.from<a.to;
const MISSING='Record not available.|Fiche non disponible.|السجل غير متوفر.';
const DENIED='You do not have access to this feature.|Vous n’avez pas accès à cette fonctionnalité.|ليس لديك صلاحية الوصول إلى هذه الميزة.';
const OFF='This feature is switched off for your school.|Cette fonctionnalité est désactivée pour votre établissement.|هذه الميزة معطلة في مؤسستك.';

// Exact decimal text -> smallest currency unit. Never goes through floating point.
function parseMoney(value,digits,{negative=false}={}){
 let text=String(value??'').trim().replace(/[\u00a0\u202f]/g,' ');
 if(/^-?\d{1,3}( \d{3})+([.,]\d+)?$/.test(text))text=text.replaceAll(' ','');
 text=text.replace(',','.');
 const m=/^(-?)(\d{1,11})(?:\.(\d+))?$/.exec(text);
 if(!m||(m[1]&&!negative)||(m[3]||'').length>digits)fail(400,'Enter a valid amount.|Saisissez un montant valide.|أدخل مبلغا صحيحا.');
 return (m[1]?-1:1)*(Number(m[2])*10**digits+Number((m[3]||'').padEnd(digits,'0')||0));
}

function createEngine(store){
 const {db}=store;
 const all=(sql,...a)=>db.prepare(sql).all(...a),one=(sql,...a)=>db.prepare(sql).get(...a),run=(sql,...a)=>db.prepare(sql).run(...a);
 const now=()=>new Date().toISOString();
 let depth=0;
 // Inner calls use savepoints, so a refused or trial step is undone even inside a larger one.
 function transaction(fn){
  const name='step'+depth,inner=depth>0;db.exec(inner?'SAVEPOINT '+name:'BEGIN IMMEDIATE');depth++;
  try{const v=fn();db.exec(inner?'RELEASE '+name:'COMMIT');return v;}
  catch(e){db.exec(inner?'ROLLBACK TO '+name+';RELEASE '+name:'ROLLBACK');throw e;}
  finally{depth--;}
 }
 const audit=(a,action,target)=>run('INSERT INTO audit(school_id,actor_id,action,target,created_at) VALUES(?,?,?,?,?)',a.school_id||null,a.user_id,action,target,now());

 // ---------- settings ----------
 const country=code=>{const {labels,...preset}=catalog.countries[code];return {country:code,...preset};};
 const defaults=()=>({...country('DZ'),language:'fr',invoicePrefix:'F',receiptPrefix:'R',taxRate:0,legalName:'',address:'',phone:'',email:'',registration:'',footer:'',typeWeights:{continuous:1,test:1,exam:2,oral:1,project:1,practical:1},
  payroll:{employee:[],employer:[],brackets:[],exemptBelow:'',reliefPercent:0,reliefMin:'',reliefMax:''},configured:false});
 function settings(school){const row=one('SELECT data,version FROM suite_settings WHERE school_id=?',school);return {...defaults(),...(row?JSON.parse(row.data):{}),version:row?.version||0};}
 function today(school){return new Intl.DateTimeFormat('en-CA',{timeZone:settings(school).zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
 function saveSettings(a,input){
  if(a.role!=='admin')fail(403,DENIED);
  return transaction(()=>{
   const old=settings(a.school_id);if(input.version!==old.version)fail(409,'Settings changed. Refresh and try again.|Les paramètres ont changé. Actualisez.|تغيرت الإعدادات. حدّث الصفحة.');
   const next={...old};delete next.version;
   if(input.country!==undefined&&input.country!==old.country){
    if(!Object.hasOwn(catalog.countries,input.country))fail(400,'Choose a country.|Choisissez un pays.|اختر البلد.');
    const preset=country(input.country);
    if(preset.currency!==old.currency&&(one('SELECT 1 x FROM fin_invoices WHERE school_id=? LIMIT 1',a.school_id)||one('SELECT 1 x FROM fin_payments WHERE school_id=? LIMIT 1',a.school_id)||one('SELECT 1 x FROM pay_runs WHERE school_id=? LIMIT 1',a.school_id)))fail(409,'The currency cannot change after invoices, payments or payroll exist.|La devise ne peut plus changer après une facture, un paiement ou une paie.|لا يمكن تغيير العملة بعد إصدار فواتير أو مدفوعات أو أجور.');
    Object.assign(next,preset);
   }
   for(const key of ['invoicePrefix','receiptPrefix','legalName','address','phone','email','registration','footer'])if(input[key]!==undefined){if(typeof input[key]!=='string'||input[key].length>300)fail(400,'Check the settings.|Vérifiez les paramètres.|تحقق من الإعدادات.');next[key]=input[key].trim();}
   for(const key of ['invoicePrefix','receiptPrefix'])if(!/^[A-Za-z0-9-]{1,8}$/.test(next[key]))fail(400,'Prefixes use 1–8 letters or digits.|Préfixe : 1 à 8 lettres ou chiffres.|البادئة من 1 إلى 8 أحرف أو أرقام.');
   if(input.language!==undefined){if(!['en','fr','ar'].includes(input.language))fail(400,'Choose a language.|Choisissez une langue.|اختر اللغة.');next.language=input.language;}
   for(const [key,min,max] of [['scale',1,1000],['taxRate',0,100],['terms',1,6]])if(input[key]!==undefined){const n=Number(input[key]);if(!Number.isFinite(n)||n<min||n>max)fail(400,'Check the settings.|Vérifiez les paramètres.|تحقق من الإعدادات.');next[key]=n;}
   if(input.typeWeights){const w={};for(const o of catalog.options.assessmentType){const n=Number(input.typeWeights[o.value]);if(!(n>0&&n<=100))fail(400,'Weights must be above zero.|Les poids doivent être positifs.|يجب أن تكون الأوزان موجبة.');w[o.value]=n;}next.typeWeights=w;}
   if(input.payroll){
    const p=input.payroll,rate=r=>{const n=Number(r?.percent);if(typeof r?.label!=='string'||!r.label.trim()||r.label.length>80||!(n>=0&&n<=100))fail(400,'Check the payroll rates.|Vérifiez les taux de paie.|تحقق من نسب الأجور.');return {label:r.label.trim(),percent:n};};
    if(![p.employee,p.employer,p.brackets].every(x=>Array.isArray(x)&&x.length<=12))fail(400,'Check the payroll rates.|Vérifiez les taux de paie.|تحقق من نسب الأجور.');
    let last=-1;const brackets=p.brackets.map((b,i)=>{const open=b.upTo===''||b.upTo==null,cap=open?Infinity:parseMoney(b.upTo,next.digits),n=Number(b.percent);if(!(n>=0&&n<=100)||cap<=last||(open&&i!==p.brackets.length-1)||(!open&&i===p.brackets.length-1))fail(400,'Tax bands must rise, and the last band has no upper limit.|Les tranches doivent être croissantes et la dernière sans plafond.|يجب أن تتصاعد الشرائح وتكون الأخيرة دون سقف.');last=cap;return {upTo:open?'':String(b.upTo),percent:n};});
    const optional=v=>v===''||v==null?'':(parseMoney(v,next.digits),String(v)),relief=Number(p.reliefPercent||0);if(!(relief>=0&&relief<=100))fail(400,'Check the payroll rates.|Vérifiez les taux de paie.|تحقق من نسب الأجور.');
    next.payroll={employee:p.employee.map(rate),employer:p.employer.map(rate),brackets,exemptBelow:optional(p.exemptBelow),reliefPercent:relief,reliefMin:optional(p.reliefMin),reliefMax:optional(p.reliefMax)};
   }
   next.configured=true;
   run('INSERT INTO suite_settings VALUES(?,?,?) ON CONFLICT(school_id) DO UPDATE SET data=excluded.data,version=excluded.version',a.school_id,JSON.stringify(next),old.version+1);audit(a,'office-settings',a.school_id);return settings(a.school_id);
  });
 }
 function nextNumber(school,kind,prefix,date){const year=Number(date.slice(0,4));run('INSERT INTO suite_counters VALUES(?,?,?,1) ON CONFLICT(school_id,kind,year) DO UPDATE SET value=value+1',school,kind,year);return prefix+'-'+year+'-'+String(one('SELECT value FROM suite_counters WHERE school_id=? AND kind=? AND year=?',school,kind,year).value).padStart(5,'0');}

 // ---------- feature switches and access ----------
 function schoolFeatures(school){
  const custom=all('SELECT id,labels FROM suite_custom_modules WHERE school_id=? AND active=1',school).map(m=>({key:m.id,labels:JSON.parse(m.labels),group:'custom',on:true,depth:'records',needs:['custom'],entities:[m.id],custom:true}));
  return [...catalog.features,...custom];
 }
 function rules(school){const map=new Map();for(const r of all('SELECT * FROM suite_rules WHERE school_id=?',school))map.set(r.scope+'|'+r.scope_id+'|'+r.feature,r.level);return map;}
 function switches(school,list=schoolFeatures(school),r=rules(school)){
  const index=new Map(list.map(f=>[f.key,f])),state={};
  const resolve=(key,trail=[])=>{if(state[key])return state[key];const f=index.get(key);if(!f||trail.includes(key))return {on:false};
   const allowed=f.locked||r.get('owner||'+key)!==0,wanted=f.locked||(r.get('school||'+key)??Number(f.on))===1;
   const blockedBy=f.needs.filter(n=>!resolve(n,[...trail,key]).on);
   return state[key]={allowed,wanted,blockedBy,on:allowed&&wanted&&!blockedBy.length};};
  for(const f of list)resolve(f.key);return state;
 }
 function access(a){
  const list=schoolFeatures(a.school_id),r=rules(a.school_id),on=switches(a.school_id,list,r),staff=one('SELECT * FROM suite_staff WHERE school_id=? AND member_id=?',a.school_id,a.member_id),levels={};
  const preset=catalog.presets[staff?.preset]?.levels||{};
  for(const f of list){
   let level=0;
   if(on[f.key].on){
    if(a.role==='admin')level=3;
    else if(['parent','student'].includes(a.role))level=(r.get('role|'+a.role+'|'+f.key)??1)?1:0;
    else level=r.get('member|'+a.member_id+'|'+f.key)??r.get('role|'+(a.role==='teacher'?'teacher':staff?.preset||'')+'|'+f.key)??(a.role==='teacher'?catalog.teacherLevels[f.key]:preset[f.key])??0;
    if(a.role!=='admin'&&staff?.campus_id&&!f.locked&&r.get('campus|'+staff.campus_id+'|'+f.key)===0)level=0;
   }
   levels[f.key]=level;
  }
  return {levels,switches:on,campus:a.role==='admin'?'':staff?.campus_id||'',preset:staff?.preset||''};
 }
 function need(a,feature,level=1){
  if(!a.school_id)fail(403,DENIED);
  const x=access(a);if(!x.switches[feature]?.on)fail(403,OFF);if(['parent','student'].includes(a.role)||x.levels[feature]<level)fail(403,DENIED);return x;
 }
 function setRule(a,input){
  const {scope,feature}=input,scopeId=String(input.scopeId||'');let school=a.school_id;
  if(scope==='owner'){if(a.role!=='owner'||!a.platform_owner)fail(403,DENIED);school=String(input.schoolId||'');if(!one('SELECT 1 x FROM schools WHERE id=?',school))fail(404,MISSING);}
  else if(a.role!=='admin')fail(403,DENIED);
  const f=schoolFeatures(school).find(f=>f.key===feature);if(!f)fail(404,MISSING);
  if(!['owner','school','campus','role','member'].includes(scope))fail(400,'Choose where this applies.|Choisissez la portée.|اختر النطاق.');
  const max=['role','member'].includes(scope)?(['parent','student'].includes(scopeId)?1:3):1,level=input.level;
  if(level!==null&&(!Number.isInteger(level)||level<0||level>max))fail(400,'Choose a valid access level.|Choisissez un niveau d’accès valide.|اختر مستوى وصول صحيحا.');
  if(f.locked&&['owner','school','campus'].includes(scope))fail(400,'This core feature is always on.|Cette fonctionnalité de base est toujours active.|هذه ميزة أساسية تبقى مفعلة دائما.');
  if(scope==='campus'&&!get(school,'campus',scopeId))fail(404,MISSING);
  if(scope==='role'&&!['teacher','parent','student'].includes(scopeId)&&!Object.hasOwn(roles(school),scopeId))fail(400,'Choose a role.|Choisissez un rôle.|اختر الدور.');
  if(scope==='member'&&!one("SELECT 1 x FROM memberships WHERE school_id=? AND id=? AND role IN ('teacher','staff')",school,scopeId))fail(404,MISSING);
  const id=['owner','school'].includes(scope)?'':scopeId;
  transaction(()=>{if(level===null)run('DELETE FROM suite_rules WHERE school_id=? AND scope=? AND scope_id=? AND feature=?',school,scope,id,feature);else run('INSERT INTO suite_rules VALUES(?,?,?,?,?) ON CONFLICT(school_id,scope,scope_id,feature) DO UPDATE SET level=excluded.level',school,scope,id,feature,level);audit({...a,school_id:school},'feature-'+scope,feature+':'+id+':'+level);});
  return {ok:true};
 }

 // ---------- definitions (built-in + the school's own fields and modules) ----------
 function definition(school,id){
  let base=Object.hasOwn(catalog.entities,id)?catalog.entities[id]:null;
  if(!base){const m=one('SELECT * FROM suite_custom_modules WHERE school_id=? AND id=? AND active=1',school,id);if(!m)return null;base={key:id,feature:id,labels:JSON.parse(m.labels),fields:[],custom:true};}
  const list=base.fields.map(f=>({...catalog.fields[f.key],required:f.required}));
  for(const c of all('SELECT * FROM suite_custom_fields WHERE school_id=? AND entity=? AND active=1 ORDER BY position',school,id))list.push({key:c.key,type:c.type,labels:JSON.parse(c.labels),choices:JSON.parse(c.choices),required:!!c.required,custom:true});
  return {...base,fields:list};
 }
 const definitionOr404=(school,id)=>definition(school,id)||fail(404,MISSING);
 const parse=row=>row&&{...JSON.parse(row.data),id:row.id,version:row.version,archived:!!row.archived};
 const find=(school,entity,id)=>one('SELECT * FROM suite_records WHERE school_id=? AND entity=? AND id=?',school,entity,id);
 // Students added in the classroom join the office register the first time they are needed.
 function get(school,entity,id){if(!id)return undefined;let row=find(school,entity,id);if(!row&&entity==='student'){syncStudents(school);row=find(school,entity,id);}return parse(row);}
 function rows(school,entity,archived=false){if(entity==='student')syncStudents(school);return all('SELECT * FROM suite_records WHERE school_id=? AND entity=? AND archived=?',school,entity,Number(archived)).map(parse);}
 function syncStudents(school){run("INSERT OR IGNORE INTO suite_records(school_id,entity,id,data,created_at,updated_at,updated_by) SELECT school_id,'student',id,json_object('name',name,'status','active'),?,?,'system' FROM students WHERE school_id=? AND id NOT IN (SELECT id FROM suite_records WHERE school_id=? AND entity='student')",now(),now(),school,school);}
 const label=(school,entity,record)=>{if(!record)return '—';if(entity==='term'){const y=get(school,'year',record.year);return record.name+(y?' · '+y.name:'');}const main=record.name||record.title||record.plate||record.reference||record.person;if(main)return main+(entity==='student'&&record.code?' · '+record.code:'');const s=record.student&&get(school,'student',record.student);return (s?.name||entity)+(record.date?' · '+record.date:'');};

 // ---------- what a person may see: teachers see their classes, campus staff see their campus ----------
 function scope(a,x=access(a)){
  if(a.role==='admin'||(a.role==='staff'&&!x.campus))return null;
  const classes=new Set(),students=new Set(),subjects=new Set();
  const classRows=rows(a.school_id,'class'),enrolments=rows(a.school_id,'enrolment').filter(e=>e.status!=='withdrawn');
  if(a.role==='teacher'){
   const me=rows(a.school_id,'employee').find(e=>e.member===a.member_id);
   if(me){for(const c of classRows)if(c.employee===me.id)classes.add(c.id);for(const t of rows(a.school_id,'teaching'))if(t.employee===me.id){classes.add(t.class);subjects.add(t.class+'|'+t.subject);}for(const s of rows(a.school_id,'substitution'))if(s.employee===me.id&&s.approval!=='rejected'&&s.date===today(a.school_id))classes.add(s.class);}
   if(x.campus)for(const id of [...classes])if(classRows.find(c=>c.id===id)?.campus!==x.campus)classes.delete(id);
   for(const e of enrolments)if(classes.has(e.class))students.add(e.student);
   return {classes,students,subjects,employee:me?.id||'',campus:x.campus};
  }
  for(const c of classRows)if(c.campus===x.campus)classes.add(c.id);
  for(const e of enrolments)if(classes.has(e.class))students.add(e.student);
  for(const s of rows(a.school_id,'student'))if(s.campus===x.campus)students.add(s.id);
  return {classes,students,subjects,campus:x.campus,employee:''};
 }
 function visible(entity,r,s){
  if(!s)return true;
  if(entity==='student')return s.students.has(r.id);
  if(entity==='class')return s.classes.has(r.id);
  if(entity==='campus')return !s.campus||r.id===s.campus;
  if(entity==='guardian')return s.guardians.has(r.id);
  if(r.student&&!s.students.has(r.student))return false;
  if(r.class&&!s.classes.has(r.class))return false;
  if(s.campus&&r.campus&&r.campus!==s.campus)return false;
  return true;
 }
 function scoped(a,x,entity){const s=scope(a,x);if(s&&(entity==='guardian'||entity==='*'))s.guardians=new Set(rows(a.school_id,'family').filter(f=>s.students.has(f.student)).map(f=>f.guardian));return s;}
 // Teachers do not need identity papers, home addresses or office notes.
 const teacherHidden=new Set(['nationalId','address','phone','email','birthPlace','notes','consentData']);
 const hidden=(a,entity,key)=>a.role==='teacher'&&entity==='student'&&teacherHidden.has(key);
 const strip=(a,entity,r)=>a.role==='teacher'&&entity==='student'?Object.fromEntries(Object.entries(r).filter(([k])=>!hidden(a,entity,k))):r;

 // ---------- values ----------
 function clean(a,def,input,old,digits,s){
  if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');
  const out={...(old||{})};delete out.id;delete out.version;delete out.archived;
  const bad=f=>fail(400,`Check "${f.labels[0]}".|Vérifiez « ${f.labels[1]} ».|تحقق من "${f.labels[2]}".`);
  for(const f of def.fields){
   if(hidden(a,def.key,f.key))continue;
   if(Object.hasOwn(input,f.key)){
    let v=input[f.key];if(typeof v==='string')v=v.trim();
    if(v===''||v==null)delete out[f.key];
    else{
     const [kind,set]=f.type.split(':');
     if(kind==='bool'){if(typeof v!=='boolean')bad(f);}
     else if(['int','num'].includes(kind)){v=Number(typeof v==='string'?v.replace(',','.'):v);if(!Number.isFinite(v)||Math.abs(v)>1e9||(kind==='int'&&!Number.isInteger(v))||v<0||(f.key==='weekday'&&v>6)||(f.key==='rating'&&(v<1||v>5))||(f.key==='percent'&&v>100)||(['coefficient','maximum','scale','quantity'].includes(f.key)&&v<=0))bad(f);}
     else if(kind==='money')v=parseMoney(v,digits);
     else if(kind==='date'){if(!isDate(v))bad(f);}
     else if(kind==='time'){if(!isTime(v))bad(f);}
     else if(kind==='month'){if(!isMonth(v))bad(f);}
     else if(kind==='sel'){if(!catalog.options[set].some(o=>o.value===v))bad(f);}
     else if(kind==='choice'){if(!f.choices.includes(v))bad(f);}
     else if(kind==='ref'){const target=typeof v==='string'&&get(a.school_id,set,v);if(!target||((target.archived||!visible(set,target,s))&&old?.[f.key]!==v))bad(f);}
     else{if(typeof v!=='string'||v.length>(kind==='long'?10000:300))bad(f);if(kind==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))bad(f);if(kind==='phone'&&!/^[+\d][\d\s().-]{4,24}$/.test(v))bad(f);if(kind==='url'){let u;try{u=new URL(v);}catch{bad(f);}if(!['http:','https:'].includes(u.protocol))bad(f);}}
     out[f.key]=v;
    }
   }
   if(f.required&&(out[f.key]===undefined||out[f.key]===''))fail(400,`"${f.labels[0]}" is required.|« ${f.labels[1]} » est obligatoire.|"${f.labels[2]}" إلزامي.`);
  }
  for(const [x,y] of [['start','end'],['from','to'],['timeIn','timeOut'],['date','due']])if(out[x]&&out[y]&&def.fields.some(f=>f.key===x)&&(out[y]<out[x]||(x==='from'&&out[x]===out[y])))fail(400,'The end must come after the start.|La fin doit suivre le début.|يجب أن تكون النهاية بعد البداية.');
  return out;
 }

 // ---------- rules that protect specific registers ----------
 const stockLevel=(school,item,except)=>rows(school,'stockMove').filter(m=>m.item===item&&m.id!==except).reduce((n,m)=>n+(m.movement==='in'?m.quantity:-m.quantity),0);
 const booksOut=(school,book,except)=>rows(school,'loan').filter(l=>l.book===book&&!l.returned&&l.id!==except).length;
 function guard(a,entity,id,d,old){
  const school=a.school_id,clash=l=>fail(409,l);
  if(entity==='slot'){
   const year=c=>get(school,'class',c)?.year;
   for(const o of rows(school,'slot'))if(o.id!==id&&o.weekday===d.weekday&&overlaps(o,d)&&year(o.class)===year(d.class)){
    if(o.class===d.class)clash('This class already has a lesson at that time.|Cette classe a déjà un cours à cette heure.|لهذا القسم درس في هذا التوقيت.');
    if(d.employee&&o.employee===d.employee)clash('This teacher already has a lesson at that time.|Cet enseignant a déjà un cours à cette heure.|لهذا الأستاذ درس في هذا التوقيت.');
    if(d.room&&o.room===d.room)clash('This room is already used at that time.|Cette salle est déjà occupée à cette heure.|هذه القاعة مشغولة في هذا التوقيت.');
   }
  }
  if(entity==='booking'&&d.approval!=='rejected'){
   const day=new Date(d.date+'T00:00:00Z').getUTCDay(),running=c=>{const y=get(school,'year',get(school,'class',c)?.year);return y&&y.start<=d.date&&y.end>=d.date;};
   if(rows(school,'booking').some(o=>o.id!==id&&o.room===d.room&&o.date===d.date&&o.approval!=='rejected'&&overlaps(o,d))||rows(school,'slot').some(o=>o.room===d.room&&o.weekday===day&&overlaps(o,d)&&running(o.class)))clash('This room is already used at that time.|Cette salle est déjà occupée à cette heure.|هذه القاعة مشغولة في هذا التوقيت.');
  }
  if(entity==='enrolment'&&(d.status||'active')==='active'){
   d.status='active';const others=rows(school,'enrolment').filter(e=>e.id!==id&&e.class===d.class&&e.status==='active');
   if(others.some(e=>e.student===d.student))clash('This student is already in this class.|Cet élève est déjà dans cette classe.|هذا التلميذ مسجل في هذا القسم.');
   const capacity=get(school,'class',d.class)?.capacity;if(capacity&&others.length>=capacity&&!(old&&old.class===d.class&&old.status==='active'))clash('This class is full.|Cette classe est complète.|هذا القسم مكتمل.');
  }
  if(entity==='teaching'&&rows(school,'teaching').some(t=>t.id!==id&&t.class===d.class&&t.subject===d.subject))clash('This subject is already assigned in this class.|Cette matière est déjà affectée à cette classe.|هذه المادة مسندة في هذا القسم.');
  if(entity==='family'&&rows(school,'family').some(t=>t.id!==id&&t.student===d.student&&t.guardian===d.guardian))clash('This family link already exists.|Ce lien familial existe déjà.|هذا الرابط العائلي موجود.');
  if(entity==='loan'&&!d.returned){if(!d.student&&!d.employee)fail(400,'Choose who borrows the book.|Choisissez l’emprunteur.|اختر المستعير.');if(booksOut(school,d.book,id)>=get(school,'book',d.book).copies)clash('No copy of this book is available.|Aucun exemplaire disponible.|لا توجد نسخة متاحة.');}
  if(entity==='book'&&booksOut(school,id)>d.copies)clash('More copies than this are on loan.|Plus d’exemplaires que cela sont prêtés.|عدد النسخ المعارة أكبر من ذلك.');
  if(entity==='stockMove'){
   for(const item of new Set([d.item,old?.item].filter(Boolean))){const change=item===d.item?(d.movement==='in'?d.quantity:-d.quantity):0;if(stockLevel(school,item,id)+change<0)clash('There is not enough stock.|Stock insuffisant.|المخزون غير كاف.');}
  }
  if(['dorm','boarder'].includes(entity)){
   if(entity==='boarder'&&(d.status||'active')==='active'){d.status='active';const room=get(school,'dorm',d.dorm),others=rows(school,'boarder').filter(b=>b.id!==id&&b.status==='active');if(others.some(b=>b.student===d.student))clash('This student already has a boarding place.|Cet élève a déjà une place d’internat.|لهذا التلميذ مكان في الإقامة.');if(others.filter(b=>b.dorm===d.dorm).length>=room.capacity)clash('This boarding room is full.|Cette chambre est complète.|هذه الغرفة مكتملة.');}
  }
  if(entity==='discount'&&(d.discountType==='percent'?d.percent===undefined:d.amount===undefined))fail(400,'Enter the discount value.|Saisissez la valeur de la remise.|أدخل قيمة التخفيض.');
  if(entity==='year'&&d.current)for(const y of rows(school,'year'))if(y.id!==id&&y.current)clash('Another school year is marked as current.|Une autre année est déjà en cours.|توجد سنة دراسية أخرى حالية.');
  if(entity==='pack'&&d.sessions<1)fail(400,'A pack needs at least one session.|Un forfait compte au moins une séance.|يجب أن تحتوي الباقة على حصة واحدة على الأقل.');
  if(entity==='advance'&&old?.approval==='approved'&&one("SELECT 1 x FROM pay_runs WHERE school_id=? AND month=? AND status='approved'",school,old.month))clash('This advance is part of an approved payroll.|Cette avance figure dans une paie validée.|هذه التسبيقة ضمن أجور معتمدة.');
 }
 function write(a,entity,id,data,old,action){
  const text=JSON.stringify(data),time=now();
  if(old)run('UPDATE suite_records SET data=?,version=version+1,updated_at=?,updated_by=? WHERE school_id=? AND entity=? AND id=?',text,time,a.user_id,a.school_id,entity,id);
  else run('INSERT INTO suite_records VALUES(?,?,?,?,1,0,?,?,?)',a.school_id,entity,id,text,time,time,a.user_id);
  const version=(old?.version||0)+1;run('INSERT INTO suite_history(school_id,entity,record_id,version,data,action,actor_id,created_at) VALUES(?,?,?,?,?,?,?,?)',a.school_id,entity,id,version,text,action,a.user_id,time);audit(a,action+'-'+entity,id);return {id,version};
 }
 function save(a,entity,id,input,version){
  const def=definitionOr404(a.school_id,entity),x=need(a,def.feature,2);
  return transaction(()=>{
   const s=scoped(a,x,'*'),old=id?get(a.school_id,entity,id):null;
   if(id&&(!old||!visible(entity,old,s)))fail(404,MISSING);
   if(old?.archived)fail(409,'Restore this record before editing it.|Restaurez la fiche avant de la modifier.|استرجع السجل قبل تعديله.');
   if(old&&version!==old.version)fail(409,'Someone else changed this record. Reopen it before saving.|Cette fiche a été modifiée. Rouvrez-la avant d’enregistrer.|تم تعديل هذا السجل. أعد فتحه قبل الحفظ.');
   const digits=settings(a.school_id).digits,data=clean(a,def,input,old,digits,s);
   for(const key of ['approval','decision'])if(def.fields.some(f=>f.key===key)){data[key]??='pending';if(data[key]!==(old?.[key]||'pending')&&x.levels[def.feature]<3)fail(403,'A person with full access must approve this.|Une personne avec accès complet doit valider.|يجب أن يوافق شخص لديه صلاحية كاملة.');}
   if(s&&!old&&def.fields.some(f=>f.key==='campus')&&s.campus&&!data.campus)data.campus=s.campus;
   if(entity==='employee'){if(Object.hasOwn(input,'member')){if(a.role!=='admin')fail(403,DENIED);if(input.member){if(!one("SELECT 1 x FROM memberships WHERE school_id=? AND id=? AND role IN ('teacher','staff')",a.school_id,input.member)||rows(a.school_id,'employee').some(e=>e.id!==id&&e.member===input.member))fail(400,'This account is unavailable or already linked.|Compte indisponible ou déjà lié.|الحساب غير متاح أو مرتبط.');data.member=input.member;}else delete data.member;}}
   const next=id||randomUUID();
   if(s&&!['student','class','guardian'].includes(entity)&&!visible(entity,{...data,id:next},s))fail(403,DENIED);
   if(s&&['student','class'].includes(entity)&&s.campus&&data.campus!==s.campus)fail(403,DENIED);
   if(s&&!old&&a.role==='teacher'&&['student','class','guardian'].includes(entity))fail(403,DENIED);
   if(def.numbered&&!data.reference)data.reference=old?.reference||nextNumber(a.school_id,entity,def.numbered,data.date||today(a.school_id));
   guard(a,entity,next,data,old);
   if(entity==='student'){data.status??='active';if(old)run('UPDATE students SET name=? WHERE school_id=? AND id=?',data.name,a.school_id,next);else run('INSERT INTO students VALUES(?,?,?)',a.school_id,next,data.name);}
   const result=write(a,entity,next,data,old,old?'edit':'create');
   if(entity==='student'&&!old)store.checkCapacity(a.school_id,['students']);
   return result;
  });
 }
 function archive(a,entity,id,archived,version){
  const def=definitionOr404(a.school_id,entity),x=need(a,def.feature,3);if(typeof archived!=='boolean')fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');
  return transaction(()=>{
   const old=get(a.school_id,entity,id);if(!old||!visible(entity,old,scoped(a,x,'*')))fail(404,MISSING);if(old.version!==version)fail(409,'Someone else changed this record. Reopen it before saving.|Cette fiche a été modifiée. Rouvrez-la avant d’enregistrer.|تم تعديل هذا السجل. أعد فتحه قبل الحفظ.');
   const {id:_i,version:_v,archived:_a,...data}=old;
   if(!archived)guard(a,entity,id,data,null);
   if(archived&&entity==='stockMove'&&stockLevel(a.school_id,old.item,id)<0)fail(409,'There is not enough stock.|Stock insuffisant.|المخزون غير كاف.');
   if(archived&&entity==='advance')guard(a,entity,id,data,old);
   if(entity==='student'&&archived)for(const m of all("SELECT id FROM memberships WHERE school_id=? AND student_id=? AND role='student'",a.school_id,id)){run('UPDATE memberships SET active=0 WHERE id=?',m.id);run('DELETE FROM sessions WHERE member_id=?',m.id);}
   run('UPDATE suite_records SET archived=? WHERE school_id=? AND entity=? AND id=?',Number(archived),a.school_id,entity,id);
   const result=write(a,entity,id,data,old,archived?'archive':'restore');
   if(entity==='student'&&!archived)store.checkCapacity(a.school_id,['students']);
   return result;
  });
 }
 const linkFields=def=>def.fields.filter(f=>f.type.startsWith('ref:'));
 function list(a,entity,query={}){
  const def=definitionOr404(a.school_id,entity),x=need(a,def.feature),s=scoped(a,x,entity),school=a.school_id;
  let data=rows(school,entity,query.archived==='1').filter(r=>visible(entity,r,s));
  for(const f of def.fields)if(query[f.key]&&(f.type.startsWith('ref:')||f.type.startsWith('sel:')))data=data.filter(r=>r[f.key]===query[f.key]);
  const refs={};for(const f of linkFields(def)){const target=f.type.slice(4);refs[target]??={};for(const r of data){const id=r[f.key];if(id&&refs[target][id]===undefined)refs[target][id]=label(school,target,get(school,target,id));}}
  data=data.map(r=>strip(a,entity,r));
  if(query.q){const q=String(query.q).toLocaleLowerCase();data=data.filter(r=>Object.entries(r).some(([k,v])=>typeof v==='string'&&(v.toLocaleLowerCase().includes(q)||linkFields(def).some(f=>f.key===k&&refs[f.type.slice(4)][v]?.toLocaleLowerCase().includes(q)))));}
  const order=def.fields.find(f=>['order','weekday'].includes(f.key))||def.fields.find(f=>f.type==='date'&&f.required)||def.fields.find(f=>f.key==='name'||f.key==='title')||def.fields[0];
  const direction=order?.type==='date'?-1:1;
  data.sort((p,q)=>{const m=p[order?.key]??'',n=q[order?.key]??'';return direction*(typeof m==='number'&&typeof n==='number'?m-n:String(m).localeCompare(String(n)))||String(p.from||'').localeCompare(String(q.from||''));});
  const total=data.length,size=Math.min(Math.max(Number(query.size)||50,1),5000),page=Math.max(Number(query.page)||0,0);data=data.slice(page*size,(page+1)*size);
  if(entity==='book')data=data.map(r=>({...r,_info:{available:r.copies-booksOut(school,r.id)}}));
  if(entity==='stockItem')data=data.map(r=>{const stock=stockLevel(school,r.id);return {...r,_info:{stock,low:stock<(r.minimum||0)}};});
  if(entity==='pack')data=data.map(r=>{const used=one("SELECT COUNT(*) n FROM aca_roll WHERE school_id=? AND student_id=? AND class_id=? AND date>=? AND (?='' OR date<=?) AND status IN ('present','late')",school,r.student,r.class,r.start,r.end||'',r.end||'').n;return {...r,_info:{used,left:r.sessions-used}};});
  return {total,page,size,rows:data,refs};
 }
 function detail(a,entity,id){
  const def=definitionOr404(a.school_id,entity),x=need(a,def.feature),r=get(a.school_id,entity,id);if(!r||!visible(entity,r,scoped(a,x,entity)))fail(404,MISSING);
  const refs={};for(const f of linkFields(def))if(r[f.key])(refs[f.type.slice(4)]??={})[r[f.key]]=label(a.school_id,f.type.slice(4),get(a.school_id,f.type.slice(4),r[f.key]));
  const full=a.role!=='teacher';
  return {record:strip(a,entity,r),refs,files:all('SELECT id,name,mime,length(content) AS size,created_at FROM suite_files WHERE school_id=? AND entity=? AND record_id=?',a.school_id,entity,id),history:full?all('SELECT h.version,h.action,h.created_at,u.name FROM suite_history h LEFT JOIN users u ON u.id=h.actor_id WHERE h.school_id=? AND h.entity=? AND h.record_id=? ORDER BY h.id DESC LIMIT 50',a.school_id,entity,id):[]};
 }
 // Names only, for the drop-down lists of registers the person may already open.
 function lookup(a,entity){
  const x=access(a);if(['parent','student'].includes(a.role)||!a.school_id)fail(403,DENIED);
  const usable=schoolFeatures(a.school_id).filter(f=>x.levels[f.key]).flatMap(f=>f.entities),extra={student:['fees','payments','rollcall','marks','reportcards'],class:['fees','rollcall','marks','reportcards'],subject:['marks'],term:['marks','reportcards'],feePlan:['fees'],client:['fees','payments'],employee:['payroll']};
  if(!usable.includes(entity)&&!(extra[entity]||[]).some(f=>x.levels[f])&&!usable.some(e=>definition(a.school_id,e)?.fields.some(f=>f.type==='ref:'+entity)))fail(403,DENIED);
  const s=scoped(a,x,entity);return rows(a.school_id,entity).filter(r=>visible(entity,r,s)).map(r=>({id:r.id,label:label(a.school_id,entity,r)})).sort((p,q)=>p.label.localeCompare(q.label));
 }

 // ---------- files ----------
 const fileTypes={'application/pdf':[0x25,0x50,0x44,0x46],'image/jpeg':[0xff,0xd8,0xff],'image/png':[0x89,0x50,0x4e,0x47]};
 function addFile(a,input){
  const def=definitionOr404(a.school_id,String(input.entity)),x=need(a,def.feature,2),r=get(a.school_id,def.key,input.recordId);if(!r||r.archived||!visible(def.key,r,scoped(a,x,def.key)))fail(404,MISSING);
  const magic=Object.hasOwn(fileTypes,input.mime)&&fileTypes[input.mime],bytes=Buffer.from(typeof input.data==='string'?input.data:'','base64');
  if(!magic||typeof input.name!=='string'||!input.name.trim()||input.name.length>150||!bytes.length||bytes.length>3*1024*1024||magic.some((b,i)=>bytes[i]!==b))fail(400,'Add a PDF, JPG or PNG up to 3 MB.|Ajoutez un PDF, JPG ou PNG de 3 Mo maximum.|أضف ملف PDF أو JPG أو PNG بحجم أقصاه 3 ميغابايت.');
  const id=randomUUID();transaction(()=>{if(one('SELECT COUNT(*) n FROM suite_files WHERE school_id=? AND entity=? AND record_id=?',a.school_id,def.key,r.id).n>=20)fail(409,'This record already has 20 files.|Cette fiche contient déjà 20 fichiers.|يحتوي هذا السجل على 20 ملفا.');run('INSERT INTO suite_files VALUES(?,?,?,?,?,?,?,?,?)',a.school_id,id,def.key,r.id,input.name.replace(/[\u0000-\u001f\\/]/g,'_').trim(),input.mime,bytes,now(),a.user_id);audit(a,'add-file',id);});return {id};
 }
 function file(a,id){const f=one('SELECT * FROM suite_files WHERE school_id=? AND id=?',a.school_id||'',id);if(!f)fail(404,MISSING);const def=definitionOr404(a.school_id,f.entity),x=need(a,def.feature),r=get(a.school_id,f.entity,f.record_id);if(!r||!visible(f.entity,r,scoped(a,x,f.entity)))fail(404,MISSING);audit(a,'read-file',id);return f;}

 // ---------- import and export ----------
 function importRows(a,entity,input){
  need(a,'exchange',2);const def=definitionOr404(a.school_id,entity);need(a,def.feature,2);
  if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>2000)fail(400,'Import 1 to 2000 rows at a time.|Importez de 1 à 2000 lignes à la fois.|استورد من 1 إلى 2000 سطر في كل مرة.');
  const names=new Map(),find=(target,value)=>{if(!names.has(target)){const m=new Map();for(const r of rows(a.school_id,target))for(const k of [r.id,r.code,r.name,r.title,r.plate,label(a.school_id,target,r)].filter(Boolean)){const key=String(k).toLocaleLowerCase();m.set(key,m.has(key)&&m.get(key)!==r.id?null:r.id);}names.set(target,m);}return names.get(target).get(String(value).trim().toLocaleLowerCase());};
  const errors=[];let saved=0;
  class DryRun extends Error{}
  try{transaction(()=>{
   input.rows.forEach((raw,i)=>{try{
    const data={};for(const f of def.fields){let v=raw[f.key];if(v===undefined||String(v).trim()==='')continue;v=String(v).trim();const [kind,set]=f.type.split(':'),low=v.toLocaleLowerCase();
     if(kind==='ref'){const id=find(set,v);if(!id)fail(400,`"${v}" was not found, or matches several records.|« ${v} » introuvable ou ambigu.|"${v}" غير موجود أو مكرر.`);v=id;}
     else if(kind==='sel')v=catalog.options[set].find(o=>o.value===low||o.labels.some(l=>l.toLocaleLowerCase()===low))?.value||v;
     else if(kind==='bool')v=['1','true','yes','oui','نعم','x'].includes(low);
     else if(kind==='date'){const m=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);if(m)v=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');}
     data[f.key]=v;}
    save(a,entity,null,data);saved++;
   }catch(e){if(!(e.status))throw e;errors.push({row:i+2,labels:e.labels||[e.message,e.message,e.message]});}});
   if(errors.length||input.dryRun)throw new DryRun();
  });}catch(e){if(!(e instanceof DryRun))throw e;return {saved:0,ready:saved,errors:errors.slice(0,100)};}
  return {saved,ready:saved,errors:[]};
 }
 const cell=v=>{let s=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(s)&&!/^[+-]?[\d\s().-]+$/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const csv=table=>'\ufeff'+table.map(r=>r.map(cell).join(',')).join('\r\n');
 function display(f,v,refs,lang,digits){if(v===undefined)return '';const [kind,set]=f.type.split(':');if(kind==='money')return (v/10**digits).toFixed(digits);if(kind==='ref')return refs[set]?.[v]||'';if(kind==='sel')return catalog.options[set].find(o=>o.value===v)?.labels[lang]||v;if(kind==='bool')return ['yes','oui','نعم'][lang]&&v?['yes','oui','نعم'][lang]:'';return v;}
 function exportCsv(a,entity,query,lang){need(a,'exchange');const data=list(a,entity,{...query,size:5000,page:0}),def=definition(a.school_id,entity),digits=settings(a.school_id).digits,shown=def.fields.filter(f=>!hidden(a,entity,f.key));audit(a,'export-'+entity,String(data.total));return csv([shown.map(f=>f.labels[lang]),...data.rows.map(r=>shown.map(f=>display(f,r[f.key],data.refs,lang,digits)))]);}

 // ---------- the school's own fields and modules ----------
 const customTypes=['text','long','int','num','money','date','time','bool','email','phone','url','choice','ref:student','ref:guardian','ref:employee','ref:class'];
 function labels3(input){if(!Array.isArray(input)||input.length!==3)fail(400,'Enter a name.|Saisissez un nom.|أدخل اسما.');const l=input.map(x=>typeof x==='string'?x.trim().slice(0,80):''),any=l.find(Boolean);if(!any)fail(400,'Enter a name.|Saisissez un nom.|أدخل اسما.');return l.map(x=>x||any);}
 function customise(a,input){
  if(a.role!=='admin')fail(403,DENIED);need(a,'custom',3);
  return transaction(()=>{
   if(input.kind==='module'){const id='c_'+randomUUID().slice(0,12).replaceAll('-','');if(one('SELECT COUNT(*) n FROM suite_custom_modules WHERE school_id=?',a.school_id).n>=60)fail(409,'You can create up to 60 modules.|60 modules maximum.|60 وحدة كحد أقصى.');run('INSERT INTO suite_custom_modules VALUES(?,?,?,1)',a.school_id,id,JSON.stringify(labels3(input.labels)));run('INSERT INTO suite_custom_fields VALUES(?,?,?,?,?,?,1,1,0)',a.school_id,id,'title','text',JSON.stringify(catalog.fields.title.labels),'[]');audit(a,'create-module',id);return {id};}
   if(input.kind==='field'){
    const def=definitionOr404(a.school_id,String(input.entity));if(!customTypes.includes(input.type))fail(400,'Choose a field type.|Choisissez un type de champ.|اختر نوع الحقل.');
    const choices=input.type==='choice'?[...new Set((Array.isArray(input.choices)?input.choices:[]).map(x=>String(x).trim()).filter(Boolean))].slice(0,60):[];if(input.type==='choice'&&choices.length<2)fail(400,'Enter at least two choices.|Saisissez au moins deux choix.|أدخل خيارين على الأقل.');
    const n=one('SELECT COUNT(*) n FROM suite_custom_fields WHERE school_id=? AND entity=?',a.school_id,def.key).n;if(n>=60)fail(409,'This register already has 60 custom fields.|60 champs personnalisés maximum.|60 حقلا مخصصا كحد أقصى.');
    const key='x_'+randomUUID().slice(0,12).replaceAll('-','');run('INSERT INTO suite_custom_fields VALUES(?,?,?,?,?,?,?,1,?)',a.school_id,def.key,key,input.type,JSON.stringify(labels3(input.labels)),JSON.stringify(choices),Number(!!input.required),n+1);audit(a,'create-field',def.key+':'+key);return {key};
   }
   if(input.kind==='hide-field'){if(input.key==='title'||!run('UPDATE suite_custom_fields SET active=0 WHERE school_id=? AND entity=? AND key=?',a.school_id,String(input.entity),String(input.key)).changes)fail(404,MISSING);audit(a,'hide-field',input.entity+':'+input.key);return {ok:true};}
   if(input.kind==='hide-module'){if(!run('UPDATE suite_custom_modules SET active=0 WHERE school_id=? AND id=?',a.school_id,String(input.id)).changes)fail(404,MISSING);audit(a,'hide-module',input.id);return {ok:true};}
   fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');
  });
 }

 // ---------- sub-accounts ----------
 // Built-in staff roles plus the ones this school created. A created role starts from nothing: only its own rules give access.
 function roles(school){return {...catalog.presets,...Object.fromEntries(all('SELECT id,labels FROM suite_roles WHERE school_id=? ORDER BY rowid',school).map(r=>[r.id,{labels:JSON.parse(r.labels),levels:{},custom:true}]))};}
 function saveRole(a,input){
  if(a.role!=='admin')fail(403,DENIED);const school=a.school_id;
  return transaction(()=>{
   const known=roles(school),id=String(input.id||'');if(id&&!(Object.hasOwn(known,id)&&known[id].custom))fail(404,MISSING);
   if(input.remove){
    if(!id)fail(404,MISSING);const n=one('SELECT COUNT(*) n FROM suite_staff WHERE school_id=? AND preset=?',school,id).n;
    if(n)fail(409,`This role is still given to ${n} account(s). Give them another role, then delete it.|Ce rôle est encore attribué à ${n} compte(s). Attribuez-leur un autre rôle, puis supprimez-le.|هذا الدور ما زال مسندا إلى ${n} من الحسابات. أسند إليها دورا آخر ثم احذفه.`);
    run("DELETE FROM suite_rules WHERE school_id=? AND scope='role' AND scope_id=?",school,id);run('DELETE FROM suite_roles WHERE school_id=? AND id=?',school,id);audit(a,'delete-role',id);return {ok:true};
   }
   const labels=labels3(input.labels),reserved=[['Teacher','Enseignant','الأستاذ'],['Parent','Parent','الولي'],['Student','Élève','التلميذ'],['School Admin','Administrateur','المدير']],taken=new Set([...reserved,...Object.entries(known).filter(([k])=>k!==id).map(([,r])=>r.labels)].flat().filter(Boolean).map(x=>x.toLocaleLowerCase()));
   if(labels.some(x=>x&&taken.has(x.toLocaleLowerCase())))fail(409,'Another role already has this name. Choose a different name.|Un autre rôle porte déjà ce nom. Choisissez un autre nom.|يوجد دور آخر بهذا الاسم. اختر اسما مختلفا.');
   if(id){run('UPDATE suite_roles SET labels=? WHERE school_id=? AND id=?',JSON.stringify(labels),school,id);audit(a,'rename-role',id);return {id};}
   if(Object.values(known).filter(r=>r.custom).length>=60)fail(409,'You can create up to 60 roles.|60 rôles maximum.|60 دورا كحد أقصى.');
   const from=String(input.from||'');if(from&&!Object.hasOwn(known,from))fail(400,'Choose a role to copy.|Choisissez un rôle à copier.|اختر دورا لنسخه.');
   const next='r_'+randomUUID().replaceAll('-','').slice(0,12);run('INSERT INTO suite_roles VALUES(?,?,?)',school,next,JSON.stringify(labels));
   // Copy what the chosen role can do today, including the school's own changes to it.
   if(from){const r=rules(school);for(const f of schoolFeatures(school)){const level=r.get('role|'+from+'|'+f.key)??known[from].levels[f.key]??0;if(level)run("INSERT INTO suite_rules VALUES(?,'role',?,?,?)",school,next,f.key,level);}}
   audit(a,'create-role',next+(from?' from '+from:''));return {id:next};
  });
 }
 function people(a){if(a.role!=='admin')fail(403,DENIED);return {members:all("SELECT m.id,m.role,m.active,u.name,u.email,COALESCE(s.preset,'') preset,COALESCE(s.campus_id,'') campus FROM memberships m JOIN users u ON u.id=m.user_id LEFT JOIN suite_staff s ON s.school_id=m.school_id AND s.member_id=m.id WHERE m.school_id=? AND m.role IN ('teacher','staff') ORDER BY u.name",a.school_id),rules:all('SELECT scope,scope_id,feature,level FROM suite_rules WHERE school_id=?',a.school_id)};}
 function setStaff(a,input){
  if(a.role!=='admin')fail(403,DENIED);const m=one("SELECT * FROM memberships WHERE school_id=? AND id=? AND role IN ('teacher','staff')",a.school_id,String(input.id));if(!m)fail(404,MISSING);
  const preset=m.role==='staff'?String(input.preset||''):'';if(m.role==='staff'&&preset&&!Object.hasOwn(roles(a.school_id),preset))fail(400,'Choose a role.|Choisissez un rôle.|اختر الدور.');
  const campus=String(input.campus||'');if(campus&&!get(a.school_id,'campus',campus))fail(404,MISSING);
  transaction(()=>{run('INSERT INTO suite_staff VALUES(?,?,?,?) ON CONFLICT(school_id,member_id) DO UPDATE SET preset=excluded.preset,campus_id=excluded.campus_id',a.school_id,m.id,preset,campus);audit(a,'staff-access',m.id);});return {ok:true};
 }
 // Repeated offline deliveries return the first answer instead of saving twice.
 function once(a,requestId,fn){
  if(requestId===undefined)return fn();if(typeof requestId!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(requestId))fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');
  return transaction(()=>{const school=a.school_id||'',old=one('SELECT result FROM suite_requests WHERE school_id=? AND user_id=? AND request_id=?',school,a.user_id,requestId);if(old)return JSON.parse(old.result);const result=fn();run('INSERT INTO suite_requests VALUES(?,?,?,?,?)',school,requestId,a.user_id,JSON.stringify(result),now());return result;});
 }
 return {db,store,all,one,run,now,today,transaction,audit,settings,saveSettings,nextNumber,schoolFeatures,switches,access,need,setRule,definition,get,rows,label,scope,scoped,visible,save,archive,list,detail,lookup,addFile,file,importRows,exportCsv,csv,customise,roles,saveRole,people,setStaff,once,write};
}
module.exports={createEngine,OfficeError,fail,parseMoney,isDate,isTime,isMonth,DENIED,OFF,MISSING};
