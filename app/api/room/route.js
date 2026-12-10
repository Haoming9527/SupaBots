import {NextResponse} from 'next/server'
import {randomBytes} from 'node:crypto'
import {talk,runTeam} from '../../../lib/engine.mjs'
import {roomDatabase} from '../../../lib/room-database.mjs'
import {createModel} from '../../../lib/model-harness.mjs'
import {buildInDaytona} from '../../../lib/daytona-model.mjs'
import {openAIConfigured} from '../../../lib/openai-response.mjs'
export const maxDuration=180
export const runtime='nodejs'
const names=['Node','Mochi','Pixel','Kiwi','Biscuit','Nimbus','Cosmo','Tofu','Byte','Lychee','Echo','Bolt','Orbit','Mint','Peach','Boba','Otto','Pepper','Roo','Clover']
const colors=['#3ecf8e','#a28bff','#ff9867','#6bd5ff','#ff80ad','#f2c657']
function error(message,status=400){return NextResponse.json({error:message},{status})}
function safeResult(res){
  return res && typeof res.before==='string'&&typeof res.after==='string'&&typeof res.mode==='string'&&typeof res.summary==='string'&&Array.isArray(res.cases)&&res.cases.length<=5&&res.cases.every(x=>x&&typeof x.name==='string'&&['before','after','expected'].every(k=>typeof x[k]==='boolean'))?res:null
}
export async function POST(req){
  if (req.headers.get('origin')&&new URL(req.headers.get('origin')).host!==req.headers.get('host')) return error('Invalid origin',403)
  if(!req.headers.get('content-type')?.includes('application/json'))return error('Use JSON')
  const text=await req.text()
  if(text.length>4000)return error('Message too long')
  let payload
  try { payload=JSON.parse(text||'{}') } catch { return error('Invalid JSON') }
  if (!payload || typeof payload!=='object') return error('Invalid request')
  let {op,room:r,d={}}=payload
  if (!d || typeof d!=='object' || Array.isArray(d)) return error('Invalid request')
  if(!['join','say','ask','state','extra','create','run','cancel','seat','profile','volunteer','model'].includes(op))return error('Unknown action')
  if(op==='create') r=randomBytes(8).toString('hex')
  if(typeof r!=='string'||!/^[a-z0-9-]{3,48}$/.test(r))return error('Invalid room')
  const database=roomDatabase(req)
  if (!database) return error('Sign in again to continue.',401)
  const db=async (action,input={})=>{
    const response=await database.room(r,action,input)
    if (response.status===401 || response.status===403) throw Object.assign(new Error('Sign in again to continue.'),{status:401})
    const data=await response.json()
    if(!response.ok)throw Error(data?.code==='P0001'?data.message:'Could not open room. Please retry.')
    return data
  }
  async function permit(units){
    try {
      const res=await database.budget(r,units)
      return res.ok && (await res.json())===true
    } catch { return false }
  }
  try{
    if(op==='model'){
      const prompt=typeof d.prompt==='string'?d.prompt.trim():''
      if(prompt.length<5 || prompt.length>600)return error('Describe your model in 5–600 characters.')
      const state=await db('state')
      const bot=state.bots?.find(member=>member.id===state.me)
      if(!bot)return error('Join the room before creating a 3D model.',403)
      if(!openAIConfigured())return error('Connect OpenAI to create 3D models.',503)
      if(!await permit(3))return error('The room’s AI budget is unavailable. Try again later.',429)
      const model=await createModel({prompt,bot}).catch(()=>null)
      if(!model)return error('The agent could not finish a 3D model. Try a shorter description.',502)
      const daytona=Boolean(process.env.DAYTONA_API_KEY)
      const asset=daytona?await buildInDaytona(model).catch(()=>null):null
      const workspace=asset?'daytona':daytona?'daytona-unavailable':'browser'
      return NextResponse.json({model,asset,workspace},{headers:{'Cache-Control':'private, no-store'}})
    }
    if(op==='join'){
      const j=parseInt(database.token.slice(0,6),16)
      d={owner:String(d.owner||'').trim().slice(0,32),name:names[j%names.length],color:colors[(j>>5)%colors.length]}
    }
    let state=await db(op,d)
    if(op==='ask'){
      const q=state.messages.at(-1)
      const person=state.bots.find(b=>b.id===q.target)
      const answer=await talk({bot:person,enabled:await permit(q.body.startsWith('/search ')?6:1),message:q.body,history:state.messages.slice(0,-1)})
      state=await db('reply',{target:q.target,body:answer,request:q.request})
    }
    if(op==='run'){
      const job=state.job
      const team=[0,1,2].map(i=>state.team[i%state.team.length])
      const clues=state.messages.filter(m=>m.kind!=='reply').slice(-6).map(m=>m.body)
      try{
        const result=await runTeam({team,enabled:await permit(3),clues,extra:state.extra,onEvent:async e=>{
          await db('stage',{...e,job})
          await new Promise(resolve=>setTimeout(resolve,420))
        }})
        state=await db('finish',{job,result})
      }catch(e){
        await db('finish',{job,result:null}).catch(()=>{})
        throw e
      }
    }
    delete state.job
    if(state.room){
      state.result=safeResult(state.result)
      state.voice=!!process.env.OPENAI_API_KEY
      state.ai=!!process.env.OPENAI_API_KEY
      state.gateway=process.env.VERCEL==='1' && process.env.SUPABOTS_GATEWAY!=='off'
      state.daytona=!!process.env.DAYTONA_API_KEY
    }
    const res=NextResponse.json(state,{headers:{'Cache-Control':'private, no-store'}})
    if(database.setGuestCookie && op==='join')res.cookies.set('sb_guest',database.token,{path:'/',httpOnly:true,sameSite:'lax',secure:process.env.VERCEL==='1',maxAge:2592000})
    return res
  }catch(e){
    return error(e.message==='fetch failed'||e.name==='TimeoutError'?'Connection interrupted. Try again.':e.message.slice(0,130),e.status||400)
  }
}
