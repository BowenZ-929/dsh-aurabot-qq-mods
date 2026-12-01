import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import mod,{createPet} from '../index.mjs'
function folder(t) {
  const dir=mkdtempSync(join(tmpdir(),'pet-mail-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('新档案随最新信寄出；私聊后台共享额度，重启后重复投信不扣，次日恢复',async t=>{
  const dir=folder(t),calls=[]
  let date=new Date(2026,11,1,12)
  const open=()=>createPet(dir,async prompt=>{calls.push(prompt);return '一。二。三。四。'},()=>date)
  const pet=open()
  pet.edit({名字:'栗子',样貌:'红羽',性格:'慢热'})
  assert.equal(pet.status().remaining,2)
  assert.equal(await pet.letter('第一封',{kind:'owner'}),'一。二。三。')
  assert.equal(await open().letter('第一封',{kind:'system'}),'一。二。三。')
  await open().letter('第二封',{kind:'system'})
  assert.equal(calls.length,2);assert.match(calls[1],/红羽/);assert.doesNotMatch(calls[1],/第一封/)
  await assert.rejects(open().letter('第三封',{}),/用完/)
  date=new Date(2026,11,2,0,1)
  assert.equal(open().status().remaining,2)
})
test('并发与失败不会多叫醒，空信和无效档案不扣次数',async t=>{
  let fail
  const pet=createPet(folder(t),()=>new Promise((_,reject)=>{fail=reject}))
  assert.throws(()=>pet.edit({未知:'x'}))
  await assert.rejects(pet.letter(' ',{}))
  const pending=pet.letter('试试',{})
  await assert.rejects(pet.letter('再试',{}),/正在读信/)
  fail(Error('模拟失败'));await assert.rejects(pending)
  assert.equal(pet.status().remaining,1)
  await assert.rejects(pet.letter('试试',{}),/投过/)
})
test('主人和系统入口，不向群聊暴露；关闭后台不扣额度',async t=>{
  const dir=folder(t), calls=[]
  let factory,enabled=false
  const routes={}
  const service=mod.setup({route:(k,f)=>routes[k]=f,dataDir:()=>dir,core:{http:{body:async x=>x},hub:{runSubagentTurn:async(...args)=>{calls.push(args);return '啾。'}}},
    config:()=>({subagentBackground:enabled}),tool:f=>{factory=f},defineTool:x=>x,isOwner:id=>id==='1'})
  await routes['/owner-policy']({mode:'full',limit:2})
  assert.deepEqual(factory({chat:{kind:'group'},level:'social'}),[])
  await assert.rejects(service.writeLetter('试试'),/关闭/)
  assert.equal(service.status().remaining,2)
  const tool=factory({chat:{kind:'private',userId:'1',chatId:'private:1'},level:'full'})
  assert.equal((await tool.execute({action:'写信',text:'早'})).message,'啾。')
  enabled=true;await service.writeLetter('晚')
  assert.deepEqual(calls.map(c=>c[3].source.kind),['owner','system'])
})
test('面板和鱼共用角色卡、画廊、通信位置；搬信箱保留额度和老信', async t=>{
  const dir=folder(t), routes={}, calls=[]
  let tool
  mod.setup({dataDir:()=>dir,config:()=>({workspaceDir:dir,subagentBackground:true}),isOwner:()=>true,
    core:{http:{body:async body=>body},hub:{runSubagentTurn:async(...args)=>{calls.push(args);return '晚安。'}}},
    route:(k,f)=>{routes[k]=f},defineTool:x=>x,tool:f=>{tool=f({chat:{kind:'private',userId:'1',chatId:'private:1'},level:'full'})}})
  await routes['/owner-policy']({mode:'full',limit:2})
  const act=(action,text)=>tool.execute({action,text})
  assert.equal(routes['/status']().studio.mailbox,join(dir,'小米/信箱'))
  assert.equal((await routes['/studio']({changes:{mailbox:join(dir,'窗台/信箱')}})).ok,true)
  assert.equal((await act('改人设卡','怕水，睡前喜欢讲一件今天发现的小事。')).ok,true)
  const data='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII='
  const pic=await routes['/upload']({data})
  assert.equal(pic.ok,true)
  assert.equal((await routes['/picture']({id:pic.value})).value,data)
  assert.equal((await act('选形象','')).ok,true)
  assert.equal((await act('选形象',pic.value)).ok,true)
  assert.equal((await act('写信','睡前看见了什么')).ok,true)
  assert.match(calls[0][2],/怕水/)
  const fs=await import('node:fs')
  const filesAt=side=>fs.readdirSync(join(dir,'窗台/信箱',side))
  assert.equal(fs.readFileSync(join(dir,'窗台/信箱/in',filesAt('in')[0]),'utf8'),'睡前看见了什么')
  assert.equal(fs.readFileSync(join(dir,'窗台/信箱/out',filesAt('out')[0]),'utf8'),'晚安。')
  assert.equal((await act('换信箱',join(dir,'书桌/通信'))).ok,true)
  assert.equal(routes['/status']().remaining,1)
  assert.equal(filesAt('in').length,1)
  assert.equal((await act('换信箱','../outside')).ok,false)
  assert.equal((await routes['/upload']({data:'data:image/png;base64,YQ=='})).ok,false)
})
test('默认位置动态跟随宿主；固定绝对路径独立，旧设置可恢复，关闭阻断所有写入入口',async t=>{
  const dir=folder(t), external=folder(t), routes={}, calls=[]
  let workspace=folder(t), factory
  const service=mod.setup({dataDir:()=>dir,config:()=>({workspaceDir:workspace,subagentBackground:true}),
    isOwner:()=>true, core:{http:{body:async x=>x},hub:{runSubagentTurn:async(...args)=>{calls.push(args);return '收到。'}}},
    route:(k,f)=>routes[k]=f,tool:f=>factory=f,defineTool:x=>x})
  const tool=factory({level:'full',chat:{kind:'private',userId:'1',chatId:'private:1'}})
  const state=()=>routes['/status']()
  const change=changes=>routes['/studio']({changes})
  assert.equal(state().location,join(workspace,'小米/信箱'))
  workspace=folder(t)
  assert.equal(state().location,join(workspace,'小米/信箱'))
  assert.equal((await change({mailbox:'relative/path'})).ok,false)
  assert.equal((await change({mailbox:external})).ok,true)
  workspace=folder(t)
  assert.equal(state().location,external)
  await routes['/enabled']({enabled:false})
  for(const r of [await routes['/letter']({text:'x'}),await routes['/profile']({changes:{名字:'X'}}),await change({mailbox:null}),await tool.execute({action:'写信',text:'x'})])assert.equal(r.ok,false)
  await assert.rejects(service.writeLetter('x'));assert.throws(()=>service.edit({名字:'X'}));assert.equal(calls.length,0)
  assert.equal(state().remaining,2)
  await routes['/enabled']({enabled:true})
  assert.equal((await tool.execute({action:'恢复默认信箱'})).ok,true)
  assert.equal(state().location,join(workspace,'小米/信箱'))
  const fs=await import('node:fs')
  fs.writeFileSync(join(dir,'studio.json'),JSON.stringify({mailbox:'旧信箱',card:'旧角色卡'}))
  assert.equal(state().location,join(workspace,'旧信箱'))
  assert.equal(state().studio.card,'旧角色卡')
})
test('省流只走无工具文本接口；当天调额、零额度和防越权',async t=>{
  const dir=folder(t),routes={},requests=[]
  let companion
  const service=mod.setup({dataDir:()=>dir,config:()=>({workspaceDir:dir,subagentBackground:false}),isOwner:()=>true,
    ask:async opts=>{requests.push(opts);return '文字回信。'},core:{http:{body:async b=>b},hub:{runSubagentTurn:()=>assert.fail('文字模式不能启动特权子代理')}},
    route:(k,f)=>routes[k]=f,defineTool:x=>x,tool:f=>companion=f({level:'full',chat:{kind:'private',userId:'1',chatId:'private:1'}})})
  assert.deepEqual(service.status().policy,{mode:'letter',limit:2,timeout:90,history:0,replySize:1200})
  const owner=body=>routes['/owner-policy'](body)
  await service.writeLetter('第一封')
  await service.writeLetter('第二封')
  assert.doesNotMatch(requests[1].text,/第一封/)
  await assert.rejects(service.writeLetter('第三封'),/用完/)
  assert.equal((await owner({mode:'letter',limit:3})).ok,true)
  await service.writeLetter('第三封')
  assert.equal(JSON.parse(requests[2].text).近期通信,undefined)
  assert.ok(requests.every(x=>!('tools' in x)))
  assert.equal((await companion.execute({action:'改额度',text:'99'})).ok,false)
  assert.equal((await companion.execute({action:'改设定',field:'limit',text:'99'})).ok,false)
  await owner({mode:'letter',limit:0})
  assert.equal(service.status().today.length,3);assert.equal(service.status().remaining,0)
  await assert.rejects(service.writeLetter('新信'),/用完/)
  assert.equal((await owner({mode:'full',limit:-1})).ok,false)
  assert.deepEqual(service.status().policy,{mode:'letter',limit:0,timeout:90,history:0,replySize:1200})
})
import {restrictedTurn} from '../lib/restricted.mjs'
test('受限档须先安装工具白名单，只能读取模块传入的通信，结束释放两个会话',async()=>{
  let listener,allow,tool,disposed=0,childReady=false
  const api={defineTool:x=>x,dsh:{agents:{create:async opts=>{await opts.setup({tools:{restrict:()=>{}}});return {agent:{},dispose:async()=>{disposed++}}}},
    on:(_,fn)=>{listener=fn;return ()=>{listener=undefined}},get:()=>({startActivation:async spec=>{
      assert.throws(()=>spec.prompt,/白名单/)
      listener({agent:{id:spec.childId,ctx:{tools:{restrict:x=>{allow=x.allow},register:x=>{tool=x}}}}})
      assert.deepEqual(allow,['pet_read_recent_mail'])
      assert.equal(spec.prompt[0].text,'本封信')
      assert.match((await tool.execute()).message,/昨日的信/)
      childReady=true
      return {result:Promise.resolve({stopReason:'completed',output:[{type:'text',text:'回信'}]}),dispose:async()=>{disposed++}}
    }})}}
  assert.equal(await restrictedTurn(api,'本封信',[{来信:'昨日的信'}],90),'回信')
  assert.ok(childReady);assert.equal(disposed,2);assert.equal(listener,undefined)
})
test('12 MiB 形象：接收大于旧上限的图片，拒绝超过新上限',async t=>{
  const pet=createPet(folder(t),()=>{})
  const image=Buffer.alloc(2*1024*1024);Buffer.from('89504e470d0a1a0a','hex').copy(image)
  assert.match(pet.room.upload('data:image/png;base64,'+image.toString('base64')),/\.png$/)
  assert.throws(()=>pet.room.upload('data:image/png;base64,'+'A'.repeat(17*1024*1024)),/12 MB/)
})
test('完全档参数传入实际调用；旧中档配置不会在升级后自动增加权限',async t=>{
  const dir=folder(t),fs=await import('node:fs')
  fs.writeFileSync(join(dir,'owner-policy.json'),JSON.stringify({mode:'memory',limit:4}))
  let opts
  const pet=createPet(dir,async(prompt,source,mode,system,options)=>{opts=options;return '鲸'.repeat(160)})
  assert.equal(pet.policy().mode,'letter')
  pet.configure({mode:'full',limit:4,timeout:45,history:2,replySize:125})
  assert.equal((await pet.letter('试试',{})).length,125)
  assert.equal(opts.timeout,45);assert.equal(opts.history,2)
  assert.throws(()=>pet.configure({mode:'full',limit:2,history:50}))
})
