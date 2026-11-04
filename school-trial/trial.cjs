'use strict';
const assert=require('node:assert/strict');
const {createApp}=require('../server/server.cjs');
const {snapshots}=require('../server/snapshots.cjs');
const {randomBytes}=require('node:crypto');

async function start(){
 const {store,server}=createApp(':memory:');
 const {db}=store,pass='MapleTrial!2026',domain='@maple.test';
 const actor=async(email,password)=>store.authenticate(await store.login(email,password));
 await store.bootstrapOwner('fixture-owner'+domain,randomBytes(32).toString('hex'),0);
 // Create the school admin with the same local-only password that participants receive.
 const {scryptSync}=require('node:crypto');
 function trialPassword(email){
  const salt=randomBytes(16).toString('hex');
  const hash=scryptSync(pass,salt,32,{N:131072,r:8,p:1,maxmem:256*1024*1024});
  db.prepare('UPDATE users SET password_hash=? WHERE email=?').run(salt+':'+hash.toString('hex'),email);
 }
 trialPassword('fixture-owner'+domain);
 const owner=await actor('fixture-owner'+domain,pass);
 const school=await store.createSchool(owner,{name:'Maple Grove Coding School',adminName:'Morgan Lee',email:'admin'+domain,plan:'starter',extraTeachers:0,curriculum:false});
 store.logout(owner);db.prepare('UPDATE users SET active=0 WHERE id=?').run(owner.user_id);
 trialPassword('admin'+domain);
 const admin=await actor('admin'+domain,pass);
 function course(title,lessonTitle,publish){
  const c=store.createCourse(admin,{title});
  const l=store.saveCourseLesson(admin,c.id,{title:lessonTitle,explanation:'Make your robot say Hello.',starter:'say("Hi")',solution:'say("Hello")',version:0});
  if(publish)store.saveCourse(admin,c.id,{title,published:true,version:1});
  return {id:c.id,lesson:l.id};
 }
 const garden=course('Garden Robots','Greet the gardener',true);
 course('Moon Lab','Wake the rover',false);
 async function member(role,name,local,links){
  const email=local+domain,m=await store.createMember(admin,{role,name,email,...links});
  if(['parent','teacher'].includes(role))trialPassword(email);
  return {id:m.id,actor:await actor(email,['parent','teacher'].includes(role)?pass:m.password)};
 }
 const robin=await member('student','Robin Reed','robin',{courseIds:[garden.id]});
 await member('student','Sam Park','sam',{});
 const child=robin.actor.student_id;
 const teacher=await member('teacher','Avery Moss','teacher',{studentIds:[child],courseIds:[garden.id]});
 const parent=await member('parent','River Reed','parent',{studentIds:[child]});
 const first=store.submit(robin.actor,garden.lesson,'say("Hi")');
 store.review(teacher.actor,first.id,'Your robot speaks! Change its greeting to Hello.',0);
 assert(store.submit(robin.actor,garden.lesson,'say("Hello")').passed);
 const now=Date.now(),slot=store.saveScheduledLesson(admin,null,{lessonId:garden.lesson,teacherId:teacher.id,studentIds:[child],startsAt:new Date(now+3600000).toISOString(),endsAt:new Date(now+7200000).toISOString()});
 const midnight=new Date();midnight.setHours(0,0,0,0);
 db.prepare('UPDATE scheduled_lessons SET starts_at=?,ends_at=? WHERE id=? AND school_id=?').run(new Date(Math.max(midnight.getTime(),now-600000)).toISOString(),new Date(now+1800000).toISOString(),slot.id,school.id);
 const month=new Date().toISOString().slice(0,7),query=new URLSearchParams({child,month,timeZone:'UTC'});
 snapshots(store,parent.actor,query,true);
 assert.equal(snapshots(store,parent.actor,query).activities.length,1);
 assert.equal(store.dashboard(teacher.actor).attempts.filter(a=>!a.review_version).length,1);
 assert.equal(store.dashboard(parent.actor).students.length,1);
 db.exec('DELETE FROM sessions');
 server.listen(4181,'127.0.0.1',()=>console.log('Maple Grove trial ready on http://127.0.0.1:4181/'));
}
start().catch(err=>{console.error(err.message);process.exitCode=1;});
