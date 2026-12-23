const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomBytes}=require('node:crypto'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {prepare}=require('./production.cjs');
const {chromium}=require('playwright');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Independent offline authenticator. The secret lives only in this page's memory.
const authenticator=`<!doctype html><title>Offline test authenticator</title>
<label>Setup key <input id="key" autocomplete="off"></label><button>Generate code</button><output></output>
<script>
document.querySelector('button').onclick=async()=>{
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
 const bits=[...document.querySelector('input').value].map(c=>alphabet.indexOf(c).toString(2).padStart(5,'0')).join('');
 const secret=Uint8Array.from(bits.match(/.{8}/g),b=>parseInt(b,2));
 const key=await crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const counter=new DataView(new ArrayBuffer(8));counter.setBigUint64(0,BigInt(Math.floor(Date.now()/30000)));
 const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter.buffer));
 const offset=mac.at(-1)&15;
 const value=(new DataView(mac.buffer).getUint32(offset)&0x7fffffff)%1000000;
 document.querySelector('output').textContent=String(value).padStart(6,'0');
};
</script>`;
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sprout-browser-mfa-')),file=name=>path.join(dir,name);
 let app,browser;
 try{
  const net=require('node:net'),probe=net.createServer();
  await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));const port=probe.address().port;
  await new Promise(ok=>probe.close(ok));
  const origin='https://127.0.0.1:'+port,owner='owner@example.test',admin='admin@example.test',password=randomBytes(30).toString('hex');
  fs.mkdirSync(file('data'));
  const env={SPROUT_ORIGIN:origin,SPROUT_DATABASE:file('data/school-production.sqlite'),SPROUT_TLS_KEY:file('key.pem'),SPROUT_TLS_CERT:file('cert.pem'),SPROUT_OWNER_EMAIL:owner,SPROUT_OWNER_PASSWORD_FILE:file('password'),SPROUT_MFA_KEY_FILE:file('mfa-key')};
  fs.writeFileSync(env.SPROUT_OWNER_PASSWORD_FILE,password);fs.writeFileSync(env.SPROUT_MFA_KEY_FILE,randomBytes(32).toString('hex'));
  execFileSync(process.env.OPENSSL_BIN||'openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',env.SPROUT_TLS_KEY,'-out',env.SPROUT_TLS_CERT],{stdio:'ignore'});
  ({app}=await prepare(env));await new Promise(ok=>app.server.listen(port,'127.0.0.1',ok));
  fs.writeFileSync(file('authenticator.html'),authenticator);
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-proxy-server','--disable-background-networking','--disable-sync','--disable-extensions','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const auth=await browser.newPage();await auth.goto(pathToFileURL(file('authenticator.html')).href);
  async function generate(){
   await auth.locator('output').evaluate(el=>el.textContent='');await auth.getByRole('button').click();
   await auth.waitForFunction(()=>document.querySelector('output').textContent.length===6);return auth.locator('output').innerText();
  }
  // RFC 6238 test vector at 59 seconds, truncated to the six digits used here.
  await auth.clock.setFixedTime(new Date(59000));await auth.locator('input').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(await generate(),'287082');
  async function exercise(email,pass,role){
   const context=await browser.newContext({ignoreHTTPSErrors:true});await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   await context.addInitScript(()=>localStorage.setItem('tivlumi-language','en'));const page=await context.newPage();page.setDefaultTimeout(10000);await page.goto(origin);
   async function signIn(){await page.locator('#email').fill(email);await page.locator('#password').fill(pass);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.locator('#factor').waitFor();}
   async function verify(code){await page.locator('#factor').fill(code);await page.getByRole('button',{name:'Verify',exact:true}).click();}
   async function dashboard(){await page.locator('#logout').waitFor();assert((await page.locator('.pilot-session').innerText()).includes(role));}
   await signIn();assert.equal(await page.locator('#logout').count(),0);
   const setupKey=await page.locator('.pilot-login pre').innerText();await auth.locator('input').fill(setupKey);
   await auth.clock.setFixedTime(new Date());await verify(await generate());
   const recovery=(await page.locator('section:has-text("Save your recovery codes") pre').innerText()).split('\n');
   assert.equal(new Set(recovery).size,8);await page.getByRole('button',{name:'I saved my codes'}).click();await dashboard();
   if(process.argv.includes('--restore'))return {context,page,setupKey};
   await page.locator('#logout').click();await signIn();
   await delay(30500-Date.now()%30000);await auth.clock.setFixedTime(new Date());await verify(await generate());await dashboard();
   await page.locator('#logout').click();await signIn();await verify(recovery[0]);await dashboard();
   await page.locator('#logout').click();await signIn();await verify(recovery[0]);await page.getByText('Invalid or already used code.',{exact:true}).waitFor();
   assert.equal(await page.locator('#logout').count(),0);await verify(recovery[1]);await dashboard();
   console.log(role+': enrolled, signed in with fresh authenticator code, used recovery and rejected replay.');
   return {context,page,setupKey};
  }
  const first=await exercise(owner,password,'Platform Owner'),page=first.page;
  await page.locator('#create-school').click();await page.locator('#school-name').fill('Browser Test School');await page.locator('#school-admin-name').fill('Test Admin');await page.locator('#school-admin-email').fill(admin);
  await page.getByRole('button',{name:'Create school and admin'}).click();
  const adminPassword=await page.locator('#school-ready-password').inputValue();await first.context.close();
  const second=await exercise(admin,adminPassword,'School Admin');
  if(process.argv.includes('--restore')){
   await require('./test-restore-workflow.cjs')({dir,file,env,origin,app,browser,first,second,admin,owner,password,adminPassword,auth,generate,delay,
    stopSource:async()=>{await new Promise(ok=>app.server.close(ok));app.store.db.close();app=null;}
   });
  }
 }finally{if(browser)await browser.close();if(app){if(app.server.listening)await new Promise(ok=>app.server.close(ok));app.store.db.close();}fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error.name+': '+error.message.split('Call log:')[0]);process.exitCode=1;});
