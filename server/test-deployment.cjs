'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomBytes}=require('node:crypto'),{EventEmitter}=require('node:events');
const {prepare,configuration}=require('./production.cjs');
const {installShutdown}=require('./lifecycle.cjs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sprout-deploy-'));let app;
 try{
  const file=name=>path.join(dir,name),password=randomBytes(24).toString('hex');
  const env={SPROUT_TRANSPORT:'loopback-proxy',SPROUT_ORIGIN:'https://school.example.test',SPROUT_DATABASE:file('school.sqlite'),SPROUT_MFA_KEY_FILE:file('mfa.key'),SPROUT_OWNER_EMAIL:'owner@example.test',SPROUT_OWNER_PASSWORD_FILE:file('password')};
  fs.writeFileSync(env.SPROUT_MFA_KEY_FILE,randomBytes(32).toString('hex'));fs.writeFileSync(env.SPROUT_OWNER_PASSWORD_FILE,password);
  assert.equal(configuration(env).port,4182);
  assert.throws(()=>configuration({...env,SPROUT_TRANSPORT:'http'}),/transport/i);
  for(const port of ['0','-1','65536','2.5','abc'])assert.throws(()=>configuration({...env,SPROUT_PORT:port}),/port/);
  assert.throws(()=>configuration({...env,SPROUT_ORIGIN:'http://school.example.test'}),/HTTPS/);
  assert.throws(()=>configuration({...env,SPROUT_TEST_INBOX:'1'}),/loopback/);
  assert.throws(()=>configuration({...env,SPROUT_DATABASE:path.join(__dirname,'data/pilot.sqlite')}),/separate/);
  ({app}=await prepare(env));await new Promise(ok=>app.server.listen(0,'127.0.0.1',ok));
  const base='http://127.0.0.1:'+app.server.address().port;
  const headers={host:'school.example.test','x-forwarded-proto':'https','x-sprout-client-ip':'192.0.2.1',origin:env.SPROUT_ORIGIN,'content-type':'application/json'};
  const request=(url,extra={},body)=>new Promise((resolve,reject)=>{
   const req=require('node:http').request(base+url,{method:body?'POST':'GET',headers:{...headers,...extra}},res=>{
    let data='';res.on('data',chunk=>data+=chunk);res.on('end',()=>resolve(new Response(data,{status:res.statusCode,headers:Object.fromEntries(Object.entries(res.headers).map(([k,v])=>[k,Array.isArray(v)?v.join(', '):v]))})));
   });req.on('error',reject);req.end(body&&JSON.stringify(body));
  });
  assert.equal((await fetch(base+'/api/health')).status,403);
  assert.equal((await request('/api/health',{'x-forwarded-proto':'http'})).status,403);
  assert.equal((await request('/api/health',{'x-sprout-client-ip':'spoofed'})).status,403);
  assert.equal((await request('/api/health',{host:'other.example.test'})).status,403);
  assert.equal((await request('/api/health')).status,200);
  const page=await request('/');assert.match(page.headers.get('strict-transport-security'),/max-age/);
  assert.match(await page.text(),/data-production/);
  for(const url of ['/data/school.sqlite','/server/core.cjs','/.env'])assert.equal((await request(url)).status,404);
  const credentials={email:env.SPROUT_OWNER_EMAIL,password};
  assert.equal((await request('/api/login',{origin:'https://evil.example.test'},credentials)).status,403);
  const login=await request('/api/login',{},credentials);assert.equal(login.status,200);
  assert.match(login.headers.get('set-cookie'),/; Secure/);assert.match(login.headers.get('set-cookie'),/HttpOnly/);
  const challenge=await login.json();assert.equal(challenge.mfa,true);assert(challenge.setupKey);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/api/me',{cookie})).status,401);
  assert.equal(app.store.db.prepare('SELECT count(*) n FROM schools').get().n,0);
  const runtime=new EventEmitter();runtime.exit=()=>assert.fail('Shutdown timed out');
  installShutdown(app,runtime);runtime.emit('SIGTERM');
  await new Promise(ok=>app.server.once('close',ok));assert.equal(runtime.exitCode,0);app=null;
  fs.unlinkSync(env.SPROUT_OWNER_PASSWORD_FILE);
  ({app}=await prepare(env));assert.equal(app.store.db.prepare('SELECT count(*) n FROM users').get().n,1);
  console.log('PASS: proxy boundary, secure login/MFA, origin checks, private files, graceful shutdown and persistent restart.');
 }finally{
  if(app){if(app.server.listening)await new Promise(ok=>app.server.close(ok));app.store.db.close();}
  fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
