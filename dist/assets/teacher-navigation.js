(()=>{
 const main=document.querySelector('#main'),nav=main.querySelector('.parent-tabs'),status=main.querySelector('#teacher-status');
 const definitions=[['students','Students','Find students and explore their learning progress.'],['lessons','Lessons','Plan upcoming classes and manage your calendar.'],['reviews','Activity reviews','Review completed code and share encouraging feedback.'],['attendance','Attendance','Check lesson attendance, filter reports, and download results.']];
 const views={};
 for(const [key,title,description] of definitions){const pane=document.createElement('section');pane.id='teacher-view-'+key;pane.className='parent-view';pane.dataset.teacherView=key;pane.setAttribute('aria-labelledby','teacher-view-title-'+key);pane.innerHTML=`<div class="parent-view-heading"><h2 id="teacher-view-title-${key}" tabindex="-1">${title}</h2><p>${description}</p></div>`;status.before(pane);views[key]=pane;}
 const move=(selector,key)=>{const node=document.querySelector(selector);if(node)views[key].append(node);};
 move('#students','students');move('#teaching-schedule','lessons');move('#lesson-calendar','lessons');move('#reviews','reviews');move('#attendance-reports','attendance');
 const actions=document.createElement('div');actions.className='teacher-section-actions';const add=main.querySelector('#add-lesson'),builder=document.querySelector('.builder-entry');if(add)actions.append(add);if(builder){actions.append(...builder.childNodes);builder.remove();}views.lessons.querySelector('.parent-view-heading').after(actions);
 const notifications=main.querySelector('#notifications');if(notifications)nav.before(notifications);
 nav.setAttribute('aria-label','Teacher dashboard navigation');nav.innerHTML=definitions.map(([key,title])=>`<a href="#${key}" data-teacher-destination="${key}">${title}</a>`).join('');
 const aliases={students:'students',lessons:'lessons',reviews:'reviews',attendance:'attendance',main:'students'};
 function render(focus=false){let id;try{id=decodeURIComponent(location.hash.slice(1)||'students');}catch{id='students';}const key=aliases[id]||document.getElementById(id)?.closest('[data-teacher-view]')?.dataset.teacherView||'students';
  for(const [name,pane] of Object.entries(views))pane.hidden=name!==key;
  nav.querySelectorAll('a').forEach(a=>{if(a.dataset.teacherDestination===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if(focus){document.getElementById('teacher-view-title-'+key).focus({preventScroll:true});(aliases[id]?views[key]:document.getElementById(id))?.scrollIntoView({block:'start'});}
 }
 nav.addEventListener('click',event=>{const link=event.target.closest('a');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();if(link.hash!==location.hash)history.pushState(null,'',link.hash);render(true);});
 window.addEventListener('popstate',()=>render(true));
 window.addEventListener('hashchange',()=>render(true));render();
})();
