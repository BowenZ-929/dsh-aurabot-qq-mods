import {pets} from './pets.mjs'
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, realpathSync, readdirSync, statSync } from 'node:fs'
import { resolve, relative, isAbsolute, sep, join, dirname, parse, extname } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

export function studio(dir, workspace) {
  const configFile = join(dir,'studio.json')
  const gallery = join(dir,'portraits')
  const root = () => resolve(typeof workspace === 'function' ? workspace() : workspace)
  const stored = () => existsSync(configFile) ? JSON.parse(readFileSync(configFile,'utf8')) : {}
  const defaults = {preset:'whale',theme:'auto',card:pets.whale.card, portrait:'',enabled:true}
  const config = () => {
    const state = stored()
    const defaultMailbox = !state.mailbox || state.mailbox === '小米/信箱'
    const mailbox = resolve(root(), defaultMailbox ? '小米/信箱' : state.mailbox)
    const {variants,...visible}=state
    return {...defaults,...visible,mailbox,defaultMailbox}
  }
  const images = () => existsSync(gallery)?readdirSync(gallery).filter(x=>/^[a-f0-9]{64}\.(png|jpeg|webp)$/.test(x)):[]
  function folder(value, create=true) {
    if(!isAbsolute(value) || (process.platform==='win32' && !/^[A-Za-z]:[\\/]/.test(value))) throw Error('请填写本机绝对路径，例如 D:\\宠物信箱')
    const target=resolve(value)
    const volume=parse(target).root
    const rel=relative(volume,target)
    if(!rel || rel.split(sep).some(x=>/[<>:"|?*]/.test(x))) throw Error('请选择普通文件夹')
    let cursor=volume
    for(const part of rel.split(sep)){
      cursor=join(cursor,part)
      if(!existsSync(cursor)){if(!create)break;mkdirSync(cursor)}
      if(!statSync(cursor).isDirectory() || relative(cursor,realpathSync(cursor))!=='')throw Error('信箱路径不能经过链接')
    }
    return target
  }
  function persist(next) {
    const tmp=configFile+'.'+randomUUID()+'.tmp'
    writeFileSync(tmp,JSON.stringify(next),{flag:'wx'});renameSync(tmp,configFile)
  }
  function switchPet(id,profile) {
    if(!Object.hasOwn(pets,id))throw Error('未知宠物预设')
    const current=config()
    if(current.preset===id)return
    const next=stored()
    const variants={...next.variants,[current.preset]:{profile,card:current.card,portrait:current.portrait}}
    const selected=variants[id]||{profile:pets[id].profile,card:pets[id].card,portrait:''}
    persist({...next,variants,preset:id,...selected})
  }
  function writeProfile(profile){persist({...stored(),profile})}
  function change(patch) {
    const next=stored()
    for(const [key,value] of Object.entries(patch)){
      if(key==='mailbox' && value===null){delete next.mailbox;continue}
      if(key==='enabled' && typeof value==='boolean'){next.enabled=value;continue}
      if(typeof value!=='string')throw Error('设置值无效')
      if(key==='mailbox') {
        const path=folder(value.trim())
        folder(join(path,'in'));folder(join(path,'out'));next.mailbox=path
      }
      else if(key==='theme' && ['auto','blue','green','orange'].includes(value))next.theme=value
      else if(key==='card' && value.trim() && value.length<=4000)next.card=value.trim()
      else if(key==='portrait' && (!value || images().includes(value)))next.portrait=value
      else throw Error('未知设置或内容无效')
    }
    persist(next)
    return config()
  }
  function upload(data) {
    const match=typeof data==='string' && data.length<16777300 && data.match(/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/)
    if(!match) throw Error('请选择 12 MB 以内的 PNG、JPEG 或 WebP')
    const bytes=Buffer.from(match[2],'base64')
    const ext=match[1]
    const valid=ext==='png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':ext==='jpeg'?bytes[0]===255 && bytes[1]===216 && bytes[2]===255:bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP'
    if(!valid || bytes.length>12582912)throw Error('图片格式或大小无效')
    const id=createHash('sha256').update(bytes).digest('hex')+'.'+ext
    mkdirSync(gallery,{recursive:true})
    if(!existsSync(join(gallery,id)))writeFileSync(join(gallery,id),bytes,{flag:'wx'})
    change({portrait:id})
    return id
  }
  function importPicture(name) {
    const file=resolve(root(),name)
    const rel=relative(root(),file)
    if(isAbsolute(rel) || rel.split(sep)[0]==='..')throw Error('请选择小屋里的图片')
    folder(dirname(file),false)
    const ext=extname(file).toLowerCase()
    const mime={'.jpg':'jpeg','.jpeg':'jpeg','.webp':'webp','.png':'png'}[ext]
    if(!mime || relative(file,realpathSync(file))!=='' || !statSync(file).isFile() || statSync(file).size>12582912)throw Error('请选择小屋内 12 MB 以内的普通图片')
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
  return {config,switchPet,writeProfile,images,change,upload,importPicture,picture,writeLetter,location:()=>config().mailbox}
}
