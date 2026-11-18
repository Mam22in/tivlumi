const {ApiError}=require('./core.cjs');
const {attendanceReport}=require('./attendance-report.cjs');
function progressReport(store,a,q){
 if(a.role!=='parent')throw new ApiError(403,'Parent access required.');
 const month=q.get('month'),timeZone=q.get('timeZone')||'UTC';
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))throw new ApiError(400,'Choose a month.');
 let fmt;try{fmt=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone});}catch{throw new ApiError(400,'Choose a valid time zone.');}
 const monthOf=t=>{const p=fmt.formatToParts(new Date(t));return p.find(x=>x.type==='year').value+'-'+p.find(x=>x.type==='month').value;};
 const db=store.db,children=db.prepare('SELECT s.id,s.name FROM students s JOIN parent_children p ON p.school_id=s.school_id AND p.student_id=s.id WHERE p.school_id=? AND p.member_id=? ORDER BY s.name,s.id').all(a.school_id,a.member_id);
 const requested=q.get('child'),child=requested?children.find(c=>c.id===requested):children[0];
 if(requested&&!child)throw new ApiError(404,'Child report unavailable.');
 if(!child)return {children,child:null,month,timeZone};
 const args=[a.school_id,child.id];
 const courses=db.prepare('SELECT c.id,c.title,count(l.id) total FROM enrolments e JOIN courses c ON c.school_id=e.school_id AND c.id=e.course_id AND c.published=1 LEFT JOIN lessons l ON l.school_id=c.school_id AND l.course_id=c.id WHERE e.school_id=? AND e.student_id=? GROUP BY c.id,c.title ORDER BY c.title,c.id').all(...args);
 const work=db.prepare(`SELECT l.course_id,l.title lesson,c.title course,a.lesson_id,a.passed,COALESCE(ac.completed_at,a.created_at) created_at,r.feedback,r.updated_at reviewed,u.name teacher FROM attempts a JOIN lessons l ON l.school_id=a.school_id AND l.id=a.lesson_id JOIN enrolments e ON e.school_id=a.school_id AND e.student_id=a.student_id AND e.course_id=l.course_id JOIN courses c ON c.school_id=e.school_id AND c.id=e.course_id AND c.published=1 LEFT JOIN assignment_completions ac ON ac.school_id=a.school_id AND ac.attempt_id=a.id LEFT JOIN reviews r ON r.school_id=a.school_id AND r.attempt_id=a.id LEFT JOIN memberships m ON m.school_id=r.school_id AND m.id=r.teacher_member_id LEFT JOIN users u ON u.id=m.user_id WHERE a.school_id=? AND a.student_id=? ORDER BY COALESCE(ac.completed_at,a.created_at),a.id`).all(...args);
 const first=new Map(),feedback=[];for(const r of work){if(r.passed&&!first.has(r.lesson_id))first.set(r.lesson_id,r);if(r.feedback&&monthOf(r.reviewed)===month)feedback.push({courseId:r.course_id,lesson:r.lesson,course:r.course,teacher:r.teacher,date:r.reviewed,text:r.feedback});}
 const activities=[];for(const r of first.values()){const m=monthOf(r.created_at);if(m===month)activities.push({courseId:r.course_id,lesson:r.lesson,course:r.course,date:r.created_at});}
 for(const c of courses)c.completed=[...first.values()].filter(r=>r.course_id===c.id&&monthOf(r.created_at)<=month).length;
 const attendance=attendanceReport(store,a,new URLSearchParams({student:child.id,month,timeZone}));
 for(const c of courses){
  c.attendance={present:0,absent:0,unmarked:0};for(const row of attendance.rows)if(row.courseId===c.id)c.attendance[row.status]++;
  c.activities=activities.filter(x=>x.courseId===c.id).length;c.feedback=feedback.filter(x=>x.courseId===c.id).length;
 }
 return {children,child,month,timeZone,courses,activities,feedback,attendance:attendance.totals};
}
module.exports={progressReport};
