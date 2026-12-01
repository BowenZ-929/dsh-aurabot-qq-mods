import {randomUUID} from 'node:crypto'

// DSH publishes agent/created before queuing the first message. Keep the message
// unavailable until the exact child has installed its tool filter.
export async function restrictedTurn(api, prompt, previous, seconds) {
  const dsh=api.dsh
  const service=dsh?.get?.('subagents')
  if(!service?.startActivation || !dsh.agents?.create || !dsh.on) throw Error('当前 DSH 不支持受限子代理')
  const childId=randomUUID()
  const toolName='pet_read_recent_mail'
  const parent=await dsh.agents.create({sessionId:randomUUID(),setup:async ctx=>{ctx.tools.restrict({allow:[]})}})
  let ready=false,activation,off
  try {
    off=dsh.on('agent/created',({agent})=>{
      if(agent.id!==childId)return
      agent.ctx.tools.restrict({allow:[toolName]})
      agent.ctx.tools.register(api.defineTool({
        name:toolName,description:'读取本宠物最近三封已完成的通信。',properties:{},
        execute:async()=>({ok:true,message:JSON.stringify(previous)})
      }))
      ready=true
    })
    activation=await service.startActivation({
      provider:'spawn',parent:parent.agent,childId,agentPreset:'aurabot-social',maxDepth:1,
      label:'宠物 · 受限通信',delivery:'caller',signal:AbortSignal.timeout(seconds*1000),
      get prompt(){
        if(!ready)throw Error('宿主尚未确认工具白名单，已停止受限委派')
        return [{type:'text',text:prompt}]
      }
    })
    const result=await activation.result
    if(!ready || result.error || result.stopReason!=='completed')throw Error('受限子代理未完成回信')
    return (result.output||[]).filter(x=>x.type==='text').map(x=>x.text).join('').trim()
  } finally {
    try {await activation?.dispose()} finally {try {off?.()} finally {await parent.dispose()}}
  }
}
