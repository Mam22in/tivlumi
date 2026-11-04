(()=>{
 if(DemoSession.account()!=='parent')return;const children=Ownership.linkedChildren(),active=Ownership.selectedChild(),e=Classroom.escape;
 if(location.pathname==='/parent-child/'&&active==='alex'){location.replace('/parent/');return;}
 const host=document.querySelector('main'),bar=document.createElement('div');bar.className='family-child-picker';bar.innerHTML=`<label for="family-child">Your linked children</label><select id="family-child" ${children.length?'':'disabled'}>${children.length?(!active?'<option value="" disabled selected>Choose a child</option>':'')+children.map(c=>`<option value="${e(c.id)}" ${c.id===active?'selected':''}>${e(c.name)}</option>`).join(''):'<option>No children linked</option>'}</select>`;host.prepend(bar);
 bar.querySelector('select').onchange=event=>location.assign(event.target.value==='alex'?'/parent/':'/parent-child/?child='+encodeURIComponent(event.target.value));
})();