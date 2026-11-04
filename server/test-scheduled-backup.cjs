'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{execFileSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sprout-schedule-test-'));
const run=cmd=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',cmd],{cwd:dir,stdio:['ignore','pipe','pipe'],encoding:'utf8'});
let db;
try{
 for(const file of ['run-scheduled-backup.ps1','local-recovery.ps1','recovery.cjs'])fs.copyFileSync(path.join(__dirname,file),path.join(dir,file));
 fs.mkdirSync(path.join(dir,'data'));db=new DatabaseSync(path.join(dir,'data','pilot.sqlite'));db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
 const cap=()=>JSON.parse(run('./run-scheduled-backup.ps1 -Keep 2 | ConvertTo-Json -Compress'));
 const manual=JSON.parse(run('./local-recovery.ps1 Backup | ConvertTo-Json -Compress'));
 const first=cap(),second=cap(),third=cap();assert(!fs.existsSync(first.Archive));assert(fs.existsSync(second.Archive)&&fs.existsSync(third.Archive)&&fs.existsSync(manual.Archive));
 const restored=JSON.parse(run('./local-recovery.ps1 Restore -Scheduled -BackupId '+third.BackupId+' | ConvertTo-Json -Compress'));assert(fs.existsSync(restored.RestoredCopy));
 db.exec('DROP TABLE progress_snapshots');assert.throws(()=>run('./run-scheduled-backup.ps1 -Keep 1'));
 assert(fs.existsSync(second.Archive)&&fs.existsSync(third.Archive)&&fs.existsSync(manual.Archive));console.log('PASS: scheduled retention, manual archive isolation, scheduled restore, and failed capture preserving prior archives.');
}finally{db?.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('sprout-schedule-test-'))fs.rmSync(dir,{recursive:true,force:true});}
