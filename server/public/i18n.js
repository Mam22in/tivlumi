// Languages for the sign-in and classroom pages. Use Tr`…` for text or HTML: only the fixed words are translated, never the values.
(()=>{
 const codes=['en','fr','ar'],locales=['en-GB','fr-FR','ar-DZ'],KEY='tivlumi-language',SCHOOL='tivlumi-school-language';
 const storage=typeof localStorage==='undefined'?null:localStorage;
 const read=k=>{try{const v=storage.getItem(k);return codes.includes(v)?v:null;}catch{return null;}},write=(k,v)=>{try{storage.setItem(k,v);}catch{}};
 let index=codes.indexOf(read(KEY)||read(SCHOOL)||'fr');
 const words=()=>globalThis.AppText||{},cache=new Map(),missing=new Set();
 const slot=/\u0001(\d+)\u0002/g;
 // One run of text: values become {0}, {1}… in the order they appear, so a translation can move or drop them.
 function run(text,attribute){
  const ids=[],key=text.replace(slot,(_,n)=>'{'+(ids.push(n)-1)+'}').replace(/\s+/g,' ').trim();
  if(!/[a-z]{2}/i.test(key.replace(/\{\d+\}/g,''))||/^(say\(|tivlumi$)/.test(key))return text;
  const entry=words()[key];if(!entry)missing.add(key);
  if(!index||!entry)return text;
  let out=entry[index-1];if(attribute)out=out.replaceAll('"','&quot;');
  return /^\s*/.exec(text)[0]+out.replace(/\{(\d+)\}/g,(m,i)=>i in ids?'\u0001'+ids[i]+'\u0002':m)+/\s*$/.exec(text)[0];
 }
 function translate(source){
  let out=cache.get(source);
  if(out===undefined){
   out=source.split(/(<\/?[a-z\u0001][^>]*>)/i).map((part,i)=>i%2?part.replace(/\b(aria-label|placeholder|title|alt)="([^"]*)"/g,(_,name,value)=>`${name}="${run(value,true)}"`):run(part)).join('');
   cache.set(source,out);
  }
  return out;
 }
 function Tr(strings,...values){
  if(typeof strings==='string')strings=[strings];
  const source=strings.reduce((all,s,i)=>all+'\u0001'+(i-1)+'\u0002'+s);
  return translate(source).replace(slot,(_,i)=>values[i]);
 }
 // Messages written by the server arrive in English with the values already inside.
 let patterns;
 Tr.server=message=>{
  message=String(message??'');const all=words();
  if(!index||!message)return message;
  if(all[message])return all[message][index-1];
  patterns??=Object.keys(all).filter(k=>/\{\d+\}/.test(k)&&k.replace(/\{\d+\}/g,'').trim().length>7).sort((a,b)=>b.length-a.length).map(k=>[k,new RegExp('^'+k.split(/\{\d+\}/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('([\\s\\S]+?)')+'$')]);
  for(const [k,r] of patterns){const m=r.exec(message);if(m)return all[k][index-1].replace(/\{(\d+)\}/g,(_,i)=>k.endsWith(': {0}')?Tr.server(m[1]):m[+i+1]);}
  missing.add(message);return message;
 };
 Tr.word=code=>Tr(code[0].toUpperCase()+code.slice(1));
 // A date keeps its own reading order next to Latin names in an Arabic line.
 Tr.time=value=>{const text=new Date(value).toLocaleString(locales[index],{dateStyle:'medium',timeStyle:'short'});return index===2?'\u2068'+text+'\u2069':text;};
 Tr.month=value=>index===2?'\u2066'+value+'\u2069':value;
 Tr.missing=missing;
 Object.defineProperties(Tr,{colon:{get:()=>index===1?'\u00a0:':':'},code:{get:()=>codes[index]},locale:{get:()=>locales[index]}});
 Tr.use=code=>{index=Math.max(0,codes.indexOf(code));cache.clear();};
 Tr.choose=code=>{write(KEY,code);location.reload();};
 // The school's own language applies until someone picks one for themselves.
 Tr.school=code=>{if(!codes.includes(code))return false;write(SCHOOL,code);return !read(KEY)&&code!==codes[index];};
 globalThis.Tr=Tr;
 if(typeof document==='undefined')return;
 const page=document.documentElement;page.lang=codes[index];page.dir=index===2?'rtl':'ltr';
 function fixed(){
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walk.nextNode())if(walk.currentNode.data.trim()&&!walk.currentNode.parentElement.closest('select'))walk.currentNode.data=run(walk.currentNode.data);
  document.querySelectorAll('[aria-label]').forEach(e=>e.setAttribute('aria-label',run(e.getAttribute('aria-label'))));
  document.title=run(document.title);
  const picker=document.querySelector('#language');picker.value=codes[index];picker.onchange=()=>Tr.choose(picker.value);
 }
 fixed();
})();
