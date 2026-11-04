'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomBytes,randomUUID,scryptSync,createCipheriv,createDecipheriv}=require('node:crypto');
const {capture,verify}=require('./recovery.cjs');
const magic=Buffer.from('CodeSproutPortable\x01','ascii'),limit=256*1024*1024;
function derive(password,salt){return scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:256*1024*1024});}
function seal(bytes,password){
 const salt=randomBytes(16),iv=randomBytes(12),header=Buffer.concat([magic,salt,iv]),key=derive(password,salt);
 try{const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);
 return Buffer.concat([header,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);}finally{key.fill(0);}
}
function open(bytes,password){
 const h=magic.length+28;if(bytes.length<=h+16||!bytes.subarray(0,magic.length).equals(magic))throw Error('Not a supported portable CodeSprout archive.');
 const key=derive(password,bytes.subarray(magic.length,h-12));
 try{const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(h-12,h));cipher.setAAD(bytes.subarray(0,h));cipher.setAuthTag(bytes.subarray(-16));
 return Buffer.concat([cipher.update(bytes.subarray(h,-16)),cipher.final()]);}catch{throw Error('Incorrect passphrase or damaged archive.');}finally{key.fill(0);}
}
async function recover(action,password,archive,root=__dirname,production=false){
 if(!['Backup','Restore','Verify'].includes(action))throw Error('Use Backup, Restore or Verify.');
 if(action==='Backup'&&password.toString('utf8').length<16)throw Error('Use a passphrase of at least 16 characters.');
 if(production&&!path.isAbsolute(root))throw Error('Choose an absolute recovery directory.');
 const source=production?process.env.SPROUT_DATABASE:path.join(root,'data','pilot.sqlite');
 if(production&&action==='Backup'&&(!source||!path.isAbsolute(source)))throw Error('Set SPROUT_DATABASE to the absolute production database path.');
 function checkProduction(file){
  if(!production)return;
  const db=new (require('node:sqlite').DatabaseSync)(file,{readOnly:true});
  try{if(db.prepare('PRAGMA application_id').get().application_id!==require('./production.cjs').applicationId)throw Error('This is not a CodeSprout production database.');}finally{db.close();}
 }
 const base=production?root:path.join(root,'recovery'),out=path.join(base,action==='Backup'?'portable':'restored');fs.mkdirSync(out,{recursive:true,mode:0o700});
 const tmp=fs.mkdtempSync(path.join(base,'portable-stage-')),stage=path.join(tmp,'copy.sqlite'),token=randomUUID();let plain;
 try{
 if(action==='Backup'){
 checkProduction(source);const stats=await capture(source,stage);checkProduction(stage);
 if(fs.statSync(stage).size>limit)throw Error('Portable pilot backups support databases up to 256 MiB.');
 plain=fs.readFileSync(stage);const bytes=seal(plain,password),sealed=path.join(tmp,'encrypted');
 fs.writeFileSync(sealed,bytes,{flag:'wx',mode:0o600});const file=path.join(out,'portable-'+token+'.sproutpack');
 fs.renameSync(sealed,file);return {archive:file,verified:stats};
 }
 if(!archive||!fs.statSync(archive).isFile()||fs.statSync(archive).size>limit+magic.length+44)throw Error('Choose a portable archive within the pilot size limit.');
 plain=open(fs.readFileSync(archive),password);fs.writeFileSync(stage,plain,{flag:'wx',mode:0o600});checkProduction(stage);const stats=verify(stage);if(action==='Verify')return {verified:stats};const file=path.join(out,'portable-'+token+'.sqlite');fs.renameSync(stage,file);return {restoredCopy:file,verified:stats};
 }finally{plain?.fill(0);for(const name of ['copy.sqlite','copy.sqlite-wal','copy.sqlite-shm','copy.sqlite-journal','encrypted'])fs.rmSync(path.join(tmp,name),{force:true});fs.rmdirSync(tmp);}
}
if(require.main===module)(async()=>{const pass=Buffer.from(fs.readFileSync(0,'utf8').trim(),'base64');try{if(!pass.length)throw Error('Missing passphrase.');const [action,archive,mode,output]=process.argv.slice(2);if(mode&&mode!=='--production')throw Error('Unknown recovery mode.');if(mode&&!output)throw Error('Choose a production recovery directory.');console.log(JSON.stringify(await recover(action,pass,archive,output,mode==='--production')));}finally{pass.fill(0);}})().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={recover};
