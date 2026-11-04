window.AccountCSV=(()=>{
 function linked(account,directory,legacy={}){
  if(account.role==='admin')return 'School-wide access';
  if(account.role==='parent'){const parent=(directory.parents||[]).find(p=>p.id===account.id),ids=parent?.childIds??(account.id==='parent-demo'?legacy.parentChildIds||['alex']:[]);return ids.map(id=>directory.students.find(s=>s.id===id)?.name||'Unavailable profile ('+id+')').join('; ')||'None linked';}
  const profile=directory[account.role==='student'?'students':'teachers'].find(p=>p.id===account.profileId);return profile?profile.name+(profile.status==='archived'?' (archived)':''):'Profile unavailable';
 }
 function cell(value){let text=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
 function summary(accounts){const rows=['student','parent','teacher','admin'].map(role=>{const matching=accounts.filter(a=>a.role===role);return [role[0].toUpperCase()+role.slice(1),matching.filter(a=>a.status==='active').length,matching.filter(a=>a.status==='disabled').length,matching.length];});return [...rows,['Total',accounts.filter(a=>a.status==='active').length,accounts.filter(a=>a.status==='disabled').length,accounts.length]];}
 function summaryHTML(accounts){return `<table class="account-summary-table"><caption>Filtered accounts by role and status</caption><thead><tr><th scope="col">Role</th><th scope="col">Active</th><th scope="col">Disabled</th><th scope="col">Total</th></tr></thead><tbody>${summary(accounts).map(row=>`<tr><th scope="row">${row[0]}</th>${row.slice(1).map(n=>`<td>${n}</td>`).join('')}</tr>`).join('')}</tbody></table>`;}
 function serialize(accounts,directory,legacy){return '\uFEFF'+[['Filtered accounts summary','','','',''],['Role','Active','Disabled','Total',''],...summary(accounts).map(row=>[...row,'']),['','','','',''],['Account details','','','',''],['Name','Email','Role','Status','Linked profiles'],...accounts.map(a=>[a.name,a.email,a.role,a.status,linked(a,directory,legacy)])].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';}
 return {linked,serialize,summary,summaryHTML};
})();
