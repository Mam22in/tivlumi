window.AttendancePDF=(()=>{
 async function build({rows,groups,filters,includeAttendance=true,sections=[],trends=null,reportLabel='LOCAL ATTENDANCE REPORT',generatedAt=new Date().toLocaleString(window.Tr?.locale),title='Attendance report',footer='Local testing report. One record per student per ended lesson. Future, in-progress, cancelled, and removed lessons are excluded. Not marked is not counted as absent.'}){
  // The page's language layer translates the fixed words; Arabic pages are laid out from the right.
  const say=(text,...values)=>(window.Tr?window.Tr(text):text).replace(/\{(\d)\}/g,(_,i)=>values[i]),locale=window.Tr?.locale,rtl=document.documentElement.dir==='rtl';
  const pages=[],W=595,H=842,M=36,bottom=794;let canvas,ctx,y;
  const put=(value,x,top)=>ctx.fillText(rtl?String(value).replace(/\d{4}-\d{2}(-\d{2})?/g,'\u2066$&\u2069'):value,rtl?W-x:x,top),fill=(x,top,w,h)=>ctx.fillRect(rtl?W-x-w:x,top,w,h),frame=(x,top,w,h)=>ctx.strokeRect(rtl?W-x-w:x,top,w,h);
  function page(){canvas=document.createElement('canvas');canvas.width=W*2;canvas.height=H*2;ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.direction=rtl?'rtl':'ltr';ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);pages.push(canvas);ctx.fillStyle='#153a3c';ctx.font='bold 19px Arial';ctx.save();ctx.translate(rtl?W-M-27:M,16);ctx.scale(.34,.34);ctx.fillStyle='#f47735';ctx.fill(new Path2D('M8 17C8 8 17 5 26 8l9 3c6 2 11-4 20-4 12 0 19 6 19 16 0 10-7 17-17 17h-5v22c0 11-6 17-16 17S20 73 20 62V39C12 38 5 32 5 24c0-3 1-5 3-7Z'));ctx.fillStyle='#153a3c';ctx.beginPath();ctx.ellipse(30,28,3,4,0,0,Math.PI*2);ctx.ellipse(47,28,3,4,0,0,Math.PI*2);ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#153a3c';ctx.lineCap='round';ctx.beginPath();ctx.moveTo(33,39);ctx.quadraticCurveTo(39,45,45,38);ctx.stroke();ctx.restore();put('tivlumi',M+34,40);ctx.font='10px Arial';put(reportLabel,M,58);y=80;}
  function wrap(value,width,size=10,bold=false){ctx.font=`${bold?'bold ':''}${size}px Arial`;const lines=[];for(const paragraph of String(value??'').split(/\r?\n/)){let line='';for(const word of paragraph.split(/\s+/)){if(ctx.measureText(line+(line?' ':'')+word).width<=width){line+=(line?' ':'')+word;continue;}if(line)lines.push(line);line='';for(const char of word){if(ctx.measureText(line+char).width>width&&line){lines.push(line);line='';}line+=char;}}lines.push(line);}return lines;}
  function text(value,size=10,bold=false){const lines=wrap(value,W-M*2,size,bold);for(const line of lines){if(y+size+5>bottom)page();ctx.font=`${bold?'bold ':''}${size}px Arial`;ctx.fillStyle='#243e34';put(line,M,y+size);y+=size+5;}}
  function table(title,headers,widths,data){
   const rowHeight=26;
   function heading(){if(y+65>bottom)page();y+=12;text(title,14,true);y+=5;ctx.fillStyle='#eaf0e4';fill(M,y,W-2*M,rowHeight);let x=M;headers.forEach((h,i)=>{ctx.font='bold 9px Arial';ctx.fillStyle='#153a3c';put(h,x+7,y+16);x+=widths[i];});y+=rowHeight;}
   heading();
   for(const row of data){let cells=row.map((v,i)=>wrap(v,widths[i]-14)),remaining=Math.max(...cells.map(c=>c.length));
    if(remaining*14+14<=bottom-135&&y+remaining*14+14>bottom){page();heading();}
    while(remaining){if(y+28>bottom){page();heading();}const fit=Math.min(remaining,Math.floor((bottom-y-14)/14)),height=fit*14+14;let x=M;
     cells.forEach((lines,i)=>{ctx.fillStyle='#243e34';ctx.font='10px Arial';lines.slice(0,fit).forEach((line,j)=>{const mark=/^(↑ Up|↓ Down|= Same|— N\/A)$/.test(line);ctx.fillStyle=mark?(line.startsWith('↑')?'#603975':line.startsWith('↓')?'#1b594d':'#465343'):'#243e34';ctx.font=mark?'bold 10px Arial':'10px Arial';put(line,x+7,y+15+j*14);});ctx.strokeStyle='#d6ded3';ctx.lineWidth=.5;frame(x,y,widths[i],height);x+=widths[i];});
     cells=cells.map(lines=>lines.slice(fit));remaining=Math.max(...cells.map(c=>c.length));y+=height;if(remaining){page();heading();}
    }
   }
  }
  page();text(title,24,true);y+=7;text(say('Generated {0} · Device local time',generatedAt),9);y+=10;
  filters.forEach(([name,value])=>text(`${name}: ${value}`,10));y+=12;
  for(const section of sections){if(section.note)text(section.note,10);if(section.data?.length)table(section.title,section.headers,section.widths,section.data);else{text(section.title,14,true);text(section.empty||say('No records for this month.'));}y+=12;}
  if(includeAttendance){
  text(`${rows.length} student-lesson records · ${rows.filter(r=>r.status==='present').length} present · ${rows.filter(r=>r.status==='absent').length} absent · ${rows.filter(r=>r.status==='unmarked').length} not marked`,11,true);
  table('Attendance summary',['Group','Present','Absent','Not marked','Total'],[243,70,70,80,60],groups.map(g=>[g.name,g.present,g.absent,g.unmarked,g.total]));
  table('Lesson attendance',['Student','Course / lesson','Date (local)','Attendance'],[95,210,140,78],rows.map(r=>[r.student,`${r.course}\n${r.title}`,new Date(r.date).toLocaleString(),r.status==='unmarked'?'Not marked':r.status==='present'?'Present':'Absent']));
  }
  if(!trends){y+=16;text(footer,9);}
  if(trends){
   if(trends.summary){page();const summary=trends.summary;text(summary.title,22,true);y+=8;text(summary.note,10);if(summary.data.length)table(say('Course totals'),summary.headers,summary.widths,summary.data);else text(summary.empty);}

   if(trends.comparison){page();const comparison=trends.comparison;text(comparison.title,22,true);y+=8;if(comparison.highlights?.length){text('Progress highlights',14,true);for(const line of comparison.highlights){text(line,10);y+=6;}y+=8;}if(comparison.nextSteps?.length){if(y+80>bottom)page();text('Suggested next steps',14,true);if(comparison.checklistNote)text(comparison.checklistNote,9);text('Based on selected courses and saved records. Check current records first; snapshots may be incomplete or out of date.',9);for(const line of comparison.nextSteps){text(line,10);y+=6;}y+=8;}text(comparison.note,10);if(comparison.data.length)table(say('Period comparison'),comparison.headers,comparison.widths,comparison.data);else text(comparison.empty);}
   const data=trends.rows,maximum=Math.max(1,...data.map(r=>r.present+r.absent+r.unmarked));
   const monthLabel=m=>new Date(m+'-01T12:00').toLocaleDateString(locale,{month:'short',year:'numeric'});
   for(let start=0;start<Math.max(1,data.length);start+=5){
    page();text(say('Learning & attendance trends'),22,true);y+=8;text(trends.note,10);y+=12;
    if(!data.length){text('No saved monthly snapshots match the selected range and report capture date. Change the range or save a monthly snapshot in Parent space.');break;}
    const batch=data.slice(start,start+5);
    text(say('Learning progress · completed / available lessons'),13,true);text(say('Scale: 0–100%. Available course content may differ between captures.'),9);y+=8;
    for(const r of batch){text(`${monthLabel(r.month)}    ${say('Lessons: {0} / {1}',r.done,r.total)} · ${r.percent===null?say('No lessons'):r.percent+'%'}`,10,true);ctx.fillStyle='#edf0e7';fill(M,y,523,13);ctx.fillStyle='#285f48';fill(M,y,523*Math.max(0,Math.min(100,r.percent||0))/100,13);y+=25;}
    y+=12;text(say('Lesson attendance'),13,true);text(say('Shared count scale: 0–{0}. Green: present · Purple: absent · Striped: unmarked.',maximum),9);y+=8;
    for(const r of batch){text(`${monthLabel(r.month)}    ${say('Present: {0} · Absent: {1} · Unmarked: {2}',r.present,r.absent,r.unmarked)}`,10,true);ctx.fillStyle='#edf0e7';fill(M,y,523,13);let x=M;
     for(const [key,color] of [['present','#285f48'],['absent','#8b548c'],['unmarked','#c6c9ba']]){const width=523*r[key]/maximum;ctx.fillStyle=color;fill(x,y,width,13);if(key==='unmarked'&&width){ctx.save();ctx.beginPath();ctx.rect(rtl?W-x-width:x,y,width,13);ctx.clip();ctx.strokeStyle='#7d846f';ctx.lineWidth=2;for(let n=(rtl?W-x-width:x)-13;n<(rtl?W-x:x+width);n+=7){ctx.beginPath();ctx.moveTo(n,y);ctx.lineTo(n+13,y+13);ctx.stroke();}ctx.restore();}x+=width;}y+=25;
    }
   }
   if(data.length){page();text(say('Trend data & capture dates'),22,true);y+=8;text(trends.note,10);table(say('Source snapshots'),['Month / captured (local)','Learning','Activities','Present / absent / unmarked'].map(h=>say(h)),[195,90,65,173],data.map(r=>[`${monthLabel(r.month)}\n${new Date(r.savedAt).toLocaleString(locale)}`,`${r.done} / ${r.total}\n${r.percent===null?'—':r.percent+'%'}`,r.activities,`${r.present} / ${r.absent} / ${r.unmarked}`]));}
  }
  if(trends){y+=16;text(footer,9);}
  const pdf=await PDFLib.PDFDocument.create();pdf.setTitle('Tivlumi '+title);pdf.setCreator('Tivlumi local reports');
  for(let i=0;i<pages.length;i++){const c=pages[i],context=c.getContext('2d');context.setTransform(1,0,0,1,0,0);context.font='18px Arial';context.fillStyle='#526354';context.fillText(`Tivlumi · ${say('Local report')}                                      ${say('Page {0} of {1}',i+1,pages.length)}`,rtl?(W-M)*2:M*2,822*2);const png=await pdf.embedPng(c.toDataURL('image/png'));pdf.addPage([W,H]).drawImage(png,{x:0,y:0,width:W,height:H});}
  return pdf.save();
 }
 async function download(panel){
  const button=panel.querySelector('#report-pdf'),status=panel.querySelector('#report-export-status');button.disabled=true;status.textContent='Preparing your PDF…';
  try{
   const value=id=>panel.querySelector('#report-'+id).value,filters=Object.fromEntries(['student','course','month','status'].map(id=>[id,value(id)]));
   const rows=AttendanceReports.filter(AttendanceReports.rows(Classroom.schedule(),Classroom.records('codesprout.attendance.v1'),AdminData.read()),filters).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
   if(!rows.length){status.textContent='No matching rows to download. Change the filters first.';return;}
   const groups=AttendanceReports.summary(rows,value('group')),labels=['student','course','month','status','group'].map(id=>[id==='group'?'Grouped by':id==='status'?'Attendance':id[0].toUpperCase()+id.slice(1),panel.querySelector('#report-'+id).selectedOptions[0].textContent]);
   const bytes=await build({rows,groups,filters:labels}),name=`tivlumi-attendance-${filters.month||'all-months'}-${filters.status||'all-statuses'}.pdf`,url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent=`PDF download started: ${name} (${rows.length} records).`;
  }catch(error){status.textContent='Could not create the PDF. Please try again.';}finally{button.disabled=false;}
 }
 return {build,download};
})();


