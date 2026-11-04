window.CurriculumLibrary=(()=>{
 const lesson=(title,text,goal,starter,solution,hint)=>({title,text,goal,starter,solution,hint});
 const packs=[{id:'robot-rescue',version:1,name:'Robot Rescue',age:'9–12',summary:'Plan a rescue mission with movement, loops, and scoring.',lessons:[
  lesson('Reach the launch pad','A robot follows commands in order. move advances along the path; say displays a message.','Move four spaces and say Ready.','move(2)\nsay("Ready")','move(4)\nsay("Ready")','Change the distance to four.'),
  lesson('Collect the supplies','A repeat block runs its commands several times. Each trip moves one space and earns a point.','Use a loop to move three spaces and earn three points.','repeat(2) {\n move(1)\n score(1)\n}','repeat(3) {\n move(1)\n score(1)\n}','Run the loop three times.'),
  lesson('Return to base','turn reverses the robot’s direction. Plan an outward journey, then return part of the way.','Move five spaces, turn, move two spaces, and say Rescued!','move(5)\nturn()\nmove(1)\nsay("Rescued!")','move(5)\nturn()\nmove(2)\nsay("Rescued!")','After turning, two steps bring you back to position three.')
 ]},{id:'story-studio',version:1,name:'Story Studio',age:'6–8',summary:'Build a tiny interactive story, one friendly command at a time.',lessons:[
  lesson('Meet the storyteller','Use say to give a character a voice. Put the words inside double quotes.','Make the character say Welcome, friend!','say("Welcome")','say("Welcome, friend!")','Include the comma, space, and exclamation mark.'),
  lesson('A little journey','Commands run from top to bottom. A story can have a beginning, a journey, and an ending.','Say Let us go, move two spaces, then say We arrived.','say("Let us go")\nmove(1)\nsay("We arrived")','say("Let us go")\nmove(2)\nsay("We arrived")','Keep the messages and change the journey to two spaces.'),
  lesson('Three cheers','A loop can repeat a spoken message. Try using repeat with say.','Say Hooray! three times using a loop.','repeat(2) {\n say("Hooray!")\n}','repeat(3) {\n say("Hooray!")\n}','Change the repeat count to three.')
 ]}];
 const staff=()=>['admin','teacher'].includes(DemoSession.account());
 const catalog=()=>packs.map(({lessons,...p})=>({...p,count:lessons.length}));
 function preview(id){if(!staff()||!Schools.curriculumEnabled())throw Error('Your school needs the curriculum add-on to preview lessons.');const p=packs.find(p=>p.id===id);if(!p)throw Error('Curriculum pack not found.');return structuredClone(p);}
 function installed(id){return AdminData.read().courses.find(c=>c.curriculum?.id===id);}
 function importPack(id){if(DemoSession.account()!=='admin')throw Error('Only a School Admin can add curriculum to the school.');const pack=preview(id),existing=installed(id);if(existing)return {id:existing.id,existing:true};const beforeDirectory=AdminData.read(),beforeBuilder=CourseBuilder.all(),directory=structuredClone(beforeDirectory),courseId=Math.max(2,...directory.courses.map(c=>c.id))+1,source={id:pack.id,version:pack.version};
  const draft=pack.lessons.map(l=>({...l,id:crypto.randomUUID(),revision:1}));draft.forEach(l=>{SproutEngine.execute(l.starter);SproutEngine.execute(l.solution);});
  directory.courses.push({id:courseId,name:pack.name,age:pack.age,lessons:draft.length,status:'active',curriculum:source});
  const builder={...beforeBuilder,[courseId]:{id:courseId,curriculum:source,draft,release:[]}};
  Schools.installCurriculum(directory,builder);
  return {id:courseId,existing:false};
 }
 return {catalog,preview,installed,importPack};
})();
