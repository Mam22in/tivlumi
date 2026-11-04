'use strict';
const {DatabaseSync}=require('node:sqlite'),{execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sprout-recovery-test-'));
const scripts=['local-recovery.ps1','recovery.cjs'];
function run(command){return execFileSync('pwsh',['-NoProfile','-NonInteractive','-Command',command],{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']});}
let db;
try{
 for(const file of scripts)fs.copyFileSync(path.join(__dirname,file),path.join(dir,file));
 fs.mkdirSync(path.join(dir,'data'));db=new DatabaseSync(path.join(dir,'data','pilot.sqlite'));
 db.exec('PRAGMA journal_mode=WAL;PRAGMA wal_autocheckpoint=0;'+fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
 db.exec("INSERT INTO schools VALUES('test','At capture',1,0);INSERT INTO users VALUES('u','local@test','Fixture','placeholder',1,1);INSERT INTO sessions VALUES('test-session','u',NULL,'test',0,0,0)");
 const b=JSON.parse(run('./local-recovery.ps1 Backup | ConvertTo-Json -Compress'));
 assert(!fs.readFileSync(b.Archive).includes(Buffer.from('SQLite format 3')));
 assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,1);
 db.exec("UPDATE schools SET name='After capture'");
 const restore=()=>JSON.parse(run('./local-recovery.ps1 Restore -BackupId '+b.BackupId+' | ConvertTo-Json -Compress'));
 const r=restore(),r2=restore();assert.notEqual(r.RestoredCopy,r2.RestoredCopy);
 const copy=new DatabaseSync(r.RestoredCopy,{readOnly:true});
 try{assert.equal(copy.prepare('SELECT name FROM schools').get().name,'At capture');assert.equal(copy.prepare('SELECT count(*) n FROM sessions').get().n,0);}finally{copy.close();}
 const blob=fs.readFileSync(b.Archive);blob[blob.length-3]^=1;fs.writeFileSync(b.Archive,blob);
 assert.throws(restore);assert.equal(fs.readdirSync(path.join(dir,'recovery','restored')).length,2);
 assert.equal(db.prepare('SELECT name FROM schools').get().name,'After capture');assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,1);
 console.log('PASS: online WAL backup, Windows encryption, point-in-time recovery, session removal, repeat restore, tamper rejection and live data preservation.');
}finally{
 db?.close();
 if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('sprout-recovery-test-'))fs.rmSync(dir,{recursive:true,force:true});
}
