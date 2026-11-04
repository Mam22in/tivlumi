window.WeeklyLessons={
 create(entry,count,existing,now=Date.now()){
  if(!Number.isInteger(count)||count<1||count>12)throw Error('Choose between 2 and 12 weekly sessions.');
  const first=new Date(entry.date);
  if(!Number.isFinite(first.getTime())||first.getTime()<=now)throw Error('Choose a future date and time.');
  const seriesId=count>1?crypto.randomUUID():null,sessions=[];
  for(let i=0;i<count;i++){
   const date=new Date(first);date.setDate(first.getDate()+7*i);
   if(date.getHours()!==first.getHours()||date.getMinutes()!==first.getMinutes())throw Error('A session falls in a daylight-saving clock change. Choose another time.');
   const start=date.getTime(),end=start+entry.duration*60000;
   if(existing.some(l=>l.status==='scheduled'&&start<new Date(l.date).getTime()+l.duration*60000&&end>new Date(l.date).getTime()))throw Error(`Session ${i+1} (${date.toLocaleDateString()}) overlaps another lesson. Choose another time. No sessions were saved.`);
   const local=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
   sessions.push({...entry,id:crypto.randomUUID(),date:local,...(seriesId?{seriesId,seriesIndex:i+1,seriesCount:count}:{} )});
  }
  return sessions;
 }
};
