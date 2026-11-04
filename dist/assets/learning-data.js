window.CodeSproutPaths=[{slug:'game-makers',name:'Game Makers',start:4,items:[
 ['Meet your game','Make your player say Hello.','say("Hi")','say("Hello")',{words:['Hello']},'Use say("Hello") to greet your player.'],
 ['Design a world','Move your character to space 2.','move(1)','move(2)',{position:2},'Change the number inside move to 2.'],
 ['Move your player','Move forward 4 spaces.','move(1)','move(4)',{position:4},'The number in move tells your character how far to go.'],
 ['Use events','Write a Start message, then move 2 spaces.','say("Start")\nmove(1)','say("Start")\nmove(2)',{position:2,words:['Start']},'In this playground, pressing Run is the start event. Use say and move.'],
 ['Repeat with loops','Use a repeat loop to move exactly 3 spaces.','repeat(2) {\n  move(1)\n}','repeat(3) {\n  move(1)\n}',{position:3,loop:true},'Repeat move(1) three times. Change the repeat count.'],
 ['Add a challenge','Move forward 4 spaces, turn, then move back 1. End at space 3.','move(4)\nturn()\nmove(2)','move(4)\nturn()\nmove(1)',{position:3,turn:true},'After turn(), move walks in the opposite direction.'],
 ['Keep the score','Use a loop to earn 3 points.','repeat(2) {\n  score(1)\n}','repeat(3) {\n  score(1)\n}',{score:3,loop:true},'Each score(1) adds one point. Repeat three times.'],
 ['Share your game','Move to space 3, add a point, and say I made this!','move(2)\nscore(1)\nsay("I made this!")','move(3)\nscore(1)\nsay("I made this!")',{position:3,score:1,words:['I made this!']},'Keep the score and message. Change move to reach space 3.']
]},{slug:'little-explorers',name:'Little Explorers',start:1,items:[
 ['Meet your character','Give your character a Hello greeting.','say("Hi")','say("Hello")',{words:['Hello']},'Put Hello inside the quote marks.'],
 ['Put steps in order','Say Ready, move 2 spaces, then say Go!','say("Go!")\nmove(2)\nsay("Ready")','say("Ready")\nmove(2)\nsay("Go!")',{position:2,sequence:['say:Ready','move:2','say:Go!']},'Start with Ready. Put Go! on the last line.'],
 ['Make it move','Help your character take 3 little steps using a loop.','repeat(2) {\n  move(1)\n}','repeat(3) {\n  move(1)\n}',{position:3,loop:true},'Repeat means do it again. We need three little steps.'],
 ['Add a scene','Say Forest, move 2 spaces, then say Home.','say("Forest")\nmove(1)\nsay("Home")','say("Forest")\nmove(2)\nsay("Home")',{position:2,sequence:['say:Forest','move:2','say:Home']},'Your scene changes from Forest to Home. Move two spaces between them.'],
 ['Tell a story','Say Once upon a time, move 3 spaces, and say The end.','say("Once upon a time")\nmove(2)\nsay("The end")','say("Once upon a time")\nmove(3)\nsay("The end")',{position:3,sequence:['say:Once upon a time','move:3','say:The end']},'Keep your beginning and ending. Change the journey to three spaces.'],
 ['Show your creation','Move 2 spaces and say I made a story!','move(1)\nsay("I made a story!")','move(2)\nsay("I made a story!")',{position:2,words:['I made a story!']},'Two spaces and one proud message.']
]}];
