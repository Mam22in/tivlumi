const {randomUUID,createHash}=require('node:crypto');
const {ApiError}=require('./core.cjs');
const digest=s=>createHash('sha256').update(s).digest('hex');
function createLocalMail(db,enabled){
 db.exec(`CREATE TABLE IF NOT EXISTS local_mail(
 id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),member_id TEXT NOT NULL,
 recipient TEXT NOT NULL,school TEXT NOT NULL,name TEXT NOT NULL,purpose TEXT NOT NULL,token TEXT NOT NULL,
 expires_at INTEGER NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,delivered_at INTEGER);
 CREATE TABLE IF NOT EXISTS local_mail_settings(school_id TEXT PRIMARY KEY REFERENCES schools(id),fail INTEGER NOT NULL DEFAULT 0);`);
 // Delays after the initial failure and the following two failed retries.
 const delays=[30000,120000,600000];
 if(!db.prepare('PRAGMA table_info(local_mail)').all().some(c=>c.name==='next_retry')){
  db.exec('ALTER TABLE local_mail ADD COLUMN next_retry INTEGER');
  db.prepare("UPDATE local_mail SET next_retry=? WHERE status IN ('queued','failed') AND attempts<=?").run(Date.now()+delays[0],delays.length);
 }
 db.exec('CREATE INDEX IF NOT EXISTS local_mail_due ON local_mail(next_retry) WHERE next_retry IS NOT NULL');
 const one=(sql,...args)=>db.prepare(sql).get(...args);
 function authorize(a){if(!enabled||a.role!=='admin')throw new ApiError(403,'Local test inbox requires school admin access.');}
 function linkStatus(row){
  const link=one('SELECT * FROM account_links WHERE member_id=? AND school_id=?',row.member_id,row.school_id);
  if(!link||link.token_hash!==digest(row.token)||!link.expires_at)return 'unavailable';
  if(link.expires_at<=Date.now())return 'expired';
  const eligible=one('SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id JOIN schools s ON s.id=m.school_id WHERE m.id=? AND m.school_id=? AND m.active=1 AND u.active=1 AND s.active=1 AND u.platform_owner=0 AND u.email=?',row.member_id,row.school_id,row.recipient);
  return eligible?'active':'unavailable';
 }
 function deliver(id,school){
  const row=one('SELECT * FROM local_mail WHERE id=? AND school_id=?',id,school);
  if(!row)throw new ApiError(404,'Message unavailable.');
  if(row.status==='delivered'||row.status==='cancelled')return;
  if(linkStatus(row)!=='active'){db.prepare("UPDATE local_mail SET status='cancelled', next_retry=NULL WHERE id=?").run(id);return;}
  const fail=one('SELECT fail FROM local_mail_settings WHERE school_id=?',school)?.fail;
  const now=Date.now(),delay=delays[row.attempts];
  const next=fail&&delay?Math.min(now+delay,row.expires_at):null;
  db.prepare('UPDATE local_mail SET status=?,attempts=attempts+1,delivered_at=?,next_retry=? WHERE id=?').run(fail?'failed':'delivered',fail?null:now,next,id);
 }
 function enqueue(a,member,link){
  if(!enabled)return;
  const target=one('SELECT u.email,u.name,s.name school FROM memberships m JOIN users u ON u.id=m.user_id JOIN schools s ON s.id=m.school_id WHERE m.id=? AND m.school_id=?',member,a.school_id);
  const id=randomUUID();
  db.prepare('INSERT INTO local_mail(id,school_id,member_id,recipient,school,name,purpose,token,expires_at,status,attempts,created_at,delivered_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,?,NULL)').run(id,a.school_id,member,target.email,target.school,target.name,link.purpose,link.token,link.expiresAt,'queued',Date.now());
  deliver(id,a.school_id);
 }
 function list(a,origin){
  authorize(a);
  const rows=db.prepare('SELECT * FROM local_mail WHERE school_id=? ORDER BY created_at DESC,id DESC').all(a.school_id);
  return {fail:!!one('SELECT fail FROM local_mail_settings WHERE school_id=?',a.school_id)?.fail,messages:rows.map(row=>{
   const status=linkStatus(row),url=status==='active'?origin+'/access#'+row.token:null;
   const subject=row.purpose==='invite'?'Your invitation to '+row.school:'Reset your '+row.school+' password';
   return {id:row.id,recipient:row.recipient,subject,status:row.status,attempts:row.attempts,nextRetryAt:status==='active'?row.next_retry:null,createdAt:row.created_at,deliveredAt:row.delivered_at,expiresAt:row.expires_at,linkStatus:status,url:row.status==='delivered'?url:null,
    text:'Hello '+row.name+',\n\n'+(row.purpose==='invite'?row.school+' has invited you to join CodeSprout. Set your password to activate your account.':'A password reset was requested by your school admin for your '+row.school+' account.')+'\n\nThis link can be used once and expires at '+new Date(row.expires_at).toISOString()+'.\nIf you did not expect this message, contact your school.\n\n'+row.school+' · CodeSprout'};
  })};
 }
 function configure(a,fail){authorize(a);if(typeof fail!=='boolean')throw new ApiError(400,'Choose a delivery test mode.');db.prepare('INSERT INTO local_mail_settings VALUES(?,?) ON CONFLICT(school_id) DO UPDATE SET fail=excluded.fail').run(a.school_id,Number(fail));}
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE');
  try{fn();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
 }
 function retry(a,id){authorize(a);transaction(()=>deliver(id,a.school_id));}
 function runDue(){
  if(!enabled||!one('SELECT 1 FROM local_mail WHERE next_retry<=? LIMIT 1',Date.now()))return;
  transaction(()=>{
   const rows=db.prepare('SELECT id,school_id FROM local_mail WHERE next_retry<=? ORDER BY next_retry LIMIT 50').all(Date.now());
   for(const row of rows)deliver(row.id,row.school_id);
  });
 }

 return {enqueue,list,configure,retry,runDue};
}
module.exports={createLocalMail};
