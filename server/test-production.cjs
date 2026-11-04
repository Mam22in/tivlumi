const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const https=require('node:https'),{execFileSync}=require('node:child_process'),{randomBytes}=require('node:crypto');
const {prepare}=require('./production.cjs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sprout-install-'));
 let app;
 try{
  const file=name=>path.join(dir,name),password=randomBytes(32).toString('hex');
  const env={SPROUT_ORIGIN:'https://localhost',SPROUT_DATABASE:file('school.sqlite'),SPROUT_TLS_KEY:file('key.pem'),SPROUT_TLS_CERT:file('cert.pem'),SPROUT_OWNER_EMAIL:'private@example.test',SPROUT_OWNER_PASSWORD_FILE:file('password')};
  env.SPROUT_MFA_KEY_FILE=file('mfa-key');fs.writeFileSync(env.SPROUT_MFA_KEY_FILE,randomBytes(32).toString('hex'));
  execFileSync(process.env.OPENSSL_BIN||'openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost','-keyout',env.SPROUT_TLS_KEY,'-out',env.SPROUT_TLS_CERT],{stdio:'ignore'});
  fs.writeFileSync(env.SPROUT_OWNER_PASSWORD_FILE,'short');
  await assert.rejects(prepare({...env,SPROUT_ORIGIN:'http://localhost'}),/HTTPS/);
  await assert.rejects(prepare(env),/password must/);
  assert(!fs.existsSync(env.SPROUT_DATABASE));
  fs.writeFileSync(env.SPROUT_OWNER_PASSWORD_FILE,password);
  ({app}=await prepare(env));
  const db=app.store.db;
  assert.equal(db.prepare('SELECT count(*) AS n FROM users').get().n,1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM schools').get().n,0);
  await new Promise(ok=>app.server.listen(0,'127.0.0.1',ok));
  function request(url,body,headers={}){
   return new Promise((ok,fail)=>{
    const req=https.request({hostname:'127.0.0.1',servername:'localhost',port:app.server.address().port,path:url,ca:fs.readFileSync(env.SPROUT_TLS_CERT),method:body?'POST':'GET',headers:{host:'localhost',origin:env.SPROUT_ORIGIN,'content-type':'application/json',...headers}},res=>{
     let text='';res.on('data',c=>text+=c);res.on('end',()=>ok({status:res.statusCode,text,cookie:res.headers['set-cookie']?.[0]}));
    });req.on('error',fail);req.end(body&&JSON.stringify(body));
   });
  }
  const credentials={email:env.SPROUT_OWNER_EMAIL,password};
  assert.equal((await request('/',null,{host:'wrong.test'})).status,403);
  assert.equal((await request('/api/login',credentials,{origin:'https://wrong.test'})).status,403);
  assert.equal((await request('/api/login',{email:'owner@platform.test',password:'LocalSprout!2026'})).status,401);
  const cookie=r=>({cookie:r.cookie.split(';')[0]});
  const {totp}=require('./mfa.cjs');
  assert.equal(totp(Buffer.from('12345678901234567890'),1),'287082');
  async function enroll(credentials,role){
   const login=await request('/api/login',credentials),challenge=JSON.parse(login.text);
   assert.equal(challenge.mfa,true);assert.match(login.cookie,/; Secure/);
   assert.equal((await request('/api/me',null,cookie(login))).status,401);
   const bits=[...challenge.setupKey].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
   const secret=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)));
   const code=totp(secret,Math.floor(Date.now()/30000)-1);
   assert.equal((await request('/api/mfa',{code:'invalid'},cookie(login))).status,403);
   const success=await request('/api/mfa',{code},cookie(login)),result=JSON.parse(success.text);
   assert.equal(result.dashboard.role,role);assert.equal(result.recoveryCodes.length,8);
   assert.equal((await request('/api/me',null,cookie(login))).status,401);
   assert.equal((await request('/api/me',null,cookie(success))).status,200);
   const again=await request('/api/login',credentials);assert.equal(JSON.parse(again.text).setupKey,null);
   assert.equal((await request('/api/mfa',{code},cookie(again))).status,403);
   const repeat=await request('/api/mfa',{code:totp(secret,Math.floor(Date.now()/30000))},cookie(again));assert.equal(JSON.parse(repeat.text).dashboard.role,role);
   const fallback=await request('/api/login',credentials);
   const recovered=await request('/api/mfa',{code:result.recoveryCodes[0]},cookie(fallback));
   assert.equal(JSON.parse(recovered.text).dashboard.role,role);
   const last=await request('/api/login',credentials);
   assert.equal((await request('/api/mfa',{code:result.recoveryCodes[0]},cookie(last))).status,403);
   return {success,result};
  }
  const owner=await enroll(credentials,'owner');
  const school=await request('/api/schools',{name:'Test school',adminName:'Test admin',email:'admin@example.test',plan:'starter',extraTeachers:0,curriculum:false,csrf:owner.result.dashboard.csrf},cookie(owner.success));
  assert.equal(school.status,201);await enroll({email:'admin@example.test',password:JSON.parse(school.text).password},'admin');
  await new Promise(ok=>app.server.close(ok));db.close();app=null;
  fs.unlinkSync(env.SPROUT_OWNER_PASSWORD_FILE);({app}=await prepare(env));
  assert.equal(app.store.db.prepare('SELECT count(*) AS n FROM users').get().n,2);
  const foreign=file('foreign.sqlite'),foreignDb=new (require('node:sqlite').DatabaseSync)(foreign);foreignDb.exec('CREATE TABLE sample(id)');foreignDb.close();
  await assert.rejects(prepare({...env,SPROUT_DATABASE:foreign}),/unrecognized/);
  console.log('Clean HTTPS installation, rejection cases, owner login and restart passed.');
 }finally{if(app){if(app.server.listening)await new Promise(ok=>app.server.close(ok));app.store.db.close();}fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
