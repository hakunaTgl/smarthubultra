// The most recently chosen file wins, even if an older read resolves first.
export function createBlueprintReader(){
  let generation=0,pending=false;
  function cancel(){generation++;pending=false;}
  async function read(file){
    const version=++generation;pending=true;
    try{
      if(file.size>40000)throw Error('Blueprint is too large; use up to 10,000 characters.');
      const text=await file.text();
      if(version!==generation)return {stale:true};
      if(typeof text!=='string'||text.length>10000)throw Error('Blueprint is longer than 10,000 characters.');
      return {text};
    }catch(e){return version===generation?{error:e.message}:{stale:true};}
    finally{if(version===generation)pending=false;}
  }
  return {read,cancel,isPending:()=>pending};
}
