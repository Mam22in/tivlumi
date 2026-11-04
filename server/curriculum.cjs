const {randomUUID}=require('node:crypto'),{ApiError}=require('./core.cjs'),packs=require('./curriculum-v1.json');
function access(a,roles){if(!roles.includes(a.role)||!a.curriculum)throw new ApiError(403,'An active curriculum add-on and authorized school account are required.');}
const teacherQuery="SELECT m.id,u.name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.school_id=? AND m.role='teacher' AND m.active=1 AND u.active=1";
function catalog({db},a){
 access(a,['admin','teacher']);
 const staff=db.prepare(teacherQuery+' ORDER BY u.name,m.id').all(a.school_id);
 return {teachers:a.role==='admin'?staff:[],packs:packs.map(p=>{
 const c=db.prepare('SELECT c.id,c.published FROM curriculum_imports i JOIN courses c ON c.school_id=i.school_id AND c.id=i.course_id WHERE i.school_id=? AND i.pack_id=? AND i.pack_version=?').get(a.school_id,p.id,p.version);
 const assigned=c?staff.filter(t=>db.prepare('SELECT 1 FROM teacher_courses WHERE school_id=? AND course_id=? AND member_id=?').get(a.school_id,c.id,t.id)):[];
 return {id:p.id,version:p.version,name:p.name,age:p.age,summary:p.summary,lessons:p.lessons.map(l=>({title:l.title,goal:l.goal})),course:c&&(a.role==='admin'||assigned.some(t=>t.id===a.member_id))?{...c,assigned:a.role==='admin'?assigned:[{id:a.member_id,name:a.name}]}:null};
 })};
}
function manage({db},a,action,input){
 access(a,['admin']);const school=a.school_id;
 db.exec('BEGIN IMMEDIATE');try{
 let id,changed=true;
 if(action==='import'){
 const p=packs.find(p=>p.id===input.pack&&p.version===input.version);if(!p)throw new ApiError(404,'Pack version unavailable.');
 const existing=db.prepare('SELECT course_id FROM curriculum_imports WHERE school_id=? AND pack_id=? AND pack_version=?').get(school,p.id,p.version);
 if(existing){id=existing.course_id;changed=false;}else{
 id=randomUUID();db.prepare('INSERT INTO courses VALUES(?,?,?,1,0)').run(school,id,p.name);
 db.prepare('INSERT INTO curriculum_imports VALUES(?,?,?,?)').run(school,p.id,p.version,id);
 p.lessons.forEach((l,n)=>{const lid=randomUUID();db.prepare('INSERT INTO lessons VALUES(?,?,?,?,?,?,?)').run(school,lid,id,l.title,[l.text,l.goal,'Hint: '+l.hint].join('\n\n'),l.starter,l.solution);db.prepare('INSERT INTO lesson_order VALUES(?,?,?)').run(school,lid,n+1);});
 }
 }else{
 id=input.course;if(typeof id!=='string'||!db.prepare('SELECT 1 FROM curriculum_imports WHERE school_id=? AND course_id=?').get(school,id))throw new ApiError(404,'Imported course unavailable.');
 if(action==='assign'){
 if(typeof input.teacher!=='string'||!db.prepare(teacherQuery+' AND m.id=?').get(school,input.teacher))throw new ApiError(400,'Choose an active teacher in your school.');
 changed=!!db.prepare('INSERT OR IGNORE INTO teacher_courses VALUES(?,?,?)').run(school,input.teacher,id).changes;
 if(changed)db.prepare('INSERT INTO assignment_versions VALUES(?,1) ON CONFLICT(member_id) DO UPDATE SET version=version+1').run(input.teacher);
 }else if(action==='publish'){
 if(!db.prepare(teacherQuery+' AND EXISTS(SELECT 1 FROM teacher_courses t WHERE t.school_id=m.school_id AND t.member_id=m.id AND t.course_id=?)').get(school,id))throw new ApiError(409,'Assign an active teacher before publishing.');
 changed=!!db.prepare('UPDATE courses SET published=1 WHERE school_id=? AND id=? AND published=0').run(school,id).changes;
 }else throw new ApiError(404,'Unknown curriculum action.');
 }
 if(changed)db.prepare('INSERT INTO audit(school_id,actor_id,action,target,created_at) VALUES(?,?,?,?,?)').run(school,a.user_id,'curriculum-'+action,id,new Date().toISOString());
 db.exec('COMMIT');return {id,changed};
 }catch(e){db.exec('ROLLBACK');throw e;}
}
module.exports={catalog,manage};
