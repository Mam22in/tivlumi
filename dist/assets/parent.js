const familyCourses=window.CodeSproutPaths;
const familyKey='codesprout.student.demo.v1';let selectedCourse='all';
function familyProgress(){try{const raw=SchoolStorage.getItem(familyKey);if(raw===null)return {counts:familyCourses.map(c=>c.start),message:'Showing the initial sample progress. Complete a lesson in student space to update this view.'};const p=JSON.parse(raw);if(!Array.isArray(p)||p.length!==2||!p.every((n,i)=>Number.isInteger(n)&&n>=familyCourses[i].start&&n<=familyCourses[i].items.length))throw Error('Invalid progress');return {counts:p,message:'Progress saved in this browser. Changes from student space appear here automatically.'};}catch{return {counts:familyCourses.map(c=>c.start),message:'Saved progress could not be read. Showing the initial sample progress instead.'};}}
function refreshFamily(){
 const e=Classroom.escape,state=familyProgress(),custom=BuilderReports.courses();
 const courses=familyCourses.map((c,i)=>({id:String(i),name:c.name,done:state.counts[i],total:c.items.length,next:c.items[state.counts[i]]?.[0],href:`/lesson/?course=${c.slug}&step=${Math.min(state.counts[i]+1,c.items.length)}`,overview:`/courses/${c.slug}/`}));
 for(let i=courses.length-1;i>=0;i--)if(!Ownership.course(courses[i].id))courses.splice(i,1);
 custom.forEach(c=>courses.push({id:String(c.id),name:c.name,done:c.done,total:c.release.length,next:c.next.title,href:`/learn/?course=${c.id}&lesson=${encodeURIComponent(c.next.id)}`,builder:true}));
 const total=courses.reduce((n,c)=>n+c.done,0),possible=courses.reduce((n,c)=>n+c.total,0);
 if(selectedCourse!=='all'&&!courses.some(c=>c.id===selectedCourse))selectedCourse='all';
 document.querySelector('#parent-total').textContent=total;
 document.querySelector('#parent-percent').textContent=Math.round(total/possible*100)+'%';
 document.querySelector('#parent-courses').textContent=courses.filter(c=>c.done===c.total).length+' / '+courses.length;
 document.querySelector('#parent-lesson-total').textContent=`of ${possible} available lessons`;
 document.querySelector('#parent-enrolled').textContent=`Sample student · ${courses.length} available courses`;
 document.querySelector('#parent-storage').textContent=state.message;
 document.querySelector('#parent-course-list').innerHTML=courses.map(c=>`<article class="parent-course"><h3>${e(c.name)}</h3><p>${c.builder?'Created in Course Builder · Available locally':'Creative coding, one little breakthrough at a time.'}</p><div class="progress-row"><span>${c.done} of ${c.total} lessons complete</span><strong>${Math.round(c.done/c.total*100)}%</strong></div><progress value="${c.done}" max="${c.total}" aria-label="${e(c.name)} progress"></progress><p><strong>${c.done===c.total?'Learning path complete! ':'Next: '}</strong>${c.done===c.total?'Ready to revisit a favorite activity.':e(c.next)}</p><div class="parent-course-links">${c.overview?`<a href="${c.overview}">Course overview</a>`:''}<a href="${c.href}">${c.done===c.total?'Review lesson':'Preview next lesson'} ↗</a></div></article>`).join('');
 const filters=document.querySelector('[aria-label="Filter completed activities"]');
 const choices=[{id:'all',name:'All courses'},...courses];
 const signature=JSON.stringify(choices.map(c=>[c.id,c.name]));
 if(filters.dataset.signature!==signature){filters.innerHTML=choices.map(c=>`<button class="filter" data-course-filter="${c.id}" aria-pressed="false">${e(c.name)}</button>`).join('');filters.dataset.signature=signature;}
 filters.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.courseFilter===selectedCourse));b.onclick=()=>{selectedCourse=b.dataset.courseFilter;refreshFamily();};});
 let activities=[];
 familyCourses.forEach((c,i)=>c.items.slice(0,Ownership.course(i)?state.counts[i]:0).forEach((l,n)=>activities.push({course:String(i),title:l[0],goal:l[1],name:c.name,step:n+1,baseline:n<c.start,href:`/lesson/?course=${c.slug}&step=${n+1}`})));
 activities.sort((a,b)=>Number(a.baseline)-Number(b.baseline)||Number(a.course)-Number(b.course)||b.step-a.step);
 const built=BuilderReports.activities().sort((a,b)=>new Date(b.submission.completedAt)-new Date(a.submission.completedAt)).map(a=>({course:String(a.course),title:a.lesson[0],goal:a.lesson[1],name:courses.find(c=>c.id===String(a.course)).name,step:a.step,href:a.href,date:a.submission.completedAt}));
 activities=[...built,...activities].filter(a=>selectedCourse==='all'||a.course===selectedCourse);
 document.querySelector('#activity-list').innerHTML=activities.length?activities.map(a=>`<article class="activity-row"><span class="activity-check" aria-hidden="true">✓</span><div><h3>${e(a.title)}</h3><p>${e(a.goal)}</p><small>${e(a.name)} · Lesson ${a.step} · ${a.date?'Completed '+e(new Date(a.date).toLocaleString()):a.baseline?'Preloaded completion':'Completed in local demo'}</small></div><a href="${a.href}" aria-label="Review ${e(a.title)}">Review ↗</a></article>`).join(''):'<p>No completed activities for this course yet.</p>';
 document.querySelector('#activity-count').textContent=total+' completed in total';
 document.querySelector('#activity-status').textContent=`Showing ${activities.length} completed activities${selectedCourse==='all'?' across available courses':' in '+courses.find(c=>c.id===selectedCourse).name}.`;
}
function renderFamilySchedule(){Classroom.renderSchedule('parent');}
window.addEventListener('storage',()=>{refreshFamily();renderFamilySchedule();});
window.addEventListener('classroom-change',refreshFamily);
window.addEventListener('pageshow',()=>{refreshFamily();renderFamilySchedule();});
window.addEventListener('focus',()=>{refreshFamily();renderFamilySchedule();});
document.querySelector('.parent-entry')?.setAttribute('aria-current','page');refreshFamily();renderFamilySchedule();

