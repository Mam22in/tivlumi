'use strict';
const path=require('node:path');
const {createApp}=require('./server.cjs');

const port=Number(process.env.TIVLUMI_PILOT_PORT||4191);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('TIVLUMI_PILOT_PORT must be between 1024 and 65535.');
const {server,store}=createApp(path.join(__dirname,'data','scratch-import.sqlite'));
store.seed().then(()=>server.listen(port,'127.0.0.1',()=>console.log('Tivlumi Scratch lesson pilot: http://127.0.0.1:'+port))).catch(error=>{console.error(error.message);process.exitCode=1;});
