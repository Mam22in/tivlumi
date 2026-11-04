const {createApp}=require('./server.cjs'),assert=require('node:assert/strict');
(async()=>{const {store,server}=createApp(':memory:');try{await store.seed();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let count=0;
async function call(c,path,body,status=200){const r=await fetch(base+'/api'+path,{method:body?'POST':'GET',headers:{Origin:base,'Content-Type':'application/json',Cookie:c.cookie||''},body:body?JSON.stringify({csrf:c.csrf,...body}):undefined});const d=await r.json();assert.equal(r.status,status,path+': '+(d.error||''));count++;if(r.headers.has('set-cookie'))c.cookie=r.headers.get('set-cookie').split(';')[0];if(d.csrf)c.csrf=d.csrf;return d;}
async function login(email){const c={};await call(c,'/login',{email,password:'LocalSprout!2026'});return c;}
const admin=await login('admin@sprout.test'),teacher=await login('teacher@sprout.test'),student=await login('student@sprout.test'),other=await login('admin@willow.test'),owner=await login('owner@platform.test');
const catalog=await call(admin,'/curriculum');assert.equal(catalog.packs.length,2);assert(!JSON.stringify(catalog).includes('solution'));await call(teacher,'/curriculum');await call(student,'/curriculum',null,403);await call(other,'/curriculum',null,403);
const pack={pack:'robot-rescue',version:1},imp='/curriculum/import';await call(other,imp,pack,403);await call(teacher,imp,pack,403);await call(admin,imp,{...pack,version:99},404);await call(admin,imp,{...pack,csrf:'bad'},403);
for(const p of catalog.packs){
const spec={pack:p.id,version:p.version},c=await call(admin,imp,spec);assert(c.changed);assert.equal((await call(admin,imp,spec)).id,c.id);
const draft=(await call(admin,'/me')).courses.find(x=>x.id===c.id);assert(!draft.published&&draft.licensed);assert.deepEqual(draft.lessons.map(l=>l.title),p.lessons.map(l=>l.title));const lesson='/lessons/'+draft.lessons[0].id;
await call(teacher,lesson,null,404);await call(student,lesson,null,404);await call(admin,'/curriculum/publish',{course:c.id},409);
await call(admin,'/curriculum/assign',{course:c.id,teacher:'willow-teacher'},400);await call(admin,'/curriculum/assign',{course:c.id,teacher:'sprout-teacher'});await call(teacher,lesson);await call(teacher,'/curriculum/publish',{course:c.id},403);
await call(admin,'/curriculum/publish',{course:c.id});await call(student,lesson,null,404);
const info=(await call(admin,'/me')).accounts.find(x=>x.id==='sprout-student');await call(admin,'/members/sprout-student/assignments',{version:info.version,courseIds:[...info.courseIds,c.id]});
for(const l of draft.lessons){const staff=await call(teacher,'/lessons/'+l.id),safe=await call(student,'/lessons/'+l.id);assert(!safe.solution);assert((await call(student,'/lessons/'+l.id+'/attempts',{code:staff.solution},201)).passed);}
await call(owner,'/schools/sprout',{active:true,curriculum:false});await call(student,lesson,null,403);await call(admin,'/curriculum/publish',{course:c.id},403);await call(owner,'/schools/sprout',{active:true,curriculum:true});
await call(owner,'/schools/willow',{active:true,curriculum:true});await call(other,'/curriculum/publish',{course:c.id},404);await call(other,'/curriculum/assign',{course:c.id,teacher:'willow-teacher'},404);await call(owner,'/schools/willow',{active:true,curriculum:false});
}
console.log('PASS: '+count+' curriculum HTTP checks; both packs completed draft, assignment, publication and student exercise validation.');}finally{server.close();store.db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
