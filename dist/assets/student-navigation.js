(()=>{
 const main=document.querySelector('#main'),nav=main.querySelector('.dash-nav'),status=main.querySelector('#dashboard-status');
 const definitions=[['courses','Courses','Pick an adventure and keep creating.'],['lessons','Upcoming lessons','See what is coming up and explore your lesson calendar.'],['progress','Progress','Celebrate your completed lessons and learning milestones.'],['feedback','Teacher feedback','Read your teacher’s notes and try your next idea.']];
 const views={};
 for(const [key,title,description] of definitions){const pane=document.createElement('section');pane.id='student-view-'+key;pane.className='parent-view';pane.dataset.studentView=key;pane.setAttribute('aria-labelledby','student-view-title-'+key);pane.innerHTML=`<div class="parent-view-heading"><h2 id="student-view-title-${key}" tabindex="-1">${title}</h2><p>${description}</p></div>`;status.before(pane);views[key]=pane;}
 const move=(selector,key)=>{const node=document.querySelector(selector);if(node)views[key].append(node);};
 move('.next-adventure','courses');move('#my-courses','courses');move('.tip','courses');move('#lessons','lessons');move('#lesson-calendar','lessons');move('#progress','progress');move('.demo-note','progress');move('#teacher-feedback','feedback');
 main.querySelector('.dash-grid')?.remove();
 nav.classList.add('parent-tabs');
 const notifications=main.querySelector('#notifications');if(notifications)nav.before(notifications);
 nav.setAttribute('aria-label','Student dashboard navigation');nav.innerHTML=definitions.map(([key,title])=>`<a href="#${key}" data-student-destination="${key}">${title}</a>`).join('');
 const aliases={courses:'courses','my-courses':'courses',lessons:'lessons',progress:'progress',feedback:'feedback','teacher-feedback':'feedback',main:'courses'};
 function render(focus=false){let id;try{id=decodeURIComponent(location.hash.slice(1)||'courses');}catch{id='courses';}const key=aliases[id]||document.getElementById(id)?.closest('[data-student-view]')?.dataset.studentView||'courses';
  for(const [name,pane] of Object.entries(views))pane.hidden=name!==key;
  nav.querySelectorAll('a').forEach(a=>{if(a.dataset.studentDestination===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if(focus){document.getElementById('student-view-title-'+key).focus({preventScroll:true});(aliases[id]?views[key]:document.getElementById(id))?.scrollIntoView({block:'start'});}
 }
 nav.addEventListener('click',event=>{const link=event.target.closest('a');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();if(link.hash!==location.hash)history.pushState(null,'',link.hash);render(true);});
 window.addEventListener('popstate',()=>render(true));
 window.addEventListener('hashchange',()=>render(true));render();
})();
