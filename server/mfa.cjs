const {createHmac,createCipheriv,createDecipheriv,randomBytes,timingSafeEqual}=require('node:crypto');
const {ApiError,digest}=require('./core.cjs');
function totp(secret,step){
 const buf=Buffer.alloc(8);buf.writeBigUInt64BE(BigInt(step));
 const mac=createHmac('sha1',secret).update(buf).digest(),offset=mac[19]&15;
 return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
function base32(secret){
 const bits=[...secret].map(b=>b.toString(2).padStart(8,'0')).join('');
 return bits.match(/.{5}/g).map(b=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(b,2)]).join('');
}
function createMfa(db,key){
 db.exec(`CREATE TABLE IF NOT EXISTS mfa_keys(user_id TEXT PRIMARY KEY REFERENCES users(id),secret TEXT NOT NULL,last_step INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS mfa_sessions(token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS mfa_recovery(user_id TEXT NOT NULL REFERENCES users(id),code_hash TEXT NOT NULL,PRIMARY KEY(user_id,code_hash));`);
 const pending=new Map();
 const required=a=>Boolean(a.platform_owner||db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND active=1 AND role='admin'").get(a.user_id));
 const verified=a=>!!db.prepare('SELECT 1 FROM mfa_sessions WHERE token_hash=?').get(a.token_hash);
 const mark=a=>db.prepare('INSERT INTO mfa_sessions VALUES(?)').run(a.token_hash);
 function begin(a){
  for(const [id,p] of pending)if(p.until<Date.now()||p.user===a.user_id)pending.delete(id);
  const row=db.prepare('SELECT 1 FROM mfa_keys WHERE user_id=?').get(a.user_id);
  const secret=row?null:randomBytes(20);
  pending.set(a.token_hash,{user:a.user_id,until:Date.now()+300000,secret,tries:0});
  return {mfa:true,setupKey:secret?base32(secret):null};
 }
 function finish(a,code){
  const p=pending.get(a.token_hash);
  if(!p||Date.now()>=p.until||++p.tries>5)throw new ApiError(401,'Start sign-in again.');
  const row=db.prepare('SELECT * FROM mfa_keys WHERE user_id=?').get(a.user_id);
  let secret=p.secret,recoveryCodes=[];
  if(row){
   const packed=Buffer.from(row.secret,'base64'),cipher=createDecipheriv('aes-256-gcm',key,packed.subarray(0,12));
   cipher.setAuthTag(packed.subarray(12,28));secret=Buffer.concat([cipher.update(packed.subarray(28)),cipher.final()]);
  }
  const current=Math.floor(Date.now()/30000);
  const step=[current,current-1,current+1].find(i=>typeof code==='string'&&/^\d{6}$/.test(code)&&timingSafeEqual(Buffer.from(code),Buffer.from(totp(secret,i))));
  db.exec('BEGIN IMMEDIATE');
  try{
   if(!row&&step!==undefined){
    const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
    const ciphertext=Buffer.concat([cipher.update(secret),cipher.final()]);
    db.prepare('INSERT INTO mfa_keys VALUES(?,?,?)').run(a.user_id,Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString('base64'),step);
    recoveryCodes=Array.from({length:8},()=>randomBytes(8).toString('hex'));
    for(const c of recoveryCodes)db.prepare('INSERT INTO mfa_recovery VALUES(?,?)').run(a.user_id,digest(c));
   }else{
    let accepted=false;
    if(row&&step!==undefined)accepted=db.prepare('UPDATE mfa_keys SET last_step=? WHERE user_id=? AND last_step<?').run(step,a.user_id,step).changes===1;
    else if(row&&typeof code==='string')accepted=db.prepare('DELETE FROM mfa_recovery WHERE user_id=? AND code_hash=?').run(a.user_id,digest(code)).changes===1;
    if(!accepted)throw new ApiError(403,'Invalid or already used code.');
   }
   const token=randomBytes(32).toString('hex'),hash=digest(token);
   db.prepare('UPDATE sessions SET token_hash=? WHERE token_hash=?').run(hash,a.token_hash);
   mark({token_hash:hash});
   db.exec('COMMIT');pending.delete(a.token_hash);return {token,recoveryCodes};
  }catch(err){db.exec('ROLLBACK');throw err;}
 }
 return {required,verified,mark,begin,finish};
}
module.exports={createMfa,totp};
