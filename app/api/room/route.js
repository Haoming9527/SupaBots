import {NextResponse} from 'next/server'
import {randomBytes} from 'node:crypto'
import {talk,runTeam} from '../../../lib/engine.mjs'
export const maxDuration=120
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
  const payload=JSON.parse(text||'{}')
  let {op,room:r,d={}}=payload
  if(!['join','say','ask','state','extra','create','run','cancel','seat','profile','volunteer'].includes(op))return error('Unknown action')
  if(op==='create') r=randomBytes(8).toString('hex')
  if(typeof r!=='string'||!/^[a-z0-9-]{3,48}$/.test(r))return error('Invalid room')
  const token=req.cookies.get('sb_guest')?.value
  const t=/^[a-f0-9]{64}$/.test(token||'')?token:randomBytes(32).toString('hex')
  const db=async (action,input={})=>{
    const response=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/rpc/sb_play',{
      method:'POST',headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
      cache:'no-store',body:JSON.stringify({t,r,op:action,d:input}),signal:AbortSignal.timeout(12500)
    })
    const data=await response.json()
    if(!response.ok)throw Error(data?.code==='P0001'?data.message:'Could not open room. Please retry.')
    return data
  }
  async function permit(units){
    try {
      const res=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/rpc/sb_budget',{
        method:'POST',headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({t,r,units}),cache:'no-store',signal:AbortSignal.timeout(4000)
      })
      return res.ok && (await res.json())===true
    } catch { return false }
  }
  try{
    if(op==='join'){
      const j=parseInt(t.slice(0,6),16)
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
    if(token!==t && op==='join')res.cookies.set('sb_guest',t,{path:'/',httpOnly:true,sameSite:'lax',secure:process.env.VERCEL==='1',maxAge:2592000})
    return res
  }catch(e){
    return error(e.message==='fetch failed'||e.name==='TimeoutError'?'Connection interrupted. Try again.':e.message.slice(0,130))
  }
}
