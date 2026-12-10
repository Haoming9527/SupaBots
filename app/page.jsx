'use client'
import {useState,useEffect,useRef,useId} from 'react'
import {ArrowRight, Plus, Users, Link2, Check, X, Settings2, Send, MessageSquare, Maximize, ArrowUpRight, ChevronDown, ChevronRight, Terminal, UserPlus, AtSign, RefreshCcw, LoaderCircle, Box, Focus, Play, Square, Zap, BookOpen, Trash2, Pencil} from 'lucide-react'
import {QRCodeSVG} from 'qrcode.react'
import {accountHeaders,browserSupabase} from '../lib/supabase-browser'
import Account from './Account'
import Bot from './Bot'
import ModelStudio from './ModelStudio'
import AgentWorkspace from './AgentWorkspace'
import Results from './Results'
import RoomScene from './RoomScene'
import Voice from './Voice'
import './room.css'

const workLabels = {
  diagnose: 'Diagnosing', code: 'Editing', test: 'Testing', review: 'Reviewing',
  working: 'Getting to work', done: 'Work complete', idle: 'Available',
}
const swatches=['#3ecf8e','#a28bff','#ff9867','#6bd5ff','#ff80ad','#f2c657']
const getRoom=()=>new URLSearchParams(location.search).get('room')
const legacyRoom='builder-day'
const impeccableSource='https://github.com/pbakaus/impeccable/tree/e9580eac6f83f6b290ad8b5e90d853cbbfce2c23'
const brand=<div className="brand"><Bot size={45} seed="Node"/>SupaBots</div>

async function postRoom(path, body, headers) {
  const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)})
  const state=await response.json()
  if(!response.ok)throw Error(state.error||'Could not open room')
  return state
}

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
function Doors({link,state,busy,act,error,account,openAccount,recentRoom}){
  const [name,setName]=useState('')
  return <main className="landing">
    <header>{brand}<div className="landingActions"><div className="kicker"><i/> Builder Day <span> / </span> Singapore</div><button className="subtle" onClick={openAccount}>{account?'Account':'Sign in'}</button></div></header>
    <div className="entry">
      <div className="intro">
        <div className="eyebrow"><span className="dot"/> MULTIPLAYER CODING ROOM</div>
        <h1>Bring your bot.<br/><em>Fix it together.</em></h1>
        <p>{state?.known?'Take your bot into the workshop and fix a bug together.':'Enter your name to get a bot. Team up with friends and fix a bug in a live coding room.'}</p>
        {link && state?.exists===false ? <a className="landing-reopen" href="/">This room is unavailable. Return home<ArrowRight size={14}/></a> : <form onSubmit={e=>{e.preventDefault();act('join',{owner:name})}}>
          {!state?.known&&busy!=='auth'&&<input autoComplete="given-name" aria-label="Your name" placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} maxLength={32} required/>}
          <button className="primary" disabled={!!busy}>{busy?<><LoaderCircle className="spin" size={16}/>{busy==='auth'?'Checking your bot…':'Opening room…'}</>:<>{state?.known?'Enter room':'Get my bot'} <ArrowRight size={17}/></>}</button>
        </form>}
        {error?<button className="retry" onClick={()=>location.reload()}><RefreshCcw size={14}/>{error} · Retry</button>:<small>{state?.known?(account?'Your bot is saved to your account.':'Your guest bot is saved on this browser.'):(account?'Give your account bot a name.':'Just a name to join as a guest.')}</small>}
        {!link && recentRoom && <a className="landing-reopen" href={'/?room='+encodeURIComponent(recentRoom.room)}>Reopen {recentRoom.title}<ArrowRight size={14}/></a>}
      </div>
      <div className="poster">
        <div className="posterTitle"><span className="dot"/>{state?.title||'Builder Day SG'}</div>
        <div className="art">
          <div className="orbit o1"/><div className="orbit o2"/><div className="orbit o3"/>
          <span className="spark s1">✦</span><span className="spark s2">✧</span><span className="spark s3">+</span>
          <Bot seed="Node" size="59%" mood="happy" className="pMain solo"/>
        </div>
        {link && <div className="scancard"><Qr link={link} size={104}/><div><h3>Scan to join</h3><p>Bring a friend and team up on the same bug.</p><div className="count"><Users size={14}/>{state?.count||0} joined</div></div></div>}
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
  const [selectedId,selectAgent]=useState(null),[live,signal]=useState(false),[saved,save]=useState([])
  const [entryReady,setEntryReady]=useState(false)
  const [deletion,setDeletion]=useState(null)
  const field=useRef(null),feed=useRef(null),lock=useRef(false)
  const view=useRef(null),agentRequest=useRef(null)
  const accountId=account?.id
  const roomsKey=accountId?'sbRooms:'+accountId:'sbRooms'
  function cacheRooms(rooms) {
    save(rooms)
    try{localStorage.setItem(roomsKey,JSON.stringify(rooms.slice(0,10)))}catch{}
  }

  async function openRooms() {
    open('rooms')
    warn('')
    try {
      const headers=await accountHeaders(accountId)
      const current=getRoom()
      const result=await postRoom('/api/room',{op:'list-rooms',room:current || legacyRoom},headers)
      if(Array.isArray(result.rooms)){
        const currentRoom=result.rooms.find(entry=>entry.room===current)
        cacheRooms(currentRoom?[currentRoom,...result.rooms.filter(entry=>entry.room!==current)]:result.rooms)
      }
    } catch(failure) {
      warn(failure.message)
    }
  }

  const read=async(op='state',d={})=>{
    const room=getRoom()
    if(!room && op==='state')return null
    const headers=await accountHeaders(accountId)
    const reuse=!room && op==='join' && state?.known
    const start=!room && op==='join' && !reuse
    const action=reuse?'create':op
    const a=await postRoom(start?'/api/start-room':'/api/room',start?{owner:d.owner}:{room,op:action,d:reuse?{title:'Agent workshop'}:d},headers)
    if(a.deletedRoom || (op==='state' && state?.room===room && a.exists===false)){
      cacheRooms(saved.filter(entry=>entry.room!==room))
      location.replace('/')
      return a
    }
    if(a.room && a.room!==room){
      if(action!=='create' && !start)return
      location.assign('/?room='+encodeURIComponent(a.room))
      return a
    }
    put(old=>old?.rev>a.rev?old:a)
    return a
  }
  const refresh=async()=>{if(lock.current)return;lock.current=true;try{await read()}catch(e){warn(e.message)}finally{lock.current=false}}
  useEffect(()=>{
    if(account===undefined)return
    const room=getRoom()
    let recent=[]
    try{
      const stored=JSON.parse(localStorage.getItem(roomsKey)||'[]')
      if(Array.isArray(stored))recent=stored.filter(entry=>typeof entry?.room==='string'&&/^[a-z0-9-]{3,48}$/.test(entry.room)).slice(0,10)
    }catch{}
    save(recent)

    let active=true
    async function enter() {
      if(room){
        setLink(location.origin+'/?room='+encodeURIComponent(room))
        await refresh()
      }else{
        const candidates=[...new Set([...recent.slice(0,3).map(entry=>entry.room),legacyRoom])]
        const headers=await accountHeaders(accountId)
        const lookups=await Promise.allSettled(candidates.map(room=>postRoom('/api/room',{op:'state',room},headers)))
        if(!active)return
        const rooms=lookups.flatMap(lookup=>lookup.status==='fulfilled'?[lookup.value]:[])
        const previous=rooms.find(entry=>entry.me && candidates.includes(entry.room))
        if(previous){
          location.replace('/?room='+encodeURIComponent(previous.room))
          return
        }
        if(!rooms.length)throw lookups[0].reason
        const known=rooms.some(entry=>entry.known)
        if(known){
          const listing=await postRoom('/api/room',{op:'list-rooms',room:legacyRoom},headers).catch(()=>null)
          if(!active)return
          const first=listing?.rooms?.[0]
          if(first?.room){
            location.replace('/?room='+encodeURIComponent(first.room))
            return
          }
        }
        put({known})
      }
      if(active)setEntryReady(true)
    }
    enter().catch(failure=>{
      if(active){warn(failure?.message||'Could not check for your bot. Please retry.');setEntryReady(true)}
    })
    return()=>{active=false}
  },[account===undefined,roomsKey])
  useEffect(()=>{
    if(!state?.room)return
    const rooms=[{room:state.room,title:state.title,host:state.me===state.host},...saved.filter(x=>x.room!==state.room)]
    cacheRooms(rooms)
    const client=browserSupabase()
    let timeout
    const ch=client.channel('room-'+state.topic).on('postgres_changes',{event:'*',schema:'public',table:'sb_ticks',filter:'topic=eq.'+state.topic},()=>{
      clearTimeout(timeout);timeout=setTimeout(refresh,100)
    }).subscribe(s=>signal(s==='SUBSCRIBED'))
    window.addEventListener('focus',refresh)
    return()=>{window.removeEventListener('focus',refresh);clearTimeout(timeout);client.removeChannel(ch)}
  },[state?.room,state?.title])
  useEffect(()=>{
    if(!state || !getRoom())return
    const id=setInterval(()=>{if(!document.hidden)refresh()},state.running?1400:live?15000:5500)
    return()=>clearInterval(id)
  },[state?.room,state?.running,live,!!state])
  useEffect(()=>{if(feed.current) feed.current.scrollTop=feed.current.scrollHeight},[state?.messages?.at(-1)?.id,modal])
  useEffect(()=>{if(error){const id=setTimeout(()=>warn(''),6000);return()=>clearTimeout(id)}},[error])
  const act=async(op,d={})=>{
    if(busy&&op!=='cancel')return false
    wait(op);warn('')
    try{const promise=read(op,d)
      if(['run','ask'].includes(op))setTimeout(refresh,380)
      const next=await promise
      if(!next)return false
      if(op==='profile'||op==='create-agent'||op==='update-agent'||op==='rename-room')open('')
      if(next.createdAgentId)selectAgent(next.createdAgentId)
      if(op==='say'||op==='ask'){edit('');aim('')}
      return true
    }catch(e){warn(e.message);refresh();return false}finally{wait('')}
  }
  const share=async()=>{try{await navigator.clipboard.writeText(link);copy(true);setTimeout(()=>copy(false),1600)}catch{open('invite')}}
  if(!state?.me)return <Doors link={link} state={state} busy={entryReady?busy:'auth'} act={act} error={error} account={account} openAccount={openAccount} recentRoom={saved[0]}/>
  const {me,host,bots,title,seats,running,events,result,extra,messages}=state
  const bot=id=>bots.find(entry=>entry.id===id)
  const mine=bot(me)
  if(!mine)return null

  const selected=bot(selectedId) || mine
  const canDelete=entry=>entry?.agent===true && entry.createdBy===me
  const deletionTarget=bot(deletion?.id)
  const addressedBot=bot(target)
  const skillEnabled=selected.skills?.includes('impeccable')===true
  const canManageSkills=selected.id===me || selected.createdBy===me
  const isHost=host===me
  const joined=seats.includes(me)
  const latest=events.at(-1)
  const participants=new Set((state.team || []).map(member=>member.id))
  const stage=running?(workLabels[latest?.step] || 'Starting work'):result?'Work complete':'Ready to start'
  const activeBot=running?bot(latest?.botId):null
  const agents=bots.map(entry=>{
    let mood='idle'
    if(running && participants.has(entry.id))mood=entry.id===latest?.botId?latest.step:'working'
    if(!running && result && participants.has(entry.id))mood='done'
    if(!running && busy==='create-agent' && entry.id===selected.id)mood='code'
    if(!running && busy==='ask' && entry.id===target)mood='diagnose'
    return {...entry,mood}
  })
  const selectedMood=agents.find(entry=>entry.id===selected.id)?.mood
  const selectedStatus=busy==='create-agent'?'Creating an agent':workLabels[selectedMood] || workLabels.idle

  function ask(id) {
    selectAgent(id)
    aim(id)
    open('chat')
    requestAnimationFrame(()=>field.current?.focus())
  }

  function sendMessage(event) {
    event.preventDefault()
    const body=text.trim()
    if(body && (!target || addressedBot))act(target?'ask':'say',{body,target:target || null})
  }

  async function createAgent(event) {
    event.preventDefault()
    const prompt=event.currentTarget.elements.brief.value.trim()
    if(!prompt)return
    const previous=agentRequest.current
    if(!previous || previous.prompt!==prompt || previous.target!==selected.id) {
      agentRequest.current={target:selected.id,prompt,requestId:crypto.randomUUID()}
    }
    if(await act('create-agent',agentRequest.current))agentRequest.current=null
  }

  function requestDeletion(entry) {
    setDeletion({id:entry.id,name:entry.name})
    warn('')
    open('delete-agent')
  }

  async function deleteAgent() {
    if (!canDelete(deletionTarget) || running || busy) return
    const id=deletionTarget.id
    if(await act('delete-agent',{target:id})){
      selectAgent(current=>current===id?me:current)
      aim(current=>current===id?'':current)
      open(current=>current==='delete-agent'?'':current)
    }
  }

  async function toggleSkill() {
    if(busy || !canManageSkills)return
    wait('skill')
    warn('')
    try {
      const headers=await accountHeaders(accountId)
      const response=await fetch('/api/agent-skills',{
        method:'POST', headers:{'content-type':'application/json',...headers},
        body:JSON.stringify({room:state.room,target:selected.id,skill:'impeccable',enabled:!skillEnabled}),
      })
      const outcome=await response.json()
      if(!response.ok)throw Error(outcome.error || 'Could not update this agent’s skill.')
      put(previous=>({...previous,bots:previous.bots.map(entry=>entry.id===selected.id?{...entry,skills:outcome.skills}:entry)}))
      await read()
    } catch (failure) {
      warn(failure.message)
    } finally {
      wait('')
    }
  }

  function fullscreen() {
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    else document.documentElement.requestFullscreen?.().catch(()=>{})
  }

  const panels={
    chat:'Room chat', work:'Workbench', members:'Room agents', 'create-agent':'Create an agent',
    new:'Create room', edit:'Customize my agent', rooms:'Your rooms', invite:'Invite people', model:'Create a 3D model',
    skills:'Skills for '+selected.name, 'delete-agent':'Delete '+deletion?.name+'?',
    'edit-agent':'Edit '+selected.name, 'rename-room':'Rename room', 'delete-room':'Delete room?', manage:'Manage workshop',
  }

  return <main className="room-shell">
    <RoomScene agents={agents} selectedId={selected.id} onSelect={selectAgent} onWork={()=>open('work')} viewRef={view}/>

    <header className="room-top">
      <div className="room-identity">
        <div className="room-mark" aria-label="SupaBots"><Zap size={19} fill="currentColor"/></div>
        <div className="room-title">
          <button className="room-switch" aria-label={title+' · Manage rooms'} onClick={openRooms}>
            <h1>{title}</h1><ChevronDown size={15}/>
          </button>
          <span className="room-connection"><i data-live={live}/>{live?'Connected':'Syncing room'}</span>
        </div>
      </div>
      <div className="room-top-actions" aria-label="Room settings">
        <button className="room-glass room-manage" onClick={()=>open('manage')}><Settings2 size={16}/>Manage</button>
        <button className="room-glass room-invite" aria-label="Invite people" onClick={()=>open('invite')}><UserPlus size={16}/><span>Invite</span></button>
        <button className="room-glass room-account" onClick={openAccount}>{account?'Account':'Sign in'}</button>
        <button className="room-glass icon" aria-label="Customize my agent" title="Customize my agent" onClick={()=>open('edit')}><Settings2 size={17}/></button>
      </div>
    </header>

    <div className="room-camera" aria-label="Camera controls">
      <button className="room-glass icon" aria-label="Reset camera" title="Reset camera" onClick={()=>view.current?.()}><Focus size={17}/></button>
      <button className="room-glass icon" aria-label="Toggle full screen" title="Toggle full screen" onClick={fullscreen}><Maximize size={16}/></button>
    </div>

    <div className="room-bottom">
      <section className="room-agent-panel" aria-label="Selected agent">
        <div className="room-agent-info" style={{'--agent-color':selected.color}}>
          <span className="room-agent-light" aria-hidden="true"/>
          <div>
            <strong>{selected.name}{selected.id===me && <small> · You</small>}</strong>
            <span className="room-agent-status">{selectedStatus}{selected.specialty && <span> · {selected.specialty}</span>}</span>
          </div>
        </div>
        <div className="room-agent-actions">
          <Voice bot={selected} enabled={state.voice} accountId={accountId} onError={warn}/>
          <button className="room-glass" aria-label={'Message '+selected.name} title={'Message '+selected.name} onClick={()=>ask(selected.id)}><MessageSquare size={16}/><span>Message</span></button>
          <button className="room-glass" aria-label={'Ask '+selected.name+' to create an agent'} onClick={()=>open('create-agent')}><Plus size={17}/><span>Agent</span></button>
          <button className="room-glass icon" aria-label={'Skills for '+selected.name} title={'Skills for '+selected.name} onClick={()=>open('skills')}><BookOpen size={16}/></button>
          {canDelete(selected) && <button className="room-glass icon" aria-label={'Edit '+selected.name}
            title={'Edit '+selected.name} disabled={!!busy} onClick={()=>open('edit-agent')}><Pencil size={16}/></button>}
          {canDelete(selected) && <button className="room-glass icon room-delete-icon" aria-label={'Delete '+selected.name}
            title={'Delete '+selected.name} disabled={!!busy} onClick={()=>requestDeletion(selected)}><Trash2 size={16}/></button>}
        </div>
      </section>

      <section className="room-work-panel" aria-label="Room work controls">
        <div className="room-work-status" role="status">
          <span className="room-work-signal" data-running={running}/>
          <div><strong>{stage}</strong>{activeBot && <small>{activeBot.name}</small>}</div>
        </div>
        <div className="room-work-actions">
          <button className="room-glass" onClick={()=>open('work')}><Terminal size={17}/><span>Workbench</span></button>
          <button className="room-glass" onClick={()=>open('model')}><Box size={17}/><span>Create 3D</span></button>
          {isHost && <button className="room-run" disabled={!running && (!!busy || !seats.length)} onClick={()=>act(running?'cancel':'run')}>
            {running?<Square size={14} fill="currentColor"/>:<Play size={14} fill="currentColor"/>}
            {running?'Stop':result?'Run again':'Start work'}
          </button>}
        </div>
      </section>
    </div>

    {modal && <Shell title={panels[modal]} close={()=>open('')} className={
      modal==='model'?'model-dialog room-dialog':modal==='work'?'room-dialog room-work-dialog':modal==='chat'?'room-dialog room-chat-dialog':'room-dialog'
    }>
      {modal==='edit' && <Customize me={mine} busy={!!busy} onSave={data=>act('profile',data)}/>}
      {modal==='edit-agent' && canDelete(selected) && <Customize key={selected.id} me={selected} busy={!!busy}
        onSave={({name,color,personality})=>act('update-agent',{target:selected.id,name,color,personality})}/>}
      {modal==='model' && <ModelStudio room={state.room} accountId={accountId} bot={selected} creation={creation} onCreate={setCreation}/>}
      {modal==='skills' && <div className="room-skill">
        <div><h3>Impeccable {skillEnabled && <Check size={15} aria-label="Enabled"/>}</h3>
          <p>Use Impeccable’s design guidance in this agent’s replies and model work.</p>
          <a href={impeccableSource} target="_blank" rel="noreferrer">View skill source<ArrowUpRight size={13}/></a>
        </div>
        {canManageSkills?<button className="primary" disabled={!!busy} onClick={toggleSkill}>{busy==='skill'?<LoaderCircle className="spin" size={16}/>:null}{skillEnabled?'Remove skill':'Add skill'}</button>:
          <small>Only this agent’s owner can change its skills.</small>}
      </div>}
      {modal==='create-agent' && <form className="edit room-agent-form" onSubmit={createAgent}>
        <label>What should the new agent do?
          <textarea name="brief" autoFocus rows={3} maxLength={500} required placeholder="Create a patient agent who reviews code and suggests edge cases."/>
        </label>
        <button className="primary" disabled={!!busy}>{busy==='create-agent'?<LoaderCircle className="spin" size={16}/>:<Plus size={16}/>}Ask {selected.name} to create it</button>
      </form>}
      {modal==='delete-agent' && <div className="room-delete-dialog">
        <p>{deletionTarget?'This removes the bot from the room and work team. Past messages stay in chat.':'This bot has already been removed.'}</p>
        {running && deletionTarget && <p>Wait until the current run finishes to delete this bot.</p>}
        <div className="room-delete-actions">
          <button className="subtle" onClick={()=>open('')}>{deletionTarget && busy!=='delete-agent'?'Cancel':'Close'}</button>
          {canDelete(deletionTarget) && <button className="room-delete-button" disabled={running || !!busy} onClick={deleteAgent}>
            {busy==='delete-agent'?<LoaderCircle className="spin" size={15}/>:<Trash2 size={15}/>}
            {busy==='delete-agent'?'Deleting…':'Delete bot'}
          </button>}
        </div>
      </div>}
      {modal==='invite' && <div className="inv"><Qr link={link} size={244}/><b>{title}</b><input readOnly aria-label="Room link" value={link} onFocus={event=>event.target.select()}/><button className="primary" onClick={share}><Link2 size={15}/>{copied?'Copied':'Copy room link'}</button></div>}
      {modal==='manage' && <div className="roomlist">
        <button className="subtle" onClick={()=>open('members')}><Users size={16}/>Agents<ChevronRight size={16}/></button>
        <button className="subtle" onClick={openRooms}><Box size={16}/>Rooms<ChevronRight size={16}/></button>
      </div>}
      {modal==='members' && <div className="room-manage-agents">
        <button className="primary" onClick={()=>open('create-agent')}><Plus size={16}/>Create agent</button>
        <div className="room-roster">{bots.map(entry=><div className="person" key={entry.id}>
        <button className="who" onClick={()=>{selectAgent(entry.id);open('')}} aria-label={'Select '+entry.name}>
          <span className="room-roster-dot" style={{background:entry.color}}/>
          <span><b>{entry.name}{entry.id===me?' · You':''}</b><small>{entry.specialty || entry.owner}{entry.id===host?' · Host':''}</small></span>
        </button>
        {isHost && seats.includes(entry.id) && seats[0]!==entry.id && <button className="icon" aria-label={'Move '+entry.name+' to first seat'} disabled={running || !!busy} onClick={()=>act('seat',{id:entry.id})}><ArrowUpRight size={16}/></button>}
        <button className="icon" aria-label={'Message '+entry.name} onClick={()=>ask(entry.id)}><MessageSquare size={16}/></button>
        {(entry.id===me || canDelete(entry)) && <button className="subtle" aria-label={'Edit '+entry.name} disabled={!!busy}
          onClick={()=>{selectAgent(entry.id);open(entry.id===me?'edit':'edit-agent')}}><Pencil size={14}/>Edit</button>}
        {canDelete(entry) && <button className="subtle room-delete-icon" aria-label={'Delete '+entry.name}
          disabled={!!busy} onClick={()=>requestDeletion(entry)}><Trash2 size={14}/>Delete</button>}
      </div>)}</div></div>}
      {modal==='rooms' && <div className="roomlist">
        <button className="primary" onClick={()=>open('new')}><Plus size={15}/>Create room</button>
        {isHost && <div className="room-delete-actions">
          <button className="subtle" disabled={!!busy} onClick={()=>open('rename-room')}><Pencil size={15}/>Rename this room</button>
          <button className="subtle room-delete-icon" disabled={!!busy} onClick={()=>open('delete-room')}><Trash2 size={15}/>Delete this room</button>
        </div>}
        {!isHost && <small>The host can rename or delete this room.</small>}
        {saved.map(entry=><a href={'/?room='+encodeURIComponent(entry.room)} key={entry.room}>{entry.title}<ChevronRight size={16}/></a>)}
      </div>}
      {modal==='rename-room' && isHost && <form className="edit" onSubmit={event=>{event.preventDefault();act('rename-room',{title:event.currentTarget.elements.title.value})}}>
        <label>Room name<input name="title" autoFocus required maxLength={40} defaultValue={title}/></label>
        <button className="primary" disabled={running || !!busy}>Save room name</button>
      </form>}
      {modal==='delete-room' && isHost && <div className="room-delete-dialog">
        <p>Delete <strong>{title}</strong> for everyone? This permanently removes its chat, work history, and room-created agents.</p>
        {running && <p>Wait until the current run finishes.</p>}
        <div className="room-delete-actions">
          <button className="subtle" onClick={openRooms}>{busy==='delete-room'?'Close':'Cancel'}</button>
          <button className="room-delete-button" disabled={running || !!busy} onClick={()=>act('delete-room')}><Trash2 size={15}/>{busy==='delete-room'?'Deleting…':'Delete room'}</button>
        </div>
      </div>}
      {modal==='new' && <form className="edit" onSubmit={event=>{event.preventDefault();act('create',{title:event.currentTarget.elements.title.value})}}><label>Room name<input name="title" autoFocus required placeholder="Bug hunters" maxLength={40}/></label><button className="primary" disabled={!!busy}>Create room<ArrowRight size={16}/></button></form>}
      {modal==='work' && <>
        <section className="room-workspace" aria-label="Assign a workspace task">
          <label className="room-work-agent">Assign a task to
            <select value={selected.id} onChange={event=>selectAgent(event.target.value)}>
              {bots.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <AgentWorkspace key={selected.id} room={state.room} bot={selected} accountId={accountId}/>
        </section>
        <div className="room-workbench-actions">
          <button className="subtle" disabled={!!busy || running} onClick={()=>act('volunteer')}>{joined?<Check size={15}/>:<Plus size={15}/>} {joined?'Leave work team':'Join work team'}</button>
        </div>
        <Results {...{result,running,extra,events,isHost}} onRun={()=>act('run')} onCancel={()=>act('cancel')} busy={!!busy}
          onExtra={data=>act('extra',data)} onAgentCase={()=>act('agent-test-case',{target:selected.id})}/>
        {events.length>0 && <div className="timeline"><h3><Terminal size={16}/>Run activity</h3>{events.map((entry,index)=>{
          const worker=bot(entry.botId)
          return <div key={index}><span style={{color:worker?.color || entry.botColor}}>{worker?.name || entry.botName}</span> {entry.body}</div>
        })}</div>}
      </>}
      {modal==='chat' && <div className="room-chat">
        <div className="feed" ref={feed} aria-label="Messages">
          {!messages.length && <p className="room-chat-empty">Ask an agent about the challenge or ask it to create a specialist.</p>}
          {messages.map(message=>{
            const author=bot(message.from), recipient=bot(message.target), reply=message.kind==='reply'
            const sender=reply?recipient:author
            const senderName=(reply?(sender?.name || message.targetName):(sender?.owner || message.fromName)) || 'Room'
            const color=sender?.color || (reply?message.targetColor:message.fromColor)
            return <div className="msg" key={message.id}><span className="room-roster-dot" style={{background:color}}/>
              <div>{sender?<button onClick={()=>ask(sender.id)} style={{color}}>{senderName}</button>:<span className="room-historical-author" style={{color}}>{senderName}</span>}
                {message.kind==='ask' && <small>→ {recipient?.name || message.targetName}</small>}<p>{message.body}</p>
              </div>
            </div>
          })}
          {busy==='ask'&&<small role="status">Waiting for a reply…</small>}
        </div>
        <form className="compose" onSubmit={sendMessage}>
          {target && <button type="button" onClick={()=>aim('')} className="target" aria-label="Clear recipient">{addressedBot?'@'+addressedBot.name:'Bot removed'}<X size={13}/></button>}
          <textarea ref={field} aria-label="Message" rows={2} maxLength={500} value={text} onChange={event=>edit(event.target.value)}
            onKeyDown={event=>{if(event.key==='Enter' && !event.shiftKey && !event.nativeEvent.isComposing){event.preventDefault();event.currentTarget.form.requestSubmit()}}}
            placeholder={addressedBot?'Ask '+addressedBot.name+'…':'Share a clue…'}/>
          <div className="between"><button type="button" className="mention" onClick={()=>open('members')}><AtSign size={14}/>Choose an agent</button><button className="send" aria-label="Send message" disabled={!!busy || !text.trim() || (!!target && !addressedBot)}><Send size={15}/></button></div>
        </form>
      </div>}
      {error && <p role="alert" className="room-dialog-error">{error}</p>}
    </Shell>}
    {error && !modal && <button className="toast room-toast" onClick={()=>warn('')}><span role="alert">{error}</span><X size={14}/></button>}
  </main>
}
