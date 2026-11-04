// Local demo account edits keep stable IDs so saved work stays linked.
window.AccountEditing=(()=>{
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function snapshot(id){const account=DemoSession.accounts().find(a=>a.id===id);if(!account)return null;const d=AdminData.read(),links=Classroom.read('codesprout.ownership.v1',{});const related=account.role==='parent'?(d.parents||[]).find(p=>p.id===id):account.role==='teacher'?d.teachers.find(t=>t.id===account.profileId):null;return {account,related:related||null,childIds:related?.childIds||(id==='parent-demo'?links.parentChildIds||['alex']:[]),studentIds:related?.studentIds||(account.profileId==='teacher-sam'?links.teacherStudentIds||['alex','mia']:[]),courses:related?.courses||[]};}
 function save(id,patch,baseline){
  if(DemoSession.account()!=='admin')return {error:'Sign in as an admin to edit accounts.'};
  const current=snapshot(id);if(!current)return {error:'This account is no longer available.'};
  if(!equal(current,baseline))return {error:'This account or its assignments changed. Close and reopen the editor before saving.'};
  const name=String(patch.name||'').trim(),email=String(patch.email||'').trim().toLowerCase(),rows=DemoSession.accounts();
  if(!name||name.length>80)return {error:'Enter an account name of up to 80 characters.'};
  if(email.length>120||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return {error:'Enter a valid demo email address.'};
  if(rows.some(a=>a.id!==id&&a.email.toLowerCase()===email))return {error:'That email already belongs to another demo account.'};
  const before=AdminData.read(),d=structuredClone(before),a=current.account;
  const valid=(ids,records,previous)=>Array.isArray(ids)&&ids.every(id=>records.some(x=>x.id===id&&(x.status==='active'||previous.includes(id))));
  if(a.role==='parent'){
   if(!valid(patch.childIds,d.students,current.childIds))return {error:'A selected child is no longer available. Reopen the editor.'};
   d.parents=[...(d.parents||[]).filter(p=>p.id!==id),{...current.related,id,name,email,childIds:[...new Set(patch.childIds)]}];
  }
  if(a.role==='teacher'){
   const t=d.teachers.find(t=>t.id===a.profileId);if(!t)return {error:'The linked teacher profile is unavailable.'};
   if(!valid(patch.studentIds,d.students,current.studentIds)||!valid(patch.courses,d.courses,current.courses))return {error:'A selected student or course is no longer available. Reopen the editor.'};
   t.studentIds=[...new Set(patch.studentIds)];t.courses=[...new Set(patch.courses)];
  }
  const directoryChanged=!equal(before,d);
  if(directoryChanged&&!AdminData.save(d))return {error:'Could not save assignments. Your account details have not changed.'};
  if(!DemoSession.saveAccounts(rows.map(x=>x.id===id?{...x,name,email}:x))){const restored=!directoryChanged||AdminData.save(before);return {error:restored?'Could not save the account. No changes were kept.':'Account details could not be saved; assignments were saved. Reopen the editor to check them.'};}
  window.dispatchEvent(new Event('demo-account-updated'));
  return {ok:true,name,email};
 }
 return {snapshot,save};
})();
