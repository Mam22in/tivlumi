'use strict';
function installShutdown(app, runtime=process, timeoutMs=10000) {
  let stopping=false;
  const stop=()=>{
    if(stopping)return;
    stopping=true;
    const timer=setTimeout(()=>{app.server.closeAllConnections();runtime.exit(1);},timeoutMs);
    timer.unref();
    app.server.close(()=>{
      clearTimeout(timer);
      try{app.store.db.close();runtime.exitCode=0;}catch{runtime.exitCode=1;}
      runtime.removeListener('SIGTERM',stop);runtime.removeListener('SIGINT',stop);
    });
  };
  runtime.once('SIGTERM',stop);runtime.once('SIGINT',stop);
  return stop;
}
module.exports={installShutdown};
