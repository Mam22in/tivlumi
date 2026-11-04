window.ProgressSnapshots=(()=>{
 const key='codesprout.alex-monthly-snapshots.v1';
 function all(){const raw=SchoolStorage.getItem(key);if(!raw)return [];const list=JSON.parse(raw);if(!Array.isArray(list)||list.some(s=>!s.id||!s.month||!s.data?.courses||!s.data?.rows))throw Error('Saved reports could not be read.');return list;}
 function save(month,data){
  const list=all(),snapshot={id:crypto.randomUUID(),month,savedAt:new Date().toISOString(),data:JSON.parse(JSON.stringify(data))};
  SchoolStorage.setItem(key,JSON.stringify([...list,snapshot]));window.dispatchEvent(new Event('progress-snapshot-saved'));return snapshot;
 }
 function previous(snapshot,list=all()){return list.filter(s=>s.month<snapshot.month).sort((a,b)=>b.month.localeCompare(a.month)||b.savedAt.localeCompare(a.savedAt)).at(0);}
 function compare(current,prior){
  const a=current.data,b=prior.data,sign=n=>`${n>0?'+':''}${n}`;
  const rows=a.courses.map(c=>{const old=b.courses.find(p=>p.id===c.id);return [c.name,old?`${old.done} / ${old.total}`:'Not in earlier report',`${c.done} / ${c.total}`,old?`${sign(c.done-old.done)} completed${c.total!==old.total?' · course size changed':''}`:'New to report'];});
  b.courses.filter(c=>!a.courses.some(n=>n.id===c.id)).forEach(c=>rows.push([c.name,`${c.done} / ${c.total}`,'Not in this report','No comparison']));
  return {title:`Comparison with ${prior.month}`,note:`Saved ${new Date(prior.savedAt).toLocaleString()} → ${new Date(current.savedAt).toLocaleString()}. Changes compare capture times, not historical month-end totals. Activities: ${sign(a.completed.length-b.completed.length)}; reviews: ${sign(a.feedback.length-b.feedback.length)}; present: ${sign(a.totals.present-b.totals.present)}; absent: ${sign(a.totals.absent-b.totals.absent)}; unmarked: ${sign(a.totals.unmarked-b.totals.unmarked)}.`,headers:['Course','Earlier','Selected','Change'],widths:[180,90,90,163],data:rows};
 }
 return {all,save,previous,compare};
})();

