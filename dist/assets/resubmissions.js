window.Resubmissions = (() => {
  const key='codesprout.resubmissions.v1';
  const records=()=>Classroom.records(key);
  const attempts=id=>Array.isArray(records()[id])?records()[id]:[];
  const attemptId=(id,n)=>`${id}:attempt:${n}`;
  function decorate(a){
    const list=attempts(a.id);if(!list.length)return a;
    const latest=list[list.length-1],id=attemptId(a.id,list.length);
    return {...a,baseId:a.id,id,attempt:list.length+1,submission:{code:latest.code,completedAt:latest.submittedAt},review:Classroom.records(Classroom.keys.reviews)[id]};
  }
  function original(id){
    const archived=Classroom.records('codesprout.first-attempts.v1')[id];
    if(archived)return archived;
    if(id.startsWith('builder:')){
      const parts=id.split(':'),saved=Classroom.records(Ownership.builderProgressKey(parts[1]))[parts[3]];
      return saved?.revision===Number(parts[4])?saved:{};
    }
    return Classroom.records(Classroom.keys.submissions)[id]||{};
  }
  function history(id,fallback={}){
    if(window.Ownership&&!Ownership.work(id))return [];
    const reviews=Classroom.records(Classroom.keys.reviews),first=original(id);
    return [{id,number:1,...fallback,...first,review:reviews[id]},...attempts(id).map((a,i)=>({id:attemptId(id,i+1),number:i+2,code:a.code,completedAt:a.submittedAt,review:reviews[attemptId(id,i+1)]}))];
  }
  function historyHTML(id,fallback={}){
    const e=Classroom.escape,list=history(id,fallback);
    const date=value=>{const d=new Date(value);return value&&!Number.isNaN(d.getTime())?e(d.toLocaleString()):'Date not recorded';};
    return `<div class="attempt-history">${list.map((a,i)=>`<article class="attempt-entry"><h3>Attempt ${a.number}${i===list.length-1?' · Latest':''}</h3><p class="note">${a.sample?'Illustrative sample':typeof a.code==='string'?'Submitted':'Completion record'} · ${date(a.completedAt)}</p><span class="attempt-status">${a.review?'Reviewed':'Awaiting review'}</span><h4>Submitted code</h4>${typeof a.code==='string'?`<pre class="attempt-code"><code>${e(a.code)}</code></pre>`:'<p class="note">No code snapshot was saved for this older completion.</p>'}<h4>Teacher feedback</h4>${a.review?`<blockquote>${e(a.review.feedback)}</blockquote><p class="note">Reviewed · ${date(a.review.reviewedAt)}</p>`:'<p class="note">Your teacher has not reviewed this attempt yet.</p>'}</article>`).join('')}</div>`;
  }
  function openHistory(id,title,fallback={}){
    show(`<div class="overline">LOCAL LEARNING JOURNEY</div><h2 id="modal-title">${Classroom.escape(title)}</h2><p>Attempt history · Oldest to newest</p>${historyHTML(id,fallback)}`);
  }
  function submit(id,code,expected){
    const all=records(),list=attempts(id),current=list.length?attemptId(id,list.length):id;
    if(current!==expected)return 'This work changed in another tab. Reopen the lesson before submitting.';
    if(!Classroom.records(Classroom.keys.reviews)[current])return 'Your teacher is still reviewing this attempt.';
    const snapshots=Classroom.records('codesprout.first-attempts.v1');
    if(!snapshots[id]){snapshots[id]=original(id);if(!Classroom.save('codesprout.first-attempts.v1',snapshots))return 'Could not save your attempt history. Please try again.';}
    all[id]=[...list,{code,submittedAt:new Date().toISOString()}];
    return Classroom.save(key,all)?'':'Could not save your work. Please try again.';
  }
  function mount({id,available,validate}){
    const editor=document.querySelector('#code-editor'),panel=document.createElement('section');
    panel.className='panel feedback-panel';panel.id='improve-work';
    document.querySelector('#complete-lesson').closest('section').after(panel);
    let expected=decorate({id}).id;
    const current=attempts(id).at(-1);

    function render(){
      if(!available()){panel.hidden=true;return;}panel.hidden=false;
      const latest=decorate({id}),reviews=history(id).filter(a=>a.review),previous=reviews.at(-1),e=Classroom.escape;
      expected=latest.id;
      panel.innerHTML=`<h2>Keep your idea growing.</h2>${previous?`<p class="note">${latest.review||latest.id===id?'Your teacher’s feedback':'Previous feedback · updated work awaiting review'}</p><blockquote style="white-space:pre-wrap">${e(previous.review.feedback)}</blockquote>`:'<p>Your teacher’s feedback will appear here after a review.</p>'}<p>Edit your code above and run it to check the challenge. Your lesson stays complete.</p><button class="btn" id="resubmit-work" ${!previous||(!latest.review&&latest.id!==id)?'disabled':''}>${latest.id!==id&&!latest.review?'Awaiting teacher review':'Submit improved code ↗'}</button><p role="status" id="resubmit-status"></p><details class="attempt-details"><summary>Attempt history (${history(id).length})</summary>${historyHTML(id)}</details>`;
      panel.querySelector('button').onclick=()=>{
        if(!available()){panel.querySelector('[role=status]').textContent='This lesson changed. Reopen it from your dashboard.';return;}
        if(!validate()){panel.querySelector('[role=status]').textContent='Run a solution that meets the challenge before submitting.';return;}
        const baseCode=id.startsWith('builder:')?Classroom.records(Ownership.builderProgressKey(id.split(':')[1]))[id.split(':')[3]]?.code:Classroom.records(Classroom.keys.submissions)[id]?.code;
        const previousCode=attempts(id).at(-1)?.code??baseCode;
        if(previousCode===editor.value){panel.querySelector('[role=status]').textContent='Make a change to your last submitted code first.';return;}
        const error=submit(id,editor.value,expected);
        if(error){panel.querySelector('[role=status]').textContent=error;return;}
        render();panel.querySelector('[role=status]').textContent='Updated work submitted locally! Your teacher can review this new attempt.';
      };
    }
    window.addEventListener('storage',render);render();
  }
  return {key,attempts,decorate,history,historyHTML,openHistory,submit,mount};
})();
