// Application-level demo entitlement checks; production must enforce these on a server.
(()=>{
 const read=Classroom.read;
 Classroom.read=(key,fallback)=>{const value=read(key,fallback);return key==='codesprout.builder.v1'&&value?Object.fromEntries(Object.entries(value).map(([id,c])=>[id,Schools.curriculumView(c)])):value;};
 function links(){if(!['admin','teacher'].includes(DemoSession.account()))return;const bar=document.querySelector('.demo-session-bar');if(bar&&!bar.querySelector('[data-curriculum-link]')){const a=document.createElement('a');a.href='/curriculum/';a.textContent='Curriculum library';a.className='demo-sign-out';a.dataset.curriculumLink='true';bar.append(a);}}
 if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',links);else links();
})();
