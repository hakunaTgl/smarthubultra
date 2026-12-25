// Generated source is data, not a Node module. It is evaluated in a separate
// WebAssembly JavaScript runtime with no host APIs or host module loader.
import {getQuickJS} from 'quickjs-emscripten';

export async function runIsolated(files,input,{budgetMs=350}={}){
  const QuickJS=await getQuickJS();
  const runtime=QuickJS.newRuntime();
  let vm;
  try{
    runtime.setMemoryLimit(16*1024*1024);
    runtime.setMaxStackSize(256*1024);
    const deadline=Date.now()+budgetMs;
    runtime.setInterruptHandler(()=>Date.now()>=deadline);
    runtime.setModuleLoader(name=>{
      if(!Object.hasOwn(files,name))throw Error('Only generated project modules can be imported.');
      return files[name];
    },(base,name)=>{
      if(!/^\.\/[a-z][a-z0-9_-]*\.js$/.test(name)||!base.startsWith('src/'))throw Error('Only relative source imports are allowed.');
      return 'src/'+name.slice(2);
    });
    vm=runtime.newContext();
    const module=vm.evalCode(files['src/main.js'],'src/main.js',{type:'module'});
    if(module.error){module.error.dispose();throw Error('Source failed to load (syntax, imports, or runtime limit).');}
    const exports=module.value;
    try{
      const fn=vm.getProp(exports,'run');
      const arg=vm.newString(input);
      try{
        if(vm.typeof(fn)!=='function')throw Error('src/main.js must export a synchronous run(input) function.');
        const result=vm.callFunction(fn,vm.undefined,arg);
        if(result.error){result.error.dispose();throw Error('Bot execution failed or exceeded its execution limit.');}
        try{
          if(vm.typeof(result.value)!=='string')throw Error('run(input) must return a string.');
          const output=vm.getString(result.value);
          if(output.length>20000)throw Error('Output exceeded 20,000 characters.');
          return output;
        }finally{result.value.dispose();}
      }finally{arg.dispose();fn.dispose();}
    }finally{exports.dispose();}
  }finally{vm?.dispose();runtime.dispose();}
}
