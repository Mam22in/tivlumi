const {ApiError}=require('./core.cjs');
const {progressReport}=require('./progress-report.cjs');
function snapshots(store,a,q,save=false){
 if(a.role!=='parent')throw new ApiError(403,'Parent access required.');
 const db=store.db,child=q.get('child'),month=q.get('month'),keys=[a.school_id,child];
 if(!child||!db.prepare('SELECT 1 FROM parent_children WHERE school_id=? AND student_id=? AND member_id=?').get(...keys,a.member_id))throw new ApiError(404,'Child report unavailable.');
 if(save){
  const {children,...report}=progressReport(store,a,q);
  const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:report.timeZone}).formatToParts(new Date());
  if(month>parts.find(x=>x.type==='year').value+'-'+parts.find(x=>x.type==='month').value)throw new ApiError(400,'Choose the current month or a past month.');
  report.school=a.school_name;report.savedAt=new Date().toISOString();
  const result=db.prepare('INSERT INTO progress_snapshots VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING').run(...keys,month,report.savedAt,JSON.stringify(report));
  if(!result.changes)throw new ApiError(409,'This month already has a saved snapshot.');
  return {savedAt:report.savedAt};
 }
 if(month){const row=db.prepare('SELECT report FROM progress_snapshots WHERE school_id=? AND student_id=? AND month=?').get(...keys,month);if(!row)throw new ApiError(404,'Snapshot unavailable.');return JSON.parse(row.report);}
 return db.prepare('SELECT report FROM progress_snapshots WHERE school_id=? AND student_id=? ORDER BY month DESC').all(...keys).map(row=>{const r=JSON.parse(row.report);return {month:r.month,savedAt:r.savedAt,courses:r.courses,done:r.courses.reduce((n,c)=>n+c.completed,0),total:r.courses.reduce((n,c)=>n+c.total,0),activities:r.activities.length,feedback:r.feedback.length,...r.attendance};});
}
module.exports={snapshots};
