'use strict';
const {randomUUID}=require('node:crypto');
const {fail,parseMoney,isDate,isMonth,MISSING}=require('./engine.cjs');
const catalog=require('./catalog.cjs');

function createFinance(e){
 const {all,one,run,transaction,audit,settings,today,get,rows,need,scoped,visible}=e;
 const text=(v,max=300)=>typeof v==='string'&&v.length<=max?v.trim():fail(400,'Check the form.|Vérifiez le formulaire.|تحقق من الاستمارة.');
 const day=v=>isDate(v)?v:fail(400,'Enter a valid date.|Saisissez une date valide.|أدخل تاريخا صحيحا.');
 const addMonths=(date,n)=>{const [y,m,d]=date.split('-').map(Number),last=new Date(Date.UTC(y,m+n,0)).getUTCDate();return new Date(Date.UTC(y,m-1+n,Math.min(d,last))).toISOString().slice(0,10);};
 function party(a,x,type,id){
  if(!['student','client'].includes(type))fail(400,'Choose who pays.|Choisissez le payeur.|اختر الجهة الدافعة.');
  const r=get(a.school_id,type,id);if(!r||!visible(type,r,scoped(a,x,type)))fail(404,MISSING);return r;
 }
 const allowed=(a,x)=>{const s=scoped(a,x,'*');return row=>row.party_type==='student'?!s||s.students.has(row.party_id):!s;};
 const partyName=(school,type,id)=>get(school,type,id)?.name||'—';
 function insertInvoice(a,o){
  const cfg=settings(a.school_id),net=o.lines.reduce((n,l)=>n+l.amount,0),total=net+Math.round(net*o.taxRate/100);
  if(net<0||!Number.isSafeInteger(total)||total>1e13)fail(400,'The invoice total is not valid.|Le total de la facture n’est pas valide.|مجموع الفاتورة غير صحيح.');
  if(o.instalments.reduce((n,i)=>n+i.amount,0)!==total)fail(400,'Instalments must add up to the invoice total.|La somme des échéances doit égaler le total.|يجب أن يساوي مجموع الأقساط مبلغ الفاتورة.');
  const id=randomUUID(),number=e.nextNumber(a.school_id,'invoice',cfg.invoicePrefix,o.issued);
  run('INSERT INTO fin_invoices(school_id,id,number,party_type,party_id,plan_id,period,issued,currency,net,tax_rate,total,notes,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',a.school_id,id,number,o.partyType,o.partyId,o.planId||null,o.period||'',o.issued,cfg.currency,net,o.taxRate,total,o.notes||'',a.user_id,e.now());
  o.lines.forEach((l,i)=>run('INSERT INTO fin_lines VALUES(?,?,?,?,?)',a.school_id,id,i,l.label,l.amount));
  o.instalments.forEach((l,i)=>run('INSERT INTO fin_instalments VALUES(?,?,?,?,?)',a.school_id,id,i,l.due,l.amount));
  audit(a,'issue-invoice',id);return {id,number,total};
 }
 // Splits a total without losing a cent: the first instalments carry the remainder.
 function split(total,count,first){const base=Math.floor(total/count),extra=total-base*count;return Array.from({length:count},(_,i)=>({due:addMonths(first,i),amount:base+(i<extra?1:0)}));}
 const countOf=v=>{const n=Number(v??1);if(!Number.isInteger(n)||n<1||n>24)fail(400,'Use 1 to 24 instalments.|De 1 à 24 échéances.|من 1 إلى 24 قسطا.');return n;};
 const taxOf=(input,cfg)=>{const n=input.taxRate===undefined||input.taxRate===''?cfg.taxRate:Number(input.taxRate);if(!(n>=0&&n<=100))fail(400,'Check the tax rate.|Vérifiez le taux de taxe.|تحقق من نسبة الضريبة.');return n;};
 function createInvoice(a,input){
  const x=need(a,'fees',2),cfg=settings(a.school_id);party(a,x,input.partyType||'student',input.partyId);
  if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>50)fail(400,'Add at least one line.|Ajoutez au moins une ligne.|أضف سطرا واحدا على الأقل.');
  const lines=input.lines.map(l=>({label:text(l.label)||fail(400,'Describe every line.|Décrivez chaque ligne.|صف كل سطر.'),amount:parseMoney(l.amount,cfg.digits,{negative:true})})),taxRate=taxOf(input,cfg),net=lines.reduce((n,l)=>n+l.amount,0);
  if(lines.some(l=>l.amount<0)&&x.levels.fees<3)fail(403,'A person with full access must approve discounts.|Une personne avec accès complet doit accorder les remises.|التخفيضات تتطلب صلاحية كاملة.');
  const issued=day(input.issued||today(a.school_id)),first=day(input.firstDue||issued);if(first<issued)fail(400,'The due date cannot be before the invoice date.|L’échéance ne peut précéder la facture.|لا يمكن أن يسبق الاستحقاق تاريخ الفاتورة.');
  return transaction(()=>insertInvoice(a,{partyType:input.partyType||'student',partyId:input.partyId,issued,lines,taxRate,notes:text(input.notes||'',1000),instalments:split(net+Math.round(net*taxRate/100),countOf(input.instalments),first)}));
 }
 function discounts(school,student,date,amount){
  const lines=[];let left=amount;
  for(const d of rows(school,'discount').filter(d=>d.student===student&&d.approval==='approved'&&(!d.start||d.start<=date)&&(!d.end||d.end>=date))){const value=Math.min(left,d.discountType==='percent'?Math.round(amount*d.percent/100):d.amount);if(value>0){lines.push({label:d.title,amount:-value});left-=value;}}
  return lines;
 }
 function bulkInvoice(a,input){
  const x=need(a,'fees',2),school=a.school_id,cfg=settings(school),plan=get(school,'feePlan',input.plan),cls=get(school,'class',input.class);if(!plan||plan.archived||!cls||!visible('class',cls,scoped(a,x,'class')))fail(404,MISSING);
  const issued=day(input.issued||today(school)),first=day(input.firstDue||issued),period=text(input.period||'',40),count=countOf(input.instalments),taxRate=taxOf(input,cfg);if(first<issued)fail(400,'The due date cannot be before the invoice date.|L’échéance ne peut précéder la facture.|لا يمكن أن يسبق الاستحقاق تاريخ الفاتورة.');
  if(plan.frequency==='monthly'&&!isMonth(period))fail(400,'Enter the month being billed, such as 2026-10.|Indiquez le mois facturé, par exemple 2026-10.|أدخل الشهر المفوتر، مثل 2026-10.');
  return transaction(()=>{let created=0,skipped=0,total=0;
   for(const m of rows(school,'enrolment').filter(m=>m.class===cls.id&&m.status==='active')){
    if(one("SELECT 1 x FROM fin_invoices WHERE school_id=? AND party_type='student' AND party_id=? AND plan_id=? AND period=? AND status='issued'",school,m.student,plan.id,period)){skipped++;continue;}
    const lines=[{label:plan.name+(period?' · '+period:''),amount:plan.amount},...discounts(school,m.student,issued,plan.amount)],net=lines.reduce((n,l)=>n+l.amount,0);
    total+=insertInvoice(a,{partyType:'student',partyId:m.student,planId:plan.id,period,issued,lines,taxRate,instalments:split(net+Math.round(net*taxRate/100),count,first)}).total;created++;
   }return {created,skipped,total};});
 }
 function voidInvoice(a,id,reason){
  need(a,'fees',3);reason=text(reason||'');if(!reason)fail(400,'Give a reason.|Indiquez un motif.|أدخل السبب.');
  return transaction(()=>{const v=one('SELECT * FROM fin_invoices WHERE school_id=? AND id=?',a.school_id,id);if(!v||!allowed(a,e.access(a))(v))fail(404,MISSING);if(v.status!=='issued')fail(409,'This invoice is already cancelled.|Cette facture est déjà annulée.|هذه الفاتورة ملغاة.');run("UPDATE fin_invoices SET status='void',void_reason=? WHERE school_id=? AND id=?",reason,a.school_id,id);audit(a,'void-invoice',id);return {ok:true};});
 }
 function pay(a,input){
  const x=need(a,'payments',2),cfg=settings(a.school_id),type=input.partyType||'student';party(a,x,type,input.partyId);
  const amount=parseMoney(input.amount,cfg.digits);if(!amount)fail(400,'Enter a valid amount.|Saisissez un montant valide.|أدخل مبلغا صحيحا.');
  if(!catalog.options.method.some(o=>o.value===input.method))fail(400,'Choose a payment method.|Choisissez un mode de paiement.|اختر طريقة الدفع.');
  const date=day(input.date||today(a.school_id));if(date>today(a.school_id))fail(400,'A payment cannot be dated in the future.|Un paiement ne peut être daté dans le futur.|لا يمكن أن يكون تاريخ الدفع في المستقبل.');
  return transaction(()=>{const id=randomUUID(),number=e.nextNumber(a.school_id,'receipt',cfg.receiptPrefix,date);run('INSERT INTO fin_payments VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,?,?)',a.school_id,id,number,type,input.partyId,date,input.method,amount,cfg.currency,text(input.reference||''),text(input.notes||'',1000),a.user_id,e.now());audit(a,'record-payment',id);return {id,number};});
 }
 function reverse(a,id,reason){
  need(a,'payments',3);reason=text(reason||'');if(!reason)fail(400,'Give a reason.|Indiquez un motif.|أدخل السبب.');
  return transaction(()=>{const p=one('SELECT * FROM fin_payments WHERE school_id=? AND id=?',a.school_id,id);if(!p||!allowed(a,e.access(a))(p))fail(404,MISSING);if(p.reverses||one('SELECT 1 x FROM fin_payments WHERE school_id=? AND reverses=?',a.school_id,id))fail(409,'This payment is already reversed.|Ce paiement est déjà annulé.|تم إلغاء هذا الدفع.');const next=randomUUID(),date=today(a.school_id),number=e.nextNumber(a.school_id,'receipt',settings(a.school_id).receiptPrefix,date);run('INSERT INTO fin_payments VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',a.school_id,next,number,p.party_type,p.party_id,date,p.method,-p.amount,p.currency,p.number,reason,id,a.user_id,e.now());audit(a,'reverse-payment',id);return {id:next,number};});
 }
 // Payments settle the oldest instalments first, so one figure is true everywhere.
 function account(school,type,id){
  const invoices=all("SELECT * FROM fin_invoices WHERE school_id=? AND party_type=? AND party_id=? ORDER BY issued,number",school,type,id),payments=all('SELECT * FROM fin_payments WHERE school_id=? AND party_type=? AND party_id=? ORDER BY date,created_at',school,type,id);
  const billed=invoices.filter(i=>i.status==='issued').reduce((n,i)=>n+i.total,0),paid=payments.reduce((n,p)=>n+p.amount,0),date=today(school);let left=Math.max(paid,0);
  const instalments=all("SELECT i.*,v.number FROM fin_instalments i JOIN fin_invoices v ON v.school_id=i.school_id AND v.id=i.invoice_id WHERE i.school_id=? AND v.party_type=? AND v.party_id=? AND v.status='issued' ORDER BY i.due,v.number,i.position",school,type,id).map(i=>{const settled=Math.min(left,i.amount);left-=settled;const open=i.amount-settled;return {invoice:i.number,invoiceId:i.invoice_id,due:i.due,amount:i.amount,open,state:!open?'paid':i.due<date?'late':'due'};});
  return {party:{type,id,name:partyName(school,type,id)},billed,paid,balance:billed-paid,late:instalments.filter(i=>i.state==='late').reduce((n,i)=>n+i.open,0),invoices,payments,instalments};
 }
 function statement(a,type,id){const x=e.access(a);if(!x.levels.fees&&!x.levels.payments)need(a,'payments');else need(a,x.levels.payments?'payments':'fees');party(a,x,type,id);return account(a.school_id,type,id);}
 const invoice=(school,id)=>{const v=one('SELECT * FROM fin_invoices WHERE school_id=? AND id=?',school,id);if(!v)return null;return {...v,party:partyName(school,v.party_type,v.party_id),lines:all('SELECT label,amount FROM fin_lines WHERE school_id=? AND invoice_id=? ORDER BY position',school,id),instalments:all('SELECT due,amount FROM fin_instalments WHERE school_id=? AND invoice_id=? ORDER BY position',school,id)};};
 const payment=(school,id)=>{const p=one('SELECT p.*,u.name cashier FROM fin_payments p LEFT JOIN users u ON u.id=p.created_by WHERE p.school_id=? AND p.id=?',school,id);return p?{...p,party:partyName(school,p.party_type,p.party_id),reversed:!!one('SELECT 1 x FROM fin_payments WHERE school_id=? AND reverses=?',school,id)}:null;};
 function readInvoice(a,id){const x=need(a,'fees'),v=invoice(a.school_id,id);if(!v||!allowed(a,x)(v))fail(404,MISSING);return v;}
 function readPayment(a,id){const x=need(a,'payments'),p=payment(a.school_id,id);if(!p||!allowed(a,x)(p))fail(404,MISSING);return p;}
 function overview(a){
  const x=need(a,'fees'),can=allowed(a,x);return {invoices:all('SELECT id,number,party_type,party_id,issued,total,status,currency FROM fin_invoices WHERE school_id=? ORDER BY created_at DESC LIMIT 1000',a.school_id).filter(can).slice(0,200).map(v=>({...v,party:partyName(a.school_id,v.party_type,v.party_id)}))};
 }
 function payments(a,q={}){
  const x=need(a,'payments'),can=allowed(a,x),from=q.from?day(q.from):today(a.school_id).slice(0,8)+'01',to=q.to?day(q.to):today(a.school_id);
  const list=all('SELECT p.*,u.name cashier FROM fin_payments p LEFT JOIN users u ON u.id=p.created_by WHERE p.school_id=? AND p.date BETWEEN ? AND ? ORDER BY p.date DESC,p.created_at DESC',a.school_id,from,to).filter(can),totals={};for(const p of list)totals[p.method]=(totals[p.method]||0)+p.amount;
  return {from,to,totals,total:list.reduce((n,p)=>n+p.amount,0),payments:list.slice(0,500).map(p=>({...p,party:partyName(a.school_id,p.party_type,p.party_id)}))};
 }
 // Reads everything once: large schools have thousands of accounts. Same oldest-first rule as account().
 function arrearsRows(school,can){
  const paid=new Map(all('SELECT party_type t,party_id p,SUM(amount) n FROM fin_payments WHERE school_id=? GROUP BY party_type,party_id',school).map(r=>[r.t+':'+r.p,r.n])),date=today(school),parties=new Map(),names={student:null,client:null};
  for(const i of all("SELECT v.party_type,v.party_id,i.due,i.amount FROM fin_instalments i JOIN fin_invoices v ON v.school_id=i.school_id AND v.id=i.invoice_id WHERE i.school_id=? AND v.status='issued' ORDER BY i.due,v.number,i.position",school)){
   const key=i.party_type+':'+i.party_id;let r=parties.get(key);if(!r)parties.set(key,r={party_type:i.party_type,party_id:i.party_id,left:Math.max(paid.get(key)||0,0),billed:0,late:0,oldest:'',paid:paid.get(key)||0});
   const settled=Math.min(r.left,i.amount),open=i.amount-settled;r.left-=settled;r.billed+=i.amount;if(open&&i.due<date){r.late+=open;r.oldest||=i.due;}
  }
  const name=(type,id)=>(names[type]??=new Map([...rows(school,type),...rows(school,type,true)].map(r=>[r.id,r.name]))).get(id)||'—';
  return [...parties.values()].filter(r=>r.billed-r.paid>0&&can(r)).map(r=>({type:r.party_type,id:r.party_id,name:name(r.party_type,r.party_id),balance:r.billed-r.paid,late:r.late,oldest:r.oldest,days:r.oldest?Math.floor((Date.parse(date)-Date.parse(r.oldest))/86400000):0})).sort((p,q)=>q.late-p.late);
 }
 const arrears=a=>{const x=need(a,'fees');return {rows:arrearsRows(a.school_id,allowed(a,x))};};
 function cash(a,date){const x=need(a,'cashdesk'),can=allowed(a,x);date=date?day(date):today(a.school_id);const list=all('SELECT p.*,u.name cashier FROM fin_payments p LEFT JOIN users u ON u.id=p.created_by WHERE p.school_id=? AND p.date=? ORDER BY p.created_at',a.school_id,date).filter(can),by={};for(const p of list){const k=p.cashier+'|'+p.method;by[k]=(by[k]||0)+p.amount;}
  const counted=rows(a.school_id,'cashClose').filter(c=>c.date===date).reduce((n,c)=>n+c.amount,0),expected=list.filter(p=>p.method==='cash').reduce((n,p)=>n+p.amount,0);return {date,expected,counted,difference:counted-expected,lines:Object.entries(by).map(([k,amount])=>{const [cashier,method]=k.split('|');return {cashier,method,amount};})};}
 // A plain journal that an accountant can load into any accounting package.
 function journal(a,q,lang){need(a,'exchange');const x=need(a,'fees'),can=allowed(a,x),from=day(q.from),to=day(q.to),d=settings(a.school_id).digits,m=v=>(v/10**d).toFixed(d),out=[['Date','Reference','Type','Party','Label','Debit','Credit','Currency']];
  for(const v of all('SELECT * FROM fin_invoices WHERE school_id=? AND issued BETWEEN ? AND ? ORDER BY issued,number',a.school_id,from,to).filter(can)){out.push([v.issued,v.number,v.status==='void'?'invoice-cancelled':'invoice',partyName(a.school_id,v.party_type,v.party_id),v.void_reason||v.notes,v.status==='void'?m(0):m(v.total),m(0),v.currency]);}
  for(const p of all('SELECT * FROM fin_payments WHERE school_id=? AND date BETWEEN ? AND ? ORDER BY date,number',a.school_id,from,to).filter(can))out.push([p.date,p.number,p.reverses?'payment-reversal':'payment',partyName(a.school_id,p.party_type,p.party_id),p.method+(p.reference?' '+p.reference:''),p.amount<0?m(-p.amount):m(0),p.amount>0?m(p.amount):m(0),p.currency]);
  audit(a,'export-journal',from+':'+to);return e.csv(out);}
 return {createInvoice,bulkInvoice,voidInvoice,pay,reverse,account,statement,invoice,payment,readInvoice,readPayment,overview,payments,arrears,arrearsRows,cash,journal};
}
module.exports={createFinance};
