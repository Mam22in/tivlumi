const assert=require('node:assert/strict');
const {createApp}=require('./server.cjs');
const {chromium}=require('playwright');
(async()=>{
 const {store,server}=createApp(':memory:');let browser;
 try{
  await store.seed();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const origin='http://127.0.0.1:'+server.address().port;
  async function req(session,route,body,status=200){
   const response=await fetch(origin+'/api'+route,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',Cookie:session.cookie||''},body:body?JSON.stringify({...body,csrf:session.csrf}):undefined});
   assert.equal(response.status,status,route);
   const result=await response.json();if(response.headers.has('set-cookie'))session.cookie=response.headers.get('set-cookie').split(';')[0];if(result.csrf)session.csrf=result.csrf;return result;
  }
  const admin={},foreign={},teacher={};
  for(const [s,email] of [[admin,'admin@sprout.test'],[foreign,'admin@willow.test'],[teacher,'teacher@sprout.test']])await req(s,'/login',{email,password:'LocalSprout!2026'});
  const messages=async()=> (await req(admin,'/local-inbox')).messages;
  await req({},'/local-inbox',null,401);await req(teacher,'/local-inbox',null,403);
  await req(admin,'/local-inbox',{fail:true});
  const invite=await req(admin,'/invitations',{name:'New Parent',email:'new-parent@example.test',role:'parent',studentIds:['alex']},201);
  let message=(await messages())[0];assert.equal(message.status,'failed');assert.equal(message.url,null);
  await req(foreign,'/local-inbox/retry',{id:message.id},404);
  assert.equal((await req(foreign,'/local-inbox')).messages.length,0);
  await req(admin,'/local-inbox/retry',{id:message.id});assert.equal((await messages())[0].attempts,2);
  await req(admin,'/local-inbox',{fail:false});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-sync','--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext();await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await context.addInitScript(()=>localStorage.setItem('tivlumi-language','en'));const page=await context.newPage();page.setDefaultTimeout(10000);await page.goto(origin);
  await page.locator('#email').fill('admin@sprout.test');await page.locator('#password').fill('LocalSprout!2026');await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.locator('[data-section="inbox"]').click();await page.getByRole('button',{name:'Retry delivery'}).click();
  await page.getByRole('link',{name:'Open account link'}).waitFor();
  message=(await messages())[0];assert.equal(message.attempts,3);assert.equal(message.expiresAt,invite.expiresAt);assert.equal(message.url,origin+'/access#'+invite.token);
  await req(admin,'/local-inbox/retry',{id:message.id});assert.equal((await messages())[0].attempts,3);
  assert(message.text.includes('New Parent')&&message.subject.includes('Tivlumi'));
  const account=await browser.newPage();await account.addInitScript(()=>localStorage.setItem('tivlumi-language','en'));account.setDefaultTimeout(10000);
  await account.goto(message.url);
  await account.locator('input[type=password]').first().fill('New parent password 123!');
  // The form has password and confirmation fields.
  const fields=account.locator('input[type=password]');if(await fields.count()>1)await fields.nth(1).fill('New parent password 123!');
  await account.locator('form button').click();
  await account.getByText('Password saved.',{exact:false}).waitFor();
  await req({},'/account-links/redeem',{token:invite.token,password:'Second password 123!'},400);
  assert.equal((await messages())[0].url,null);
  const recovery=await req(admin,'/members/'+invite.id+'/access-link',{});
  assert.equal(recovery.purpose,'reset');
  const resetMail=(await messages()).find(m=>m.url===origin+'/access#'+recovery.token);assert(resetMail.subject.startsWith('Reset'));
  await account.goto(resetMail.url);await fields.first().fill('Recovered parent password 123!');if(await fields.count()>1)await fields.nth(1).fill('Recovered parent password 123!');await account.locator('form button').click();await account.getByText('Password saved.',{exact:false}).waitFor();
  await req({},'/login',{email:'new-parent@example.test',password:'Recovered parent password 123!'});
  await req({},'/account-links/redeem',{token:recovery.token,password:'Second password 123!'},400);
  await req(admin,'/local-inbox',{fail:true});
  const expired=await req(admin,'/members/'+invite.id+'/access-link',{});
  const failed=(await messages()).find(m=>m.status==='failed');
  store.db.prepare('UPDATE account_links SET expires_at=? WHERE member_id=?').run(Date.now()-1000,invite.id);
  await req(admin,'/local-inbox/retry',{id:failed.id});
  assert.equal((await messages()).find(m=>m.id===failed.id).status,'cancelled');
  await req({},'/account-links/redeem',{token:expired.token,password:'Expired password 123!'},400);
  await page.reload();await page.locator('[data-section="inbox"]').click();await page.getByText(/^Link expired · Expires/).waitFor();
  await account.goto(origin+'/access#'+expired.token);await fields.first().fill('Expired password 123!');await fields.nth(1).fill('Expired password 123!');await account.locator('form button').click();await account.getByText('This link is invalid, expired or already used.',{exact:false}).waitFor();
  await account.goto(origin+'/access#'+recovery.token);await fields.first().fill('Used password 123!');await fields.nth(1).fill('Used password 123!');await account.locator('form button').click();await account.getByText('This link is invalid, expired or already used.',{exact:false}).waitFor();
  const pending=await req(admin,'/invitations',{name:'New Teacher',email:'new-teacher@example.test',role:'teacher',studentIds:['alex'],courseIds:['hello']},201);
  const pendingMail=(await messages()).find(m=>m.recipient==='new-teacher@example.test');
  const identity=await req(admin,'/me'),revision=identity.accounts.find(a=>a.id===pending.id).invitation.revision;
  await req(admin,'/members/'+pending.id+'/revoke-invite',{revision});
  await req(admin,'/local-inbox/retry',{id:pendingMail.id});assert.equal((await messages()).find(m=>m.id===pendingMail.id).status,'cancelled');
  const superseded=await req(admin,'/members/'+invite.id+'/access-link',{}),oldMail=(await messages()).find(m=>m.recipient==='new-parent@example.test'&&m.linkStatus==='active');
  await req(admin,'/members/'+invite.id+'/access-link',{});
  await req(admin,'/local-inbox/retry',{id:oldMail.id});assert.equal((await messages()).find(m=>m.id===oldMail.id).status,'cancelled');
  await req({},'/account-links/redeem',{token:superseded.token,password:'Replaced password 123!'},400);
  // Stage due times in the fixture so the actual background worker can process a mixed batch.
  const freshInvite=async email=>req(admin,'/invitations',{name:'Retry teacher',email,role:'teacher',courseIds:['hello'],studentIds:['alex']},201);
  const activeInvite=await freshInvite('retry-invite@example.test');
  const expiredInvite=await freshInvite('expired-invite@example.test');
  const usedReset=await req(admin,'/members/'+invite.id+'/access-link',{});
  await useOnce(usedReset);
  async function useOnce(link){await req({},'/account-links/redeem',{token:link.token,password:'Single use password 123!'});}
  const activeReset=await req(admin,'/members/sprout-parent/access-link',{});
  const byToken=token=>store.db.prepare('SELECT * FROM local_mail WHERE token=?').get(token);
  for(const link of [activeInvite,expiredInvite,usedReset,activeReset]){
   const row=byToken(link.token);assert.equal(row.status,'failed');assert.equal(row.attempts,1);
   assert.equal(row.next_retry-row.created_at>=30000,true);
  }
  store.db.prepare('UPDATE account_links SET expires_at=? WHERE member_id=?').run(Date.now()-1,expiredInvite.id);
  await req(admin,'/local-inbox',{fail:false});
  store.mail.runDue();assert.equal(byToken(activeInvite.token).attempts,1);
  store.db.prepare('UPDATE local_mail SET next_retry=? WHERE next_retry IS NOT NULL').run(Date.now()-1);
  for(let i=0;i<80&&byToken(activeInvite.token).status==='failed';i++)await new Promise(resolve=>setTimeout(resolve,100));
  for(const link of [activeInvite,activeReset]){
   const row=byToken(link.token);assert.equal(row.status,'delivered');assert.equal(row.attempts,2);assert.equal(row.next_retry,null);
  }
  for(const link of [expiredInvite,usedReset]){
   const row=byToken(link.token);assert.equal(row.status,'cancelled');assert.equal(row.attempts,1);assert.equal(row.delivered_at,null);assert.equal(row.next_retry,null);
  }
  await req(admin,'/local-inbox',{fail:true});
  const capped=await freshInvite('cap@example.test'),due=()=>store.db.prepare('UPDATE local_mail SET next_retry=? WHERE token=?').run(Date.now()-1,capped.token);
  for(const seconds of [120,600,0]){
   const start=Date.now();due();store.mail.runDue();
   const row=byToken(capped.token);if(seconds)assert(row.next_retry>=start+seconds*1000);else assert.equal(row.next_retry,null);
  }
  assert.equal(byToken(capped.token).attempts,4);
  await page.locator('#refresh-inbox').click();await page.getByText('Automatic retries finished',{exact:false}).first().waitFor();
  await req(admin,'/local-inbox',{fail:false});await req(admin,'/local-inbox/retry',{id:byToken(capped.token).id});
  assert.equal(byToken(capped.token).status,'delivered');
  console.log('PASS: background delivery for invitations and resets, retry delays and limit, manual recovery, expired and used links cancelled without resending.');
  console.log('PASS: private school inbox, simulated failures, browser retry, invitation acceptance, password recovery, used/expired links, idempotent retry and cross-school denial.');
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));store.db.close();}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
