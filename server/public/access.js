(()=>{
 window.addEventListener('hashchange',()=>{if(location.hash)location.reload();});
 let token=location.hash.slice(1);history.replaceState(null,'',location.pathname);
 const form=document.querySelector('#claim'),result=document.querySelector('#result');
 if(!/^[a-f0-9]{64}$/.test(token)){form.hidden=true;result.textContent=Tr('Open the complete link from your school admin.');return;}
 form.onsubmit=async e=>{e.preventDefault();if(form.querySelector('#pass').value!==form.querySelector('#repeat').value){result.textContent=Tr('The passwords do not match.');return;}
 const b=form.querySelector('button');b.disabled=true;
 try{const res=await fetch('/api/account-links/redeem',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password:form.querySelector('#pass').value})});const data=await res.json();if(!res.ok)throw Error(Tr.server(data.error));token='';form.reset();form.remove();result.textContent=Tr('Password saved. Sign in with your email and new password.');}catch(err){result.textContent=err.message;}finally{b.disabled=false;}};
})();
