const {useState,useEffect}=React
return function PetPanel() {
  const [data,setData]=useState(null), [changes,setChanges]=useState({})
  const [letter,setLetter]=useState(''), [busy,setBusy]=useState(false), [notice,setNotice]=useState('')
  async function request(path,body) {
    const result=await call(path,body)
    if(!result?.ok) throw Error(result?.message || '读取失败')
    return result
  }
  async function refresh() {setData(await request('/status'))}
  async function run(action) {
    setBusy(true);setNotice('')
    try {await action()} catch(error){setNotice(error.message)} finally{setBusy(false)}
  }
  useEffect(()=>{run(refresh)},[])
  const btn=(label,action,disabled=false)=>h('button',{type:'button',className:'ab-btn',disabled:busy||disabled,onClick:()=>run(action)},label)
  return h('div',{style:{display:'grid',gap:16}},
    h('div',null,btn('刷新',refresh),' ',h('span',{role:'status'},busy?'处理中…':notice)),
    data && h(ui.Card,{title:'宠物档案 · '+data.profile.名字},
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:12}},
        ...data.fields.map(field=>h('label',{key:field,style:{display:'grid',gap:4}},field,
          h('input',{className:'ab-input',maxLength:180,disabled:busy,value:changes[field]??data.profile[field]??'',onChange:e=>setChanges({...changes,[field]:e.target.value})})))),
      btn('保存档案',async()=>{await request('/profile',{changes});setChanges({});await refresh();setNotice('档案已保存')},!Object.keys(changes).length)),
    data && h(ui.Card,{title:'今日信箱'},
      h('p',null,'今天还能叫醒 '+data.remaining+' / 2 次'),
      ...data.today.map(item=>h('details',{key:item.digest},h('summary',null,new Date(item.at).toLocaleTimeString()+' · '+item.status),
        h('p',null,'来信　'+item.text),item.reply && h('p',null,'回信　'+item.reply))),
      !data.today.length && h('p',{className:'ab-muted'},'今天还没有信件。'),
      h('label',{style:{display:'grid',gap:6}},'给宠物写信',h('textarea',{className:'ab-input',rows:3,maxLength:600,value:letter,disabled:busy,onChange:e=>setLetter(e.target.value)})),
      !data.background && h('p',{className:'ab-note'},'后台子智能体已关闭。面板投信需要这项权限；鱼仍可在主人私聊中写信。'),
      btn('投信并叫醒一次',async()=>{try {await request('/letter',{text:letter});setLetter('');setNotice('回信已收入今日信箱')} finally {await refresh()}},!letter.trim()||!data.remaining||!data.background)))
}
