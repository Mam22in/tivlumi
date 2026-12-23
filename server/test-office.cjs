const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{createApp}=require('./server.cjs'),{createStore}=require('./core.cjs'),catalog=require('./office/catalog.cjs'),{compute}=require('./office/payroll.cjs');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
(async()=>{
 // Upgrading an older database keeps every account and allows the new staff role.
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'office-')),file=path.join(folder,'old.sqlite');
 {const db=new DatabaseSync(file);db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8').replace(",'staff')",')').replace(",'campus')",')'));db.exec("INSERT INTO schools VALUES('s','Old',1,0);INSERT INTO users VALUES('u','a@b.test','A','x:y',1,0);INSERT INTO students VALUES('s','k','Kid');INSERT INTO memberships VALUES('m','s','u','parent',NULL,1);INSERT INTO parent_children VALUES('s','m','k');INSERT INTO subscriptions VALUES('s','growth',2,3)");db.close();
  const store=createStore(file);eq(store.db.prepare('SELECT role FROM memberships').get().role,'parent');eq(store.db.prepare('SELECT extra_teachers n FROM subscriptions').get().n,2);eq(store.db.prepare('PRAGMA foreign_key_check').all().length,0);eq(store.db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);store.db.exec("INSERT INTO users VALUES('v','c@b.test','C','x:y',1,0);INSERT INTO memberships VALUES('n','s','v','staff',NULL,1);UPDATE subscriptions SET plan='campus'");assert.throws(()=>store.db.exec("UPDATE memberships SET role='root' WHERE id='n'"));store.db.close();createStore(file).db.close();checks++;}

 const {server,store}=createApp(':memory:');await store.seed();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 async function call(c,route,body){const res=await fetch(origin+route,{method:body?'POST':'GET',headers:{...(body?{Origin:origin,'Content-Type':'application/json'}:{}),...(c.cookie?{Cookie:c.cookie}:{})},body:body?JSON.stringify({csrf:c.csrf,...body}):undefined});if(res.headers.get('set-cookie'))c.cookie=res.headers.get('set-cookie').split(';')[0];const text=await res.text();let data;try{data=JSON.parse(text);}catch{data=text;}if(data.csrf)c.csrf=data.csrf;return {status:res.status,data};}
 const login=async(email,password='LocalSprout!2026')=>{const c={};const r=await call(c,'/api/login',{email,password});eq(r.status,200,JSON.stringify(r.data));return c;};
 // Every save carries a request number, exactly as the screens send it.
 const O=(c,p,b)=>call(c,'/api/office'+p,b&&{requestId:require('node:crypto').randomUUID(),...b}),ok=async(c,p,b)=>{const r=await O(c,p,b);eq(r.status,200,p+' '+JSON.stringify(r.data));return r.data;},no=async(status,c,p,b)=>{const r=await O(c,p,b);eq(r.status,status,p+' '+JSON.stringify(r.data));return r.data;};
 const add=async(c,entity,data)=>(await ok(c,'/records/'+entity,{data})).id;
 try{
  const admin=await login('admin@sprout.test'),teacher=await login('teacher@sprout.test'),parent=await login('parent@sprout.test'),pupil=await login('student@sprout.test'),other=await login('admin@willow.test'),owner=await login('owner@platform.test');
  await no(401,{},'');await no(403,owner,'/records/student');
  const boot=await ok(admin,'');eq(boot.catalog.features.length,catalog.features.length);eq((await ok(teacher,'')).levels.payroll,0);

  // A classroom student is known to the office before any list is opened
  eq((await ok(other,'/records/student/mia')).record.name,'Robin');

  // Settings and currency
  let cfg=boot.settings;await no(403,teacher,'/settings',{version:0});cfg=await ok(admin,'/settings',{version:cfg.version,country:'DZ',legalName:'Ecole Test'});eq([cfg.currency,cfg.scale],['DZD',20]);await no(409,admin,'/settings',{version:0,country:'TN'});

  // Sub-accounts
  const make=async(role,name)=>{const r=await call(admin,'/api/members',{role,name,email:name.toLowerCase()+'@sprout.test',studentIds:[],courseIds:[]});eq(r.status,201,JSON.stringify(r.data));return {id:r.data.id,c:await login(r.data.email,r.data.password)};};
  const campusA=await add(admin,'campus',{name:'Centre'}),campusB=await add(admin,'campus',{name:'Est'});
  const cashier=await make('staff','Cashier'),accountant=await make('staff','Accountant'),nurse=await make('staff','Nurse'),registrar=await make('staff','Registrar');
  await no(403,cashier.c,'/records/student');await no(403,cashier.c,'/staff',{id:cashier.id,preset:'accountant'});await no(403,cashier.c,'/people');
  for(const [p,x] of [['cashier',cashier],['accountant',accountant],['nurse',nurse]])await ok(admin,'/staff',{id:x.id,preset:p});await ok(admin,'/staff',{id:registrar.id,preset:'secretary',campus:campusB});await no(404,other,'/staff',{id:cashier.id,preset:'cashier'});
  eq((await ok(cashier.c,'/records/student')).total,2);await no(403,cashier.c,'/records/student',{data:{name:'X'}});await no(403,cashier.c,'/records/healthFile');await no(403,cashier.c,'/payroll?month=2026-10');await no(403,cashier.c,'/features',{scope:'member',scopeId:cashier.id,feature:'payroll',level:3});

  // Structure
  const year=await add(admin,'year',{name:'2026/2027',start:'2026-09-01',end:'2027-06-30',current:true}),term=await add(admin,'term',{year,name:'T1',order:1,start:'2026-09-01',end:'2026-12-31'}),term2=await add(admin,'term',{year,name:'T2',order:2,start:'2027-01-01',end:'2027-03-31'});
  const maths=await add(admin,'subject',{name:'Maths'}),arabic=await add(admin,'subject',{name:'العربية'}),room=await add(admin,'room',{name:'R1',capacity:20});
  const emp=await add(admin,'employee',{name:'Prof',position:'Teacher',member:'sprout-teacher'}),emp2=await add(admin,'employee',{name:'Prof 2',position:'Teacher'});await no(400,admin,'/records/employee',{data:{name:'Dup',position:'T',member:'sprout-teacher'}});
  const A=await add(admin,'class',{name:'1A',year,campus:campusA,capacity:2}),B=await add(admin,'class',{name:'1B',year,campus:campusB});
  await no(400,other,'/records/class',{data:{name:'steal',year}});eq((await ok(other,'/records/class')).total,0);await no(404,other,'/records/class/'+A);
  await no(400,admin,'/records/year',{data:{name:'bad',start:'2027-02-30',end:'2027-06-01'}});await no(400,admin,'/records/year',{data:{name:'bad',start:'2027-06-30',end:'2027-06-01'}});
  await add(admin,'teaching',{class:A,subject:maths,employee:emp,coefficient:3});await add(admin,'teaching',{class:A,subject:arabic,employee:emp2,coefficient:1});
  await add(admin,'enrolment',{student:'alex',class:A});await no(409,admin,'/records/enrolment',{data:{student:'alex',class:A}});await add(admin,'enrolment',{student:'mia',class:A});
  const sara=await add(admin,'student',{name:'Sara <b>',campus:campusB,phone:'0555 12 34 56',address:'12 rue'});await no(409,admin,'/records/enrolment',{data:{student:sara,class:A}});await add(admin,'enrolment',{student:sara,class:B});
  eq((await ok(teacher,'/records/student')).rows.map(s=>s.id).sort(),['alex','mia']);await no(404,teacher,'/records/student/'+sara);eq((await ok(registrar.c,'/records/student')).rows.map(s=>s.id),[sara]);await no(404,registrar.c,'/records/student/alex');await no(400,registrar.c,'/records/student',{data:{name:'Y',campus:campusA}});
  const alex=(await ok(admin,'/records/student/alex')).record;await ok(admin,'/records/student/alex',{version:alex.version,data:{address:'secret street'}});assert(!JSON.stringify((await ok(teacher,'/records/student/alex')).record).includes('secret'));checks++;await no(409,admin,'/records/student/alex',{version:alex.version,data:{name:'stale'}});

  // Clash checks
  const slot={class:A,subject:maths,weekday:1,from:'08:00',to:'09:00',employee:emp,room};await add(admin,'slot',slot);await no(409,admin,'/records/slot',{data:{...slot,class:B,from:'08:30',to:'09:30',room:undefined}});await no(409,admin,'/records/slot',{data:{...slot,class:B,employee:emp2,from:'08:59',to:'10:00'}});await add(admin,'slot',{...slot,from:'09:00',to:'10:00'});await no(400,admin,'/records/slot',{data:{...slot,from:'11:00',to:'10:00'}});
  await no(409,admin,'/records/booking',{data:{room,date:'2026-10-05',from:'08:30',to:'09:00',person:'Z'}});

  // Fees: exact cents, discounts, duplicates, oldest-first settlement, reversal
  const plan=await add(admin,'feePlan',{name:'Scolarité',amount:'100000.10',frequency:'once'}),disc=await add(admin,'discount',{student:'mia',title:'Fratrie',discountType:'percent',percent:10,approval:'approved'});
  await no(403,accountant.c,'/records/class',{data:{name:'n',year}});
  const bulk=await ok(accountant.c,'/invoices/bulk',{plan,class:A,issued:'2026-09-01',firstDue:'2026-09-30',instalments:3});eq([bulk.created,bulk.skipped],[2,0]);eq((await ok(accountant.c,'/invoices/bulk',{plan,class:A,issued:'2026-09-01',firstDue:'2026-09-30',instalments:3})).skipped,2);
  let st=await ok(accountant.c,'/statement?id=alex');eq(st.billed,10000010);eq(st.instalments.map(i=>i.amount),[3333337,3333337,3333336]);eq(st.instalments.map(i=>i.due),['2026-09-30','2026-10-30','2026-11-30']);eq((await ok(accountant.c,'/statement?id=mia')).billed,9000009);
  await no(403,cashier.c,'/invoices',{partyId:'alex',lines:[{label:'x',amount:'1'}]});await no(400,cashier.c,'/payments',{partyId:'alex',amount:'10.005',method:'cash'});await no(400,cashier.c,'/payments',{partyId:'alex',amount:'-5',method:'cash'});
  const pay={partyId:'alex',amount:'40000',method:'cash',date:'2026-10-01',requestId:'offline-0001'},p1=await ok(cashier.c,'/payments',pay),p2=await ok(cashier.c,'/payments',pay);eq(p1,p2);st=await ok(cashier.c,'/statement?id=alex');eq(st.paid,4000000);eq(st.instalments.map(i=>i.open),[0,2666674,3333336]);
  await no(403,cashier.c,'/payments/'+p1.id+'/reverse',{reason:'x'});await no(400,accountant.c,'/payments/'+p1.id+'/reverse',{reason:''});await ok(accountant.c,'/payments/'+p1.id+'/reverse',{reason:'error'});await no(409,accountant.c,'/payments/'+p1.id+'/reverse',{reason:'again'});eq((await ok(accountant.c,'/statement?id=alex')).paid,0);
  eq(p1.number,'R-2026-00001');const inv=(await ok(accountant.c,'/fees')).invoices.find(i=>i.party_id==='mia');await ok(accountant.c,'/invoices/'+inv.id+'/void',{reason:'mistake'});eq((await ok(accountant.c,'/statement?id=mia')).billed,0);eq((await ok(accountant.c,'/invoices/bulk',{plan,class:A,issued:'2026-09-01'})).created,1);
  {const own=await ok(other,'/statement?id=alex');eq([own.party.name,own.billed],['Casey',0]);}await no(404,other,'/statement?id='+sara);await no(404,other,'/invoices/'+inv.id);await no(409,admin,'/settings',{version:cfg.version,country:'TN'});eq((await ok(accountant.c,'/arrears')).rows.length>0,true);
  const taxed=await ok(admin,'/invoices',{partyId:sara,lines:[{label:'Cours',amount:'100'}],taxRate:19,issued:'2026-10-01',instalments:2});eq(taxed.total,11900);
  await ok(cashier.c,'/payments',{partyId:'alex',amount:'40000',method:'cash',date:'2026-10-03'});for(const r of (await ok(admin,'/arrears')).rows){const one=await ok(admin,'/statement?id='+r.id);eq([r.balance,r.late],[one.balance,one.late]);}
  await no(403,registrar.c,'/payments',{partyId:sara,amount:'5',method:'cash'});

  // Roll call
  const roll=await ok(teacher,'/roll?class='+A+'&date=2026-10-05');eq(roll.students.length,2);await ok(teacher,'/roll',{class:A,date:'2026-10-05',students:[{id:'alex',status:'absent'},{id:'mia',status:'late',minutes:10}]});await no(404,teacher,'/roll?class='+B);await no(404,teacher,'/roll',{class:B,date:'2026-10-05',students:[{id:sara,status:'absent'}]});await no(400,teacher,'/roll',{class:A,date:'2099-01-01',students:[{id:'alex',status:'present'}]});await no(400,teacher,'/roll',{class:A,date:'2026-10-05',students:[{id:sara,status:'absent'}]});
  eq((await ok(admin,'/absences?date=2026-10-05')).rows.length,2);

  // Marks: weights, coefficients, absence rules, ranking, publication
  const mk=async(c,subject,type,extra={})=>(await ok(c,'/assessments',{class:A,subject,term,title:type,type,date:'2026-10-10',...extra})).id;
  const g1=await mk(teacher,maths,'test'),g2=await mk(teacher,maths,'exam',{maximum:40}),g3=await mk(admin,arabic,'test');await no(403,teacher,'/assessments',{class:A,subject:arabic,term,title:'x',type:'test',date:'2026-10-10'});await no(403,teacher,'/marks',{assessment:g3,marks:[]});
  await ok(teacher,'/marks',{assessment:g1,marks:[{student:'alex',value:'14,5',state:'scored'},{student:'mia',state:'absent'}]});await ok(teacher,'/marks',{assessment:g2,marks:[{student:'alex',value:20,state:'scored'},{student:'mia',value:36,state:'scored'}]});await no(400,teacher,'/marks',{assessment:g1,marks:[{student:'alex',value:21,state:'scored'}]});await ok(admin,'/marks',{assessment:g3,marks:[{student:'alex',value:18,state:'scored'},{student:'mia',state:'excused'}]});
  const book=await ok(teacher,`/gradebook?class=${A}&subject=${maths}&term=${term}`);eq(book.students.map(s=>s.average),[11.5,12]);
  const cards=await ok(admin,`/reportcards?class=${A}&term=${term}`);eq(cards.cards.map(c=>[c.student,c.average,c.rank]),[['alex',13.13,1],['mia',12,2]]);eq(cards.cards[0].attendance.absent,1);
  eq((await ok(parent,'/portal')).children[0].reports.length,0);await no(403,teacher,'/publish',{class:A,term});await ok(admin,'/comments',{class:A,term,student:'alex',body:'Bon travail'});await ok(admin,'/publish',{class:A,term});await no(409,teacher,'/marks',{assessment:g1,marks:[{student:'alex',value:20,state:'scored'}]});
  const family=await ok(parent,'/portal');eq(family.children.map(c=>c.id),['alex']);eq(family.children[0].reports[0].average,13.13);eq(family.children[0].fees.billed,10000010);eq((await ok(pupil,'/portal')).children[0].id,'alex');for(const p of ['/records/student','/fees','/summary','/lookup/student','/roll?class='+A,'/people'])await no(403,parent,p);
  eq((await ok(admin,'/annual?class='+A)).students[0].complete,false);

  // Switches: owner > school > campus > role > person; data survives
  await no(403,admin,'/features',{scope:'owner',schoolId:'sprout',feature:'payroll',level:1});await no(400,admin,'/features',{scope:'school',feature:'students',level:0});
  await ok(admin,'/features',{scope:'school',feature:'marks',level:0});await no(403,teacher,`/gradebook?class=${A}`);await no(403,admin,`/reportcards?class=${A}&term=${term}`);eq((await ok(parent,'/portal')).children[0].reports,undefined);await ok(admin,'/features',{scope:'school',feature:'marks',level:null});eq((await ok(parent,'/portal')).children[0].reports.length,1);
  await ok(owner,'/features',{scope:'owner',schoolId:'sprout',feature:'library',level:0});await ok(admin,'/features',{scope:'school',feature:'library',level:1});await no(403,admin,'/records/book');await ok(owner,'/features',{scope:'owner',schoolId:'sprout',feature:'library',level:null});eq((await ok(admin,'/records/book')).total,0);
  await ok(admin,'/features',{scope:'member',scopeId:nurse.id,feature:'library',level:2});eq((await ok(nurse.c,'/records/book')).total,0);await ok(admin,'/features',{scope:'role',scopeId:'teacher',feature:'rollcall',level:1});await no(403,teacher,'/roll',{class:A,date:'2026-10-05',students:[{id:'alex',status:'present'}]});
  await ok(admin,'/features',{scope:'campus',scopeId:campusB,feature:'leads',level:0});await no(403,registrar.c,'/records/lead');await ok(admin,'/features',{scope:'role',scopeId:'parent',feature:'payments',level:0});eq((await ok(parent,'/portal')).children[0].fees,undefined);
  await ok(admin,'/features',{scope:'school',feature:'learning',level:0});eq((await call(pupil,'/api/lessons/hello-one')).status,403);await ok(admin,'/features',{scope:'school',feature:'learning',level:null});eq((await call(pupil,'/api/lessons/hello-one')).status,200);

  // Roles the school creates: copied or empty, private to the school, never more than was given
  const role=async(b)=>(await ok(admin,'/roles',b)).id;await no(403,accountant.c,'/roles',{labels:['Boss','','']});await no(403,teacher,'/roles',{labels:['Boss','','']});await no(403,owner,'/roles',{labels:['Boss','','']});await no(400,admin,'/roles',{labels:['','','']});await no(400,admin,'/roles',{labels:['X','',''],from:'admin'});
  await ok(admin,'/features',{scope:'role',scopeId:'cashier',feature:'cheques',level:3});
  const bus=await role({labels:['Bus manager','Responsable bus','مسؤول النقل']}),desk=await role({labels:['Senior cashier','','']  ,from:'cashier'});await no(409,admin,'/roles',{labels:['bus MANAGER','','']});await no(409,admin,'/roles',{labels:['Cashier','','']});await no(409,admin,'/roles',{labels:['Teacher','','']});
  const driver=await make('staff','Driver');await ok(admin,'/staff',{id:driver.id,preset:bus});eq(Object.values((await ok(driver.c,'')).levels).filter(Boolean),[]);await no(403,driver.c,'/records/vehicle');
  await ok(admin,'/features',{scope:'school',feature:'transport',level:1});await ok(admin,'/features',{scope:'role',scopeId:bus,feature:'transport',level:2});eq((await ok(driver.c,'/records/vehicle')).total,0);await no(403,driver.c,'/records/student');await no(403,driver.c,'/roles',{labels:['Mine','','']});await no(403,driver.c,'/features',{scope:'role',scopeId:bus,feature:'payroll',level:3});
  const before2=(await ok(cashier.c,'')).levels;await ok(admin,'/staff',{id:driver.id,preset:desk});const copied=(await ok(driver.c,'')).levels;eq(copied.cheques,3);for(const k of ['payments','cashdesk','payroll','students'])eq(copied[k],before2[k]);await no(403,driver.c,'/records/vehicle');await ok(admin,'/features',{scope:'role',scopeId:'cashier',feature:'cheques',level:0});eq((await ok(driver.c,'')).levels.cheques,3);await ok(admin,'/features',{scope:'role',scopeId:'cashier',feature:'cheques',level:null});
  await no(404,other,'/roles',{id:bus,labels:['Stolen','','']});await no(404,other,'/roles',{id:bus,remove:true});await no(400,other,'/roles',{labels:['Copy','',''],from:bus});await no(400,other,'/features',{scope:'role',scopeId:bus,feature:'payroll',level:3});eq((await ok(other,'')).catalog.presets[bus],undefined);{const willow=(await call(other,'/api/members',{role:'staff',name:'W',email:'w@willow.test',studentIds:[],courseIds:[]})).data;await no(400,other,'/staff',{id:willow.id,preset:bus});}
  await no(409,admin,'/roles',{id:desk,remove:true});await ok(admin,'/roles',{id:desk,labels:['Head cashier','','']});eq((await ok(admin,'')).catalog.presets[desk].labels[0],'Head cashier');await no(404,admin,'/roles',{id:'cashier',remove:true});await no(404,admin,'/roles',{id:'cashier',labels:['Z','','']});
  await ok(admin,'/staff',{id:driver.id,preset:''});await ok(admin,'/roles',{id:desk,remove:true});await no(400,admin,'/staff',{id:driver.id,preset:desk});await no(400,admin,'/features',{scope:'role',scopeId:desk,feature:'payroll',level:3});eq(store.db.prepare('SELECT COUNT(*) n FROM suite_rules WHERE scope_id=?').get(desk).n,0);

  // Checking an import file must save nothing; importing saves each row once
  {const n=async()=>(await ok(admin,'/records/subject')).total,was=await n();eq((await ok(admin,'/import/subject',{rows:[{name:'Trial'}],dryRun:true})).ready,1);eq(await n(),was);eq((await ok(admin,'/import/subject',{rows:[{name:'Good row'},{name:''}]})).errors.length,1);eq(await n(),was);eq((await ok(admin,'/import/subject',{rows:[{name:'Trial'}]})).saved,1);eq(await n(),was+1);}
  // An exported file reads back in: names are accepted the way the export writes them
  {const s=await add(admin,'student',{name:'Coded Kid',code:'K-77'}),y=await add(admin,'year',{name:'Read back',start:'2030-09-01',end:'2031-06-30'});await add(admin,'term',{year:y,name:'Part 1',order:1,start:'2030-09-01',end:'2030-12-31'});const c=await add(admin,'competence',{title:'Reading aloud'});await add(admin,'competenceResult',{student:s,competence:c,mastery:'acquired'});
   for(const row of [{student:'Coded Kid · K-77',competence:'Reading aloud',term:'Part 1 · Read back',mastery:'acquired'},{student:'k-77',competence:'Reading aloud',mastery:'acquired'}])eq((await ok(admin,'/import/competenceResult',{rows:[row],dryRun:true})).errors,[]);}
  // The platform owner's switches work with a request number too
  await ok(owner,'/features',{scope:'owner',schoolId:'willow',feature:'canteen',level:0});eq((await ok(other,'')).switches.canteen.allowed,false);await ok(owner,'/features',{scope:'owner',schoolId:'willow',feature:'canteen',level:null});eq((await ok(other,'')).switches.canteen.allowed,true);
  // Amounts may be typed with spaces between thousands; other spaces are refused
  {const id=await add(admin,'cheque',{reference:'C1',bank:'BNA',amount:'1 250 000,50',due:'2026-12-31'});eq((await ok(admin,'/records/cheque/'+id)).record.amount,125000050);for(const amount of ['12 50','1 2','1  000'])await no(400,admin,'/records/cheque',{data:{reference:'C2',bank:'BNA',amount,due:'2026-12-31'}});}
  // A login for a pupil the school already registered uses the same file, once, in the same school only
  {const kid=await add(admin,'student',{name:'Registered Kid'}),n=(await ok(admin,'/records/student')).total,body={role:'student',name:'Registered Kid',email:'kid@sprout.test',studentId:kid,studentIds:[],courseIds:[]},r=await call(admin,'/api/members',body);eq(r.status,201,JSON.stringify(r.data));eq((await ok(admin,'/records/student')).total,n);const c=await login('kid@sprout.test',r.data.password);eq((await ok(c,'/portal')).children.map(k=>k.id),[kid]);
   eq((await call(admin,'/api/members',{...body,email:'kid2@sprout.test'})).status,400);eq((await call(other,'/api/members',{...body,email:'kid3@willow.test'})).status,400);}

  // Library, stock, approvals
  const bk=await add(nurse.c,'book',{title:'Livre',copies:1});await add(admin,'loan',{book:bk,student:'alex',date:'2026-10-01',due:'2026-10-10'});await no(409,admin,'/records/loan',{data:{book:bk,student:'mia',date:'2026-10-01',due:'2026-10-10'}});eq((await ok(admin,'/records/book')).rows[0]._info.available,0);
  const item=await add(admin,'stockItem',{name:'Papier',minimum:5}),move=await add(admin,'stockMove',{item,date:'2026-10-01',movement:'in',quantity:10});await no(409,admin,'/records/stockMove',{data:{item,date:'2026-10-02',movement:'out',quantity:11}});await add(admin,'stockMove',{item,date:'2026-10-02',movement:'out',quantity:7});await no(409,admin,'/records/stockMove/'+move+'/archive',{archived:true,version:1});eq((await ok(admin,'/records/stockItem')).rows[0]._info,{stock:3,low:true});

  // Payroll
  await add(admin,'employment',{employee:emp,contractType:'permanent',start:'2026-09-01',salary:'60000',allowance:'5000'});await add(admin,'employment',{employee:emp2,contractType:'hourly',start:'2026-09-01',hourlyRate:'800'});await add(admin,'staffDay',{employee:emp2,date:'2026-10-03',presence:'present',hours:2.5});await add(admin,'advance',{employee:emp,date:'2026-10-10',amount:'5000',month:'2026-10',approval:'approved'});
  cfg=(await ok(admin,'')).settings;await no(400,admin,'/settings',{version:cfg.version,payroll:{employee:[],employer:[],brackets:[{upTo:'100',percent:1}]}});cfg=await ok(admin,'/settings',{version:cfg.version,payroll:{employee:[{label:'SS',percent:9}],employer:[{label:'SS',percent:26}],brackets:[{upTo:'20000',percent:0},{upTo:'',percent:20}],reliefPercent:40,reliefMin:'1000',reliefMax:'1500',exemptBelow:'30000'}});
  let run=await ok(accountant.c,'/payroll/calculate',{month:'2026-10'});const L=run.lines.find(l=>l.employee===emp);eq([L.gross,L.taxable,L.tax,L.net,L.cost],[6500000,5915000,633000,4782000,8190000]);eq(run.lines.find(l=>l.employee===emp2).net,182000);
  await add(admin,'staffDay',{employee:emp2,date:'2026-10-04',presence:'present',hours:1});await no(409,accountant.c,'/payroll/approve',{month:'2026-10'});await ok(accountant.c,'/payroll/calculate',{month:'2026-10'});await ok(accountant.c,'/payroll/approve',{month:'2026-10'});await no(409,accountant.c,'/payroll/calculate',{month:'2026-10'});assert(!JSON.stringify(await ok(teacher,'')).includes('brackets'));checks++;
  eq(compute({salary:100,allowance:0,hours:0,hourlyRate:0,advances:0},{employee:[],employer:[],brackets:[]},2).net,100);

  // The school's own fields and modules
  const mod=(await ok(admin,'/customise',{kind:'module',labels:['Karting','','كارتينغ']})).id,field=(await ok(admin,'/customise',{kind:'field',entity:mod,type:'choice',labels:['Colour','Couleur',''],choices:['Red','Blue'],required:true})).key;await no(400,admin,'/records/'+mod,{data:{title:'K1',[field]:'Green'}});await add(admin,mod,{title:'K1',[field]:'Red'});await no(403,cashier.c,'/records/'+mod);await ok(admin,'/features',{scope:'member',scopeId:cashier.id,feature:mod,level:1});eq((await ok(cashier.c,'/records/'+mod)).total,1);await no(404,other,'/records/'+mod);
  const extra=(await ok(admin,'/customise',{kind:'field',entity:'student',type:'ref:employee',labels:['Tutor','','']})).key;await ok(admin,'/records/student/mia',{version:1,data:{[extra]:emp}});await no(400,admin,'/records/student/mia',{version:2,data:{[extra]:'nope'}});

  // Import is all-or-nothing; export blocks spreadsheet formulas
  const before=(await ok(admin,'/records/student')).total,bad=await ok(admin,'/import/student',{rows:[{name:'Good',birthDate:'05/09/2015',gender:'Fille / Femme'},{name:'Bad',campus:'Nowhere'}]});eq([bad.saved,bad.errors.length,bad.errors[0].row],[0,1,3]);eq((await ok(admin,'/records/student')).total,before);eq((await ok(admin,'/import/student',{dryRun:true,rows:[{name:'Good'}]})).ready,1);eq((await ok(admin,'/records/student')).total,before);eq((await ok(admin,'/import/student',{rows:[{name:'=HYPERLINK("x")',birthDate:'05/09/2015',campus:'Est'}]})).saved,1);const out=(await O(admin,'/export/student?lang=ar')).data;assert(out.includes('"\'=HYPERLINK(""x"")"')&&out.includes('2015-09-05')&&out.includes('الاسم'));checks++;

  // Files, messages, certificates, privacy copy, promotion
  const png=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47]),Buffer.alloc(20)]).toString('base64');const f=await ok(admin,'/files',{entity:'student',recordId:'alex',name:'photo.png',mime:'image/png',data:png});await no(400,admin,'/files',{entity:'student',recordId:'alex',name:'x.pdf',mime:'application/pdf',data:png});await no(403,parent,'/files',{entity:'student',recordId:'alex',name:'photo.png',mime:'image/png',data:png});eq((await O(admin,'/files/'+f.id)).status,200);await no(404,other,'/files/'+f.id);
  const g=await add(admin,'guardian',{name:'Ali',phone:'0550 11 22 33',language:'ar'});await add(admin,'family',{student:'alex',guardian:g,relation:'père',paysFees:true});eq((await ok(admin,'/messages/prepare',{kind:'absence',date:'2026-10-05'})).created,1);eq((await ok(admin,'/messages/prepare',{kind:'absence',date:'2026-10-05'})).created,0);assert((await ok(admin,'/records/message')).rows[0].body.includes('السلام'));checks++;
  const tpl=await add(admin,'template',{title:'Certificat',body:'{{name}} {{class}} né le {{birthDate}}'});await no(400,admin,'/certificates/issue',{student:'mia',template:tpl});await ok(admin,'/records/student/mia',{version:2,data:{birthDate:'2015-01-02'}});await ok(admin,'/certificates/issue',{student:'mia',template:tpl});eq((await ok(admin,'/records/certificate')).rows[0].body,'Mia 1A né le 2015-01-02');
  const copy=await ok(admin,'/privacy/alex');eq(copy.marks.length>0&&copy.fees.billed>0,true);await no(403,accountant.c,'/privacy/alex');
  await ok(admin,'/promote',{from:A,to:B,students:['alex']});eq((await ok(admin,'/records/student')).rows.length>0,true);eq((await ok(admin,`/roll?class=${B}`)).students.map(s=>s.id).includes('alex'),true);
  const cap=store.db.prepare("SELECT COUNT(*) n FROM students WHERE school_id='sprout'").get().n;const m=(await ok(admin,'/records/student/mia')).record;await ok(admin,'/records/student/mia/archive',{archived:true,version:m.version});eq((await ok(admin,'/records/student')).total,cap-1);
  await ok(admin,'/summary');await ok(teacher,'/summary');await ok(cashier.c,'/cash?date=2026-10-01');eq((await O(accountant.c,'/journal?from=2026-01-01&to=2026-12-31')).status,200);
  eq((await no(400,admin,'/records/student?lang=ar',{data:{}})).error.includes('إلزامي'),true);
  // Every register opens and every feature can be switched on
  for(const x of catalog.features)if(!x.locked)await ok(admin,'/features',{scope:'school',feature:x.key,level:1});for(const id of Object.keys(catalog.entities))await ok(admin,'/records/'+id);
  for(const name of ['toString','__proto__','constructor'])await no(404,admin,'/records/'+name);
  eq((await call({...admin,csrf:'bad'},'/api/office/records/student',{data:{name:'x'}})).status,403);
  console.log('PASS: '+checks+' school-office checks.');
 }finally{server.close();store.db.close();fs.rmSync(folder,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
