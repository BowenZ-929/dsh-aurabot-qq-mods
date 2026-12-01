const {useState,useEffect}=React
const sections=['形象与档案','子代理人设卡','信箱','使用说明']
const colors=['#94d8ff','#ceb6ff','#f5cc89','#9edbdc']
return function Companion(){
  const [data,setData]=useState(null),[section,select]=useState(0),[edits,edit]=useState({}),[prefs,change]=useState({})
  const [letter,compose]=useState(''),[busy,lock]=useState(false),[notice,tell]=useState(''),[photo,show]=useState('')
  async function request(path,body){const r=await call(path,body);if(!r?.ok)throw Error(r?.message||'请求失败');return r}
  async function refresh(){setData(await request('/status'))}
  async function run(fn){lock(true);tell('');try{await fn()}catch(e){tell(e.message)}finally{lock(false)}}
  useEffect(()=>{run(refresh)},[])
  const [policyDraft,setPolicyDraft]=useState({})
  const imageId=data?.studio.portrait
  useEffect(()=>{let live=true;show('');if(imageId)request('/picture',{id:imageId}).then(r=>{if(live)show(r.value)}).catch(e=>{if(live)tell(e.message)});return()=>{live=false}},[imageId])
  const accent=colors[section]
  const button=(text,fn,disabled=false)=>h('button',{type:'button',className:'fc-button',disabled:busy||disabled,onClick:()=>run(fn)},text)
  async function save(key){await request('/studio',{changes:{[key]:prefs[key]}});change(old=>{const next={...old};delete next[key];return next});await refresh();tell('已保存')}
  async function upload(file){
    if(!file)return
    if(file.size>12582912)throw Error('图片须在 12 MB 以内')
    const data=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error('读取图片失败'));reader.readAsDataURL(file)})
    await request('/upload',{data});await refresh();tell('形象已更新')
  }
  const note=h('div',{role:'status',className:'fc-note'},busy?'正在处理…':notice)
  if(!data)return h('div',null,note,button('重新读取',refresh))
  const css=`
.fc-room{--ink:#eff5ff;color:var(--ink);background:#111d30;border:1px solid #30435c;border-radius:22px;overflow:hidden;font:15px/1.5 "Segoe UI","Microsoft YaHei",sans-serif}
.fc-room input{accent-color:#68b9ff}.fc-room *{box-sizing:border-box}.fc-head{display:flex;align-items:center;gap:20px;padding:26px clamp(16px,4vw,42px);background:linear-gradient(110deg,#174c70,#17334b 58%,#202e48)}
.fc-photo{width:90px;height:90px;border-radius:22px;background:#276b98;display:grid;place-items:center;overflow:hidden;font-size:44px}.fc-photo img{width:100%;height:100%;object-fit:cover}
.fc-head h2,.fc-main h3{margin:0;color:var(--ink)}.fc-head h2{font-size:30px}.fc-head p,.fc-room small{color:#b8cbe4}.fc-head p{margin:3px 0}
.fc-tabs{display:flex;flex-wrap:wrap;padding:0 16px;border-bottom:1px solid #30425e}.fc-tabs button{border:0;background:transparent;padding:14px;color:#b8cbe4;cursor:pointer}.fc-tabs button[aria-pressed=true]{color:var(--t);box-shadow:inset 0 -3px var(--t)}
.fc-main{padding:22px clamp(16px,4vw,42px);display:grid;gap:16px}.fc-room label{display:grid;gap:5px}.fc-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.fc-room input,.fc-room textarea,.fc-room select{width:100%;background:#192a42;color:var(--ink);border:1px solid #415a79;border-radius:9px;padding:9px 12px;font:inherit}.fc-room textarea{resize:vertical}
.fc-button,.fc-upload{border:1px solid #47698b;border-radius:9px;padding:8px 15px;background:#213b59;color:var(--ink);cursor:pointer}.fc-button:disabled{opacity:.48;cursor:default}.fc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:12px 20px}
.fc-room details{background:#1a2c46;padding:10px 14px;border-radius:8px}.fc-note{color:var(--t);min-height:1em}.fc-room summary{cursor:pointer}.fc-room small{overflow-wrap:anywhere}
.fc-room{box-shadow:0 14px 40px #06122455}.fc-head{position:relative;isolation:isolate;overflow:hidden}.fc-head:before{content:'';position:absolute;inset:-30% -10%;z-index:-1;background:radial-gradient(ellipse at 73% 45%,#449ed836,transparent 39%);animation:fc-tide 10s ease-in-out infinite alternate}
.fc-photo{box-shadow:0 0 0 1px #8bd9ff45,0 8px 22px #03162655}.fc-tabs button,.fc-button{transition:background .18s,color .18s,transform .18s}.fc-button:not(:disabled):hover,.fc-tabs button:hover{background:#314e70}.fc-room fieldset{animation:fc-arrive .22s ease-out}.fc-guide{border-left:3px solid var(--t);padding:4px 16px;background:linear-gradient(100deg,#1d3349,#16253a);border-radius:0 12px 12px 0}.fc-guide h4{margin:8px 0}.fc-guide p{margin:6px 0 12px;color:#c1d2e7}.fc-room :focus-visible{outline:2px solid var(--t);outline-offset:3px}
@keyframes fc-tide{to{transform:translateX(5%)}}@keyframes fc-arrive{from{opacity:.65;transform:translateY(4px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.fc-room *,.fc-room *:before{animation:none!important;transition:none!important}}
`
  function guide(title,content){return h('article',{className:'fc-guide'},h('h4',null,title),h('p',null,content))}
  const panel=section===3?h(React.Fragment,null,h('h3',null,'第一次给宠物写信'),
    guide('先用省流模式','打开养宠物总开关。第一次可以保留默认头像、人设和信箱。在「信箱」写一句“今天过得怎么样？”，点「投信并叫醒一次」，展开今日通信看回信。'),
    guide('选权限','省流：一次文字回复，不开子代理。受限：开子代理，只给它一个查看最近三封往来的工具。完全：开宿主子代理，可能运行命令、读写文件。只为可信任务选完全模式。'),
    guide('次数怎么算','展开「主人设置」调整每日次数，0 表示暂停。投递一封新信占一次，调用失败也占一次。改头像、档案和人设卡不消耗次数。'),
    guide('想改形象或信箱','在「形象与档案」上传图片，在「子代理人设卡」修改口吻。在「信箱」填写绝对路径，来信保存在 in，回信保存在 out。'),
    guide('什么时候要开后台？','省流模式不用开。面板和后台要启动子代理，需到 AuraBot → 系统 → 权限打开「后台子智能体」并保存。这个权限对其他符合条件的模块也有效。'))
    :section===0?h(React.Fragment,null,
    h('h3',null,'宠物形象'),h('div',{className:'fc-row'},h('label',{className:'fc-upload'},'上传形象图',h('input',{type:'file',accept:'image/png,image/jpeg,image/webp',disabled:busy,onChange:e=>{const f=e.target.files[0];e.target.value='';run(()=>upload(f))}})),h('small',null,'PNG、JPEG、WebP · 最大 12 MB')),
    data.images.length>0&&h('label',null,'形象收藏',h('select',{value:imageId||'',disabled:busy,onChange:e=>{const portrait=e.target.value;run(async()=>{await request('/studio',{changes:{portrait}});await refresh()})}},h('option',{value:''},'默认形象'),...data.images.map(id=>h('option',{key:id,value:id},'形象 · '+id.slice(0,8))))),
    h('h3',null,'生活档案'),h('div',{className:'fc-grid'},...data.fields.map(field=>h('label',{key:field},field,h('input',{value:edits[field]??data.profile[field]??'',maxLength:180,onChange:e=>edit({...edits,[field]:e.target.value})})))),
    h('div',null,button('保存档案',async()=>{await request('/profile',{changes:edits});edit({});await refresh();tell('档案已保存')},!Object.keys(edits).length)))
    :section===1?h(React.Fragment,null,h('h3',null,'子代理人设卡'),h('small',null,'宠物每次醒来都会读这张卡。你和鱼都可以改写它。'),
    h('label',null,'角色设定',h('textarea',{rows:9,maxLength:4000,value:prefs.card??data.studio.card,onChange:e=>change({...prefs,card:e.target.value})})),
    h('div',null,button('保存人设卡',()=>save('card'),!prefs.card?.trim())))
    :h(React.Fragment,null,h('h3',null,'信箱位置'),h('label',null,'信箱文件夹（绝对路径）',h('input',{value:prefs.mailbox??data.studio.mailbox,onChange:e=>change({...prefs,mailbox:e.target.value})})),
    h('small',null,(data.studio.defaultMailbox?'跟随 AuraBot 工作目录　':'自定义位置　')+data.location+'　·　in 收来信，out 存回信'),h('div',null,button('保存信箱位置',()=>save('mailbox'),!prefs.mailbox?.trim()),' ',button('恢复跟随 AuraBot',async()=>{await request('/studio',{changes:{mailbox:null}});change(old=>({...old,mailbox:undefined}));await refresh();tell('已恢复默认位置')},data.studio.defaultMailbox && !prefs.mailbox)),
    h('h3',null,'今日通信'),...data.today.map(item=>h('details',{key:item.digest},h('summary',null,new Date(item.at).toLocaleTimeString()+' · '+item.status),h('p',null,'来信　'+item.text),item.reply&&h('p',null,'回信　'+item.reply))),
    !data.today.length&&h('small',null,'今天还没有信件。'),h('label',null,'给宠物写信',h('textarea',{rows:3,maxLength:600,value:letter,onChange:e=>compose(e.target.value)})),
    data.policy.mode!=='letter'&&h('aside',{style:{borderLeft:'3px solid #e8b976',padding:'8px 14px',background:'#1a2c46'}},
      h('strong',null,'后台子智能体 · '+(data.background?'已开启':'已关闭')),
      h('p',null,'设置位置：AuraBot → 系统 → 权限 → 后台子智能体。选择「开」或「关」后保存。主人私聊写信无需开启。'),
      h('small',null,'这是全局权限。开启后，其他具备委派能力的模块也可以在无人聊天时启动子任务，消耗模型额度，并使用宿主授予子任务的本机命令和文件工具。宠物的每日额度只管本模块。')),h('div',null,button('投信并叫醒一次',async()=>{try{await request('/letter',{text:letter});compose('');tell('已收到回信')}finally{await refresh()}},(data.policy.mode!=='letter'&&!data.background)||!data.remaining||!letter.trim())))
  return h('section',{className:'fc-room',style:{'--t':accent}},h('style',null,css),
    h('header',{className:'fc-head'},h('div',{className:'fc-photo'},photo?h('img',{src:photo,alt:data.profile.名字+'的形象'}):h('span',{'aria-label':'默认宠物形象'},'🐳')),
    h('div',null,h('h2',null,data.profile.名字),h('p',null,[data.profile.物种,data.profile.样貌].filter(Boolean).join(' · ')),h('small',null,'今日还可叫醒 '+data.remaining+' 次'))),
    h('nav',{className:'fc-tabs','aria-label':'宠物管理'},...sections.map((s,i)=>h('button',{key:s,'aria-pressed':section===i,onClick:()=>select(i)},s))),
    h('div',{className:'fc-main'},h('label',{className:'fc-row',style:{display:'flex'}},h('input',{type:'checkbox',role:'switch',style:{width:20,height:20},checked:data.studio.enabled,disabled:busy,onChange:e=>{const enabled=e.target.checked;run(async()=>{await request('/enabled',{enabled});await refresh()})}}),'养宠物总开关'),h('details',null,h('summary',null,'主人设置 · 权限和每日额度'),
      h('label',null,'权限档位',h('select',{value:policyDraft.mode??data.policy.mode,onChange:e=>setPolicyDraft({...policyDraft,mode:e.target.value})},
        h('option',{value:'letter'},'省流模式 · 只读当前来信'),h('option',{value:'restricted'},'受限模式 · 子代理仅读最近通信'),h('option',{value:'full'},'完全模式 · 使用宿主子代理工具'))),
      h('small',null,(policyDraft.mode??data.policy.mode)==='full'?'完全模式允许宿主提供的本机命令和文件操作，后台投信还需全局委派权限。':(policyDraft.mode??data.policy.mode)==='restricted'?'启动独立子代理，工具白名单仅包含最近通信查询，不开放命令或通用文件操作。':'只请求一次文字回复，不启动子代理。'),
      (policyDraft.mode??data.policy.mode)==='full'&&h('div',{className:'fc-grid'},...[
        ['timeout','单次最长运行时间（秒）',15,300],['history','随信附上的旧信数',0,10],['replySize','保存回信字数上限',120,8000]
      ].map(([key,label,min,max])=>h('label',{key},label,h('input',{type:'number',min,max,step:1,value:policyDraft[key]??data.policy[key],onChange:e=>setPolicyDraft({...policyDraft,[key]:e.target.value})})))),
      h('label',null,'每天可叫醒次数（0 表示暂停）',h('input',{type:'number',min:0,max:999,step:1,value:policyDraft.limit??data.policy.limit,onChange:e=>setPolicyDraft({...policyDraft,limit:e.target.value})})),
      button('保存主人设置',async()=>{const limit=policyDraft.limit??data.policy.limit;if(limit==='')throw Error('请填写每日额度');await request('/owner-policy',{mode:policyDraft.mode??data.policy.mode,limit:Number(limit),...Object.fromEntries(['timeout','history','replySize'].map(key=>[key,policyDraft[key]===''?null:Number(policyDraft[key]??data.policy[key])]))});setPolicyDraft({});await refresh();tell('权限和额度已保存')},!Object.keys(policyDraft).length)),
    h('fieldset',{key:section,disabled:section!==3&&(!data.studio.enabled||busy),style:{border:0,padding:0,margin:0,minWidth:0,display:'grid',gap:15}},panel),h('div',{className:'fc-row'},button('刷新',refresh),note)))
}
