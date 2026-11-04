'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{DatabaseSync}=require('node:sqlite'),{execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'codesprout-portable-test-')),src=path.join(dir,'source'),dst=path.join(dir,'destination');
const phrase=randomBytes(30).toString('hex');
function operator(cwd,action,file,pass=phrase,confirm=pass,production=false){
 const command='function Read-Host {param($Prompt,[switch]$AsSecureString) $v=if($Prompt -like "Confirm*"){$env:QA_CONFIRM}else{$env:QA_INPUT};ConvertTo-SecureString $v -AsPlainText -Force}; ./portable-recovery.ps1 '+action+(file?' -Archive $env:QA_FILE':'')+(production?' -Production -RecoveryDirectory $env:QA_OUT':'');
 return JSON.parse(execFileSync('pwsh',['-NoProfile','-NonInteractive','-Command',command],{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],env:{...process.env,SPROUT_DATABASE:path.join(src,'data','pilot.sqlite'),QA_OUT:path.join(cwd,'operator-output'),QA_INPUT:pass,QA_CONFIRM:confirm,QA_FILE:file||''}}));
}
let live;
try{
 for(const root of [src,dst]){fs.mkdirSync(root);for(const f of ['recovery.cjs','portable-recovery.cjs','portable-recovery.ps1','production.cjs'])fs.copyFileSync(path.join(__dirname,f),path.join(root,f));}
 fs.mkdirSync(path.join(src,'data'));live=new DatabaseSync(path.join(src,'data','pilot.sqlite'));live.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
 live.exec("PRAGMA journal_mode=WAL;INSERT INTO schools VALUES('fixture','Captured school',1,0);INSERT INTO users VALUES('u','a@test','Fixture','placeholder',1,1);INSERT INTO sessions VALUES('private-session','u',NULL,'token',0,0,0)");
 assert.throws(()=>operator(src,'Backup',null,phrase,'mismatched'));assert.throws(()=>operator(src,'Backup',null,'short'));
 const b=operator(src,'Backup');const file=path.join(dst,'transfer.sproutpack');fs.copyFileSync(b.archive,file);const blob=fs.readFileSync(file);
 assert(!blob.includes(Buffer.from('Captured school')));assert(!blob.includes(Buffer.from(phrase)));
 live.exec("UPDATE schools SET name='Updated school'");
 assert.throws(()=>operator(dst,'Restore',file,'wrong passphrase'));
 const r=operator(dst,'Restore',file);const restored=new DatabaseSync(r.restoredCopy,{readOnly:true});
 try{assert.equal(restored.prepare('SELECT name FROM schools').get().name,'Captured school');assert.equal(restored.prepare('SELECT count(*) n FROM sessions').get().n,0);}finally{restored.close();}
 assert.equal(live.prepare('SELECT name FROM schools').get().name,'Updated school');assert.equal(live.prepare('SELECT count(*) n FROM sessions').get().n,1);
 blob[Math.floor(blob.length/2)]^=1;fs.writeFileSync(file,blob);assert.throws(()=>operator(dst,'Restore',file));
 assert.equal(fs.readdirSync(path.join(dst,'recovery','restored')).length,1);
 const prod=(root,action,archive)=>operator(root,action,archive,phrase,phrase,true);
 assert.throws(()=>prod(src,'Backup'));
 assert.throws(()=>prod(dst,'Restore',b.archive));
 live.exec('PRAGMA application_id='+require('./production.cjs').applicationId);
 const prodArchive=prod(src,'Backup').archive;
 const result=prod(dst,'Restore',prodArchive);assert.equal(result.verified.schools,1);
 assert.equal(path.dirname(result.restoredCopy),path.join(dst,'operator-output','restored'));
 console.log('PASS: operator scripts, passphrase confirmation and minimum length, online capture, restore in separate installation, no sessions, wrong passphrase and tamper rejection, unchanged live database.');
}finally{live?.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('codesprout-portable-test-'))fs.rmSync(dir,{recursive:true,force:true});}
