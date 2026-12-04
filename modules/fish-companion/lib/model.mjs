import { AsyncLocalStorage } from 'node:async_hooks'

export function fishModel(api) {
  const userId=String(api.config().ownerQQ)
  const selected=api.core.hub.modelFor({kind:'private',userId,chatId:'private:'+userId})
  if(!selected?.provider || !selected?.model)throw Error('尚未取得肥鱼的私聊模型')
  return {provider:selected.provider,model:selected.model}
}

// Keep the host delegation/authorization path; bind only the child born inside this call.
export async function fullTurn(api, prompt, source, timeoutMs, model) {
  const scope=new AsyncLocalStorage()
  const off=api.dsh.on('agent/created',({agent})=>{
    if(!scope.getStore() || agent.session.header.origin!=='subagent')return
    const ctl=api.dsh.get('sessionController')?.agents
    if(typeof ctl?.selectForNextRequest==='function')ctl.selectForNextRequest(agent,model)
    else agent.session.append('model/selection',model)
  })
  try {
    return await scope.run(true,()=>api.core.hub.runSubagentTurn('fish-companion','宠物回信',prompt,{source,timeoutMs}))
  } finally {off();scope.disable()}
}
