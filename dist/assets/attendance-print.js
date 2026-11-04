window.AttendancePrint=(()=>{
 let preview=null,previousFocus=null;
 function close(){if(!preview)return;preview.remove();preview=null;document.body.classList.remove('attendance-preview-open');document.querySelectorAll('[data-print-inert]').forEach(el=>{el.inert=false;el.removeAttribute('data-print-inert');});previousFocus?.focus();}
 function build(panel){
  const e=Classroom.escape,filters=['student','course','month','status','group'].map(id=>{const select=panel.querySelector('#report-'+id);return [id==='status'?'Attendance':id==='group'?'Grouped by':id[0].toUpperCase()+id.slice(1),select.selectedOptions[0]?.textContent||'All'];});
  const root=document.createElement('section');root.id='attendance-print-preview';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','print-report-title');
  root.innerHTML=`<div class="print-toolbar"><p>Choose your printer or “Save as PDF” in the browser’s print dialog.</p><button class="btn" id="print-report-now">Print / Save as PDF</button><button class="btn light" id="close-print-report">Back to report</button></div><article class="print-paper"><header class="print-heading"><strong>codesprout.</strong><span>LOCAL ATTENDANCE REPORT</span><h1 id="print-report-title">Attendance report</h1><p>Generated ${e(new Date().toLocaleString())} · Device local time</p></header><dl class="print-filter-list">${filters.map(([name,value])=>`<div><dt>${name}</dt><dd>${e(value)}</dd></div>`).join('')}</dl><p>${e(panel.querySelector('#report-result-count').textContent)}</p><div class="print-totals"></div><div class="print-summary"></div><h2>Lesson attendance</h2><div class="print-records"></div><footer class="print-footer">Local testing report · One record per student per ended lesson. Future, in-progress, cancelled, and removed lessons are excluded. Not marked is not counted as absent.</footer></article>`;
  for(const [source,target] of [['#report-totals','.print-totals'],['#report-summary','.print-summary'],['#report-details','.print-records']]){
   const copy=panel.querySelector(source).cloneNode(true);copy.removeAttribute('id');copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));copy.querySelectorAll('[tabindex]').forEach(el=>el.removeAttribute('tabindex'));
   if(source==='#report-details')copy.querySelectorAll('tr').forEach(row=>row.lastElementChild?.remove());
   copy.querySelectorAll('button').forEach(el=>el.remove());root.querySelector(target).append(copy);
  }
  return root;
 }
 function open(panel){
  if(preview)return;AttendanceReports.render();previousFocus=document.activeElement;preview=build(panel);
  [...document.body.children].filter(el=>!el.inert&&el.tagName!=='SCRIPT').forEach(el=>{el.inert=true;el.setAttribute('data-print-inert','');});
  document.body.append(preview);document.body.classList.add('attendance-preview-open');
  preview.querySelector('#close-print-report').onclick=close;preview.querySelector('#print-report-now').onclick=()=>window.print();
  preview.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();close();}if(event.key==='Tab'){const buttons=[...preview.querySelectorAll('button')];if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons.at(-1).focus();}else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){event.preventDefault();buttons[0].focus();}}});
  preview.querySelector('#print-report-now').focus();
 }
 // Ctrl+P on either report page uses the currently filtered report as well.
 window.addEventListener('beforeprint',()=>{if(!preview&&!document.querySelector('#attendance-print-preview')){const panel=document.querySelector('#attendance-reports');if(panel&&!panel.hidden)open(panel);}});
 return {open,close};
})();
