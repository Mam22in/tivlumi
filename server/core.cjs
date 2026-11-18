const LessonTypes=require('./lesson-types.cjs');
const {weeklySessions}=require('./recurrence.cjs');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes,randomUUID,scrypt,timingSafeEqual,createHash}=require('node:crypto');
const {promisify}=require('node:util');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const derive=promisify(scrypt),digest=s=>createHash('sha256').update(s).digest('hex');
const engineContext={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/assets/sprout-engine.js'),'utf8'),engineContext);const engine=engineContext.window.SproutEngine;
const passwordOptions={N:131072,r:8,p:1,maxmem:256*1024*1024};
async function passwordHash(password){const salt=randomBytes(16).toString('hex');const hash=await derive(password,salt,32,passwordOptions);return salt+':'+hash.toString('hex');}
async function passwordMatches(password,encoded){const [salt,hex]=encoded.split(':');const calculated=await derive(password,salt,32,passwordOptions);return timingSafeEqual(calculated,Buffer.from(hex,'hex'));}
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new ApiError(status,message);};
const text=(value,max=200)=>typeof value==='string'&&value.trim()&&value.length<=max?value.trim():fail(400,'Check the required fields and their length.');
const plans={starter:{name:'Starter',students:50,teachers:5},growth:{name:'Growth',students:200,teachers:15},scale:{name:'Scale',students:500,teachers:40}};
function createStore(filename,options={}){
 const db=new DatabaseSync(filename);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
 const all=(sql,...args)=>db.prepare(sql).all(...args),one=(sql,...args)=>db.prepare(sql).get(...args),run=(sql,...args)=>db.prepare(sql).run(...args);
 function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}}
 const audit=(actor,action,target)=>run('INSERT INTO audit(school_id,actor_id,action,target,created_at) VALUES(?,?,?,?,?)',actor.school_id||null,actor.user_id,action,target,new Date().toISOString());
 const mail=require('./local-mail.cjs').createLocalMail(db,!!options.localInbox);
 async function bootstrapOwner(email,password,applicationId){
  const hash=await passwordHash(password);
  transaction(()=>{
   if(one('SELECT id FROM users LIMIT 1'))throw Error('Owner bootstrap requires an empty database.');
   run('INSERT INTO users VALUES(?,?,?,?,1,1)',randomUUID(),email,'Platform Owner',hash);
   db.exec('PRAGMA application_id='+Number(applicationId));
  });
 }
 async function seed(){run("UPDATE schools SET name='Tivlumi Pilot' WHERE id='sprout' AND name='CodeSprout Pilot'");if(one('SELECT id FROM users LIMIT 1'))return;const hashes=[];for(let i=0;i<9;i++)hashes.push(await passwordHash('LocalSprout!2026'));transaction(()=>{
  for(const [sid,name,addon] of [['sprout','Tivlumi Pilot',1],['willow','Willow Pilot',0]]){
   run('INSERT INTO schools VALUES(?,?,1,?)',sid,name,addon);
   for(const [id,name] of [['alex',sid==='sprout'?'Alex':'Casey'],['mia',sid==='sprout'?'Mia':'Robin']])run('INSERT INTO students VALUES(?,?,?)',sid,id,name);
   for(const role of ['admin','teacher','parent','student']){const id=sid+'-'+role;run('INSERT INTO users VALUES(?,?,?,?,1,0)',id,role+'@'+sid+'.test',role[0].toUpperCase()+role.slice(1)+' · '+name,hashes.pop());run('INSERT INTO memberships VALUES(?,?,?,?,?,1)',id,sid,id,role,role==='student'?'alex':null);}
   run('INSERT INTO parent_children VALUES(?,?,?)',sid,sid+'-parent','alex');run('INSERT INTO teacher_students VALUES(?,?,?)',sid,sid+'-teacher','alex');
   for(const [cid,title,licensed] of [['hello','Friendly beginnings',0],['robot','Robot mission',1]]){run('INSERT INTO courses VALUES(?,?,?,?,1)',sid,cid,title,licensed);run('INSERT INTO lessons VALUES(?,?,?,?,?,?,?)',sid,cid+'-one',cid,licensed?'Reach the launch pad':'Say hello',licensed?'Move four spaces, then say Ready.':'Use say to greet your character with Hello.',licensed?'move(1)\nsay("Ready")':'say("Hi")',licensed?'move(4)\nsay("Ready")':'say("Hello")');for(const student of ['alex','mia'])run('INSERT INTO enrolments VALUES(?,?,?)',sid,student,cid);run('INSERT INTO teacher_courses VALUES(?,?,?)',sid,sid+'-teacher',cid);}
  }
  run('INSERT INTO users VALUES(?,?,?,?,1,1)','owner','owner@platform.test','Platform Owner',hashes.pop());
 });}
 function membership(user,memberId){return one('SELECT m.*,s.name AS school_name,s.active AS school_active,s.curriculum FROM memberships m JOIN schools s ON s.id=m.school_id WHERE m.id=? AND m.user_id=? AND m.active=1',memberId,user);}
 function memberships(user){return all('SELECT m.id,m.role,s.name AS school,s.id AS school_id FROM memberships m JOIN schools s ON s.id=m.school_id WHERE m.user_id=? AND m.active=1 AND s.active=1',user);}
 function authenticate(token){if(!token)return fail(401,'Please sign in.');const session=one('SELECT s.*,u.name,u.email,u.active AS user_active,u.platform_owner FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=?',digest(token)),now=Date.now();if(!session||!session.user_active||session.expires_at<=now||session.last_seen<now-30*60*1000){if(session)run('DELETE FROM sessions WHERE token_hash=?',session.token_hash);return fail(401,'Your session ended. Please sign in.');}const m=session.member_id?membership(session.user_id,session.member_id):null;if(session.member_id&&(!m||!m.school_active))return fail(401,'Your school access changed. Please sign in again.');if(!session.member_id&&!session.platform_owner)return fail(403,'No active school membership.');run('UPDATE sessions SET last_seen=? WHERE token_hash=?',now,session.token_hash);return {...session,...(m||{}),user_id:session.user_id,role:m?.role||'owner',member_id:session.member_id};}
 async function login(email,password,oldToken){email=text(email,254).toLowerCase();if(typeof password!=='string'||password.length>256)fail(401,'Check your email and password.');const user=one('SELECT * FROM users WHERE email=?',email),dummy=one('SELECT password_hash FROM users LIMIT 1');const valid=await passwordMatches(password,user?.password_hash||dummy.password_hash);if(!valid||!user?.active||one('SELECT password_hash FROM users WHERE id=?',user.id)?.password_hash!==user.password_hash)fail(401,'Check your email and password.');const available=memberships(user.id);if(!user.platform_owner&&!available.length)fail(403,'No active school membership.');const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex'),now=Date.now();transaction(()=>{if(oldToken)run('DELETE FROM sessions WHERE token_hash=?',digest(oldToken));run('DELETE FROM sessions WHERE expires_at<?',now);run('INSERT INTO sessions VALUES(?,?,?,?,?,?,?)',digest(token),user.id,user.platform_owner?null:available[0].id,csrf,now,now+8*60*60*1000,now);audit({user_id:user.id},'sign-in',user.id);});return token;}
 function logout(actor){transaction(()=>{run('DELETE FROM sessions WHERE token_hash=?',actor.token_hash);audit(actor,'sign-out',actor.user_id);});}
 function switchMembership(actor,id){const m=membership(actor.user_id,id);if(!m||!m.school_active)fail(403,'This membership is not available.');const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex'),now=Date.now();transaction(()=>{run('DELETE FROM sessions WHERE token_hash=?',actor.token_hash);run('INSERT INTO sessions VALUES(?,?,?,?,?,?,?)',digest(token),actor.user_id,id,csrf,now,now+8*60*60*1000,now);audit({...actor,school_id:m.school_id},'switch-membership',id);});return token;}
 function studentIds(a){if(a.role==='admin')return all('SELECT id FROM students WHERE school_id=?',a.school_id).map(x=>x.id);if(a.role==='student')return [a.student_id];if(['teacher','parent'].includes(a.role))return all('SELECT student_id FROM '+(a.role==='teacher'?'teacher_students':'parent_children')+' WHERE school_id=? AND member_id=?',a.school_id,a.member_id).map(x=>x.student_id);return [];}
 function courseIds(a){if(a.role==='admin')return all('SELECT id FROM courses WHERE school_id=?',a.school_id).map(x=>x.id);const ids=studentIds(a),enrolled=all('SELECT student_id,course_id FROM enrolments WHERE school_id=?',a.school_id).filter(x=>ids.includes(x.student_id)).map(x=>x.course_id);if(a.role==='teacher'){const assigned=all('SELECT course_id FROM teacher_courses WHERE school_id=? AND member_id=?',a.school_id,a.member_id).map(x=>x.course_id);return assigned;}return [...new Set(enrolled)];}
 function lessonFormat(row,includeMedia=false){const format=one('SELECT type,config FROM lesson_formats WHERE school_id=? AND lesson_id=?',row.school_id,row.id);return {...row,type:format?.type||'coding',config:format?(includeMedia?JSON.parse(format.config):LessonTypes.publicConfig(JSON.parse(format.config))):{}};}
 function lesson(a,id,requireAccess=true){const row=one('SELECT l.*,c.title AS course_title,c.licensed,c.published FROM lessons l JOIN courses c ON c.school_id=l.school_id AND c.id=l.course_id WHERE l.school_id=? AND l.id=?',a.school_id||'',id);if(!row||!courseIds(a).includes(row.course_id)||(!row.published&&!['admin','teacher'].includes(a.role)))fail(404,'Lesson not available.');if(requireAccess&&row.licensed&&!a.curriculum)fail(403,'Your school needs the curriculum add-on for this lesson.');return lessonFormat(row);}
 function attempts(a){const students=studentIds(a),courses=courseIds(a);return all('SELECT a.*,l.title AS lesson_title,l.course_id,COALESCE(f.type,\'coding\') AS lesson_type,r.feedback,r.version AS review_version FROM attempts a JOIN lessons l ON l.school_id=a.school_id AND l.id=a.lesson_id LEFT JOIN lesson_formats f ON f.school_id=l.school_id AND f.lesson_id=l.id LEFT JOIN reviews r ON r.school_id=a.school_id AND r.attempt_id=a.id WHERE a.school_id=? ORDER BY a.created_at DESC',a.school_id||'').filter(x=>students.includes(x.student_id)&&courses.includes(x.course_id));}
 function dashboard(a){const identity={name:a.name,email:a.email,role:a.role,school:a.school_name||null,memberId:a.member_id,csrf:a.csrf,memberships:memberships(a.user_id)};if(a.role==='owner')return {...identity,schools:all('SELECT * FROM schools'),audit:all('SELECT action,target,created_at FROM audit ORDER BY id DESC LIMIT 20')};const students=studentIds(a),courses=courseIds(a);return {...identity,curriculum:!!a.curriculum,students:all('SELECT id,name FROM students WHERE school_id=?',a.school_id).filter(x=>students.includes(x.id)),courses:all('SELECT id,title,licensed,published FROM courses WHERE school_id=?',a.school_id).filter(x=>courses.includes(x.id)&&(x.published||['admin','teacher'].includes(a.role))).map(x=>({...x,locked:!!x.licensed&&!a.curriculum,lessons:orderedLessons(a,x.id).map(l=>({id:l.id,title:l.title,type:l.type}))})),attempts:attempts(a),accounts:a.role==='admin'?all('SELECT m.id,m.role,m.active,u.name,u.email FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.school_id=?',a.school_id):undefined};}
 function readLesson(a,id){if(!['student','teacher','admin'].includes(a.role))fail(403,'This role cannot open lesson content.');const l=lesson(a,id);const {solution,...safe}=l;return ['teacher','admin'].includes(a.role)?l:safe;}
 function lessonMedia(a,id){if(!['student','teacher','admin'].includes(a.role))fail(403,'This role cannot open lesson content.');const l=lesson(a,id),full=lessonFormat(l,true);if(!full.config.media)fail(404,'No media for this lesson.');return full.config.media;}
 function lessonAsset(a,id,index){if(!['student','teacher','admin'].includes(a.role))fail(403,'This role cannot open lesson content.');const l=lesson(a,id),assets=lessonFormat(l,true).config.attachments||[];if(!Number.isInteger(index)||!assets[index])fail(404,'Project file not available.');return assets[index];}
 function lessonImage(a,id,index){if(!['student','teacher','admin'].includes(a.role))fail(403,'This role cannot open lesson content.');const l=lesson(a,id),images=lessonFormat(l,true).config.images||[];if(!Number.isInteger(index)||!images[index])fail(404,'Lesson picture not available.');return images[index];}
 function submit(a,id,code){if(a.role!=='student')fail(403,'Only students can submit activities.');const l=lesson(a,id);let result={words:[]},passed=false;
  if(l.type==='coding'){code=text(code,4000);let expected;try{result=engine.execute(code);expected=engine.execute(l.solution);}catch(e){fail(400,e.message);}const comparable=x=>JSON.stringify({position:x.position,score:x.score,direction:x.direction,words:x.words});passed=comparable(result)===comparable(expected);}
  else if(l.type==='quiz'){if(typeof code!=='string'||!/^\d$/.test(code)||Number(code)>=l.config.options.length)fail(400,'Choose an answer.');passed=code===l.solution;code=l.config.options[Number(code)];}
  else if(l.type==='assignment'){code=text(code,4000);}
  else {if(code!=='complete')fail(400,'Confirm that you have completed this lesson.');passed=true;code='Lesson completed by student';}
  const attemptId=randomUUID();transaction(()=>{const number=one('SELECT COALESCE(MAX(attempt_no),0)+1 AS n FROM attempts WHERE school_id=? AND student_id=? AND lesson_id=?',a.school_id,a.student_id,id).n;run('INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?)',attemptId,a.school_id,a.student_id,id,number,code,Number(passed),new Date().toISOString());audit(a,'submit-exercise',attemptId);});return {id:attemptId,passed,awaitingApproval:l.type==='assignment',output:result.words};}
 function review(a,id,feedback,version,complete){if(a.role!=='teacher')fail(403,'Only assigned teachers can review exercises.');const attempt=attempts(a).find(x=>x.id===id);if(!attempt)fail(404,'Activity not available.');if(attempt.lesson_type==='assignment'&&typeof complete!=='boolean')fail(400,'Choose whether this assignment is complete.');feedback=text(feedback,2000);if(!Number.isInteger(version)||version<0)fail(400,'A review version is required.');return transaction(()=>{const old=one('SELECT version FROM reviews WHERE school_id=? AND attempt_id=?',a.school_id,id);if((old?.version||0)!==version)fail(409,'This review changed. Refresh before saving.');run('INSERT INTO reviews VALUES(?,?,?,?,?,?) ON CONFLICT(school_id,attempt_id) DO UPDATE SET feedback=excluded.feedback,version=excluded.version,teacher_member_id=excluded.teacher_member_id,updated_at=excluded.updated_at',a.school_id,id,a.member_id,feedback,version+1,new Date().toISOString());if(attempt.lesson_type==='assignment'){run('UPDATE attempts SET passed=? WHERE school_id=? AND id=?',Number(complete),a.school_id,id);if(complete)run('INSERT OR IGNORE INTO assignment_completions VALUES(?,?,?)',a.school_id,id,new Date().toISOString());else run('DELETE FROM assignment_completions WHERE school_id=? AND attempt_id=?',a.school_id,id);}audit(a,'review-exercise',id);return {version:version+1};});}
 function setMember(a,id,active){if(a.role!=='admin')fail(403,'School Admin access required.');if(typeof active!=='boolean')fail(400,'Invalid status.');const m=one('SELECT * FROM memberships WHERE school_id=? AND id=?',a.school_id,id);if(!m)fail(404,'Account not found.');if(id===a.member_id||m.role==='admin')fail(400,'Admin accounts cannot be disabled here.');transaction(()=>{run('UPDATE memberships SET active=? WHERE id=? AND school_id=?',Number(active),id,a.school_id);if(active&&!m.active&&['student','teacher'].includes(m.role))checkCapacity(a.school_id,[m.role+'s']);run('DELETE FROM sessions WHERE member_id=?',id);if(!active)run('UPDATE account_links SET expires_at=0 WHERE member_id=?',id);audit(a,active?'enable-member':'disable-member',id);});}
 function setSchool(a,id,active,curriculum){if(a.role!=='owner'||!a.platform_owner)fail(403,'Platform Owner access required.');if(typeof active!=='boolean'||typeof curriculum!=='boolean')fail(400,'Invalid school settings.');if(!one('SELECT id FROM schools WHERE id=?',id))fail(404,'School not found.');transaction(()=>{run('UPDATE schools SET active=?,curriculum=? WHERE id=?',Number(active),Number(curriculum),id);if(!active)run('DELETE FROM sessions WHERE member_id IN (SELECT id FROM memberships WHERE school_id=?)',id);if(!active)run('UPDATE account_links SET expires_at=0 WHERE school_id=?',id);audit({...a,school_id:id},'update-school',id);});}
 function assignmentInfo(a,m){return {version:one('SELECT version FROM assignment_versions WHERE member_id=?',m.id)?.version||0,studentIds:m.role==='student'?[m.student_id]:m.role==='admin'?[]:all('SELECT student_id FROM '+(m.role==='parent'?'parent_children':'teacher_students')+' WHERE school_id=? AND member_id=?',a.school_id,m.id).map(x=>x.student_id),courseIds:m.role==='student'?all('SELECT course_id FROM enrolments WHERE school_id=? AND student_id=?',a.school_id,m.student_id).map(x=>x.course_id):m.role==='teacher'?all('SELECT course_id FROM teacher_courses WHERE school_id=? AND member_id=?',a.school_id,m.id).map(x=>x.course_id):[]};}
 function validateAssignments(a,role,input){
  const pick=(key,table)=>{const ids=input[key]??[];if(!Array.isArray(ids)||ids.length>500||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)fail(400,'Choose valid, unique assignments.');const available=new Set(all('SELECT id FROM '+table+' WHERE school_id=?',a.school_id).map(x=>x.id));if(ids.some(id=>!available.has(id)))fail(400,'An assignment is not available in this school.');return ids;};
  const studentIds=pick('studentIds','students'),courseIds=pick('courseIds','courses');if(role==='student'&&studentIds.length||role==='parent'&&courseIds.length)fail(400,'These assignments do not apply to this role.');return {studentIds,courseIds};
 }
 function writeAssignments(a,m,links){
  if(m.role==='student'){run('DELETE FROM enrolments WHERE school_id=? AND student_id=?',a.school_id,m.student_id);for(const id of links.courseIds)run('INSERT INTO enrolments VALUES(?,?,?)',a.school_id,m.student_id,id);}
  else {const table=m.role==='parent'?'parent_children':'teacher_students';run('DELETE FROM '+table+' WHERE school_id=? AND member_id=?',a.school_id,m.id);for(const id of links.studentIds)run('INSERT INTO '+table+' VALUES(?,?,?)',a.school_id,m.id,id);if(m.role==='teacher'){run('DELETE FROM teacher_courses WHERE school_id=? AND member_id=?',a.school_id,m.id);for(const id of links.courseIds)run('INSERT INTO teacher_courses VALUES(?,?,?)',a.school_id,m.id,id);}}
  run('INSERT INTO assignment_versions VALUES(?,1) ON CONFLICT(member_id) DO UPDATE SET version=version+1',m.id);
 }
 async function createMember(a,input,invite=false){
  if(a.role!=='admin')fail(403,'School Admin access required.');const role=input.role;if(invite&&!['teacher','parent'].includes(role))fail(400,'Invite a teacher or parent.');if(!['student','parent','teacher'].includes(role))fail(400,'Choose Student, Parent, or Teacher.');const name=text(input.name,100),email=text(input.email,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Enter a valid email address.');validateAssignments(a,role,input);
  if(one('SELECT id FROM users WHERE email=?',email))fail(409,'This email already has an account. Use a different email.');const password=randomBytes(18).toString('base64url'),hash=await passwordHash(password);
  return transaction(()=>{const session=one('SELECT * FROM sessions WHERE token_hash=?',a.token_hash),member=membership(a.user_id,a.member_id),user=one('SELECT active FROM users WHERE id=?',a.user_id);if(!session||session.expires_at<=Date.now()||session.last_seen<Date.now()-1800000||!user?.active||!member?.school_active||member.role!=='admin')fail(401,'Your access changed. Sign in again.');if(one('SELECT id FROM users WHERE email=?',email))fail(409,'This email already has an account. Use a different email.');const links=validateAssignments(a,role,input),id=randomUUID(),studentId=role==='student'?randomUUID():null;if(studentId)run('INSERT INTO students VALUES(?,?,?)',a.school_id,studentId,name);run('INSERT INTO users VALUES(?,?,?,?,1,0)',id,email,name,hash);run('INSERT INTO memberships VALUES(?,?,?,?,?,1)',id,a.school_id,id,role,studentId);if(['student','teacher'].includes(role))checkCapacity(a.school_id,[role+'s']);writeAssignments(a,{id,role,student_id:studentId},links);audit(a,'create-member',id);return invite?{id,email,...writeLink(a,id,'invite')}:{id,email,password};});
 }
 function eligibleAccount(school,id){
  return one(`SELECT m.user_id,m.role FROM memberships m JOIN users u ON u.id=m.user_id JOIN schools s ON s.id=m.school_id
   WHERE m.school_id=? AND m.id=? AND m.active=1 AND u.active=1 AND s.active=1 AND u.platform_owner=0 AND m.role IN ('teacher','parent','student')
   AND NOT EXISTS(SELECT 1 FROM memberships other WHERE other.user_id=u.id AND other.id<>m.id)`,school,id);
 }
 function invitationInfo(school,id){
  const link=one("SELECT token_hash,expires_at FROM account_links WHERE school_id=? AND member_id=? AND purpose='invite'",school,id);
  if(link){const status=!link.expires_at?'revoked':link.expires_at<=Date.now()?'expired':'pending';return {status,expiresAt:link.expires_at||null,revision:status==='pending'?digest(link.token_hash):null};}
  // Historical invitations already left audit events before tracking was introduced.
  const event=one("SELECT action,created_at FROM audit WHERE school_id=? AND target=? AND action IN ('complete-invite','issue-invite-link','revoke-invite') ORDER BY id DESC LIMIT 1",school,id);
  if(!event)return null;
  return event.action==='complete-invite'?{status:'accepted',acceptedAt:event.created_at}:{status:'revoked'};
 }
 function revokeInvite(a,id,input){
  if(a.role!=='admin')fail(403,'School Admin access required.');
  return transaction(()=>{
   const info=invitationInfo(a.school_id,id);if(!info)fail(404,'Invitation unavailable.');
   if(info.status!=='pending'||input.revision!==info.revision)fail(409,'Invitation changed. Refresh Accounts before revoking.');
   run("UPDATE account_links SET expires_at=0 WHERE school_id=? AND member_id=? AND purpose='invite'",a.school_id,id);
   audit(a,'revoke-invite',id);return {status:'revoked'};
  });
 }
 function issueLink(a,id,initial){return transaction(()=>writeLink(a,id,initial));}
 function writeLink(a,id,initial){
  if(a.role!=='admin')fail(403,'School Admin access required.');
  if(!eligibleAccount(a.school_id,id))fail(404,'No eligible account in this school.');
  const previous=one('SELECT purpose FROM account_links WHERE member_id=?',id);
  const history=invitationInfo(a.school_id,id);
  const purpose=initial==='invite'||previous?.purpose==='invite'||(history&&history.status!=='accepted')?'invite':'reset',token=randomBytes(32).toString('hex'),expiresAt=Date.now()+(purpose==='invite'?48*3600000:30*60000);
  run('INSERT INTO account_links VALUES(?,?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET token_hash=excluded.token_hash,purpose=excluded.purpose,expires_at=excluded.expires_at',id,a.school_id,digest(token),purpose,expiresAt);
  audit(a,'issue-'+purpose+'-link',id);const link={token,purpose,expiresAt};mail.enqueue(a,id,link);return link;
 }
 async function redeemLink(input){
  const invalid=()=>fail(400,'This link is invalid, expired or already used. Ask your school admin for a new one.');
  if(typeof input.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token))invalid();
  if(typeof input.password!=='string'||input.password.length<12||!input.password.trim()||input.password.length>256)fail(400,'Choose a password of 12 to 256 characters.');
  const key=digest(input.token),resolve=()=>{const link=one('SELECT * FROM account_links WHERE token_hash=? AND expires_at>?',key,Date.now());if(!link)invalid();const m=eligibleAccount(link.school_id,link.member_id);if(!m)invalid();return {...link,...m};};
  resolve();const hash=await passwordHash(input.password);
  return transaction(()=>{const link=resolve();run('UPDATE users SET password_hash=? WHERE id=?',hash,link.user_id);run('DELETE FROM account_links WHERE member_id=?',link.member_id);run('DELETE FROM sessions WHERE user_id=?',link.user_id);audit(link,'complete-'+link.purpose,link.member_id);return {ok:true};});
 }
 function setAssignments(a,id,input){if(a.role!=='admin')fail(403,'School Admin access required.');return transaction(()=>{const m=one('SELECT * FROM memberships WHERE id=? AND school_id=?',id,a.school_id);if(!m)fail(404,'Account not found.');if(m.role==='admin')fail(400,'Admin assignments cannot be changed here.');const old=assignmentInfo(a,m);if(!Number.isInteger(input.version)||input.version!==old.version)fail(409,'Assignments changed. Close and reopen this form before saving.');const links=validateAssignments(a,m.role,input);writeAssignments(a,m,links);audit(a,'update-assignments',id);return {version:old.version+1};});}
 function capacity(schoolId){
  const subscription=one('SELECT plan,extra_teachers,version FROM subscriptions WHERE school_id=?',schoolId)||{plan:'starter',extra_teachers:0,version:0},limits=plans[subscription.plan];
  // Profiles without a login still occupy a seat. Multiple logins for one child do not.
  const students=one(`SELECT COUNT(*) AS n FROM students s WHERE s.school_id=? AND (NOT EXISTS(SELECT 1 FROM memberships m WHERE m.school_id=s.school_id AND m.student_id=s.id AND m.role='student') OR EXISTS(SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.school_id=s.school_id AND m.student_id=s.id AND m.role='student' AND m.active=1 AND u.active=1))`,schoolId).n;
  const teachers=one("SELECT COUNT(DISTINCT m.user_id) AS n FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.school_id=? AND m.role='teacher' AND m.active=1 AND u.active=1",schoolId).n;
  return {...subscription,name:limits.name,students:{used:students,limit:limits.students},teachers:{used:teachers,limit:limits.teachers+subscription.extra_teachers}};
 }
 function checkCapacity(schoolId,roles=['students','teachers']){const c=capacity(schoolId);for(const role of roles)if(c[role].used>c[role].limit)fail(409,'The '+role+' capacity is full. Disable an unused account or ask the Platform Owner to increase the school’s plan.');}
 function setSubscription(a,id,input){if(a.role!=='owner'||!a.platform_owner)fail(403,'Platform Owner access required.');if(!Object.hasOwn(plans,input.plan)||!Number.isInteger(input.extraTeachers)||input.extraTeachers<0||input.extraTeachers>1000)fail(400,'Choose a valid plan and 0–1000 extra teacher seats.');return transaction(()=>{if(!one('SELECT id FROM schools WHERE id=?',id))fail(404,'School not found.');const current=capacity(id);if(!Number.isInteger(input.version)||input.version!==current.version)fail(409,'The subscription changed. Refresh before saving.');run('INSERT INTO subscriptions VALUES(?,?,?,?) ON CONFLICT(school_id) DO UPDATE SET plan=excluded.plan,extra_teachers=excluded.extra_teachers,version=excluded.version',id,input.plan,input.extraTeachers,current.version+1);checkCapacity(id);audit({...a,school_id:id},'update-subscription',id);return capacity(id);});}
 async function createSchool(a,input){
  if(a.role!=='owner'||!a.platform_owner)fail(403,'Platform Owner access required.');
  const name=text(input.name,100),adminName=text(input.adminName,100),email=text(input.email,254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Enter a valid admin email address.');
  if(!Object.hasOwn(plans,input.plan)||!Number.isInteger(input.extraTeachers)||input.extraTeachers<0||input.extraTeachers>1000||typeof input.curriculum!=='boolean')fail(400,'Choose a valid plan, extra teacher capacity, and curriculum option.');
  if(one('SELECT id FROM users WHERE email=?',email))fail(409,'This email already has an account. Use a unique email for the new school admin.');
  const password=randomBytes(18).toString('base64url'),hash=await passwordHash(password);
  return transaction(()=>{
   const session=one('SELECT * FROM sessions WHERE token_hash=?',a.token_hash),user=one('SELECT active,platform_owner FROM users WHERE id=?',a.user_id);
   if(!session||session.user_id!==a.user_id||session.member_id||session.expires_at<=Date.now()||session.last_seen<Date.now()-1800000||!user?.active||!user.platform_owner)fail(401,'Your platform access changed. Sign in again.');
   if(one('SELECT id FROM users WHERE email=?',email))fail(409,'This email already has an account. Use a unique email for the new school admin.');
   const schoolId=randomUUID(),adminId=randomUUID();run('INSERT INTO schools VALUES(?,?,1,?)',schoolId,name,Number(input.curriculum));run('INSERT INTO subscriptions VALUES(?,?,?,1)',schoolId,input.plan,input.extraTeachers);run('INSERT INTO users VALUES(?,?,?,?,1,0)',adminId,email,adminName,hash);run('INSERT INTO memberships VALUES(?,?,?,?,NULL,1)',adminId,schoolId,adminId,'admin');audit({...a,school_id:schoolId},'create-school',schoolId);return {id:schoolId,name,email,password};
  });
 }
 function calendar(a){
  if(!['admin','teacher','student','parent'].includes(a.role))fail(403,'A school membership is required.');
  const visibleStudents=new Set(studentIds(a)),visibleCourses=new Set(courseIds(a)),manager=['admin','teacher'].includes(a.role);
  const seriesRows=all('SELECT x.session_id,x.series_id,x.ordinal,s.time_zone,s.session_count FROM lesson_series_sessions x JOIN lesson_series s ON s.school_id=x.school_id AND s.id=x.series_id WHERE x.school_id=?',a.school_id);
  const attendanceRows=all('SELECT session_id,student_id,status,version,updated_at FROM attendance WHERE school_id=?',a.school_id);
  const roster=all('SELECT r.*,s.name FROM scheduled_students r JOIN students s ON s.school_id=r.school_id AND s.id=r.student_id WHERE r.school_id=?',a.school_id);
  const enrolled=all('SELECT * FROM enrolments WHERE school_id=?',a.school_id),hasEnrollment=(sid,cid)=>enrolled.some(e=>e.student_id===sid&&e.course_id===cid);
  const sessions=all('SELECT s.*,l.title,l.course_id,c.title AS course_title,c.published,u.name AS teacher_name FROM scheduled_lessons s JOIN lessons l ON l.school_id=s.school_id AND l.id=s.lesson_id JOIN courses c ON c.school_id=l.school_id AND c.id=l.course_id JOIN memberships m ON m.school_id=s.school_id AND m.id=s.teacher_id JOIN users u ON u.id=m.user_id WHERE s.school_id=? ORDER BY s.starts_at,s.id',a.school_id).flatMap(s=>{
   const students=roster.filter(r=>r.session_id===s.id&&(a.role==='admin'||visibleStudents.has(r.student_id)&&hasEnrollment(r.student_id,s.course_id))).map(r=>{const mark=attendanceRows.find(x=>x.session_id===s.id&&x.student_id===r.student_id);return {id:r.student_id,name:r.name,attendance:{status:mark?.status||'unmarked',version:mark?.version||0,updatedAt:mark?.updated_at||null}};});
   if(a.role!=='admin'&&(!visibleCourses.has(s.course_id)||(a.role==='teacher'?s.teacher_id!==a.member_id:!s.published||!students.length)))return [];
   const series=seriesRows.find(x=>x.session_id===s.id);
   return [{series:series?{id:series.series_id,number:series.ordinal,count:series.session_count,timeZone:series.time_zone}:null,id:s.id,lessonId:s.lesson_id,courseId:s.course_id,title:s.title,courseTitle:s.course_title,teacherId:s.teacher_id,teacherName:s.teacher_name,startsAt:s.starts_at,endsAt:s.ends_at,status:s.status,version:s.version,students,canMarkAttendance:manager&&s.status==='scheduled'&&Date.parse(s.starts_at)<=Date.now(),canManage:manager&&s.status==='scheduled'&&Date.parse(s.starts_at)>Date.now()}];
  });
  const teachers=manager?all("SELECT m.id,u.name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.school_id=? AND m.role='teacher' AND m.active=1 AND u.active=1",a.school_id).filter(t=>a.role==='admin'||t.id===a.member_id).map(t=>({...t,courseIds:all('SELECT course_id FROM teacher_courses WHERE school_id=? AND member_id=?',a.school_id,t.id).map(r=>r.course_id),studentIds:all('SELECT student_id FROM teacher_students WHERE school_id=? AND member_id=?',a.school_id,t.id).map(r=>r.student_id)})):[];
  const courses=manager?all('SELECT id,title FROM courses WHERE school_id=? AND published=1 AND (licensed=0 OR ?=1)',a.school_id,a.curriculum).filter(c=>visibleCourses.has(c.id)).map(c=>({...c,lessons:orderedLessons(a,c.id).map(l=>({id:l.id,title:l.title})),students:all('SELECT id,name FROM students WHERE school_id=?',a.school_id).filter(s=>visibleStudents.has(s.id)&&hasEnrollment(s.id,c.id))})):[];
  return {sessions,courses,teachers,canSchedule:manager};
 }
 function managedSession(a,id){
  if(!['admin','teacher'].includes(a.role))fail(403,'Only admins and assigned teachers can manage lessons.');
  const s=one('SELECT s.*,l.course_id FROM scheduled_lessons s JOIN lessons l ON l.school_id=s.school_id AND l.id=s.lesson_id WHERE s.school_id=? AND s.id=?',a.school_id,id);
  if(!s||a.role==='teacher'&&(s.teacher_id!==a.member_id||!courseIds(a).includes(s.course_id)))fail(404,'Scheduled lesson not available.');
  return s;
 }
 function markAttendance(a,id,input){return transaction(()=>{
  const session=managedSession(a,id);
  if(session.status!=='scheduled'||Date.parse(session.starts_at)>Date.now())fail(409,'Attendance can be marked only after a scheduled lesson starts.');
  const studentId=text(input.studentId,100);
  if(!one('SELECT student_id FROM scheduled_students WHERE school_id=? AND session_id=? AND student_id=?',a.school_id,id,studentId))fail(404,'Student is not on this lesson roster.');
  if(a.role==='teacher'&&(!studentIds(a).includes(studentId)||!one('SELECT 1 FROM enrolments WHERE school_id=? AND student_id=? AND course_id=?',a.school_id,studentId,session.course_id)))fail(404,'Student attendance is not assigned to you.');
  if(!['present','absent','unmarked'].includes(input.status))fail(400,'Choose present, absent, or unmarked.');
  const old=one('SELECT version FROM attendance WHERE school_id=? AND session_id=? AND student_id=?',a.school_id,id,studentId),version=old?.version||0;
  if(!Number.isInteger(input.version)||input.version!==version)fail(409,'Attendance changed. Close this form and refresh before saving.');
  run('INSERT INTO attendance VALUES(?,?,?,?,?,?,?) ON CONFLICT(school_id,session_id,student_id) DO UPDATE SET status=excluded.status,version=excluded.version,marked_by=excluded.marked_by,updated_at=excluded.updated_at',a.school_id,id,studentId,input.status,version+1,a.member_id,new Date().toISOString());
  audit(a,'mark-attendance-'+input.status,id+':'+studentId);return {status:input.status,version:version+1};
 });}
 function saveScheduledLesson(a,id,input){return transaction(()=>writeScheduledLesson(a,id,input));}
 function createLessonSeries(a,input){
  if(!['admin','teacher'].includes(a.role))fail(403,'Only admins and assigned teachers can schedule a series.');
  const dates=weeklySessions(input);
  return transaction(()=>{
   const seriesId=randomUUID(),sessions=[];
   run('INSERT INTO lesson_series VALUES(?,?,?,?,?,?)',a.school_id,seriesId,input.timeZone,input.count,a.member_id,new Date().toISOString());
   dates.forEach((date,index)=>{try{const created=writeScheduledLesson(a,null,{...input,...date});run('INSERT INTO lesson_series_sessions VALUES(?,?,?,?)',a.school_id,seriesId,created.id,index+1);sessions.push(created.id);}catch(error){if(error.status)fail(error.status,'Session '+(index+1)+' ('+date.startsAt.slice(0,10)+'): '+error.message+' No sessions were saved.');throw error;}});
   audit(a,'create-weekly-series',seriesId);return {id:seriesId,sessionIds:sessions};
  });
 }
 function changeLessonSeries(a,id,input){
  if(!['admin','teacher'].includes(a.role))fail(403,'Only admins and assigned teachers can manage a series.');
  if(!['all','following'].includes(input.scope)||!['reschedule','cancel'].includes(input.action))fail(400,'Choose which sessions to change and an action.');
  return transaction(()=>{
   const series=one('SELECT * FROM lesson_series WHERE school_id=? AND id=?',a.school_id,id);if(!series)fail(404,'Series not available.');
   const rows=all('SELECT s.*,x.ordinal FROM lesson_series_sessions x JOIN scheduled_lessons s ON s.school_id=x.school_id AND s.id=x.session_id WHERE x.school_id=? AND x.series_id=? ORDER BY x.ordinal',a.school_id,id);
   const pivot=rows.find(s=>s.id===input.sessionId),now=Date.now();
   if(!pivot)fail(404,'Series session not available.');managedSession(a,pivot.id);
   if(pivot.status!=='scheduled'||Date.parse(pivot.starts_at)<=now)fail(409,'Select an upcoming scheduled session.');
   const targets=rows.filter(s=>s.status==='scheduled'&&Date.parse(s.starts_at)>now&&(input.scope==='all'||s.ordinal>=pivot.ordinal));
   for(const target of targets)managedSession(a,target.id);
   const expected=input.versions;
   if(!Array.isArray(expected)||expected.length!==targets.length||new Set(expected.map(v=>v?.id)).size!==targets.length||targets.some(s=>!expected.some(v=>v&&v.id===s.id&&Number.isInteger(v.version)&&v.version===s.version)))fail(409,'The series changed. Close this form and refresh the calendar before trying again.');
   if(input.action==='cancel'){
    for(const target of targets){run("UPDATE scheduled_lessons SET status='cancelled',version=version+1,updated_at=? WHERE school_id=? AND id=?",new Date().toISOString(),a.school_id,target.id);audit(a,'cancel-scheduled-lesson',target.id);}
   }else{
    const first=targets[0],indices=targets.map(s=>s.ordinal-first.ordinal),dates=weeklySessions({startsAt:input.startsAt,endsAt:input.endsAt,timeZone:series.time_zone,count:Math.max(2,indices.at(-1)+1)},indices),excluded=new Set(targets.map(s=>s.id));
    targets.forEach((target,index)=>{const studentIds=all('SELECT student_id FROM scheduled_students WHERE school_id=? AND session_id=?',a.school_id,target.id).map(r=>r.student_id);try{writeScheduledLesson(a,target.id,{lessonId:target.lesson_id,teacherId:target.teacher_id,studentIds,version:target.version,...dates[index]},excluded);}catch(error){if(error.status)fail(error.status,'Session '+target.ordinal+': '+error.message+' No sessions were changed.');throw error;}});
   }
   audit(a,input.action==='cancel'?'cancel-weekly-series':'reschedule-weekly-series',id);return {count:targets.length};
  });
 }
 function writeScheduledLesson(a,id,input,excluded=new Set()){
  if(!['admin','teacher'].includes(a.role))fail(403,'Only admins and assigned teachers can schedule lessons.');
   const old=id?managedSession(a,id):null;
   if(old&&(input.version!==old.version||!Number.isInteger(input.version)))fail(409,'This lesson changed. Refresh the calendar before saving.');
   if(old&&(old.status!=='scheduled'||Date.parse(old.starts_at)<=Date.now()))fail(409,'Only upcoming scheduled lessons can be changed.');
   const lessonId=text(input.lessonId,100),teacherId=text(input.teacherId,100),l=lesson(a,lessonId);
   if(!l.published)fail(400,'Publish the course before scheduling lessons.');
   if(a.role==='teacher'&&teacherId!==a.member_id)fail(403,'Teachers can schedule only their own classes.');
   if(!one("SELECT m.id FROM memberships m JOIN users u ON u.id=m.user_id JOIN teacher_courses tc ON tc.school_id=m.school_id AND tc.member_id=m.id WHERE m.school_id=? AND m.id=? AND m.role='teacher' AND m.active=1 AND u.active=1 AND tc.course_id=?",a.school_id,teacherId,l.course_id))fail(400,'Choose an active teacher assigned to this course.');
   const students=input.studentIds;
   if(!Array.isArray(students)||!students.length||students.length>500||new Set(students).size!==students.length||students.some(s=>typeof s!=='string'))fail(400,'Choose at least one unique enrolled student.');
   const allowed=all('SELECT e.student_id FROM enrolments e JOIN teacher_students ts ON ts.school_id=e.school_id AND ts.student_id=e.student_id WHERE e.school_id=? AND e.course_id=? AND ts.member_id=?',a.school_id,l.course_id,teacherId).map(r=>r.student_id);
   if(students.some(s=>!allowed.includes(s)))fail(400,'Every student must be enrolled and assigned to the chosen teacher.');
   const parse=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)fail(400,'Choose a valid start and end time.');return Date.parse(v);};
   const start=parse(input.startsAt),end=parse(input.endsAt);
   if(start<=Date.now()||end-start<5*60000||end-start>8*3600000)fail(400,'Choose a future lesson lasting between 5 minutes and 8 hours.');
   const conflicts=all("SELECT id,teacher_id FROM scheduled_lessons WHERE school_id=? AND status='scheduled' AND starts_at<? AND ends_at>? AND id<>?",a.school_id,input.endsAt,input.startsAt,id||'');
   if(conflicts.filter(s=>!excluded.has(s.id)).some(s=>s.teacher_id===teacherId||all('SELECT student_id FROM scheduled_students WHERE school_id=? AND session_id=?',a.school_id,s.id).some(r=>students.includes(r.student_id))))fail(409,'The teacher or a selected student already has a lesson at that time. Choose another time.');
   const sessionId=id||randomUUID(),now=new Date().toISOString();
   if(old)run('UPDATE scheduled_lessons SET lesson_id=?,teacher_id=?,starts_at=?,ends_at=?,version=version+1,updated_at=? WHERE school_id=? AND id=?',lessonId,teacherId,input.startsAt,input.endsAt,now,a.school_id,id);
   else run('INSERT INTO scheduled_lessons VALUES(?,?,?,?,?,?,?,1,?,?)',a.school_id,sessionId,lessonId,teacherId,input.startsAt,input.endsAt,'scheduled',a.member_id,now);
   run('DELETE FROM scheduled_students WHERE school_id=? AND session_id=?',a.school_id,sessionId);for(const sid of students)run('INSERT INTO scheduled_students VALUES(?,?,?)',a.school_id,sessionId,sid);
   audit(a,old?'reschedule-lesson':'schedule-lesson',sessionId);return {id:sessionId};
 }
 function cancelScheduledLesson(a,id,input){return transaction(()=>{const s=managedSession(a,id);if(!Number.isInteger(input.version)||input.version!==s.version)fail(409,'This lesson changed. Refresh the calendar before cancelling.');if(s.status!=='scheduled'||Date.parse(s.starts_at)<=Date.now())fail(409,'Only upcoming scheduled lessons can be cancelled.');run("UPDATE scheduled_lessons SET status='cancelled',version=version+1,updated_at=? WHERE school_id=? AND id=?",new Date().toISOString(),a.school_id,id);audit(a,'cancel-scheduled-lesson',id);return {ok:true};});}
 function courseNotifications(a){if(!['admin','teacher'].includes(a.role))return [];const reads=new Set(all('SELECT event_id FROM notification_reads WHERE school_id=? AND member_id=?',a.school_id,a.member_id).map(r=>r.event_id));const rows=all('SELECT r.*,c.title AS course_title FROM course_reviews r JOIN courses c ON c.school_id=r.school_id AND c.id=r.course_id WHERE r.school_id=? ORDER BY r.rowid DESC',a.school_id);const assigned=new Set(courseIds(a));return rows.filter(r=>a.role==='admin'||(r.requested_by===a.member_id&&r.decided_at&&assigned.has(r.course_id))).map(r=>{const request=a.role==='admin',id=r.id+(request?':request':':decision');return {id,courseId:r.course_id,courseTitle:r.course_title,title:request?'Course review requested':r.status==='approved'?'Course approved and published':'Changes requested',message:request?r.request_note||'A teacher has submitted this course for your review.':r.feedback||'Your course is approved and published.',createdAt:request?r.requested_at:r.decided_at,status:r.status,read:reads.has(id)};}).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
 function exerciseNotifications(a,reads){
  if(!['student','parent','teacher'].includes(a.role))return [];
  const teacher=a.role==='teacher';
  const scope=teacher?'EXISTS(SELECT 1 FROM teacher_students ts JOIN teacher_courses tc ON tc.school_id=ts.school_id AND tc.member_id=ts.member_id WHERE ts.school_id=x.school_id AND ts.member_id=? AND ts.student_id=x.student_id AND tc.course_id=l.course_id)':a.role==='parent'?'EXISTS(SELECT 1 FROM parent_children pc WHERE pc.school_id=x.school_id AND pc.member_id=? AND pc.student_id=x.student_id)':'x.student_id=?';
  return all(`SELECT x.id,x.attempt_no,x.created_at,s.name student,l.title lesson,c.title course,r.feedback,r.updated_at,r.version FROM attempts x
   JOIN students s ON s.school_id=x.school_id AND s.id=x.student_id JOIN lessons l ON l.school_id=x.school_id AND l.id=x.lesson_id
   JOIN courses c ON c.school_id=l.school_id AND c.id=l.course_id JOIN enrolments e ON e.school_id=x.school_id AND e.student_id=x.student_id AND e.course_id=c.id
   LEFT JOIN reviews r ON r.school_id=x.school_id AND r.attempt_id=x.id
   WHERE x.school_id=? AND ${scope} AND ${teacher?'x.attempt_no>1 AND r.attempt_id IS NULL':'r.attempt_id IS NOT NULL'}`,a.school_id,a.role==='student'?a.student_id:a.member_id).map(x=>{
    const id=x.id+(teacher?':resubmitted':':feedback:'+x.version);
    return {kind:'exercise',id,attemptId:x.id,attemptNo:x.attempt_no,studentName:x.student,lessonTitle:x.lesson,courseTitle:x.course,status:teacher?'resubmitted':'feedback',title:teacher?x.student+' resubmitted an exercise':x.version>1?'Updated teacher feedback':'New teacher feedback',message:teacher?'The updated code is ready to review.':x.feedback,createdAt:teacher?x.created_at:x.updated_at,read:reads.has(id)};
   });
 }
 function notifications(a){
  if(a.role==='owner')return [];
  const reads=new Set(all('SELECT event_id FROM notification_reads WHERE school_id=? AND member_id=?',a.school_id,a.member_id).map(r=>r.event_id)),now=Date.now();
  const calendarItems=calendar(a).sessions.flatMap(s=>{
   const stored=one('SELECT updated_at FROM scheduled_lessons WHERE school_id=? AND id=?',a.school_id,s.id),common={kind:'calendar',sessionId:s.id,courseTitle:s.courseTitle,lessonTitle:s.title,startsAt:s.startsAt,endsAt:s.endsAt,teacherName:s.teacherName,students:s.students,series:s.series,status:s.status},items=[];
   if(s.status==='scheduled'&&Date.parse(s.startsAt)>now&&Date.parse(s.startsAt)<=now+86400000){const id=s.id+':reminder:'+s.version;items.push({...common,id,title:'Lesson starts within 24 hours',message:'Your upcoming lesson is on the calendar. Check the current time shown here.',createdAt:new Date(Date.parse(s.startsAt)-86400000).toISOString(),read:reads.has(id)});}
   if(s.version>1&&Date.parse(stored.updated_at)>=now-30*86400000){const id=s.id+':change:'+s.version;items.push({...common,id,title:s.status==='cancelled'?'Lesson cancelled':'Lesson schedule updated',message:s.status==='cancelled'?'This session has been cancelled. It stays in your calendar for reference.':'The time, lesson, teacher or student list was updated. The current details are shown here.',createdAt:stored.updated_at,read:reads.has(id)});}
   if(s.status==='scheduled'&&Date.parse(s.startsAt)<=now){
    if(a.role==='parent')for(const student of s.students.filter(x=>x.attendance.status==='absent')){const id=s.id+':absence:'+digest(student.id+':'+student.attendance.version).slice(0,24);items.push({...common,kind:'attendance',attendanceType:'absence',id,title:student.name+' was marked absent',message:'Attendance for this lesson is recorded as absent. If this looks incorrect, contact your school or teacher.',students:[student],status:'absent',createdAt:student.attendance.updatedAt,read:reads.has(id)});}
    if(a.role==='teacher'&&Date.parse(s.endsAt)<=now){const unmarked=s.students.filter(x=>x.attendance.status==='unmarked');if(unmarked.length){const fingerprint=unmarked.map(x=>x.id+':'+x.attendance.version).sort().join('|'),id=s.id+':attendance:'+digest(fingerprint).slice(0,24);items.push({...common,kind:'attendance',attendanceType:'unmarked',id,title:'Attendance needs marking',message:unmarked.length+' '+(unmarked.length===1?'student is':'students are')+' still unmarked for this finished lesson.',students:unmarked,status:'unmarked',createdAt:unmarked.map(x=>x.attendance.updatedAt||s.endsAt).sort().at(-1),read:reads.has(id)});}}
   }
   return items;
  });
  return [...courseNotifications(a).map(n=>({...n,kind:'course'})),...calendarItems,...exerciseNotifications(a,reads)].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 }
 function setNotificationRead(a,id,read){if(typeof read!=='boolean')fail(400,'Choose read or unread.');if(!notifications(a).some(n=>n.id===id))fail(404,'Notification not available.');if(read)run('INSERT INTO notification_reads VALUES(?,?,?,?) ON CONFLICT(school_id,member_id,event_id) DO UPDATE SET read_at=excluded.read_at',a.school_id,a.member_id,id,new Date().toISOString());else run('DELETE FROM notification_reads WHERE school_id=? AND member_id=? AND event_id=?',a.school_id,a.member_id,id);return {ok:true};}
 function orderedLessons(a,id){return all('SELECT l.* FROM lessons l LEFT JOIN lesson_order o ON o.school_id=l.school_id AND o.lesson_id=l.id WHERE l.school_id=? AND l.course_id=? ORDER BY COALESCE(o.position,2147483647),l.rowid',a.school_id,id).map(l=>lessonFormat(l));}
 function reorderLessons(a,id,input){return transaction(()=>{const c=bumpCourse(a,id,input.version);if(c.published)fail(409,'Save this course as a draft before reordering lessons.');const lessons=orderedLessons(a,id),ids=input.lessonIds;if(!Array.isArray(ids)||ids.length!==lessons.length||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'||!lessons.some(l=>l.id===x)))fail(400,'Include every lesson in this course exactly once.');ids.forEach((lessonId,index)=>run('INSERT INTO lesson_order VALUES(?,?,?) ON CONFLICT(school_id,lesson_id) DO UPDATE SET position=excluded.position',a.school_id,lessonId,index));audit(a,'reorder-course-lessons',id);return {ok:true};});}
 function courseReviews(a,id){return all('SELECT r.*,u.name AS requester,v.name AS reviewer FROM course_reviews r JOIN memberships m ON m.id=r.requested_by JOIN users u ON u.id=m.user_id LEFT JOIN memberships n ON n.id=r.decided_by LEFT JOIN users v ON v.id=n.user_id WHERE r.school_id=? AND r.course_id=? ORDER BY r.rowid DESC',a.school_id,id);}
 function requestCourseReview(a,id,input){if(a.role!=='teacher')fail(403,'Only assigned teachers can request course review.');const note=input.note===''?'':text(input.note,1000);return transaction(()=>{const c=bumpCourse(a,id,input.version);if(c.published)fail(409,'Only draft courses can be submitted for review.');if(!one('SELECT id FROM lessons WHERE school_id=? AND course_id=?',a.school_id,id))fail(400,'Add at least one lesson before requesting review.');const reviewId=randomUUID();run('INSERT INTO course_reviews VALUES(?,?,?,?,?,?,?,?,NULL,NULL,NULL)',reviewId,a.school_id,id,c.version+1,'pending',a.member_id,note,new Date().toISOString());audit(a,'request-course-review',reviewId);return {id:reviewId};});}
 function decideCourseReview(a,id,input){if(a.role!=='admin')fail(403,'School Admin access required.');if(!['changes','approved'].includes(input.decision))fail(400,'Choose request changes or approve.');const feedback=input.decision==='changes'?text(input.feedback,2000):input.feedback===''?'':text(input.feedback,2000);return transaction(()=>{const c=bumpCourse(a,id,input.version,true),review=one("SELECT * FROM course_reviews WHERE school_id=? AND course_id=? AND id=? AND status='pending'",a.school_id,id,typeof input.reviewId==='string'?input.reviewId:'');if(!review||review.course_version!==c.version||c.published)fail(409,'This review is no longer current. Reopen the builder.');run('UPDATE course_reviews SET status=?,feedback=?,decided_by=?,decided_at=? WHERE id=?',input.decision,feedback,a.member_id,new Date().toISOString(),review.id);if(input.decision==='approved')run('UPDATE courses SET published=1 WHERE school_id=? AND id=?',a.school_id,id);audit(a,input.decision==='approved'?'approve-publish-course':'request-course-changes',review.id);return {ok:true};});}
 function editableCourse(a,id){if(!['admin','teacher'].includes(a.role))fail(403,'Course author access required.');if(a.role==='teacher'&&!one('SELECT 1 FROM teacher_courses WHERE school_id=? AND member_id=? AND course_id=?',a.school_id,a.member_id,id))fail(404,'Course not assigned to you.');const c=one('SELECT * FROM courses WHERE school_id=? AND id=?',a.school_id,id);if(!c)fail(404,'Course not found.');if(c.licensed)fail(403,'Curriculum packs cannot be edited in this builder.');return {...c,version:one('SELECT version FROM course_versions WHERE school_id=? AND course_id=?',a.school_id,id)?.version||0};}
 function bumpCourse(a,id,version,reviewDecision=false){const c=editableCourse(a,id);if(!reviewDecision&&one("SELECT id FROM course_reviews WHERE school_id=? AND course_id=? AND status='pending'",a.school_id,id))fail(409,'This course is awaiting review. An admin must request changes before editing.');if(!Number.isInteger(version)||version!==c.version)fail(409,'This course changed. Reopen the builder before saving.');run('INSERT INTO course_versions VALUES(?,?,1) ON CONFLICT(school_id,course_id) DO UPDATE SET version=version+1',a.school_id,id);return c;}
 function createCourse(a,input){if(a.role!=='admin')fail(403,'School Admin access required.');const title=text(input.title,120),id=randomUUID();return transaction(()=>{run('INSERT INTO courses VALUES(?,?,?,0,0)',a.school_id,id,title);audit(a,'create-course',id);return {id};});}
 function courseBuilder(a,id){const c=editableCourse(a,id);return {...c,hasSource:!!one('SELECT 1 FROM course_import_sources WHERE school_id=? AND course_id=?',a.school_id,id),canPublish:a.role==='admin',reviews:courseReviews(a,id),lessons:orderedLessons(a,id).map(l=>({...l,hasAttempts:!!one('SELECT id FROM attempts WHERE school_id=? AND lesson_id=? LIMIT 1',a.school_id,l.id)}))};}
 function saveCourse(a,id,input){if(a.role!=='admin')fail(403,'Only School Admins can change course settings or publish.');const title=text(input.title,120);if(typeof input.published!=='boolean')fail(400,'Choose draft or published.');return transaction(()=>{const previous=bumpCourse(a,id,input.version);if(input.published&&!previous.published&&one('SELECT id FROM course_reviews WHERE school_id=? AND course_id=?',a.school_id,id))fail(409,'Submit this course for review and use Approve and publish.');if(input.published&&!one('SELECT id FROM lessons WHERE school_id=? AND course_id=?',a.school_id,id))fail(400,'Add at least one lesson before publishing.');run('UPDATE courses SET title=?,published=? WHERE school_id=? AND id=?',title,Number(input.published),a.school_id,id);audit(a,input.published?'publish-course':'save-course-draft',id);return {ok:true};});}
 function saveCourseLesson(a,id,input){return transaction(()=>{const c=bumpCourse(a,id,input.version);if(c.published)fail(409,'Save this course as a draft before editing its lessons.');const title=text(input.title,120),explanation=text(input.explanation,2000);let lessonId=input.id,old;
  if(lessonId!==undefined){if(typeof lessonId!=='string')fail(404,'Lesson not found.');old=one('SELECT * FROM lessons WHERE school_id=? AND course_id=? AND id=?',a.school_id,id,lessonId);if(typeof lessonId!=='string'||!old)fail(404,'Lesson not found.');if(one('SELECT id FROM attempts WHERE school_id=? AND lesson_id=?',a.school_id,lessonId))fail(409,'This lesson has saved student work. Add a new lesson to change the activity.');}
  let format;try{format=LessonTypes.prepare(input,old?lessonFormat(old,true):null);}catch(e){fail(400,e.message);}const {starter,solution}=format;
  if(format.type==='coding')try{engine.execute(starter);engine.execute(solution);}catch(e){fail(400,'Check the starter and model solution: '+e.message);}
  if(old)run('UPDATE lessons SET title=?,explanation=?,starter=?,solution=? WHERE school_id=? AND id=?',title,explanation,starter,solution,a.school_id,lessonId);else{lessonId=randomUUID();run('INSERT INTO lessons VALUES(?,?,?,?,?,?,?)',a.school_id,lessonId,id,title,explanation,starter,solution);}
  run('INSERT INTO lesson_formats VALUES(?,?,?,?) ON CONFLICT(school_id,lesson_id) DO UPDATE SET type=excluded.type,config=excluded.config',a.school_id,lessonId,format.type,JSON.stringify(format.config));audit(a,'save-course-lesson',lessonId);return {id:lessonId};});}
 const dashboardWithAssignments=a=>{const result=dashboard(a);if(a.role==='parent'){const visible=new Set(result.courses.map(c=>c.id));result.students=result.students.map(child=>({...child,courseIds:all('SELECT course_id FROM enrolments WHERE school_id=? AND student_id=?',a.school_id,child.id).map(x=>x.course_id).filter(id=>visible.has(id))}));}if(a.role!=='owner')result.calendar=calendar(a);if(a.role!=='owner')result.notifications=notifications(a);if(result.courses&&['admin','teacher'].includes(a.role))result.courses=result.courses.map(c=>({...c,reviewStatus:courseReviews(a,c.id)[0]?.status||null}));if(result.accounts){result.accounts=result.accounts.map(m=>({...m,linkAvailable:!!eligibleAccount(a.school_id,m.id),invitation:invitationInfo(a.school_id,m.id),...assignmentInfo(a,one('SELECT * FROM memberships WHERE id=?',m.id))}));result.capacity=capacity(a.school_id);}if(result.schools){result.schools=result.schools.map(s=>({...s,capacity:capacity(s.id)}));result.plans=plans;}return result;};
 return {db,mail,seed,bootstrapOwner,revokeInvite,issueLink,redeemLink,authenticate,login,logout,switchMembership,dashboard:dashboardWithAssignments,readLesson,lessonMedia,lessonAsset,lessonImage,submit,review,setMember,setSchool,createMember,setAssignments,setSubscription,createSchool,createCourse,courseBuilder,saveCourse,saveCourseLesson,requestCourseReview,decideCourseReview,setNotificationRead,reorderLessons,calendar,saveScheduledLesson,cancelScheduledLesson,createLessonSeries,changeLessonSeries,markAttendance};
}
module.exports={createStore,ApiError,digest};
