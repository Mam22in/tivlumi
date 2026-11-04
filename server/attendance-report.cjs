const {ApiError}=require('./core.cjs');
function attendanceReport(store,actor,query){
 if(!['teacher','admin','parent'].includes(actor.role))throw new ApiError(403,'Parent, Teacher or School Admin access required.');
 const filters={student:query.get('student')||'',course:query.get('course')||'',month:query.get('month')||'',status:query.get('status')||'all',timeZone:query.get('timeZone')||'UTC'};
 if(filters.month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month))throw new ApiError(400,'Choose a valid month.');
 if(!['all','present','absent','unmarked'].includes(filters.status))throw new ApiError(400,'Choose a valid attendance status.');
 let formatter;try{formatter=new Intl.DateTimeFormat('en-CA',{timeZone:filters.timeZone,year:'numeric',month:'2-digit'});}catch{throw new ApiError(400,'Choose a valid time zone.');}
 const cal=store.calendar(actor),sessions=cal.sessions.filter(s=>s.status==='scheduled'&&Date.parse(s.startsAt)<=Date.now());
 const students=[...new Map(sessions.flatMap(s=>s.students.map(x=>[x.id,{id:x.id,name:x.name}]))).values()].sort((a,b)=>a.name.localeCompare(b.name));
 const courses=[...new Map(sessions.map(s=>[s.courseId,{id:s.courseId,name:s.courseTitle}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
 const monthOf=date=>{const parts=formatter.formatToParts(new Date(date));return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;};
 const rows=sessions.filter(s=>(!filters.course||s.courseId===filters.course)&&(!filters.month||monthOf(s.startsAt)===filters.month)).flatMap(s=>s.students.filter(x=>(!filters.student||x.id===filters.student)&&(filters.status==='all'||x.attendance.status===filters.status)).map(x=>({sessionId:s.id,courseId:s.courseId,studentId:x.id,student:x.name,course:s.courseTitle,lesson:s.title,teacher:s.teacherName,startsAt:s.startsAt,status:x.attendance.status,updatedAt:x.attendance.updatedAt}))).sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.student.localeCompare(b.student)||a.sessionId.localeCompare(b.sessionId));
 const totals={present:0,absent:0,unmarked:0};for(const row of rows)totals[row.status]++;
 return {filters,students,courses,rows,totals,generatedAt:new Date().toISOString()};
}
module.exports={attendanceReport};
