'use strict';
// Local operator helper. Never accept a database path or archive from a web request.
const {DatabaseSync,backup}=require('node:sqlite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const required=['schools','users','memberships','students','courses','lessons','attempts','reviews','attendance','progress_snapshots','curriculum_imports','sessions'];
function inspect(db){
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok','SQLite integrity check failed.');
 assert(!db.prepare('PRAGMA foreign_key_check').get(),'Broken references in database.');
 for(const t of required)assert(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(t),'Missing pilot table: '+t);
 return {schools:db.prepare('SELECT count(*) n FROM schools').get().n,accounts:db.prepare('SELECT count(*) n FROM users').get().n,snapshots:db.prepare('SELECT count(*) n FROM progress_snapshots').get().n};
}
async function capture(source,dest){
 assert(path.resolve(source)!==path.resolve(dest));fs.closeSync(fs.openSync(dest,'wx',0o600));
 const live=new DatabaseSync(source,{readOnly:true});
 try{await backup(live,dest);}finally{live.close();}
 const copy=new DatabaseSync(dest);
 try{copy.exec('PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM sessions');if(copy.prepare("SELECT 1 FROM sqlite_schema WHERE name='account_links'").get())copy.exec('DELETE FROM account_links');if(copy.prepare("SELECT 1 FROM sqlite_schema WHERE name='local_mail'").get())copy.exec('DELETE FROM local_mail');copy.exec('VACUUM');return inspect(copy);}finally{copy.close();}
}
function verify(file){const db=new DatabaseSync(file,{readOnly:true});try{const result=inspect(db);assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0,'Recovery copy contains active sessions.');return result;}finally{db.close();}}
if(require.main===module)(async()=>{const [action,src,dest]=process.argv.slice(2);if(action==='capture')console.log(JSON.stringify(await capture(src,dest)));else if(action==='verify')console.log(JSON.stringify(verify(src)));else throw Error('Unknown recovery action.');})().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={capture,verify};
