const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
function runRecovery(action,pass,archive,destination,source){
 const output=execFileSync(process.execPath,[path.join(__dirname,'portable-recovery.cjs'),action,archive||'-','--production',destination],{input:pass.toString('base64'),encoding:'utf8',env:{...process.env,SPROUT_DATABASE:source}});
 return JSON.parse(output);
}
module.exports=async function drill({dir,file,env,origin,app,browser,first,second,admin,owner,password,adminPassword,auth,generate,delay,stopSource}){
 const month='2025-06',school=app.store.db.prepare('SELECT id FROM schools').get().id;
 async function api(page,route,body){
  const result=await page.evaluate(async({route,body})=>{
   const csrf=body&&(await(await fetch('/api/me')).json()).csrf;
   const response=await fetch('/api'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,csrf})}:{});
   if(!response.ok)throw Error(route+' returned '+response.status);return response.json();
  },{route,body});
  return result;
 }
 const source=app.store.db;
 source.prepare('INSERT INTO courses VALUES(?,?,?,?,?)').run(school,'garden','Garden Robotics',0,1);
 source.prepare('INSERT INTO lessons VALUES(?,?,?,?,?,?,?)').run(school,'lamp','garden','Light the garden','Switch on the lamp','', 'say("Light")');
 const pupil=await api(second.page,'/members',{role:'student',name:'Robin Reed',email:'robin@example.test',courseIds:['garden']});
 const child=source.prepare('SELECT student_id FROM memberships WHERE id=?').get(pupil.id).student_id;
 const parent=await api(second.page,'/members',{role:'parent',name:'River Reed',email:'river@example.test',studentIds:[child]});
 source.prepare('INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?)').run('garden-attempt',school,child,'lamp',1,'say("Light")',1,month+'-10T12:00:00Z');
 async function signIn(email,pass){
  const page=await browser.newPage({ignoreHTTPSErrors:true});await page.addInitScript(()=>localStorage.setItem('tivlumi-language','en'));page.setDefaultTimeout(12000);await page.goto(origin);
  await page.locator('#email').fill(email);await page.locator('#password').fill(pass);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();return page;
 }
 const parentPage=await signIn(parent.email,parent.password);await parentPage.locator('#logout').waitFor();
 await api(parentPage,'/progress-snapshots',{child,month,timeZone:'UTC'});
 const route='/progress-snapshots?child='+child+'&month='+month;
 const before=await api(parentPage,route);assert.equal(before.activities.length,1);
 source.prepare("UPDATE courses SET title='After snapshot' WHERE school_id=? AND id='garden'").run(school);
 const exportTime=new Date();
 async function reportImages(page){
  await page.clock.setFixedTime(exportTime);
  await page.evaluate(()=>{
   window.printedText=[];const draw=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.printedText.push(text);return draw.call(this,text,...args);};
  });
  await page.locator('[data-section="reports"]').click();await page.locator('[data-report="progress"]').click();
  await page.locator('[data-snapshot="'+month+'"]').waitFor();console.log('Archived report found in browser.');const download=page.waitForEvent('download',{timeout:20000});await page.locator('[data-snapshot="'+month+'"]').click();
  let pdf;try{pdf=await download;}catch(e){throw Error('PDF download failed: '+await page.locator('#message').innerText()+' '+await page.locator('#archive-status').innerText());}assert.equal(pdf.suggestedFilename(),'tivlumi-snapshot-'+child+'-'+month+'.pdf');
  const bytes=fs.readFileSync(await pdf.path());
  const lib=require('../dist/assets/vendor/pdf-lib.min.js'),doc=await lib.PDFDocument.load(bytes);
  const text=await page.evaluate(()=>window.printedText.join(' '));for(const term of ['Robin Reed','Garden Robotics','Light the garden','2025'])assert(text.includes(term),'Missing printed report field: '+term);
  assert(!text.includes('After snapshot'));
  const prefix=file('render-'+randomBytes(4).toString('hex'));require('node:child_process').execFileSync('pdftoppm',['-r','100',await pdf.path(),prefix]);
  const pages=doc.getPageCount();assert.equal(pages,1);return {pages,text,pixels:fs.readFileSync(prefix+'-1.ppm')};
 }
 const originalPdf=await reportImages(parentPage);
 const oldCookie=await parentPage.context().cookies();
 const passphrase=randomBytes(32),saved=runRecovery('Backup',passphrase,null,file('backup-storage'),env.SPROUT_DATABASE);
 const keyCopy=file('separate-key-backup');fs.copyFileSync(env.SPROUT_MFA_KEY_FILE,keyCopy);
 await parentPage.close();await second.context.close();await stopSource();
 fs.unlinkSync(env.SPROUT_DATABASE);fs.unlinkSync(env.SPROUT_MFA_KEY_FILE);fs.unlinkSync(env.SPROUT_OWNER_PASSWORD_FILE);
 const root=file('fresh-install'),server=path.join(root,'server');fs.mkdirSync(server,{recursive:true});
 for(const name of fs.readdirSync(__dirname)){
  if(name.endsWith('.cjs')||name==='schema.sql'||name==='curriculum-v1.json'||name==='public')fs.cpSync(path.join(__dirname,name),path.join(server,name),{recursive:true});
 }
 fs.mkdirSync(path.join(root,'dist'),{recursive:true});fs.cpSync(path.resolve(__dirname,'../dist/assets'),path.join(root,'dist/assets'),{recursive:true});
 const copy=runRecovery('Restore',passphrase,saved.archive,path.join(root,'private-recovery'),env.SPROUT_DATABASE);passphrase.fill(0);
 const newKey=path.join(root,'mfa-key');fs.copyFileSync(keyCopy,newKey);
 const settings={...env,SPROUT_DATABASE:copy.restoredCopy,SPROUT_MFA_KEY_FILE:newKey};
 delete settings.SPROUT_OWNER_EMAIL;delete settings.SPROUT_OWNER_PASSWORD_FILE;
 const {app:restored}=await require(path.join(server,'production.cjs')).prepare(settings);
 try{
  await new Promise(ok=>restored.server.listen(Number(new URL(origin).port),'127.0.0.1',ok));
  const stale=await browser.newPage({ignoreHTTPSErrors:true});await stale.addInitScript(()=>localStorage.setItem('tivlumi-language','en'));await stale.context().addCookies(oldCookie);await stale.goto(origin);
  assert.equal(await stale.evaluate(async()=>(await fetch('/api/me')).status),401);await stale.close();
  await delay(30500-Date.now()%30000);
  for(const [email,pass,key,role] of [[owner,password,first.setupKey,'Platform Owner'],[admin,adminPassword,second.setupKey,'School Admin']]){
   const page=await signIn(email,pass);await page.locator('#factor').waitFor();assert.equal(await page.locator('.pilot-login pre').count(),0);
   await auth.locator('input').fill(key);await auth.clock.setFixedTime(new Date());await page.locator('#factor').fill(await generate());await page.getByRole('button',{name:'Verify',exact:true}).click();
   await page.locator('#logout').waitFor();assert((await page.locator('.pilot-session').innerText()).includes(role));await page.close();
   console.log('Restored sign-in passed for '+role+' using original authenticator.');
  }
  const page=await signIn(parent.email,parent.password);await page.locator('#logout').waitFor();assert.deepEqual(await api(page,route),before);
  const pdf=await reportImages(page);assert.equal(pdf.text,originalPdf.text);assert.equal(pdf.pages,originalPdf.pages);assert.equal(pdf.pixels.length,originalPdf.pixels.length);
  let changed=0;for(let i=0;i<pdf.pixels.length;i++)if(Math.abs(pdf.pixels[i]-originalPdf.pixels[i])>3)changed++;
  assert(changed/pdf.pixels.length<0.001,'Rendered PDF differs materially');
  console.log('Restored PDF matched original rendered pages ('+pdf.pages+'). Saved snapshot matched. Old session rejected.');
 }finally{restored.server.closeAllConnections();await new Promise(ok=>restored.server.close(ok));restored.store.db.close();}
};
