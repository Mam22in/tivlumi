'use strict';
const types=['coding','reading','video','audio','quiz','assignment'];
const labels={coding:'Coding exercise',reading:'Reading',video:'Video',audio:'Audio',quiz:'Multiple-choice quiz',assignment:'Written assignment'};
const mediaLimit=10*1024*1024;
function invalid(message){const e=new Error(message);e.status=400;throw e;}
function str(value,max,label){if(typeof value!=='string'||!value.trim()||value.length>max)invalid(label+' is required (up to '+max+' characters).');return value.trim();}
function media(value,type){
 if(!value||typeof value!=='object')invalid('Upload a '+type+' file.');
 const name=str(value.name,160,'File name'),mime=value.mime,data=value.data;
 const allowed=type==='video'?['video/mp4','video/webm']:['audio/mpeg','audio/wav','audio/ogg'];
 if(!allowed.includes(mime)||typeof data!=='string'||data.length>Math.ceil(mediaLimit/3)*4||!data.length||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))invalid('Choose a supported '+type+' file of up to 10 MB.');
 const bytes=Buffer.from(data,'base64');if(bytes.length>mediaLimit||bytes.length<12||bytes.toString('base64')!==data)invalid('The media file is empty, too large, or invalid.');
 const signature=mime==='video/mp4'?bytes.toString('ascii',4,8)==='ftyp':mime==='video/webm'?bytes.subarray(0,4).toString('hex')==='1a45dfa3':mime==='audio/wav'?bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE':mime==='audio/ogg'?bytes.toString('ascii',0,4)==='OggS':bytes.toString('ascii',0,3)==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224);
 if(!signature)invalid('The file contents do not match the selected media format.');
 return {name,mime,data};
}
function prepare(input,previous){
 const type=input.type??previous?.type??'coding';if(!types.includes(type))invalid('Choose a supported lesson type.');
 const source=input.config||{},config={};let starter='',solution='';
 if(type==='coding'){starter=str(input.starter,4000,'Starter code');solution=str(input.solution,4000,'Model solution');}
 if(type==='reading')config.text=str(source.text,30000,'Reading content');
 if(type==='assignment')config.rubric=str(source.rubric,4000,'What a good answer should include');
 if(type==='quiz'){
  config.question=str(source.question,1000,'Quiz question');
  if(!Array.isArray(source.options)||source.options.length<2||source.options.length>6)invalid('Add two to six answer choices.');
  config.options=source.options.map(v=>str(v,300,'Answer choice'));
  if(new Set(config.options.map(s=>s.toLowerCase())).size!==config.options.length)invalid('Answer choices must be different.');
  if(!Number.isInteger(source.correctIndex)||source.correctIndex<0||source.correctIndex>=config.options.length)invalid('Choose the correct answer.');
  solution=String(source.correctIndex);
 }
 if(type==='video'||type==='audio'){
  config.transcript=str(source.transcript,20000,'Transcript or accessible lesson notes');
  config.media=source.media?media(source.media,type):previous?.type===type?previous.config.media:null;
  if(!config.media)invalid('Upload a '+type+' file.');
 }
 const attachments=source.attachments??previous?.config.attachments;
 if(attachments!==undefined){
  if(!Array.isArray(attachments)||attachments.length>10)invalid('A lesson can have up to 10 project attachments.');
  let total=0;config.attachments=attachments.map(item=>{
   const name=str(item?.name,160,'Project file name').replace(/[\\/\r\n]/g,'');
   if(!/\.sb3$/i.test(name)||item?.mime!=='application/x.scratch.sb3'||typeof item.data!=='string'||item.data.length>Math.ceil(5*1024*1024/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(item.data))invalid('Choose a valid Scratch .sb3 project file.');
   const bytes=Buffer.from(item.data,'base64');if(bytes.length<8||bytes.length>5*1024*1024||bytes.toString('base64')!==item.data||bytes.toString('ascii',0,2)!=='PK')invalid('The Scratch project is empty, oversized, or invalid.');
   total+=bytes.length;if(total>5*1024*1024)invalid('Keep a lesson’s Scratch project files within 5 MB.');return {name,mime:'application/x.scratch.sb3',data:item.data};
  });
 }
 const images=source.images??previous?.config.images;
 if(images!==undefined){
  if(!Array.isArray(images)||images.length>12)invalid('A lesson can have up to 12 pictures.');
  let total=0;config.images=images.map(item=>{
   const name=str(item?.name,160,'Picture file name').replace(/[\\/\r\n]/g,'');
   const caption=typeof item?.caption==='string'?item.caption.trim().slice(0,240):'';
   const mime=item?.mime,data=item?.data;
   if(!['image/jpeg','image/png','image/gif','image/webp'].includes(mime)||typeof data!=='string'||!data.length||data.length>Math.ceil(1024*1024/3)*4||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))invalid('Choose a supported lesson picture of up to 1 MB.');
   const bytes=Buffer.from(data,'base64');
   const signature=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):mime==='image/gif'?['GIF87a','GIF89a'].includes(bytes.toString('ascii',0,6)):bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
   if(!signature||bytes.length<16||bytes.length>1024*1024||bytes.toString('base64')!==data)invalid('The picture contents do not match the selected image format.');
   total+=bytes.length;if(total>5*1024*1024)invalid('Keep a lesson’s pictures within 5 MB.');
   return {name,caption,mime,data};
  });
 }
 return {type,config,starter,solution};
}
function publicConfig(config){if(!config)return {};const result={...config};if(result.media){const {data,...info}=result.media;result.media=info;}if(Array.isArray(result.attachments))result.attachments=result.attachments.map(({data,...info})=>info);if(Array.isArray(result.images))result.images=result.images.map(({data,...info})=>info);return result;}
module.exports={types,labels,mediaLimit,prepare,publicConfig};
