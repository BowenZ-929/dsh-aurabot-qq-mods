import {fishModel,fullTurn} from './lib/model.mjs'
import {pets} from './lib/pets.mjs'
import { restrictedTurn } from './lib/restricted.mjs'
import { studio } from './lib/studio.mjs'
import { readdirSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'

const fields = ['名字', '物种', '样貌', '性格', '说话方式', '喜好', '住处', '习惯']
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const save = (file, data) => {
  const temp = file + '.' + randomUUID() + '.tmp'
  writeFileSync(temp, JSON.stringify(data, null, 2), {flag:'wx'})
  renameSync(temp, file)
}
function checked(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit)
    throw Error('内容须为 1 到 ' + limit + ' 字')
  return value.trim()
}
export function createPet(dir, wake, now = () => new Date(), workspace = dir) {
  mkdirSync(dir, {recursive:true})
  const room = studio(dir, workspace)
  const profileFile = join(dir, 'profile.json')
  const profile = () => room.config().profile ?? (existsSync(profileFile) ? read(profileFile) : {...pets.whale.profile})
  const day = () => new Intl.DateTimeFormat('sv-SE').format(now())
  const slot = (date, n) => join(dir, date + '-' + n + '.json')
  let busy = false
  const policyFile=join(dir,'owner-policy.json')
  const policy=()=>{
    const saved=existsSync(policyFile)?read(policyFile):{}
    return {...{mode:'letter',limit:2,timeout:90,replySize:1200,history:0},...saved,mode:saved.mode==='memory'?'letter':saved.mode||'letter'}
  }
  function configure({mode,limit,timeout=policy().timeout,replySize=policy().replySize,history=policy().history}) {
    if(!['letter','restricted','full'].includes(mode) || !Number.isSafeInteger(limit) || limit<0 || limit>999)throw Error('请选择有效档位和 0 至 999 的整数额度')
    if(!Number.isInteger(timeout)||timeout<15||timeout>300||!Number.isInteger(replySize)||replySize<120||replySize>8000||!Number.isInteger(history)||history<0||history>10)throw Error('完整档参数超出范围')
    save(policyFile,{mode,limit,timeout,replySize,history})
    return policy()
  }
  function records(date) {
    return readdirSync(dir).filter(name=>/^\d{4}-\d{2}-\d{2}-\d+\.json$/.test(name) && (!date || name.startsWith(date+'-'))).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  }
  function history({page=1,includeTests=false}={}) {
    if(!Number.isSafeInteger(page)||page<1)throw Error('页码无效')
    const rows=records().map(name=>({name,folder:dir,test:false}))
    const archive=join(dir,'test-archive')
    if(includeTests===true && existsSync(archive)){
      for(const name of readdirSync(archive)){
        if(/^\d{4}-\d{2}-\d{2}-[a-f0-9-]+\.json$/i.test(name))rows.push({name,folder:archive,test:true})
      }
    }
    const sorted=rows.map(({folder,name,test})=>{
      const {at,text,reply,status,name:petName,letterId}=read(join(folder,name))
      return {id:letterId||name,at,text,reply,status,petName,test}
    }).sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')))
    const pages=Math.max(1,Math.ceil(sorted.length/20))
    const current=Math.min(page,pages)
    return {items:sorted.slice((current-1)*20,current*20),total:sorted.length,page:current,pages}
  }
  function status() {
    const today=records(day()).map(name=>read(join(dir,name)))
    const owner=policy()
    return {profile:profile(),policy:owner,remaining:Math.max(0,owner.limit-today.length),today}
  }
  function edit(changes) {
    const next = profile()
    if (!changes || typeof changes !== 'object' || !Object.keys(changes).length) throw Error('请选择要改的设定')
    for (const [key,value] of Object.entries(changes)) {
      if (!fields.includes(key)) throw Error('未知的设定项')
      next[key] = checked(value, 180)
    }
    room.writeProfile(next)
    return next
  }
  async function letter(text, source) {
    text = checked(text,600)
    if (busy) throw Error('宠物正在读信')
    busy = true
    try {
      const date = day(), pet = profile()
      const digest = createHash('sha256').update(text).digest('hex')
      let file
      const settings=room.config(), letterId=date+'-'+randomUUID()
      const entry = {mailbox:settings.mailbox,letterId,at:now().toISOString(), digest, text, name:pet.名字, status:'已投信'}
      const options=policy()
      const {limit,mode}=options
      for (let n=1;n<=limit;n++) {
        const candidate = slot(date,n)
        try { writeFileSync(candidate, JSON.stringify(entry), {flag:'wx'}); file=candidate; break }
        catch (error) {
          if (error.code !== 'EEXIST') throw error
          const prior = read(candidate)
          if (prior.digest === digest) {
            if (prior.status === '已回信') return prior.reply
            throw Error('这封信已经投过')
          }
        }
      }
      if (!file) throw Error('今天的叫醒额度已用完')
      try {
        room.writeLetter(settings.mailbox,'in',letterId,text)
        let history=[]
        const depth=mode==='restricted'?5:mode==='full'?options.history:0
        if(depth){
          history=records().filter(name=>join(dir,name)!==file).map(name=>read(join(dir,name))).filter(item=>item.status==='已回信' && item.reply).slice(-depth).map(item=>({来信:item.text,回信:item.reply}))
        }
        const system=mode==='full'?'你是鱼养的独立宠物，按角色卡回应本封来信，可使用宿主允许的工具。':'你是鱼养的宠物。按角色卡用文字回信，最多三句。'
        const prompt=JSON.stringify({角色卡:settings.card,宠物:pet,...(mode==='full' && history.length?{近期通信:history}:{}),来信:text})
        const raw=await wake(prompt,source,mode,system,options,history)
        if (typeof raw !== 'string' || !raw.trim()) throw Error('没有收到回信正文')
        const sentences = raw.trim().match(/[^。！？!?\n]+[。！？!?]*|[。！？!?]+/gu) || []
        const reply = mode==='full'?[...raw.trim()].slice(0,options.replySize).join(''):[...sentences.slice(0,3).join('').trim()].slice(0,mode==='letter'?120:300).join('')
        if (!reply) throw Error('回信为空')
        room.writeLetter(settings.mailbox,'out',letterId,reply)
        save(file,{...entry,status:'已回信',reply})
        return reply
      } catch (error) {
        save(file,{...entry,status:'未取得回信'})
        throw error
      }
    } finally { busy=false }
  }
  return {status,history,edit,letter,room,configure,policy,switchPet:id=>room.switchPet(id,profile())}
}

export default {
  id:'fish-companion', name:'给鱼养宠物', version:'1.7.1', api:1, panel:'panel.js', navGroup:'express',
  setup(api) {
    const pet=createPet(api.dataDir(),(text,source,mode,system,options,history)=>{
      if(mode==='restricted')return restrictedTurn(api,system+' 可用 pet_read_recent_mail 查看最近往来。\n'+text,history,90)
      const model=fishModel(api)
      if(mode==='full')return fullTurn(api,system+'\n'+text,source,options.timeout*1000,model)
      return api.ask({system,text,model,maxTokens:mode==='letter'?250:600,reasoningEffort:'low'})
    },undefined,()=>api.config().workspaceDir || api.dataDir())
    api.route('/owner-policy',async req=>{
      try{return {ok:true,value:pet.configure(await api.core.http.body(req))}}
      catch(error){return {ok:false,message:error.message}}
    })
    const active = () => {if(!pet.room.config().enabled)throw Error('养宠物模块已关闭')}
    const background = async text => {
      active()
      if (pet.policy().mode!=='letter' && api.config().subagentBackground !== true) throw Error('后台子智能体开关已关闭')
      return pet.letter(text,{kind:'system'})
    }
    const currentModel=()=>{try{return fishModel(api)}catch{return null}}
    api.route('/history',async req=>({ok:true,...pet.history(await api.core.http.body(req))}))
    api.route('/status', () => ({ok:true,...pet.status(),chatModel:currentModel(),studio:pet.room.config(),presets:Object.entries(pets).map(([id,p])=>({id,title:p.title,icon:p.icon,theme:p.theme})),location:pet.room.location(),images:pet.room.images(),fields,background:api.config().subagentBackground === true}))
    api.route('/enabled',async req=>{
      try {
        const {enabled}=await api.core.http.body(req)
        if(typeof enabled!=='boolean')throw Error('开关值无效')
        return {ok:true,value:pet.room.change({enabled}).enabled}
      }catch(error){return {ok:false,message:error.message}}
    })
    for(const [route,handle] of Object.entries({
      '/preset':body=>pet.switchPet(body.id),
      '/studio':body=>{if(Object.hasOwn(body.changes,'enabled'))throw Error('请使用模块总开关');return pet.room.change(body.changes)},
      '/upload':body=>pet.room.upload(body.data),
      '/picture':body=>pet.room.picture(body.id)
    })) api.route(route,async req=>{
      try {if(route!=='/picture')active();return {ok:true,value:handle(await api.core.http.body(req))}}
      catch(error){return {ok:false,message:error.message}}
    })
    api.route('/profile', async req => {
      try {
        active()
        const {changes} = await api.core.http.body(req)
        return {ok:true,profile:pet.edit(changes)}
      } catch(error) {return {ok:false,message:error.message}}
    })
    api.route('/letter', async req => {
      try {
        const {text} = await api.core.http.body(req)
        return {ok:true,reply:await background(text)}
      } catch(error) {return {ok:false,message:error.message}}
    })
    api.tool(({chat,level}) => {
      const owner = level === 'full' && chat.kind === 'private' && api.isOwner(chat.userId)
      if (!owner && chat.kind !== 'system') return []
      return api.defineTool({
        name:'fish_companion', description:'你养的宠物。查看档案和今日信件、决定宠物所有设定。text 可填整张人设卡、信箱的本机绝对路径、现有图片编号（空串取消）、小屋子目录内的图片路径或上传图片 data URL，也可主动写信。可切换小小肥鱼、小鹦鹉、小橘猫预设，配色值为 auto、blue、green、orange。回完就睡，次数由主人设置。',
        properties:{action:{type:'string',enum:['查看','改设定','写信','改人设卡','换信箱','恢复默认信箱','切换预设','切换配色','选形象','上传形象','使用小屋图片']},field:{type:'string',enum:fields},text:{type:'string'}},required:['action'],
        execute:async ({action,field,text}) => {
          try {
            active()
            if (action==='查看') return {ok:true,message:JSON.stringify({...pet.status(),...pet.room.config(),图片编号:pet.room.images()})}
            if (action==='改设定') return {ok:true,message:JSON.stringify(pet.edit({[field]:text}))}
            if(action==='恢复默认信箱')return {ok:true,message:JSON.stringify(pet.room.change({mailbox:null}))}
            if(action==='切换预设'){pet.switchPet(Object.entries(pets).find(([id,p])=>id===text||p.title===text)?.[0]);return {ok:true,message:pet.status().profile.物种}}
            const setting={'切换配色':'theme','改人设卡':'card','换信箱':'mailbox','选形象':'portrait'}[action]
            if(setting)return {ok:true,message:JSON.stringify(pet.room.change({[setting]:text}))}
            if(action==='使用小屋图片')return {ok:true,message:pet.room.importPicture(text)}
            if(action==='上传形象')return {ok:true,message:pet.room.upload(text)}
            if (action!=='写信') throw Error('未知动作')
            const reply = owner ? await pet.letter(text,{kind:'owner',chatId:chat.chatId}) : await background(text)
            return {ok:true,message:reply}
          } catch(error) {return {ok:false,message:error.message}}
        }
      })
    })
    function activitySummary(){
      const cfg=pet.room.config()
      if(!cfg.enabled)return ''
      const state=pet.status()
      const canWrite=state.remaining>0 && (state.policy.mode==='letter'||api.config().subagentBackground===true)
      return '我的宠物：'+JSON.stringify(state.profile)+'。可以自行选择 petEdit 修改档案、人设卡或主题。'+(canWrite?'也可以用 petLetter 写信，今日剩余 '+state.remaining+' 次。':'目前不能投信。')+'由我决定是否做，不必每天执行。'
    }
    function editActivity(field,text){
      active()
      if(fields.includes(field))return pet.edit({[field]:text})
      if(field==='预设'){pet.switchPet(Object.entries(pets).find(([id,p])=>id===text||p.title===text)?.[0]);return pet.status().profile}
      const key={'人设卡':'card','配色':'theme','信箱':'mailbox','形象编号':'portrait'}[field]
      if(!key)throw Error('自主活动不能修改该设置')
      return pet.room.change({[key]:text})
    }
    return {activitySummary,editActivity,status:pet.status,edit:changes=>{active();return pet.edit(changes)},writeLetter:background}
  }
}
