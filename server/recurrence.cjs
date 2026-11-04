// Weekly wall-clock recurrence, resolved with the runtime's IANA time-zone data.
function weeklySessions(input,indices){
 const invalid=message=>{const error=new Error(message);error.status=400;throw error;};
 const parse=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value)invalid('Choose a valid start and end time.');return Date.parse(value);};
 const start=parse(input.startsAt),end=parse(input.endsAt),duration=end-start;
 if(!Number.isInteger(input.count)||input.count<2||input.count>24)invalid('Choose between 2 and 24 weekly sessions.');
 if(duration<300000||duration>28800000)invalid('Lessons must last between 5 minutes and 8 hours.');
 if(typeof input.timeZone!=='string'||input.timeZone.length>100)invalid('Choose a valid time zone.');
 let formatter;try{formatter=new Intl.DateTimeFormat('en-GB',{timeZone:input.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}catch{invalid('Choose a valid time zone.');}
 const wall=instant=>{const parts=Object.fromEntries(formatter.formatToParts(new Date(instant)).map(p=>[p.type,p.value]));return Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute,+parts.second)+((instant%1000)+1000)%1000;};
 const firstWall=wall(start);
 return (indices||Array.from({length:input.count},(_,index)=>index)).map(index=>{
  const target=firstWall+index*7*86400000,offsets=new Set();
  for(let h=-36;h<=36;h+=6){const sample=target+h*3600000;offsets.add(wall(sample)-sample);}
  const matches=[...offsets].map(offset=>target-offset).filter(candidate=>wall(candidate)===target);
  if(matches.length!==1)invalid('Session '+(index+1)+' falls at a missing or repeated clock time in '+input.timeZone+'. Choose another start time.');
  return {startsAt:new Date(matches[0]).toISOString(),endsAt:new Date(matches[0]+duration).toISOString()};
 });
}
module.exports={weeklySessions};
