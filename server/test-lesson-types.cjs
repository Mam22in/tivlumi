'use strict';
const assert=require('node:assert/strict');
const {createApp}=require('./server.cjs');
(async()=>{
 const {store,server}=createApp(':memory:');let checks=0;
 try{await store.seed();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 async function request(c,route,body,status=200,headers={}){if(status===200&&body&&/\/attempts$/.test(route))status=201;const res=await fetch(origin+'/api'+route,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',Cookie:c.cookie||'',...headers},body:body?JSON.stringify({...body,csrf:c.csrf}):undefined});assert.equal(res.status,status,route);checks++;if(res.headers.has('set-cookie'))c.cookie=res.headers.get('set-cookie').split(';')[0];if(res.headers.get('content-type')?.startsWith('audio/')||res.headers.get('content-type')?.startsWith('video/'))return {res,bytes:Buffer.from(await res.arrayBuffer())};const data=await res.json().catch(()=>({}));if(data.csrf)c.csrf=data.csrf;return data;}
 const admin={},teacher={},student={},parent={},foreign={},otherTeacher={};for(const [c,email] of [[admin,'admin@sprout.test'],[teacher,'teacher@sprout.test'],[student,'student@sprout.test'],[parent,'parent@sprout.test'],[foreign,'student@willow.test'],[otherTeacher,'teacher@willow.test']])await request(c,'/login',{email,password:'LocalSprout!2026'});
 const course=await request(admin,'/courses',{title:'World of science'},201);const cid=course.id;
 store.db.prepare('INSERT INTO enrolments VALUES(?,?,?)').run('sprout','alex',cid);store.db.prepare('INSERT INTO teacher_courses VALUES(?,?,?)').run('sprout','sprout-teacher',cid);
 async function save(input,status=200,who=admin){const c=await request(admin,'/courses/'+cid+'/builder');return request(who,'/courses/'+cid+'/lessons',{title:'Lesson',explanation:'Explore and practise.',...input,version:c.version},status);}
 await save({id:{bad:'id'},type:'reading',config:{text:'Text'}},404);await save({type:'unsupported'},400);await save({type:'reading',config:{text:''}},400);await save({type:'quiz',config:{question:'Which?',options:['same','same'],correctIndex:0}},400);await save({type:'quiz',config:{question:'Which?',options:['A','B'],correctIndex:3}},400);
 const reading=await save({type:'reading',title:'The water cycle',config:{text:'Water evaporates, condenses, and falls as rain.\n<script>not executable</script>'}});
 const assignment=await save({type:'assignment',title:'Explain an experiment',config:{rubric:'Explain your prediction and what you observed.'}},200,teacher);
 const quiz=await save({type:'quiz',title:'Check your understanding',config:{question:'What forms clouds?',options:['Condensation','Melting'],correctIndex:0}});
 const wave=Buffer.alloc(46);wave.write('RIFF');wave.writeUInt32LE(38,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(8000,24);wave.writeUInt32LE(16000,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(2,40);
 const video=await save({type:'video',title:'Watch a demonstration',config:{transcript:'Test container fixture.',media:{name:'fixture.mp4',mime:'video/mp4',data:Buffer.from('000000186674797069736f6d00000200','hex').toString('base64')}}});
 const audio=await save({type:'audio',title:'Listen to an explanation',config:{transcript:'Water can change state.',media:{name:'lesson.wav',mime:'audio/wav',data:wave.toString('base64')}}});
 await save({type:'audio',config:{transcript:'Notes',media:{name:'bad.wav',mime:'audio/wav',data:Buffer.from('not a wave file').toString('base64')}}},400);
 await save({type:'audio',config:{transcript:'Notes',media:{name:'bad.html',mime:'text/html',data:wave.toString('base64')}}},400);
 await save({id:audio.id,type:'audio',config:{transcript:'Updated accessible notes'}});
 let b=await request(admin,'/courses/'+cid+'/builder');assert.equal(b.lessons.find(l=>l.id===audio.id).config.media.data,undefined);assert.equal(b.lessons.find(l=>l.id===audio.id).config.media.name,'lesson.wav');
 await request(student,'/lessons/'+reading.id,null,404);await request(foreign,'/courses/'+cid+'/builder',null,403);
 await request(admin,'/courses/'+cid,{title:'World of science',published:true,version:b.version});
 const q=await request(student,'/lessons/'+quiz.id);assert.equal(q.solution,undefined);assert.equal(q.config.correctIndex,undefined);assert.equal(q.type,'quiz');
 await request(foreign,'/lessons/'+quiz.id,null,404);await request(otherTeacher,'/lessons/'+quiz.id,null,404);await request(parent,'/lessons/'+quiz.id,null,403);
 assert.equal((await request(student,'/lessons/'+quiz.id+'/attempts',{code:'1'})).passed,false);assert.equal((await request(student,'/lessons/'+quiz.id+'/attempts',{code:'0'})).passed,true);await request(student,'/lessons/'+quiz.id+'/attempts',{code:'2'},400);
 await request(student,'/lessons/'+reading.id+'/attempts',{code:'hello'},400);assert.equal((await request(student,'/lessons/'+reading.id+'/attempts',{code:'complete'})).passed,true);
 const response=await request(student,'/lessons/'+assignment.id+'/attempts',{code:'I predicted evaporation. The water level fell.'});assert.equal(response.passed,false);assert.equal(response.awaitingApproval,true);
 const earlier=new Date();earlier.setUTCMonth(earlier.getUTCMonth()-1);store.db.prepare('UPDATE attempts SET created_at=? WHERE id=?').run(earlier.toISOString(),response.id);
 await request(otherTeacher,'/attempts/'+response.id+'/review',{feedback:'No access',version:0,complete:true},404);await request(teacher,'/attempts/'+response.id+'/review',{feedback:'Good explanation',version:0},400);
 await request(teacher,'/attempts/'+response.id+'/review',{feedback:'Good explanation',version:0,complete:true});
 const me=await request(parent,'/me');assert.equal(me.attempts.find(a=>a.id===response.id).passed,1);assert.equal(me.attempts.find(a=>a.id===response.id).feedback,'Good explanation');
 const month=new Date().toISOString().slice(0,7),report=await request(parent,'/progress-report?child=alex&month='+month+'&timeZone=UTC');assert.equal(report.courses.find(c=>c.id===cid).completed,3);assert(report.activities.some(a=>a.lesson==='Explain an experiment'));
 const stamp=store.db.prepare('SELECT completed_at FROM assignment_completions WHERE attempt_id=?').get(response.id).completed_at;await request(teacher,'/attempts/'+response.id+'/review',{feedback:'Added detail',version:1,complete:true});assert.equal(store.db.prepare('SELECT completed_at FROM assignment_completions WHERE attempt_id=?').get(response.id).completed_at,stamp);
 await request(teacher,'/attempts/'+response.id+'/review',{feedback:'A stale update',version:1,complete:false},409);
 assert.equal((await request(student,'/lessons/'+video.id+'/media')).res.headers.get('content-type'),'video/mp4');
 const downloaded=await request(student,'/lessons/'+audio.id+'/media');assert.deepEqual(downloaded.bytes,wave);const range=await request(student,'/lessons/'+audio.id+'/media',null,206,{Range:'bytes=0-11'});assert.equal(range.bytes.length,12);await request(student,'/lessons/'+audio.id+'/media',null,416,{Range:'bytes=999-1000'});await request(foreign,'/lessons/'+audio.id+'/media',null,404);await request({},'/lessons/'+audio.id+'/media',null,401);
 await request(student,'/lessons/'+audio.id+'/attempts',{code:'complete'});store.db.prepare('DELETE FROM enrolments WHERE school_id=? AND student_id=? AND course_id=?').run('sprout','alex',cid);await request(student,'/lessons/'+audio.id+'/media',null,404);store.db.prepare('INSERT INTO enrolments VALUES(?,?,?)').run('sprout','alex',cid);
 b=await request(admin,'/courses/'+cid+'/builder');await request(admin,'/courses/'+cid,{title:'World of science',published:false,version:b.version});await save({id:assignment.id,type:'reading',config:{text:'Cannot replace submitted work.'}},409);
 assert.equal((await request(student,'/lessons/hello-one')).type,'coding');
 console.log('PASS: '+checks+' HTTP checks for mixed-subject lessons, server grading, teacher approval, parent progress, local media ranges, draft protection and cross-school isolation.');
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));store.db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
