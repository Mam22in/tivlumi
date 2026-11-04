'use strict';
const {createApp}=require('./server.cjs'),assert=require('node:assert/strict');
(async()=>{const {store,server}=createApp(':memory:');try{
 await store.seed();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;let checks=0;
 async function req(c,path,body,status=200){const r=await fetch(base+'/api'+path,{method:body?'POST':'GET',headers:{Origin:base,'Content-Type':'application/json',Cookie:c.cookie||''},body:body?JSON.stringify({csrf:c.csrf,...body}):undefined});const d=await r.json();assert.equal(r.status,status,path+': '+(d.error||''));checks++;if(r.headers.has('set-cookie'))c.cookie=r.headers.get('set-cookie').split(';')[0];if(d.csrf)c.csrf=d.csrf;return d;}
 async function login(email,password='LocalSprout!2026'){const c={};await req(c,'/login',{email,password});return c;}
 const admin=await login('admin@sprout.test'),foreign=await login('admin@willow.test'),teacher=await login('teacher@sprout.test');
 const password='Only a fixture password 1!',changed='Only a fixture password 2!';
 const use=(token,p=password,status=200)=>req({},'/account-links/redeem',{token,password:p},status);
 for(const role of ['teacher','parent']){
 const data={role,name:'Fixture '+role,email:role+'@invites.test',studentIds:['alex'],courseIds:role==='teacher'?['hello']:[]};
 await req(teacher,'/invitations',data,403);await req(admin,'/invitations',{...data,csrf:'bad'},403);
 const invite=await req(admin,'/invitations',data,201);assert(!invite.password&&invite.purpose==='invite');
 const path='/members/'+invite.id+'/access-link',revoke='/members/'+invite.id+'/revoke-invite';
 const state=async()=> (await req(admin,'/me')).accounts.find(a=>a.id===invite.id).invitation;
 const first=await state();assert.equal(first.status,'pending');assert.equal(first.expiresAt,invite.expiresAt);
 const replacement=await req(admin,path,{});await req(admin,revoke,{revision:first.revision},409);
 const current=await state();await req(foreign,revoke,{revision:current.revision},404);await req(teacher,revoke,{revision:current.revision},403);
 await req(admin,revoke,{revision:current.revision,csrf:'bad'},403);await req(admin,revoke,{revision:current.revision});assert.equal((await state()).status,'revoked');
 await use(replacement.token,password,400);await req(admin,revoke,{revision:current.revision},409);

 await req(foreign,path,{},404);await req({},path,{},401);await req(admin,'/invitations',data,409);
 await use(invite.token,'short',400);const renewed=await req(admin,path,{});await use(invite.token,password,400);
 store.db.prepare('UPDATE account_links SET expires_at=? WHERE member_id=?').run(Date.now()-1,invite.id);await use(renewed.token,password,400);assert.equal((await state()).status,'expired');
 const valid=await req(admin,path,{});assert.equal(valid.purpose,'invite');assert.equal(store.db.prepare('SELECT token_hash FROM account_links WHERE member_id=?').get(invite.id).token_hash,require('crypto').createHash('sha256').update(valid.token).digest('hex'));
 await use(valid.token);await use(valid.token,password,400);const user=await login(data.email,password);const me=await req(user,'/me');assert.equal(me.role,role);assert.equal(me.students[0].id,'alex');
 const reset=await req(admin,path,{});assert.equal(reset.purpose,'reset');assert.equal((await state()).status,'accepted');assert((await state()).acceptedAt);await req(admin,revoke,{revision:current.revision},409);await req(user,'/me');
 const claims=await Promise.all([changed,changed].map(async pw=>{const r=await fetch(base+'/api/account-links/redeem',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({token:reset.token,password:pw})});return r.status;}));assert.deepEqual(claims.sort(),[200,400]);
 await req(user,'/me',null,401);await req({},'/login',{email:data.email,password},401);await login(data.email,changed);
 const disabled=await req(admin,path,{});await req(admin,'/members/'+invite.id,{active:false});await req(admin,'/members/'+invite.id,{active:true});await use(disabled.token,password,400);
 }
 await req(admin,'/members/sprout-admin/access-link',{},404);await req(admin,'/invitations',{role:'student'},400);
 // An additional membership makes school-admin password recovery unsafe for the global identity.
 store.db.prepare('INSERT INTO memberships VALUES(?,?,?,?,?,1)').run('shared-check','willow','sprout-teacher','parent',null);
 await req(admin,'/members/sprout-teacher/access-link',{},404);
 console.log('PASS: '+checks+' HTTP checks plus concurrent redemption, token hashing and assignment checks.');
 }finally{server.close();store.db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
