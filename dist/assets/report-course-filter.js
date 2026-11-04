window.ReportCourseFilter=(()=>{
 let selected='';const known=new Map();
 function options(data){const map=new Map();for(const s of ProgressSnapshots.all())for(const c of s.data.courses)map.set(c.id,c.name);for(const c of data?.courses||[])map.set(c.id,c.name);for(const [id,name] of map)known.set(id,name);return [...known].map(([id,name])=>({id,name}));}
 function name(id=selected,data){return id?(options(data).find(c=>c.id===id)?.name||id):'All courses';}
 function select(id){const focused=document.activeElement?.id;selected=id;window.dispatchEvent(new Event('report-course-change'));if(focused)document.getElementById(focused)?.focus();}
 function filter(data,id=selected){
  if(!id)return data;
  const courses=data.courses.filter(c=>c.id===id),course=courses[0];
  // Legacy records can be matched only when the stored course name is unique in that snapshot.
  const matches=(row,field)=>row.courseId?row.courseId===id:!!course&&row[field]===course.name&&data.courses.filter(c=>c.name===course.name).length===1;
  const rows=data.rows.filter(r=>matches(r,'course')),totals={name:'Alex',present:0,absent:0,unmarked:0,total:rows.length};rows.forEach(r=>totals[r.status]++);
  return {...data,courses,rows,totals,completed:data.completed.filter(r=>matches(r,'name')),feedback:data.feedback.filter(r=>matches(r,'name')),undated:data.undatedByCourse?(data.undatedByCourse[id]||0):null};
 }
 function snapshot(s,id=selected){return {...s,data:filter(s.data,id)};}
 function control(id,data){const e=Classroom.escape;return `<label for="${id}">Course<select id="${id}"><option value="">All courses</option>${options(data).map(c=>`<option value="${e(c.id)}" ${c.id===selected?'selected':''}>${e(c.name)}${options(data).filter(other=>other.name===c.name).length>1?" · Course "+e(c.id.split(":")[1]):""}</option>`).join('')}</select></label>`;}
 return {get selected(){return selected;},select,filter,snapshot,options,name,control};
})();



