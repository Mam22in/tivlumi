'use strict';
const {fail,parseMoney,isMonth,MISSING}=require('./engine.cjs');
function compute(line,p,digits){
 const m=v=>v===''||v==null?null:parseMoney(v,digits),share=(rate,base)=>Math.round(base*rate/100);
 const gross=line.salary+line.allowance+Math.round(line.hours*line.hourlyRate);
 const deductions=p.employee.map(d=>({label:d.label,percent:d.percent,amount:share(d.percent,gross)})),contributions=deductions.reduce((n,d)=>n+d.amount,0),taxable=gross-contributions;
 let tax=0,floor=0;for(const b of p.brackets){const cap=b.upTo===''?Infinity:m(b.upTo);if(taxable>floor)tax+=(Math.min(taxable,cap)-floor)*b.percent/100;floor=cap;}
 tax=Math.round(tax);
 if(p.reliefPercent&&tax){let relief=share(p.reliefPercent,tax);const low=m(p.reliefMin),high=m(p.reliefMax);if(low!==null)relief=Math.max(relief,low);if(high!==null)relief=Math.min(relief,high);tax=Math.max(0,tax-relief);}
 const exempt=m(p.exemptBelow);if(exempt!==null&&taxable<=exempt)tax=0;
 const employer=p.employer.map(d=>({label:d.label,percent:d.percent,amount:share(d.percent,gross)})),employerTotal=employer.reduce((n,d)=>n+d.amount,0);
 return {...line,gross,deductions,taxable,tax,net:taxable-tax-line.advances,employer,cost:gross+employerTotal};
}
function createPayroll(e){
 const {one,all,run,transaction,audit,settings,get,rows,need,scoped,visible}=e;
 const month=v=>isMonth(v)?v:fail(400,'Choose a month.|Choisissez un mois.|اختر الشهر.');
 function lines(a,x,mth){
  const school=a.school_id,cfg=settings(school),s=scoped(a,x,'employee'),from=mth+'-01',to=mth+'-31',out=[],seen=new Set();
  for(const c of rows(school,'employment').filter(c=>c.start<=to&&(!c.end||c.end>=from)).sort((p,q)=>q.start.localeCompare(p.start))){
   const person=get(school,'employee',c.employee);if(!person||person.archived||person.status==='withdrawn'||seen.has(person.id)||!visible('employee',person,s))continue;seen.add(person.id);
   const days=rows(school,'staffDay').filter(d=>d.employee===person.id&&d.date.startsWith(mth)),hours=Math.round(days.reduce((n,d)=>n+(d.hours||0),0)*100)/100,advances=rows(school,'advance').filter(d=>d.employee===person.id&&d.month===mth&&d.approval==='approved').reduce((n,d)=>n+d.amount,0);
   out.push(compute({employee:person.id,name:person.name,position:person.position,contractType:c.contractType,socialId:c.socialId||'',salary:c.salary||0,allowance:c.allowance||0,hourlyRate:c.hourlyRate||0,hours,absences:days.filter(d=>d.presence==='absent').length,advances},cfg.payroll,cfg.digits));
  }
  return out.sort((p,q)=>p.name.localeCompare(q.name));
 }
 const full=x=>{if(x.campus)fail(403,'Payroll needs access to every campus.|La paie exige l’accès à tous les sites.|تتطلب الأجور الوصول إلى جميع الفروع.');};
 function read(a,q){const x=need(a,'payroll');full(x);const mth=month(q.month),row=one('SELECT * FROM pay_runs WHERE school_id=? AND month=?',a.school_id,mth),p=settings(a.school_id).payroll;return {month:mth,status:row?.status||'none',lines:row?JSON.parse(row.data):[],ratesMissing:!p.employee.length&&!p.brackets.length,runs:all('SELECT month,status FROM pay_runs WHERE school_id=? ORDER BY month DESC LIMIT 24',a.school_id)};}
 function calculate(a,input){const x=need(a,'payroll',2);full(x);const mth=month(input.month);return transaction(()=>{if(one("SELECT 1 x FROM pay_runs WHERE school_id=? AND month=? AND status='approved'",a.school_id,mth))fail(409,'This payroll is approved and cannot change.|Cette paie est validée et ne peut plus changer.|هذه الأجور معتمدة ولا يمكن تغييرها.');const data=lines(a,x,mth);if(!data.length)fail(409,'Add employment contracts for this month first.|Ajoutez d’abord des contrats pour ce mois.|أضف عقود العمل لهذا الشهر أولا.');run("INSERT INTO pay_runs VALUES(?,?,'draft',?,?,?,?) ON CONFLICT(school_id,month) DO UPDATE SET data=excluded.data,updated_by=excluded.updated_by,updated_at=excluded.updated_at",a.school_id,mth,settings(a.school_id).currency,JSON.stringify(data),a.user_id,e.now());audit(a,'calculate-payroll',mth);return read(a,{month:mth});});}
 function approve(a,input){const x=need(a,'payroll',3);full(x);const mth=month(input.month);return transaction(()=>{const row=one('SELECT * FROM pay_runs WHERE school_id=? AND month=?',a.school_id,mth);if(!row)fail(404,MISSING);if(row.status==='approved')fail(409,'This payroll is already approved.|Cette paie est déjà validée.|هذه الأجور معتمدة بالفعل.');if(row.data!==JSON.stringify(lines(a,x,mth)))fail(409,'Contracts, hours or rates changed. Calculate again before approving.|Des contrats, heures ou taux ont changé. Recalculez avant de valider.|تغيرت العقود أو الساعات أو النسب. أعد الحساب قبل الاعتماد.');run("UPDATE pay_runs SET status='approved',updated_by=?,updated_at=? WHERE school_id=? AND month=?",a.user_id,e.now(),a.school_id,mth);audit(a,'approve-payroll',mth);return read(a,{month:mth});});}
 return {read,calculate,approve};
}
module.exports={createPayroll,compute};
