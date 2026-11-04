(()=>{
 const prefix='attendance-sample-v1-',attendanceKey='codesprout.attendance.v1';
 const button=document.createElement('button');button.className='btn light';button.textContent='Add sample past lessons';button.id='add-attendance-samples';
 const note=document.createElement('p');note.className='note';note.setAttribute('role','status');note.textContent='Local test data: four past lessons across two months. Existing lessons and attendance stay unchanged.';
 const host=document.querySelector('#attendance-reports');host.querySelector('.dash-section-heading').append(button);host.querySelector('.dash-section-heading').after(note);
 button.onclick=()=>{
  const directory=AdminData.read(),schedule=Classroom.schedule(),data=Classroom.records(attendanceKey),now=new Date();
  const specs=[['Game lab · Attendance demo',0,['alex','noah'],['present','absent'],0,1],['Story lab · Attendance demo',1,['alex','mia'],['absent','present'],0,2],['Loop lab · Attendance demo',0,['alex','noah'],['present','unmarked'],-1,10],['Story studio · Attendance demo',1,['alex','mia'],['unmarked','absent'],-1,17]];
  if(![0,1].every(id=>directory.courses.some(c=>c.id===id))||!['alex','noah','mia'].every(id=>directory.students.some(s=>s.id===id))){note.textContent='The sample set needs Alex, Noah, Mia, Game Makers, and Little Explorers in the local directory.';return;}
  const additions=[];specs.forEach(([title,course,students,statuses,offset,day],index)=>{
   const id=prefix+index;if(schedule.some(l=>l.id===id))return;
   // Current-month samples fall on earlier days; on the first day use a time just before now.
   const date=offset===0?new Date(now.getFullYear(),now.getMonth(),Math.max(1,now.getDate()-day),10-index*2):new Date(now.getFullYear(),now.getMonth()-1,day,10);
   if(date.getTime()+45*60000>=now.getTime())date.setTime(now.getTime()-(index+2)*3600000);
   const local=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
   additions.push({id,title,course,students,date:local,duration:45,status:'scheduled',sample:true});
   data[id]??={};students.forEach((student,i)=>{if(statuses[i]==='unmarked'||data[id][student])return;data[id][student]={status:statuses[i],lessonDate:local,title,studentName:directory.students.find(s=>s.id===student).name,updatedAt:new Date(date.getTime()+45*60000).toISOString()};});
  });
  if(!additions.length){note.textContent='Sample lessons are already loaded. No duplicates were added.';return;}
  const previousSchedule=SchoolStorage.getItem(Classroom.keys.schedule),previousAttendance=SchoolStorage.getItem(attendanceKey);
  try{SchoolStorage.setItem(Classroom.keys.schedule,JSON.stringify([...schedule,...additions]));SchoolStorage.setItem(attendanceKey,JSON.stringify(data));}
  catch{try{previousSchedule===null?SchoolStorage.removeItem(Classroom.keys.schedule):SchoolStorage.setItem(Classroom.keys.schedule,previousSchedule);previousAttendance===null?SchoolStorage.removeItem(attendanceKey):SchoolStorage.setItem(attendanceKey,previousAttendance);}catch{}note.textContent='Could not save the sample data. Check browser storage and try again.';return;}
  window.dispatchEvent(new Event('classroom-change'));host.querySelector('#report-reset').click();note.textContent=`Added ${additions.length} sample past lessons. Full sample set: 3 present, 3 absent, and 2 unmarked student-lesson records.`;
 };
})();
