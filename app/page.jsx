'use client'
import {useState,useEffect,useRef,useId} from 'react'
import {ArrowRight,Plus,Users,Link2,Check,X,Settings2,Send,MessageSquare,LayoutGrid,Maximize,Minimize,Radio,ArrowUpRight,ChevronDown,ChevronRight,Copy,Terminal,UserPlus,AtSign,RefreshCcw,LoaderCircle,ScreenShare,Box} from 'lucide-react'
import {QRCodeSVG} from 'qrcode.react'
import {accountHeaders,browserSupabase} from '../lib/supabase-browser'
import Account from './Account'
import Bot from './Bot'
import ModelStudio from './ModelStudio'
import Results from './Results'
import Voice from './Voice'
const roles=['Debugger','Engineer','Reviewer']
const swatches=['#3ecf8e','#a28bff','#ff9867','#6bd5ff','#ff80ad','#f2c657']
const fallback='builder-day'
const getRoom=()=>new URLSearchParams(location.search).get('room')||fallback
const brand=<div className="brand"><Bot size={45} seed="Node"/>SupaBots</div>
function Qr({link,size=144}){return link?<div className="qr"><QRCodeSVG value={link} size={size} level="M" bgColor="#fff" fgColor="#101613" marginSize={2}/></div>:null}
function Shell({title,close,children,className}){
  const ref=useRef(null)
  const titleId=useId()
  useEffect(()=>{const el=ref.current;el.showModal();return()=>el.close()},[])
  return <dialog ref={ref} className={className} aria-labelledby={titleId} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><div className="sheet">
    <div className="between"><h2 id={titleId}>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X size={18}/></button></div>{children}</div></dialog>
}
function Customize({me,onSave,busy}){
  const [form,set]=useState(me)
  return <form className="edit" onSubmit={e=>{e.preventDefault();onSave(form)}}>
    <Bot size={135} color={form.color} seed={form.name} mood="happy"/>
    <div className="colors">{swatches.map(c=><button type="button" aria-label={'Color '+c} key={c} onClick={()=>set({...form,color:c})} style={{background:c}}>{form.color.toLowerCase()===c&&<Check size={16}/>}</button>)}</div>
    <label>Bot name<input required value={form.name} maxLength={20} onChange={e=>set({...form,name:e.target.value})}/></label>
    <label>Personality<input value={form.personality} placeholder="Playful, concise, great at debugging" maxLength={80} onChange={e=>set({...form,personality:e.target.value})}/></label>
    <button className="primary" disabled={busy}>Save changes</button>
  </form>
}
function Doors({link,state,busy,act,error,account,openAccount}){
  const [name,setName]=useState('')
  return <main className="landing">
    <header>{brand}<div className="landingActions"><div className="kicker"><i/> Builder Day <span> / </span> Singapore</div><button className="subtle" onClick={openAccount}>{account?'Account':'Sign in'}</button></div></header>
    <div className="entry">
      <div className="intro">
        <div className="eyebrow"><span className="dot"/> MULTIPLAYER CODING ROOM</div>
        <h1>Bring your bot.<br/><em>Fix it together.</em></h1>
        <p>Enter your name to get a bot. Team up with friends and fix a bug in a live coding room.</p>
        <form onSubmit={e=>{e.preventDefault();act('join',{owner:name})}}>
          {!state?.known&&<input autoComplete="given-name" aria-label="Your name" placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} maxLength={32} required/>}
          <button className="primary" disabled={!!busy}>{busy?<LoaderCircle className="spin" size={16}/>:state?.known?'Enter room':'Get my bot'} <ArrowRight size={17}/></button>
        </form>
        {error?<button className="retry" onClick={()=>location.reload()}><RefreshCcw size={14}/>{error} · Retry</button>:<small>{state?.known?(account?'Your bot is saved to your account.':'Your guest bot is saved on this browser.'):(account?'Give your account bot a name.':'Just a name to join as a guest.')}</small>}
      </div>
      <div className="poster">
        <div className="posterTitle"><span className="dot"/>{state?.title||'Builder Day SG'}</div>
        <div className="art">
          <div className="orbit o1"/><div className="orbit o2"/><div className="orbit o3"/>
          <span className="spark s1">✦</span><span className="spark s2">✧</span><span className="spark s3">+</span>
          <Bot seed="Mochi" size="28%" mood="coding" className="pLeft" color="#a28bff"/>
          <Bot seed="Node" size="49%" mood="happy" className="pMain"/>
          <Bot seed="Pixel" size="28%" className="pRight" color="#ff9867"/>
        </div>
        <div className="scancard"><Qr link={link} size={104}/><div><h3>Scan to join</h3><p>Bring a friend and team up on the same bug.</p><div className="count"><Users size={14}/>{state?.count||0} joined</div></div></div>
      </div>
    </div>
    <footer><span>⚡ SupaBots</span><span>Built with Supabase</span></footer>
  </main>
}
export default function App(){
  const [account, setAccount]=useState(undefined)
  const [accountOpen, setAccountOpen]=useState(false)

  useEffect(()=>{
    const {data:{subscription}}=browserSupabase().auth.onAuthStateChange((_event, session)=>setAccount(session?.user ?? null))
    return ()=>subscription.unsubscribe()
  },[])

  return <>
    <RoomApp key={account?.id ?? 'guest'} account={account} openAccount={()=>setAccountOpen(true)}/>
    {accountOpen&&<Shell title={account?'Your account':'SupaBots account'} close={()=>setAccountOpen(false)}>
      <Account user={account} onClose={()=>setAccountOpen(false)}/>
    </Shell>}
  </>
}

function RoomApp({account,openAccount}){
  const [state,put]=useState(null),[link,setLink]=useState(''),[busy,wait]=useState(''),[error,warn]=useState('')
  const [modal,open]=useState(''),[target,aim]=useState(''),[text,edit]=useState(''),[copied,copy]=useState(false)
  const [creation,setCreation]=useState(null)
  const [screen,project]=useState(false),[mobile,tab]=useState('room'),[live,signal]=useState(false),[saved,save]=useState([])
  const field=useRef(null),feed=useRef(null),lock=useRef(false)
  const accountId=account?.id
  const roomsKey=accountId?'sbRooms:'+accountId:'sbRooms'
  const read=async(op='state',d={})=>{
    const headers=await accountHeaders(accountId)
    const res=await fetch('/api/room',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({room:getRoom(),op,d})})
    const a=await res.json()
    if(!res.ok)throw Error(a.error||'Could not open room')
    if(a.room && a.room!==getRoom()){
      if(op!=='create')return
      location.assign('/?room='+a.room)
      return
    }
    put(old=>old?.rev>a.rev?old:a)
    return a
  }
  const refresh=async()=>{if(lock.current)return;lock.current=true;try{await read()}catch(e){warn(e.message)}finally{lock.current=false}}
  useEffect(()=>{
    if(account===undefined)return
    setLink(location.origin+'/?room='+getRoom());refresh()
    try{save(JSON.parse(localStorage.getItem(roomsKey)||'[]'))}catch{}
  },[account===undefined,roomsKey])
  useEffect(()=>{
    if(!state?.room)return
    const rooms=[{room:state.room,title:state.title},...saved.filter(x=>x.room!==state.room)].slice(0,10)
    save(rooms);try{localStorage.setItem(roomsKey,JSON.stringify(rooms))}catch{}
    const client=browserSupabase()
    let timeout
    const ch=client.channel('room-'+state.topic).on('postgres_changes',{event:'*',schema:'public',table:'sb_ticks',filter:'topic=eq.'+state.topic},()=>{
      clearTimeout(timeout);timeout=setTimeout(refresh,100)
    }).subscribe(s=>signal(s==='SUBSCRIBED'))
    window.addEventListener('focus',refresh)
    return()=>{window.removeEventListener('focus',refresh);clearTimeout(timeout);client.removeChannel(ch)}
  },[state?.room])
  useEffect(()=>{
    if(!state)return
    const id=setInterval(()=>{if(!document.hidden)refresh()},state.running?1400:live?15000:5500)
    return()=>clearInterval(id)
  },[state?.room,state?.running,live,!!state])
  useEffect(()=>{if(feed.current) feed.current.scrollTop=feed.current.scrollHeight},[state?.messages?.at(-1)?.id,state?.events?.length,mobile,screen])
  useEffect(()=>{if(error){const id=setTimeout(()=>warn(''),6000);return()=>clearTimeout(id)}},[error])
  const act=async(op,d={})=>{
    if(busy&&op!=='cancel')return false
    wait(op);warn('')
    try{const promise=read(op,d)
      if(['run','ask'].includes(op))setTimeout(refresh,380)
      const next=await promise
      if(!next)return false
      if(op==='profile')open('')
      if(op==='say'||op==='ask'){edit('');aim('')}
      return true
    }catch(e){warn(e.message);refresh();return false}finally{wait('')}
  }
  const share=async()=>{try{await navigator.clipboard.writeText(link);copy(true);setTimeout(()=>copy(false),1600)}catch{open('invite')}}
  if(!state?.me)return <Doors link={link} state={state} busy={account===undefined?'auth':busy} act={act} error={error} account={account} openAccount={openAccount}/>
  const {me,host,bots,title,seats,running,events,result,extra,messages}=state
  const bot=id=>bots.find(x=>x.id===id)
  const mine=bot(me),isHost=host===me,joined=seats.includes(me)
  const team=running&&state.team?.length?state.team:seats.slice(0,3).map(bot)
  const ask=id=>{open('');aim(id);tab('chat');project(false);setTimeout(()=>field.current?.focus(),120)}
  const volunteer=()=>act('volunteer')
  const invite=()=>open('invite')
  const memberList=<div className="list">{bots.map(b=><div key={b.id} className="person">
    <button className="who" onClick={()=>ask(b.id)}><Bot size={44} color={b.color} seed={b.id}/>
      <span><b>{b.name}{b.id===me?' · You':''}</b><small>{b.owner}{b.id===host?' · Host':''}</small></span></button>
    {isHost&&seats.includes(b.id)&&seats[0]!==b.id&&<button className="icon" title="Move to first seat" aria-label={'Promote '+b.name} disabled={running} onClick={()=>act('seat',{id:b.id})}><ArrowUpRight size={15}/></button>}
    <button className="icon" title={'Ask '+b.name} aria-label={'Ask '+b.name} onClick={()=>ask(b.id)}><MessageSquare size={15}/></button>
  </div>)}</div>
  return <main className={'shell '+(screen?'show ':'')+'tab-'+mobile}>
    <header>{brand}<div className="divider"/><button aria-label="Switch rooms" className="selectRoom" onClick={()=>open('rooms')}>{title}<ChevronDown size={15}/></button>
      <div className="grow"/>
      <button className="icon projection" title="Projector view" aria-label="Projector view" onClick={()=>project(!screen)}>{screen?<Minimize size={18}/>:<ScreenShare size={18}/>}</button>
      <button className="subtle" onClick={invite}><UserPlus size={15}/>Invite</button>
      <button className="subtle" onClick={openAccount}>{account?'Account':'Sign in'}</button>
      <button aria-label="Customize my bot" className="avatar" onClick={()=>open('edit')}><Bot color={mine.color} seed={mine.id} size={36}/></button>
    </header>
    <div className="grid">
      <aside className="sidebar">
        <button className="subtle switchMobile" onClick={()=>open('rooms')}>Switch rooms <ChevronDown size={15}/></button><div className="sidehead"><h3>My bot</h3><button className="icon" onClick={()=>open('edit')} aria-label="Bot settings"><Settings2 size={15}/></button></div>
        <div className="myBot"><Bot color={mine.color} size={100} seed={mine.id} mood="happy"/><b>{mine.name}</b><small>{mine.personality}</small>
          <button className="subtle" onClick={()=>ask(me)}><MessageSquare size={14}/>Ask {mine.name}</button>
          <Voice bot={mine} enabled={state.voice} accountId={accountId} onError={warn}/>
        </div>
        <div className="sidehead"><h3>In this room</h3><span>{bots.length}</span></div>
        {memberList}
        <button className="subtle new" onClick={()=>open('new')}><Plus size={15}/>Create room</button>
      </aside>
      <div className="work">
        <div className="between sectionhead"><div><div className="eyebrow"><span className="dot"/>{running?'WORKING':result?'RUN COMPLETE':'TEAM ROOM'}</div><h1>{title}</h1></div>
         <button className="subtle" onClick={()=>open('members')}><Users size={15}/>{bots.length} {bots.length===1?'bot':'bots'}</button></div>
        <section className="stage">
          <div className="between stagebar"><h3>Active team</h3><div className="stage-actions">
            <button className="chip" onClick={()=>open('model')}><Box size={14}/>Create 3D</button>
            <button disabled={!!busy||running} className="chip" onClick={volunteer}>{joined?<Check size={14}/>:<Plus size={14}/>}{joined?'Leave team':'Join team'}</button>
          </div></div>
          <div className="team">{roles.map((label,i)=>{
            const b=team[i]||(running?team[i%team.length]:null)
            return <div className="seat" key={label} style={{'--accent':b?.color||'#68786f'}}>
              <button className="pad" onClick={b?()=>ask(b.id):joined?invite:volunteer} aria-label={b?'Talk to '+b.name:'Fill seat'}>
                {b?<Bot color={b.color} seed={b.id} mood={running?'coding':result?'happy':'idle'} size="100%"/>:<span className="empty"><Plus size={23}/></span>}
              </button>
              <strong>{b?.name||'Open seat'}</strong><small>{b?b.owner:joined?'Invite a friend':'Bring your bot'}</small><span className="role">{label}</span>
            </div>})}</div>
          {!running&&!result&&<div className="caption">{seats.length<3?'One bot can cover multiple roles.':'The first three volunteers take the seats.'}</div>}
          {result&&!running&&<div className="caption">{result.mode} · {state.team.map(x=>x.owner).join(' + ')}</div>}
        </section>
        <Results {...{result,running,extra,events,isHost}} onRun={()=>act('run')} onCancel={()=>act('cancel')} busy={!!busy} onExtra={data=>act('extra',data)}/>
        {events.length>0&&<div className="timeline"><h3><Terminal size={16}/>Run activity</h3>{events.map((e,i)=><div key={i}><span style={{color:bot(e.botId)?.color}}>{bot(e.botId)?.name}</span> {e.body}</div>)}</div>}
        <div className="runtime">{live?'Realtime connected':'Syncing room'} · {state.daytona?'Daytona':'Local test runner'} · {state.ai?'OpenAI':state.gateway?'AI Gateway · rules fallback':'Demo rules'}</div>
      </div>
      <aside className="chat">
        <div className="sidehead"><h3><MessageSquare size={16}/>Room chat</h3><span>{messages.length}</span></div>
        <div className="feed" ref={feed}>
          {!messages.length&&<div className="emptyChat"><Bot seed={mine.id} size={62} color={mine.color}/><h3>Say hi to {mine.name}</h3><p>Ask any bot about the bug or share a clue with the whole team.</p>
          {['Why does refreshing fail?','What if I open two tabs?'].map(q=><button key={q} onClick={()=>{edit(q);ask(me)}}>{q}<ArrowUpRight size={15}/></button>)}</div>}
          {messages.map(msg=>{const a=bot(msg.from),b=bot(msg.target),isBot=msg.kind==='reply',sender=isBot?b:a
            return <div className="msg" key={msg.id}><Bot size={36} color={sender?.color} seed={sender?.id}/>
              <div><button onClick={()=>ask(sender.id)} style={{color:sender?.color}}>{isBot?b?.name:a?.owner}</button> <small>{isBot?'BOT':msg.kind==='ask'?'→ '+b?.name:''}</small><p>{msg.body}</p></div></div>})}
          {busy==='ask'&&<small>Waiting for a reply…</small>}
        </div>
        <form className="compose" onSubmit={e=>{e.preventDefault();if(text.trim())act(target?'ask':'say',{body:text,target:target||null})}}>
          {target&&<button type="button" onClick={()=>aim('')} className="target">@{bot(target)?.name}<X size={13}/></button>}
          <textarea ref={field} rows={2} maxLength={500} value={text} onChange={e=>edit(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}} placeholder={target?'Ask '+bot(target)?.name+'…':'Share a clue…'}/>
          <div className="between"><button type="button" className="mention" onClick={()=>open('members')}><AtSign size={14}/>Ask a bot</button><button className="send" aria-label="Send message" disabled={!!busy||!text.trim()}><Send size={15}/></button></div>
        </form>
        <div className="scanRow"><button onClick={invite}><Qr link={link} size={66}/></button><div><b>Scan to join</b><button onClick={share}><Copy size={13}/>{copied?'Copied':'Copy link'}</button></div></div>
      </aside>
      {screen&&<aside className="projectionPanel"><Qr link={link} size={208}/><h2>Scan to join</h2><small>{bots.length} bots in the room</small>{memberList}</aside>}
    </div>
    <nav>{[['room',LayoutGrid,'Room'],['chat',MessageSquare,'Chat'],['bots',Users,'Bots']].map(([key,Icon,t])=><button aria-pressed={mobile===key} key={key} onClick={()=>tab(key)}><Icon size={18}/>{t}</button>)}</nav>
    {modal&&<Shell title={{members:'Meet the bots',new:'Create room',edit:'Customise your bot',rooms:'Your rooms',invite:'Invite your crew',model:'Create a 3D model'}[modal]} close={()=>open('')} className={modal==='model'?'model-dialog':undefined}>
      {modal==='edit'&&<Customize me={mine} busy={!!busy} onSave={d=>act('profile',d)}/>}
      {modal==='model'&&<ModelStudio room={state.room} accountId={accountId} bot={mine} creation={creation} onCreate={setCreation}/>}
      {modal==='invite'&&<div className="inv"><Qr link={link} size={244}/><b>{title}</b><input readOnly aria-label="Room link" value={link} onFocus={e=>e.target.select()}/><button className="primary" onClick={share}><Link2 size={15}/>{copied?'Copied':'Copy room link'}</button></div>}
      {modal==='members'&&memberList}
      {modal==='rooms'&&<div className="roomlist">{saved.map(x=><a href={'/?room='+x.room} key={x.room}>{x.title}<ChevronRight size={16}/></a>)}<button className="primary" onClick={()=>open('new')}><Plus size={15}/>Create room</button></div>}
      {modal==='new'&&<form className="edit" onSubmit={e=>{e.preventDefault();act('create',{title:e.target.elements.title.value})}}><label>Room name<input name="title" autoFocus required placeholder="Bug hunters" maxLength={40}/></label><p>A fresh workspace for the room capacity challenge. Share its QR code to invite teammates.</p><button className="primary" disabled={!!busy}>Create room<ArrowRight size={16}/></button></form>}
      {error&&<p role="alert">{error}</p>}
    </Shell>}
    {error&&!modal&&<button className="toast" onClick={()=>warn('')}>{error}<X size={14}/></button>}
  </main>
}
