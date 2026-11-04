(()=>{
 const main=document.querySelector('#main'),nav=main.querySelector('.parent-tabs'),grid=main.querySelector('.parent-grid');
 const definitions=[['overview','Overview','A quick look at Alex’s learning and what’s coming next.'],['learning','Learning','Explore courses, completed activities, and teacher feedback.'],['attendance','Attendance','Check the lesson calendar and attendance history.'],['reports','Reports','Review saved months, compare progress, and download PDFs.']];
 const views={};
 for(const [key,title,description] of definitions){const pane=document.createElement('section');pane.id='parent-view-'+key;pane.className='parent-view';pane.dataset.parentView=key;pane.setAttribute('aria-labelledby','parent-view-title-'+key);pane.innerHTML=`<div class="parent-view-heading"><h2 id="parent-view-title-${key}" tabindex="-1">${title}</h2><p>${description}</p></div>`;main.append(pane);views[key]=pane;}
 const move=(selector,key)=>{const node=main.querySelector(selector);if(node)views[key].append(node);};
 move('#overview','overview');move('#parent-lessons','overview');move('.celebrate','overview');move('.parent-note','overview');
 const coursePanel=main.querySelector('#parent-course-list')?.closest('section');if(coursePanel)views.learning.append(coursePanel);
 move('#teacher-feedback','learning');move('#activities','learning');
 move('#lesson-calendar','attendance');move('#attendance-history','attendance');
 move('#monthly-report','reports');move('#progress-trends','reports');
 grid?.remove();
 const notifications=main.querySelector('#notifications');if(notifications)nav.before(notifications);
 nav.setAttribute('aria-label','Parent dashboard navigation');
 nav.innerHTML=definitions.map(([key,title])=>`<a href="#${key}" data-parent-destination="${key}">${title}</a>`).join('');
 const links={overview:'overview',learning:'learning',attendance:'attendance',reports:'reports',main:'overview'};
 function target(){const id=decodeURIComponent(location.hash.slice(1)||'overview');return {id,key:links[id]||document.getElementById(id)?.closest('[data-parent-view]')?.dataset.parentView||'overview'};}
 function render(focus=false){const {id,key}=target();for(const [name,pane] of Object.entries(views))pane.hidden=name!==key;nav.querySelectorAll('a').forEach(a=>{if(a.dataset.parentDestination===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});if(focus){const heading=document.querySelector('#parent-view-title-'+key);heading.focus({preventScroll:true});const destination=links[id]?views[key]:document.getElementById(id);destination?.scrollIntoView({block:'start'});}}
 nav.addEventListener('click',event=>{const link=event.target.closest('a');if(!link)return;if(link.hash===location.hash){event.preventDefault();render(true);}});
 window.addEventListener('hashchange',()=>render(true));render();
})();
