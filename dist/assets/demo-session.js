(()=>{

 const key='codesprout.demo.account.v2';

 const homes={student:'/dashboard/',parent:'/parent/',teacher:'/teacher/',admin:'/admin/',owner:'/platform/'};

 const labels={student:'Student',parent:'Parent',teacher:'Teacher',admin:'School Admin',owner:'Platform Owner'};

 const normalize=p=>p.replace(/index\.html$/,'').replace(/\/?$/,'/');

 const protectedPages=[...Object.values(homes),'/lesson/','/learn/','/builder/','/learning-space/','/parent-child/','/curriculum/'];



 const registryKey='codesprout.demo.accounts.v1';

 const defaults=Object.keys(homes).filter(role=>role!=='owner').map(role=>({id:role+'-demo',role,name:labels[role]+' demo',email:role+'@example.com',profileId:role==='student'?'alex':role==='teacher'?'teacher-sam':role+'-demo',status:'active'}));

 const accounts=()=>{if(Schools.id==='platform')return [Schools.owner];try{const rows=JSON.parse(SchoolStorage.getItem(registryKey)||'null');return Array.isArray(rows)?rows:defaults;}catch{return defaults;}};

 const usable=a=>{if(!a||a.status!=='active'||(Schools.id!=='platform'&&Schools.current()?.status!=='active'))return false;if(!['student','teacher'].includes(a.role))return true;try{const d=JSON.parse(SchoolStorage.getItem('codesprout.directory.v1')||'null');return !d||d[a.role==='student'?'students':'teachers'].some(p=>p.id===a.profileId&&p.status==='active');}catch{return false;}};

 const profile=()=>{try{const id=SchoolStorage.getItem(key),a=accounts().find(a=>a.id===(homes[id]?id+'-demo':id));return usable(a)?a:null;}catch{return null;}};

 const account=()=>profile()?.role||null;

 const find=email=>accounts().find(a=>a.email.toLowerCase()===email.trim().toLowerCase()&&usable(a));

 const saveAccounts=rows=>{if(account()!=='admin')return false;try{SchoolStorage.setItem(registryKey,JSON.stringify(rows));return true;}catch{return false;}};



 const signedIn=()=>!!account();

 const home=()=>homes[account()]||'/login/';

 const allowed=(path,role=account())=>!!role&&(path===homes[role]||path==='/learning-space/'||(path==='/parent-child/'&&role==='parent')||(['lesson','learn'].some(x=>path==='/'+x+'/')&&role==='student')||(['/builder/','/curriculum/'].includes(path)&&['teacher','admin'].includes(role)));

 const start=id=>{const a=accounts().find(a=>a.id===(homes[id]?id+'-demo':id));if(!usable(a))return false;try{SchoolStorage.setItem(key,a.id);SchoolStorage.removeItem('codesprout.demo.session.v1');return true;}catch{return false;}};

 const end=()=>{try{SchoolStorage.removeItem(key);SchoolStorage.removeItem('codesprout.demo.session.v1');return true;}catch{return false;}};

 function destination(){try{const raw=new URLSearchParams(location.search).get('next');if(!raw)return home();const u=new URL(raw,location.origin),p=normalize(u.pathname);return u.origin===location.origin&&p!=='/learning-space/'&&protectedPages.includes(p)&&allowed(p)?p+u.search+u.hash:home();}catch{return home();}}

 window.DemoSession={account,profile,accounts,find,saveAccounts,registryKey,signedIn,start,end,destination,home,allowed};

 const path=normalize(location.pathname),learningPage=protectedPages.includes(path);

 function check(){let target;if(learningPage&&!signedIn())target='/login/?next='+encodeURIComponent(location.pathname+location.search+location.hash);else if(signedIn()&&(path==='/login/'||path==='/learning-space/'))target=destination();else if(learningPage&&!allowed(path))target=home();if(target){document.documentElement.style.visibility='hidden';location.replace(target);return false;}document.documentElement.style.visibility='';return true;}

 if(!check())return;

 function refresh(){const role=account();document.querySelectorAll('a[href]').forEach(a=>{const u=new URL(a.href,location.origin),p=normalize(u.pathname);if(a.textContent.trim()==='Learning space')a.setAttribute('href',home());else if(role&&u.origin===location.origin&&protectedPages.includes(p)&&!allowed(p))a.hidden=true;});const status=document.querySelector('#demo-session-status');const label=(Schools.current()?.name||'CodeSprout Platform')+' · '+labels[role]+' · '+(profile()?.name||'')+' · '+(profile()?.email||'');if(status&&status.textContent!==label)status.textContent=label;}

 function setup(){if(learningPage){const role=account(),switcher=document.querySelector('.workspace-switch');if(switcher){switcher.innerHTML='<span>Your learning space</span><a href="'+home()+'" aria-current="page">'+labels[role]+'</a>';switcher.classList.add('account-navigation');}

 const bar=document.createElement('div');bar.className='wrap demo-session-bar';bar.innerHTML='<span id="demo-session-status"></span><button type="button" class="demo-sign-out">Sign out</button><span id="demo-session-error" role="alert"></span>';if(switcher)switcher.after(bar);else document.querySelector('header').after(bar);bar.querySelector('button').onclick=()=>{if(!end()){document.querySelector('#demo-session-error').textContent='Could not sign out. Please try again.';return;}location.replace('/login/');};

 if(role==='teacher'&&path==='/builder/'){['release-course','withdraw-course'].forEach(id=>{const el=document.getElementById(id);if(el)el.hidden=true;});const note=document.querySelector('#release-note');if(note)note.textContent='Save drafts here. An admin makes courses available to students.';}

 }refresh();new MutationObserver(m=>{if(m.some(x=>x.addedNodes.length))refresh();}).observe(document.body,{childList:true,subtree:true});}

 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();

 window.addEventListener('demo-account-updated',refresh);

 window.addEventListener('pageshow',()=>{if(check())refresh();});window.addEventListener('storage',e=>{if([key,registryKey,'codesprout.directory.v1'].includes(e.key)||e.key===null){if(check()){if(learningPage)location.reload();else refresh();}}});

})();