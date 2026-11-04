window.RangeSummary=(()=>{
 const fields=['activities','feedback','present','absent','unmarked'];
 const empty=name=>({name,activities:0,feedback:0,present:0,absent:0,unmarked:0});
 function build(snapshots,courseId='',from=ReportDateRange.start,to=ReportDateRange.end){
  const latest=new Map();
  for(const s of ReportDateRange.filter(snapshots,from,to)){const old=latest.get(s.month);if(!old||Date.parse(s.savedAt)>=Date.parse(old.savedAt))latest.set(s.month,s);}
  const grouped=new Map();
  for(const s of [...latest.values()].sort((a,b)=>a.month.localeCompare(b.month))){
   const remaining={activities:s.data.completed.length,feedback:s.data.feedback.length,...s.data.totals};
   for(const c of s.data.courses){if(courseId&&c.id!==courseId)continue;const data=ReportCourseFilter.filter(s.data,c.id),values={activities:data.completed.length,feedback:data.feedback.length,...data.totals};
    const row=grouped.get(c.id)||empty(c.name);row.id=c.id;row.monthCount=(row.monthCount||0)+1;row.name=c.name;for(const f of fields){row[f]+=values[f];remaining[f]-=values[f];}grouped.set(c.id,row);
   }
   if(!courseId&&fields.some(f=>remaining[f]>0)){const row=grouped.get('unassigned')||empty('Course not identified');row.id='unassigned';row.monthCount=(row.monthCount||0)+1;for(const f of fields)row[f]+=Math.max(0,remaining[f]);grouped.set('unassigned',row);}
  }
  const rows=[...grouped.values()],total=empty('Total');for(const r of rows)for(const f of fields)total[f]+=r[f];
  const months=[...latest.keys()].sort();
  return {rows,total,months,note:`${months.length} saved report month(s) included${months.length?': '+months.join(', '):''}. Latest version per month, counted once. Activities use saved completion dates; feedback counts reviews, including reviews of resubmissions. Undated activities and months without snapshots are excluded. Unmarked is not absent. Older ambiguous records appear under Course not identified only when All courses is selected.`};
 }
 function section(summary){return {title:'Selected date range · totals by course',note:`Range: ${ReportDateRange.label()}. ${summary.note}`,headers:['Course','Activities','Reviews','Present','Absent','Unmarked'],widths:[173,70,70,70,70,70],data:summary.rows.length?[...summary.rows,summary.total].map(r=>[r.name,...fields.map(f=>r[f])]):[],empty:'No matching course records in the selected saved months.'};}
 function html(summary){const e=Classroom.escape;return `<section aria-labelledby="range-summary-title"><h3 id="range-summary-title">Selected date range · totals by course</h3><p class="note">${e(summary.note)}</p>${summary.rows.length?`<div class="trend-table-wrap" tabindex="0" role="region" aria-label="Selected range totals by course"><table><caption>${e(ReportDateRange.label())}</caption><thead><tr><th scope="col">Course</th><th scope="col">Completed activities</th><th scope="col">Teacher reviews</th><th scope="col">Present</th><th scope="col">Absent</th><th scope="col">Unmarked</th></tr></thead><tbody>${summary.rows.map(r=>`<tr><th scope="row">${e(r.name)}</th>${fields.map(f=>`<td>${r[f]}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th>${fields.map(f=>`<td><strong>${summary.total[f]}</strong></td>`).join('')}</tr></tfoot></table></div>`:'<p>No matching course records in the selected saved months.</p>'}</section>`;}
 return {build,section,html};
})();
