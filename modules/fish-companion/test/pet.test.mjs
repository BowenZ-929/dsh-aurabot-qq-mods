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
  const service=mod.setup({route:()=>{},dataDir:()=>dir,core:{hub:{runSubagentTurn:async(...args)=>{calls.push(args);return '啾。'}}},
    config:()=>({subagentBackground:enabled}),tool:f=>{factory=f},defineTool:x=>x,isOwner:id=>id==='1'})
  assert.deepEqual(factory({chat:{kind:'group'},level:'social'}),[])
  await assert.rejects(service.writeLetter('试试'),/关闭/)
  assert.equal(service.status().remaining,2)
  const tool=factory({chat:{kind:'private',userId:'1',chatId:'private:1'},level:'full'})
  assert.equal((await tool.execute({action:'写信',text:'早'})).message,'啾。')
  enabled=true;await service.writeLetter('晚')
  assert.deepEqual(calls.map(c=>c[3].source.kind),['owner','system'])
})
