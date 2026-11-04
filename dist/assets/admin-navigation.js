(()=>{
 const main=document.querySelector('#main'),layout=main.querySelector('.admin-layout'),old=main.querySelector('.admin-nav'),content=main.querySelector('.admin-content'),reports=main.querySelector('#attendance-reports');
 const definitions=[['accounts','Accounts','Create individual demo logins and manage account access.'],['students','Students','Manage student profiles and course enrolments.'],['teachers','Teachers','Manage teachers and their assigned courses.'],['courses','Courses','Organize the course catalogue and open the course builder.'],['schedule','Lesson schedules','Plan lessons and manage teacher and student assignments.'],['attendance','Attendance','Filter attendance records and download reports.']];
 const nav=document.createElement('nav');nav.className='parent-tabs admin-simple-nav';nav.setAttribute('aria-label','Admin dashboard navigation');nav.innerHTML=definitions.map(([key,title])=>`<a href="#${key}" data-admin-destination="${key}">${title}</a>`).join('');main.querySelector('#admin-stats').before(nav);
 const description=document.createElement('p');description.className='admin-section-description';description.id='admin-section-description';layout.before(description);
 const builder=document.querySelector('.builder-entry');if(builder){builder.classList.add('admin-course-builder');layout.before(builder);}
 const note=old.querySelector('p');if(note){note.className='note';main.append(note);}old.remove();layout.classList.add('admin-simple-layout');
 const filters=new Map();let active='students';
 const aliases={accounts:'accounts',students:'students',teachers:'teachers',courses:'courses',schedule:'schedule',lessons:'schedule',attendance:'attendance','attendance-reports':'attendance',main:'students'};
 function render(focus=false){let id;try{id=decodeURIComponent(location.hash.slice(1)||'students');}catch{id='students';}const key=aliases[id]||'students';
  if(!['attendance','accounts'].includes(active))filters.set(active,{search:document.querySelector('#admin-search').value,status:document.querySelector('#admin-filter').value});
  if(!['attendance','accounts'].includes(key)&&key!==active){selectTab(key);const saved=filters.get(key);if(saved){document.querySelector('#admin-search').value=saved.search;document.querySelector('#admin-filter').value=saved.status;renderAdmin();}}
  window.setTimeout(()=>window.dispatchEvent(new Event('admin-section-change')),0);active=key;layout.hidden=['attendance','accounts'].includes(key);reports.hidden=key!=='attendance';if(builder)builder.hidden=key!=='courses';description.textContent=definitions.find(d=>d[0]===key)[2];
  nav.querySelectorAll('a').forEach(a=>{if(a.dataset.adminDestination===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if(focus){const heading=key==='accounts'?document.querySelector('#accounts-heading'):key==='attendance'?document.querySelector('#attendance-report-title'):document.querySelector('#admin-heading');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});description.scrollIntoView({block:'start'});}
 }
 nav.addEventListener('click',event=>{const link=event.target.closest('a');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();if(link.hash!==location.hash)history.pushState(null,'',link.hash);render(true);});
 window.addEventListener('popstate',()=>render(true));window.addEventListener('hashchange',()=>render(true));render();
})();
