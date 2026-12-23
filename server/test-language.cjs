// Every fixed text on the sign-in and classroom pages must exist in French and Arabic.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./public/app-text.js');require('./public/i18n.js');
const words=globalThis.AppText,Tr=globalThis.Tr,here=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
// Reads Tr`…` and Tr('…') out of a script, following templates nested inside values.
function texts(source){
 const found=[];
 const template=i=>{let out='',n=0;for(;;i++){const c=source[i];if(c==='`')return [i+1,out];if(c==='\\'){out+=eval('`'+c+source[++i]+'`');continue;}if(c==='$'&&source[i+1]==='{'){out+='\u0001'+n+++'\u0002';i=code(i+2,'}')-1;continue;}out+=c;}};
 const quoted=i=>{const start=i,q=source[i++];while(source[i]!==q)i+=source[i]==='\\'?2:1;return [i+1,eval(source.slice(start,i+1))];};
 function code(i,end){
  for(let depth=0;i<source.length;){const c=source[i];
   if(source.startsWith('//',i)&&source[i-1]!==':'&&source[i-1]!=='\\'){i=source.indexOf('\n',i);continue;}
   if(c==='/'&&/[(,=:[!&|?{};]/.test(source[i-1])&&source[i+1]!=='/'){let set=false;for(i++;source[i]!=='/'||set;i++){if(source[i]==='\\')i++;else if(source[i]==='[')set=true;else if(source[i]===']')set=false;}i++;continue;}
   if(c==='`'){const tagged=source.slice(i-2,i)==='Tr',[next,out]=template(i+1);if(tagged)found.push(out);i=next;continue;}
   if(c==="'"||c==='"'){const called=source.slice(i-3,i)==='Tr(',[next,out]=quoted(i);if(called)found.push(out);i=next;continue;}
   if(c===end&&!depth)return i+1;if(c==='{')depth++;if(c==='}')depth--;i++;}
  return i;
 }
 code(0);return found;
}
const scripts=['app','progress','reports','curriculum','lesson-types','course-import','access'],used=scripts.flatMap(f=>texts(here('public/'+f+'.js')));
used.push(...here('../dist/assets/attendance-pdf.js').matchAll(/say\('([^']+)'/g).map(m=>m[1]));
for(const page of ['index','access']){const html=here('public/'+page+'.html');used.push(/<title>(.*?)<\/title>/.exec(html)[1],html.slice(html.indexOf('<body')).replace(/<select.*?<\/select>/gs,''));}
// Words built from codes, and messages the server writes in English.
used.push('Overview','Courses','Curriculum','Calendar','Attendance','Reports','Activities','Notifications','Accounts','Schools','Audit','Present','Absent','Unmarked','Students','Teachers','Active','Unavailable','Expired','Create','Edit','Archive','Restore','Export','Lesson completed by student','Course review requested','Course approved and published','A teacher has submitted this course for your review.','Your course is approved and published.');
for(const m of here('core.cjs').slice(here('core.cjs').indexOf('function exerciseNotifications')).matchAll(/(?:title|message):[^,{}]*?(?:\?|:|\+)('[A-Z ][^']+')(?::('[A-Z][^']+'))?/g))for(const t of m.slice(1))if(t)used.push(t[1]===' '?'{0}'+t.slice(1,-1):t.slice(1,-1));
for(const m of here('extract-course.py').matchAll(/(?:ValueError|warnings\.append)\('([^']+)'\)/g))used.push(m[1]);
for(const m of here('../dist/assets/sprout-engine.js').matchAll(/Error\(['`]([^'`]+)['`]\)/g))used.push(m[1].replace(/\$\{[^}]+\}/g,'{0}'));
for(const f of ['core','server','mfa','curriculum','lesson-types','course-import','recurrence','attendance-report','progress-report','snapshots','local-mail'])for(const m of here(f+'.cjs').matchAll(/(?:fail\(\d+,|ApiError\(\d+,|invalid\()'((?:[^'\\]|\\.)*)'(\+)?/g))if(!m[2])used.push(m[1].replace(/\\'/g,"'"));
for(const f of ['core','local-mail','curriculum','mfa','snapshots','course-import','server','office/engine','office/finance','office/academics','office/payroll'].filter(f=>fs.existsSync(path.join(__dirname,f+'.cjs'))))for(const m of here(f+'.cjs').matchAll(/audit\([^,]*(?:\{[^}]*\})?,([^;]*?)\);/g))for(const a of m[1].matchAll(/'([a-z]+(?:-[a-z]+)+)'/g))used.push(a[1].replaceAll('-',' '));
for(const x of ['import','assign','publish'])used.push('curriculum '+x);used.push('issue invite link','issue reset link','mark attendance present','mark attendance absent','mark attendance unmarked','privacy export');
if(process.argv[2]==='list'){for(const t of used)Tr(t);console.log([...Tr.missing].join('\n'));process.exit();}
Tr.use('fr');for(const t of used)Tr(t);
assert.deepEqual([...Tr.missing],[],'texts without a translation');
let checks=used.length;
for(const [key,entry] of Object.entries(words)){
 assert(Array.isArray(entry)&&entry.length===2&&entry.every(t=>typeof t==='string'&&t.trim()),key);
 assert(/[\u0600-\u06ff]/.test(entry[1]),'Arabic missing: '+key);
 for(const text of entry){assert(!/[<>]/.test(text.replace(/<br>/g,'')),'markup in: '+key);for(const m of text.matchAll(/\{(\d+)\}/g))assert(key.includes(m[0]),'unknown value in: '+key);}
 checks+=3;
}
// Names and work written by people are never translated, even when they equal a fixed word.
Tr.use('ar');const name='Student';assert.equal(Tr`<p>${name}</p>`,'<p>Student</p>');assert.notEqual(Tr('Student'),'Student');
assert.match(Tr.server('The students capacity is full. Disable an unused account or ask the Platform Owner to increase the school’s plan.'),/[\u0600-\u06ff]/);
Tr.use('en');assert.equal(Tr`<p title="Student">Student ${1}</p>`,'<p title="Student">Student 1</p>');
console.log('PASS: '+(checks+4)+' language checks for the sign-in and classroom pages.');
