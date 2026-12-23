'use strict';
const fs=require('node:fs'),path=require('node:path');
// Older databases have fixed lists of roles and plans. SQLite needs those two tables rebuilt to widen the lists.
function rebuild(db,table,marker,from,to){
 const row=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(table);
 if(!row||row.sql.includes(marker))return;
 if(!row.sql.includes(from))throw Error('Unexpected '+table+' definition; restore a backup or update manually.');
 const sql=row.sql.replace(from,to).replace(/^CREATE TABLE\s+"?\w+"?/i,'CREATE TABLE '+table+'_next');
 const extras=db.prepare("SELECT sql FROM sqlite_master WHERE tbl_name=? AND type IN ('index','trigger') AND sql IS NOT NULL").all(table);
 db.exec('PRAGMA foreign_keys=OFF');
 try{
  db.exec('BEGIN IMMEDIATE');
  try{
   db.exec(sql);db.exec(`INSERT INTO ${table}_next SELECT * FROM ${table}`);db.exec(`DROP TABLE ${table}`);db.exec(`ALTER TABLE ${table}_next RENAME TO ${table}`);for(const x of extras)db.exec(x.sql);
   if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Database upgrade check failed.');
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.exec('PRAGMA foreign_keys=ON');}
}
function migrate(db){
 rebuild(db,'memberships',"'staff'","'parent','student')","'parent','student','staff')");
 rebuild(db,'subscriptions',"'campus'","'starter','growth','scale')","'starter','growth','scale','campus')");
 db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
}
module.exports={migrate};
