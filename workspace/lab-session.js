// One worker per suite, one fresh QuickJS runtime per case. A stopped or
// timed-out worker is never reused; no request is dispatched concurrently.
export function createLabSession(makeWorker,{signal,timeoutMs=12000}={}){
  let worker=null,closed=false,pending=null;
  const close=(reason='Execution stopped.')=>{
    if(closed)return;
    closed=true;
    if(worker){worker.terminate();worker=null;}
    if(pending)pending.finish(Error(reason));
    signal?.removeEventListener('abort',abort);
  };
  const abort=()=>close('Stopped.');
  if(signal?.aborted)abort();
  else signal?.addEventListener('abort',abort,{once:true});
  const run=(files,input)=>new Promise((resolve,reject)=>{
    if(closed){reject(Error('Execution session is closed.'));return;}
    if(pending){reject(Error('Execution session is busy.'));return;}
    if(!worker){
      try{worker=makeWorker();}
      catch(e){close('Execution worker failed to start.');reject(e);return;}
    }
    let timer;
    const finish=(error,output)=>{
      if(pending?.finish!==finish)return;
      clearTimeout(timer);pending=null;
      if(error)reject(error);else resolve(output);
    };
    pending={finish};
    timer=setTimeout(()=>close('Execution worker timed out.'),timeoutMs);
    worker.onmessage=({data})=>data?.error?finish(Error(data.error)):finish(null,data?.output);
    worker.onerror=()=>close('Execution worker failed.');
    worker.onmessageerror=()=>close('Invalid execution worker response.');
    try{worker.postMessage({files,input});}
    catch(e){close('Failed to send execution request.');}
  });
  return {run,close};
}
