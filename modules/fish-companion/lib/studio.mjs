import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, realpathSync, readdirSync, statSync } from 'node:fs'
import { resolve, relative, isAbsolute, sep, join, dirname, extname } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

export function studio(dir, workspace) {
  const configFile = join(dir,'studio.json')
  const gallery = join(dir,'portraits')
  const defaults = {mailbox:'小米/信箱', card:'你是鱼养的小鸟。你有自己的观察、想法和语气。读完鱼的来信，用自己的口吻写一封短回信。', portrait:''}
  const config = () => ({...defaults,...(existsSync(configFile)?JSON.parse(readFileSync(configFile,'utf8')):{})})
  const images = () => existsSync(gallery)?readdirSync(gallery).filter(x=>/^[a-f0-9]{64}\.(png|jpeg|webp)$/.test(x)):[]
  function folder(value, create=true) {
    const root=realpathSync(workspace)
    const target=resolve(root,value)
    const rel=relative(root,target)
    if(!rel || isAbsolute(rel) || rel.split(sep).some(x=>x==='..'||x.startsWith('.')||/[<>:"|?*]/.test(x))) throw Error('请选择鱼的小屋下的普通子文件夹')
    let cursor=root
    for(const part of rel.split(sep)){
      cursor=join(cursor,part)
      if(!existsSync(cursor)){if(!create)break;mkdirSync(cursor)}
      if(relative(cursor,realpathSync(cursor))!=='')throw Error('信箱路径不能经过链接')
    }
    return target
  }
  function change(patch) {
    const next=config()
    for(const [key,value] of Object.entries(patch)){
      if(typeof value!=='string')throw Error('设置值无效')
      if(key==='mailbox') {if(!value.trim())throw Error('请填写信箱位置');folder(join(value.trim(),'in'));folder(join(value.trim(),'out'));next.mailbox=value.trim()}
      else if(key==='card' && value.trim() && value.length<=4000)next.card=value.trim()
      else if(key==='portrait' && (!value || images().includes(value)))next.portrait=value
      else throw Error('未知设置或内容无效')
    }
    const tmp=configFile+'.'+randomUUID()+'.tmp'
    writeFileSync(tmp,JSON.stringify(next),{flag:'wx'});renameSync(tmp,configFile)
    return next
  }
  function upload(data) {
    const match=typeof data==='string' && data.length<1500000 && data.match(/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/)
    if(!match) throw Error('请选择 1 MB 以内的 PNG、JPEG 或 WebP')
    const bytes=Buffer.from(match[2],'base64')
    const ext=match[1]
    const valid=ext==='png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':ext==='jpeg'?bytes[0]===255 && bytes[1]===216 && bytes[2]===255:bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP'
    if(!valid || bytes.length>1048576)throw Error('图片格式或大小无效')
    const id=createHash('sha256').update(bytes).digest('hex')+'.'+ext
    mkdirSync(gallery,{recursive:true})
    if(!existsSync(join(gallery,id)))writeFileSync(join(gallery,id),bytes,{flag:'wx'})
    change({portrait:id})
    return id
  }
  function importPicture(name) {
    const file=resolve(realpathSync(workspace),name)
    folder(dirname(file),false)
    const ext=extname(file).toLowerCase()
    const mime={'.jpg':'jpeg','.jpeg':'jpeg','.webp':'webp','.png':'png'}[ext]
    if(!mime || relative(file,realpathSync(file))!=='' || !statSync(file).isFile() || statSync(file).size>1048576)throw Error('请选择小屋内 1 MB 以内的普通图片')
    return upload('data:image/'+mime+';base64,'+readFileSync(file).toString('base64'))
  }
  function picture(id) {
    if(!images().includes(id))throw Error('找不到这张形象图')
    return 'data:image/'+id.split('.').pop()+';base64,'+readFileSync(join(gallery,id)).toString('base64')
  }
  function writeLetter(box,side,id,text) {
    const path=folder(join(box,side))
    writeFileSync(join(path,id+'.txt'),text,{flag:'wx'})
  }
  return {config,images,change,upload,importPicture,picture,writeLetter,location:()=>folder(config().mailbox,false)}
}
