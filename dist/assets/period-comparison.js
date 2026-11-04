window.PeriodComparison=(()=>{
 const showHighlights=false; // Temporarily hidden; keep comparisons and saved data.
 const showNextSteps=false; // Temporarily hidden; preserve saved checklist and notes.
 function percentage(current,previous,available=true){
  if(!available)return '% N/A';
  if(previous===0)return '% N/A (prior 0)';
  const value=(current-previous)/previous*100;
  if(value===0)return '0%';
  const magnitude=Math.abs(value);return (value>0?'+':'-')+(magnitude<0.05?'<0.1':String(Number(magnitude.toFixed(1))))+'%';
 }
 function indicator(cell){
  const match=String(cell).match(/\nChange ([+-]?\d+)(?:\n|$)/);
  if(!match)return {kind:'unknown',symbol:'—',label:'Unavailable',pdf:'— N/A'};
  const value=Number(match[1]);
  return value>0?{kind:'up',symbol:'↑',label:'Increase',pdf:'↑ Up'}:value<0?{kind:'down',symbol:'↓',label:'Decrease',pdf:'↓ Down'}:{kind:'same',symbol:'=',label:'Unchanged',pdf:'= Same'};
 }
 const fields=['activities','feedback','present','absent','unmarked'];
 const index=m=>Number(m.slice(0,4))*12+Number(m.slice(5))-1;
 const month=n=>`${String(Math.floor(n/12)).padStart(4,'0')}-${String(n%12+1).padStart(2,'0')}`;
 function highlights(pairs,complete,length){
  const comparable=pairs.filter(p=>!p.total&&complete&&p.a&&p.b&&p.a.monthCount===length&&p.b.monthCount===length);
  if(!comparable.length)return ['There are not enough matching saved snapshots to explain changes for this period. Save reports for both periods to see highlights.'];
  const groups=[{title:'Activities',metrics:[['activities','completed activities']]},{title:'Teacher feedback',metrics:[['feedback','teacher reviews']]},{title:'Attendance',metrics:[['present','lessons marked present'],['absent','lessons marked absent'],['unmarked','lessons with unmarked attendance']]}];
  const lines=groups.map(group=>{
   const changes=comparable.flatMap(({a,b})=>group.metrics.map(([key,label])=>({name:a.name,label,before:b[key],after:a[key],delta:a[key]-b[key]}))).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.name.localeCompare(b.name)||a.label.localeCompare(b.label));
   const top=changes[0];
   if(top.delta===0)return `${group.title}: Counts were unchanged across the courses with complete snapshots in both periods.`;
   const tied=changes.filter(c=>Math.abs(c.delta)===Math.abs(top.delta)).length>1;
   const percent=top.before?` (${percentage(top.after,top.before)})`:'';
   return `${group.title}: ${top.name} had ${Math.abs(top.delta)} ${top.delta>0?'more':'fewer'} ${Math.abs(top.delta)===1?top.label.replace('activities','activity').replace('reviews','review').replace('lessons','lesson'):top.label}, from ${top.before} to ${top.after}${percent}. ${tied?'One of the largest changes':'The largest change'} among comparable courses.${group.title==='Attendance'?' This describes recorded counts, not an attendance rate.':''}`;
  });
  if(comparable.length<pairs.filter(p=>!p.total).length)lines.push('Courses missing snapshots in either period are excluded from these highlights.');
  return lines;
 }
 function nextSteps(current,length){
  const rows=current.rows.filter(r=>r.id!=='unassigned');
  if(!rows.length)return ['Save a monthly report for the selected course and months, then return here for suggestions based on those records.'];
  const full=rows.filter(r=>r.monthCount===length&&current.months.length===length);
  const best=key=>[...rows].sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name))[0];
  const quiet=full.find(r=>r.activities===0),active=best('activities'),reviewed=best('feedback'),unmarked=best('unmarked'),absent=best('absent');
  const steps=[];
  if(quiet)steps.push(`Activities: ${quiet.name} has no dated completions in the saved period. Ask Alex which activity they would like to try next and choose a short practice time together. Older undated work may not be counted.`);
  else if(active.activities>0)steps.push(`Activities: ${active.name} has ${active.activities} dated ${active.activities===1?'completion':'completions'} in the saved period. Invite Alex to show a favorite project and choose one small idea to explore next.`);
  else steps.push('Activities: No dated completions appear in the available snapshots. Check that the relevant months have been saved before planning practice from this report.');
  if(reviewed.feedback>0)steps.push(`Teacher feedback: ${reviewed.name} has ${reviewed.feedback} saved ${reviewed.feedback===1?'review':'reviews'}. Read the notes together and ask Alex which suggestion they would like to try. These counts do not show whether feedback has already been acted on.`);
  else steps.push('Teacher feedback: No reviews appear in the available snapshots. Check the teacher feedback section for newer notes; if Alex needs help, prepare a question for the next lesson.');
  if(unmarked.unmarked>0)steps.push(`Attendance: ${unmarked.name} has ${unmarked.unmarked} unmarked ${unmarked.unmarked===1?'lesson':'lessons'} in the saved period. Check the attendance history with the teacher before treating these as missed lessons.${absent.absent>0?` Also review the ${absent.absent} recorded ${absent.absent===1?'absence':'absences'} in ${absent.name} and discuss a catch-up activity if needed.`:''}`);
  else if(absent.absent>0)steps.push(`Attendance: ${absent.name} has ${absent.absent} recorded ${absent.absent===1?'absence':'absences'} in the saved period. Check the dates together, discuss a catch-up activity with the teacher if needed, and review the next lesson time.`);
  else if(full.length===rows.length&&rows.some(r=>r.present>0))steps.push('Attendance: The saved period has no recorded absences or unmarked lessons for these courses. Check the calendar together and keep the next lesson time handy.');
  else steps.push('Attendance: Check the calendar and saved attendance history before planning. Missing snapshots or no lesson records do not establish attendance.');
  return steps;
 }
 function compare(snapshots,course='',from=ReportDateRange.start,to=ReportDateRange.end){
  const available=snapshots.map(s=>s.month).sort(),start=from||available[0],end=to||available.at(-1);
  if(!start||!end||start>end)return {rows:[],note:'Choose a date range with saved snapshots to compare periods.'};
  const length=index(end)-index(start)+1,previousEnd=month(index(start)-1),previousStart=month(index(start)-length);
  if(index(start)-length<12)return {rows:[],note:'The previous period falls outside the supported calendar.'};
  const current=RangeSummary.build(snapshots,course,start,end),prior=RangeSummary.build(snapshots,course,previousStart,previousEnd);
  const complete=current.months.length===length&&prior.months.length===length;
  const ids=[...new Set([...current.rows,...prior.rows].map(r=>r.id))];
  const pairs=ids.map(id=>({a:current.rows.find(r=>r.id===id),b:prior.rows.find(r=>r.id===id)}));
  if(pairs.length)pairs.push({a:{...current.total,monthCount:course?(current.rows[0]?.monthCount||0):current.months.length},b:{...prior.total,monthCount:course?(prior.rows[0]?.monthCount||0):prior.months.length},total:true});
  const rows=pairs.map(({a,b,total})=>[(a||b).name,...fields.map(f=>{
   const canCompare=complete&&a&&b&&(a.monthCount===length&&b.monthCount===length);
   const change=canCompare?a[f]-b[f]:null;
   return `${a&&current.months.length?a[f]:'N/A'} / ${b&&prior.months.length?b[f]:'N/A'}\n${change===null?'Change N/A':`Change ${change>0?'+':''}${change}`}\n${percentage(a?.[f],b?.[f],!!canCompare)}`;
  })]);
  return {rows,scope:{course,start,end},nextSteps:nextSteps(current,length),highlights:highlights(pairs,complete,length),note:`Selected: ${start} to ${end} (${current.months.length}/${length} months saved). Previous: ${previousStart} to ${previousEnd} (${prior.months.length}/${length} months saved). Each cell shows selected / previous, followed by the count change and percentage change: (selected - previous) / previous × 100, rounded to one decimal. A zero previous count has no defined percentage, even when both counts are zero. Both periods use the latest saved version per month. Counts from incomplete periods are partial; changes are unavailable unless both periods and the course have full snapshot coverage. Course totals can change when the course mix changes. A decrease in absences is not treated as a decrease in learning.`};
 }
 function section(result){const checklist=showNextSteps?ParentChecklist.pdf(result):{note:"",lines:[]};return {checklistNote:checklist.note,title:'Compared with the previous period',nextSteps:checklist.lines,highlights:showHighlights?(result.highlights||['No comparable saved data is available for this selection.']):[],note:result.note+' Indicators show count direction: ↑ Up, ↓ Down, = Same, — N/A. They do not rate performance.',headers:['Course','Activities','Reviews','Present','Absent','Unmarked'],widths:[173,70,70,70,70,70],data:result.rows.map(row=>[row[0],...row.slice(1).map(cell=>indicator(cell).pdf+'\n'+cell)]),empty:'No course records available for this comparison.'};}
 function html(result){const e=Classroom.escape;return `<section aria-labelledby="period-comparison-title">${showHighlights?`<div class="progress-highlights"><h3 id="progress-highlights-title">Progress highlights</h3><p class="note">Largest absolute changes by category, compared with the previous period of the same length.</p><ul>${(result.highlights||['No comparable saved data is available for this selection.']).map(line=>`<li>${e(line)}</li>`).join('')}</ul></div>`:''}${showNextSteps?`<div class="progress-highlights progress-next-steps"><h3 id="progress-next-steps-title">Suggested next steps</h3><p class="note">Ideas based on the selected course and saved period. Check current records before acting; snapshots may be incomplete or out of date.</p>${ParentChecklist.html(result)}</div>`:''}<h3 id="period-comparison-title">Compared with the previous period</h3><p class="note">${e(result.note)}</p><p class="note">Arrows describe changes in counts, not whether a result is good or bad. A zero previous count can show an increase while its percentage remains unavailable.</p>${result.rows.length?`<div class="trend-table-wrap" tabindex="0" role="region" aria-label="Previous period comparison"><table><caption>Selected / previous · count change · percentage change</caption><thead><tr>${['Course','Completed activities','Teacher reviews','Present','Absent','Unmarked'].map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${result.rows.map(row=>`<tr><th scope="row">${e(row[0])}</th>${row.slice(1).map(cell=>{const mark=indicator(cell);return `<td><span class="period-indicator period-${mark.kind}"><span aria-hidden="true">${mark.symbol}</span> ${mark.label}</span><span class="period-values">${e(cell)}</span></td>`;}).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>No course records available for this comparison.</p>'}</section>`;}
 return {compare,section,html,percentage,indicator,highlights,nextSteps};
})();
