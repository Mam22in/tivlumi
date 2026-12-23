const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createStore,ApiError}=require('./core.cjs');
const {attendanceReport}=require('./attendance-report.cjs');
const {progressReport}=require('./progress-report.cjs');
const {snapshots}=require('./snapshots.cjs');
const curriculum=require('./curriculum.cjs');
const COOKIE='sprout_pilot_session';
const cookie=req=>{const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);return /^[a-f0-9]{64}$/.test(value||'')?value:null;};
function createApp(filename, production){
 const store=createStore(filename,{localInbox:!production||production.localInbox}),buckets=new Map();let inflight=0;
 const imports=require('./course-import.cjs').createImports(store);
 const office=require('./office/api.cjs').createOffice(store);
 const mfa=production?require('./mfa.cjs').createMfa(store.db,production.mfaKey):null;
 function rate(key,max){const now=Date.now();if(buckets.size>2000)for(const [k,b]of buckets)if(b.until<now)buckets.delete(k);const b=buckets.get(key)||{count:0,until:now+15*60*1000};if(b.until<now){b.count=0;b.until=now+15*60*1000;}b.count++;buckets.set(key,b);if(b.count>max)throw new ApiError(429,'Too many attempts. Try again in 15 minutes.');}
 const assets={'/office':['public/office.html','text/html; charset=utf-8'],'/office.js':['public/office.js','text/javascript; charset=utf-8'],'/office-text.js':['public/office-text.js','text/javascript; charset=utf-8'],'/office.css':['public/office.css','text/css; charset=utf-8'],'/sw.js':['public/sw.js','text/javascript; charset=utf-8'],'/office.webmanifest':['public/office.webmanifest','application/manifest+json'],'/i18n.js':['public/i18n.js','text/javascript; charset=utf-8'],'/app-text.js':['public/app-text.js','text/javascript; charset=utf-8'],'/course-import.js':['public/course-import.js','text/javascript; charset=utf-8'],'/lesson-types.js':['public/lesson-types.js','text/javascript; charset=utf-8'],'/assets/brand/fredoka.ttf':['public/fonts/fredoka.ttf','font/ttf'],'/assets/brand/nunito.ttf':['public/fonts/nunito.ttf','font/ttf'],'/assets/brand/tiv.svg':['../dist/assets/brand/tiv.svg','image/svg+xml'],'/assets/brand/little-explorer.svg':['../dist/assets/brand/little-explorer.svg','image/svg+xml'],'/assets/brand/tivlumi.css':['../dist/assets/brand/tivlumi.css','text/css; charset=utf-8'],'/fonts/fredoka.ttf':['public/fonts/fredoka.ttf','font/ttf'],'/fonts/nunito.ttf':['public/fonts/nunito.ttf','font/ttf'],'/access':['public/access.html','text/html; charset=utf-8'],'/access.js':['public/access.js','text/javascript; charset=utf-8'],'/curriculum.js':['public/curriculum.js','text/javascript; charset=utf-8'],'/progress.js':['public/progress.js','text/javascript; charset=utf-8'],'/attendance-pdf.js':['../dist/assets/attendance-pdf.js','text/javascript; charset=utf-8'],'/reports.js':['public/reports.js','text/javascript; charset=utf-8'],'/pdf-lib.js':['../dist/assets/vendor/pdf-lib.min.js','text/javascript; charset=utf-8'],'/':['public/index.html','text/html; charset=utf-8'],'/app.js':['public/app.js','text/javascript; charset=utf-8'],'/app.css':['public/app.css','text/css; charset=utf-8'],'/site.css':['../dist/assets/site.css','text/css; charset=utf-8'],'/platform.css':['../dist/assets/platform.css','text/css; charset=utf-8']};
 const server=production?.https?require('node:https').createServer(production.https):http.createServer();
 server.on('request',async(req,res)=>{
  const clientAddress=production?.transport==='loopback-proxy'?req.headers['x-sprout-client-ip']:req.socket.remoteAddress;
  const origin=production?.origin||'http://127.0.0.1:'+server.address().port;
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  const setCookie=token=>res.setHeader('Set-Cookie',COOKIE+'='+token+'; Path=/api; HttpOnly; SameSite=Strict; Max-Age='+(token?28800:0)+(production?'; Secure':''));
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; manifest-src 'self'; media-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  try{
   if(production?.transport==='loopback-proxy'&&(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||req.headers['x-forwarded-proto']!=='https'||!require('node:net').isIP(clientAddress||'')))throw new ApiError(403,'HTTPS proxy required.');
   if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
   if(req.headers.host!==new URL(origin).host)throw new ApiError(403,'Request host rejected.');
   const url=new URL(req.url,origin),pathname=url.pathname;
   if(req.method==='GET'&&assets[pathname]){const [file,type]=assets[pathname];res.writeHead(200,{'Content-Type':type});let content=fs.readFileSync(path.join(__dirname,file));if(production&&pathname==='/')content=content.toString().replace('<html lang="en">','<html lang="en" data-production>').replace('Database pilot','School platform').replace('Local school pilot','School platform').replace(/<details><summary>Pilot help[\s\S]*?<\/details>/,'');res.end(content);return;}
   if(req.method==='GET'&&pathname==='/api/health'){store.db.prepare('SELECT 1').get();send(200,{status:production?'ready':'local-pilot',database:'ready'});return;}
   if(!pathname.startsWith('/api/'))throw new ApiError(404,'Page not found.');
   let body={};
   if(req.method!=='GET'){
    if(req.method!=='POST')throw new ApiError(405,'Method not supported.');
    if(req.headers.origin!==origin)throw new ApiError(403,'Request origin rejected.');
    if((req.headers['content-type']||'').split(';')[0]!=='application/json')throw new ApiError(415,'Use a JSON request.');
    const uploadPath=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/lessons$/),limit=uploadPath?15*1024*1024:pathname==='/api/course-imports/preview'||pathname==='/api/course-imports/commit'?8*1024*1024:pathname==='/api/office/files'?4.5*1024*1024:/^\/api\/office\/import\/\w+$/.test(pathname)?4*1024*1024:/^\/api\/office\/(roll|marks|promote|settings|records\/\w+(\/[\w-]+)?)$/.test(pathname)?256*1024:16384;
    if(limit===4.5*1024*1024||limit===4*1024*1024){const sender=store.authenticate(cookie(req));if(['parent','student'].includes(sender.role))throw new ApiError(403,'School office access required.');if(mfa?.required(sender)&&!mfa.verified(sender))throw new ApiError(401,'Complete two-step sign-in.');}
    if(pathname.startsWith('/api/course-imports/')){const importer=store.authenticate(cookie(req));if(importer.role!=='admin')throw new ApiError(403,'School admin access required.');if(mfa?.required(importer)&&!mfa.verified(importer))throw new ApiError(401,'Complete two-step sign-in.');}
    if(uploadPath){const uploader=store.authenticate(cookie(req));if(mfa?.required(uploader)&&!mfa.verified(uploader))throw new ApiError(401,'Complete two-step sign-in.');store.courseBuilder(uploader,uploadPath[1]);}
    if(Number(req.headers['content-length']||0)>limit)throw new ApiError(413,'Request is too large.');
    let data='',size=0;const decoder=new (require('node:string_decoder').StringDecoder)('utf8');for await(const chunk of req){size+=chunk.length;if(size>limit)throw new ApiError(413,'Request is too large.');data+=decoder.write(chunk);}data+=decoder.end();
    try{body=JSON.parse(data||'{}');if(!body||Array.isArray(body)||typeof body!=='object')throw Error();}catch{throw new ApiError(400,'Invalid JSON request.');}
   }
   if(req.method==='POST'&&pathname==='/api/login'){
    rate('ip:'+clientAddress,60);rate('email:'+String(body.email).toLowerCase().slice(0,254),10);if(inflight>=2)throw new ApiError(429,'Please wait a moment before signing in.');inflight++;
    try{const token=await store.login(body.email,body.password,cookie(req));const actor=store.authenticate(token);setCookie(token);send(200,mfa?.required(actor)?mfa.begin(actor):{...store.dashboard(actor),localInbox:actor.role==='admin'&&(!production||!!production.localInbox)});}finally{inflight--;}return;
   }
   if(req.method==='POST'&&pathname==='/api/account-links/redeem'){
    rate('redeem:'+clientAddress,60);if(inflight>=2)throw new ApiError(429,'Please try again shortly.');inflight++;
    try{send(200,await store.redeemLink(body));}finally{inflight--;}return;
   }
   const actor=store.authenticate(cookie(req));
   if(mfa && req.method==='POST' && pathname==='/api/mfa'){
    rate('mfa:'+actor.user_id,25);
    const {token,recoveryCodes}=mfa.finish(actor,body.code);setCookie(token);
    send(200,{dashboard:{...store.dashboard(actor),localInbox:actor.role==='admin'&&(!production||!!production.localInbox)},recoveryCodes});return;
   }
   if(mfa?.required(actor)&&!mfa.verified(actor))throw new ApiError(401,'Complete two-step sign-in.');

   if(req.method==='POST'&&body.csrf!==actor.csrf)throw new ApiError(403,'Your session changed. Refresh and try again.');
   if(pathname==='/api/office'||pathname.startsWith('/api/office/')){
    if(req.method==='POST')rate('office:'+actor.user_id,3000);
    const lang={en:0,fr:1,ar:2}[url.searchParams.get('lang')]??0,result=office.handle(actor,req.method,pathname.slice(11),Object.fromEntries(url.searchParams),body,lang);
    if(result.raw){res.writeHead(200,{'Content-Type':result.type,'Content-Length':result.raw.length,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(result.name)});res.end(result.raw);return;}
    send(200,result);return;
   }
   if(/^\/api\/(courses|lessons|curriculum|course-imports|attempts)(\/|$)/.test(pathname)&&!office.learningAllowed(actor))throw new ApiError(403,'Courses are switched off for this school.');
   if(pathname==='/api/local-inbox'){
    if(req.method==='POST')store.mail.configure(actor,body.fail);
    send(200,store.mail.list(actor,origin));return;
   }
   if(req.method==='POST'&&pathname==='/api/local-inbox/retry'){
    store.mail.retry(actor,body.id);send(200,store.mail.list(actor,origin));return;
   }
   if(req.method==='GET'&&pathname==='/api/me'){send(200,{...store.dashboard(actor),localInbox:actor.role==='admin'&&(!production||!!production.localInbox)});return;}
   if(req.method==='POST'&&pathname==='/api/logout'){store.logout(actor);setCookie('');send(200,{ok:true});return;}
   if(req.method==='POST'&&pathname==='/api/membership'){const proof=mfa?.verified(actor);const token=store.switchMembership(actor,body.id);if(proof)mfa.mark(store.authenticate(token));setCookie(token);send(200,{...store.dashboard(store.authenticate(token)),localInbox:!production||!!production.localInbox});return;}
   if(pathname==='/api/progress-snapshots'&&['GET','POST'].includes(req.method)){const save=req.method==='POST';send(save?201:200,snapshots(store,actor,save?new URLSearchParams(body):url.searchParams,save));return;}
   if(req.method==='GET'&&pathname==='/api/progress-report'){send(200,progressReport(store,actor,url.searchParams));return;}
   if(req.method==='GET'&&pathname==='/api/attendance-report'){send(200,attendanceReport(store,actor,url.searchParams));return;}
   if(req.method==='GET'&&pathname==='/api/curriculum'){send(200,curriculum.catalog(store,actor));return;}
   if(req.method==='POST'&&/^\/api\/curriculum\/(import|assign|publish)$/.test(pathname)){send(200,curriculum.manage(store,actor,pathname.split('/').pop(),body));return;}
   let match;
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/members\/([a-z0-9-]+)\/revoke-invite$/))){send(200,store.revokeInvite(actor,match[1],body));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/members\/([a-z0-9-]+)\/access-link$/))){rate('issue-link:'+actor.user_id,60);send(200,store.issueLink(actor,match[1]));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/calendar\/([a-z0-9-]+)\/attendance$/))){send(200,store.markAttendance(actor,match[1],body));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/calendar\/series\/([a-z0-9-]+)$/))){send(200,store.changeLessonSeries(actor,match[1],body));return;}
   if(req.method==='POST'&&pathname==='/api/calendar/series'){rate('series:'+actor.user_id,30);send(201,store.createLessonSeries(actor,body));return;}
   if(req.method==='GET'&&pathname==='/api/calendar'){send(200,store.calendar(actor));return;}
   if(req.method==='POST'&&pathname==='/api/calendar'){rate('schedule:'+actor.user_id,120);send(201,store.saveScheduledLesson(actor,null,body));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/calendar\/([a-z0-9-]+)\/cancel$/))){send(200,store.cancelScheduledLesson(actor,match[1],body));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/calendar\/([a-z0-9-]+)$/))){send(200,store.saveScheduledLesson(actor,match[1],body));return;}

   if(req.method==='POST'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/lesson-order$/))){send(200,store.reorderLessons(actor,match[1],body));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/notifications\/([a-z0-9-]+:(?:request|decision|resubmitted|(?:reminder|change|feedback):[1-9][0-9]*|(?:absence|attendance):[a-f0-9]{24}))$/))){send(200,store.setNotificationRead(actor,match[1],body.read));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/request-review$/))){send(200,store.requestCourseReview(actor,match[1],body));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/review-decision$/))){send(200,store.decideCourseReview(actor,match[1],body));return;}
   if(req.method==='POST'&&pathname==='/api/course-imports/preview'){rate('course-import:'+actor.user_id,15);send(200,await imports.preview({...actor,importSession:cookie(req)},body));return;}
   if(req.method==='POST'&&pathname==='/api/course-imports/commit'){send(201,imports.commit(actor,body));return;}
   if(req.method==='GET'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/source$/))){const source=imports.source(actor,match[1]);res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(source.name)});res.end(source.source);return;}
   if(req.method==='POST'&&pathname==='/api/courses'){rate('course-create:'+actor.user_id,60);send(201,store.createCourse(actor,body));return;}
   if(req.method==='GET'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/builder$/))){send(200,store.courseBuilder(actor,match[1]));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)$/))){send(200,store.saveCourse(actor,match[1],body));return;}
   if(req.method==='GET'&&(match=pathname.match(/^\/api\/lessons\/([a-z0-9-]+)\/media$/))){
    const media=store.lessonMedia(actor,match[1]),bytes=Buffer.from(media.data,'base64');let start=0,end=bytes.length-1,status=200;
    if(req.headers.range){const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!range||(!range[1]&&!range[2])){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length});res.end();return;}if(!range[1])start=Math.max(0,bytes.length-Number(range[2]));else{start=Number(range[1]);if(range[2])end=Math.min(end,Number(range[2]));}if(start>end||start>=bytes.length){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length});res.end();return;}status=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+bytes.length);}
    res.writeHead(status,{'Content-Type':media.mime,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Content-Disposition':"inline; filename*=UTF-8''"+encodeURIComponent(media.name)});res.end(bytes.subarray(start,end+1));return;
   }
   if(req.method==='GET'&&(match=pathname.match(/^\/api\/lessons\/([a-z0-9-]+)\/attachments\/(\d+)$/))){const attachment=store.lessonAsset(actor,match[1],Number(match[2])),bytes=Buffer.from(attachment.data,'base64');res.writeHead(200,{'Content-Type':'application/x.scratch.sb3','Content-Length':bytes.length,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(attachment.name),'X-Content-Type-Options':'nosniff'});res.end(bytes);return;}
   if(req.method==='GET'&&(match=pathname.match(/^\/api\/lessons\/([a-z0-9-]+)\/images\/(\d+)$/))){const image=store.lessonImage(actor,match[1],Number(match[2])),bytes=Buffer.from(image.data,'base64');res.writeHead(200,{'Content-Type':image.mime,'Content-Length':bytes.length,'Content-Disposition':"inline; filename*=UTF-8''"+encodeURIComponent(image.name),'X-Content-Type-Options':'nosniff'});res.end(bytes);return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/courses\/([a-z0-9-]+)\/lessons$/))){rate('lesson-save:'+actor.user_id,120);send(200,store.saveCourseLesson(actor,match[1],body));return;}
   if(req.method==='POST'&&pathname==='/api/schools'){if(actor.role!=='owner'||!actor.platform_owner)throw new ApiError(403,'Platform Owner access required.');rate('school-create:'+actor.user_id,20);if(inflight>=2)throw new ApiError(429,'Please wait a moment and try again.');inflight++;try{send(201,await store.createSchool(actor,body));}finally{inflight--;}return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/schools\/([a-z0-9-]+)\/subscription$/))){send(200,store.setSubscription(actor,match[1],body));return;}
   if(req.method==='POST'&&['/api/members','/api/invitations'].includes(pathname)){if(actor.role!=='admin')throw new ApiError(403,'School Admin access required.');rate('create:'+actor.user_id,30);if(inflight>=2)throw new ApiError(429,'Please wait a moment and try again.');inflight++;try{send(201,await store.createMember(actor,body,pathname==='/api/invitations'));}finally{inflight--;}return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/members\/([a-z0-9-]+)\/assignments$/))){send(200,store.setAssignments(actor,match[1],body));return;}
   if(req.method==='GET'&&(match=pathname.match(/^\/api\/lessons\/([a-z0-9-]+)$/))){send(200,store.readLesson(actor,match[1]));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/lessons\/([a-z0-9-]+)\/attempts$/))){rate('submit:'+actor.user_id,120);send(201,store.submit(actor,match[1],body.code));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/attempts\/([a-z0-9-]+)\/review$/))){send(200,store.review(actor,match[1],body.feedback,body.version,body.complete));return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/members\/([a-z0-9-]+)$/))){store.setMember(actor,match[1],body.active);send(200,{ok:true});return;}
   if(req.method==='POST'&&(match=pathname.match(/^\/api\/schools\/([a-z0-9-]+)$/))){store.setSchool(actor,match[1],body.active,body.curriculum);send(200,{ok:true});return;}
   throw new ApiError(404,'Action not found.');
  }catch(e){if(!res.headersSent)send(e.status||500,{error:e.status?e.message:'The request could not be completed.'});else res.end();if(!e.status)console.error('Request failed:',e.message);}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;
 if(!production||production.localInbox){
  let timer;
  const tick=()=>{try{store.mail.runDue();}catch(err){console.error('Local email retry worker:',err.message);}};
  server.on('listening',()=>{tick();timer=setInterval(tick,5000);timer.unref();});
  server.on('close',()=>clearInterval(timer));
 }
 return {server,store,office};
}
if(require.main===module && process.env.NODE_ENV==='production'){
 require('./production.cjs').prepare(process.env).then(({app,config})=>{
  require('./lifecycle.cjs').installShutdown(app);
  app.server.listen(config.port,'127.0.0.1',()=>console.log('Tivlumi production listener ready.'));
 }).catch(e=>{console.error(e.message);process.exitCode=1;});
}else if(require.main===module && (Object.keys(process.env).some(key=>['SPROUT_TRANSPORT','SPROUT_PORT','SPROUT_TEST_INBOX','SPROUT_DATABASE','SPROUT_ORIGIN','SPROUT_TLS_KEY','SPROUT_TLS_CERT','SPROUT_OWNER_PASSWORD_FILE','SPROUT_OWNER_EMAIL','SPROUT_MFA_KEY_FILE'].includes(key)) || (process.env.NODE_ENV && !['test','development'].includes(process.env.NODE_ENV)))){
 throw Error('Invalid startup mode. Set NODE_ENV=production for production settings.');
}else if(require.main===module){const folder=path.join(__dirname,'data');fs.mkdirSync(folder,{recursive:true});const app=createApp(path.join(folder,'pilot.sqlite'));app.store.seed().then(()=>app.server.listen(4180,'127.0.0.1',()=>console.log('Tivlumi database pilot: http://127.0.0.1:4180'))).catch(e=>{console.error(e.message);process.exitCode=1;});}
module.exports={createApp,COOKIE};
