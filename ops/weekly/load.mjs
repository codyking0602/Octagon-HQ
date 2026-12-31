import {createServer} from 'vite'
export async function load(){
  // Inspect the same private errata transform Casual calls, without publishing a new client export.
  const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null},optimizeDeps:{noDiscovery:true},
    plugins:[{name:'audit-errata',enforce:'pre',transform(code,id){
      if(id.endsWith('/play/millionaireDailyRuntime.ts')) return code+'\nexport {futureMillionaireErrata};'
    }}]})
  try{return await server.ssrLoadModule('/ops/weekly/catalog.js')}finally{await server.close()}
}
