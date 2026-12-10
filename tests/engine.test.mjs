import {test} from 'node:test'
import assert from 'node:assert/strict'
import {runTeam,talk} from '../lib/engine.mjs'
delete process.env.DAYTONA_API_KEY
delete process.env.OPENAI_API_KEY
const team=['Node','Mochi','Pixel'].map((name,id)=>({name,id}))
test('real results and role handoffs',async()=>{
  const events=[]
  const r=await runTeam({team,onEvent:async e=>events.push(e)})
  assert.equal(r.mode,'Local · rules')
  assert.equal(r.cases.filter(c=>c.before===c.expected).length,2)
  assert.equal(r.cases.filter(c=>c.after===c.expected).length,4)
  assert.deepEqual(events.map(e=>[e.botId,e.step]),[[0,'diagnose'],[1,'code'],[2,'test'],[2,'review']])
  assert.notEqual(r.before,r.after)
})
test('audience case runs both versions without interpreting input as code',async()=>{
  const candidate="');process.exit(1)//"
  const {cases,after}=await runTeam({team,extra:{ids:['A','A','A'],candidate,limit:3}})
  assert.deepEqual(cases.at(-1),{name:'Audience case',before:false,after:true,expected:true})
  assert.ok(!after.includes(candidate))
  await assert.rejects(runTeam({team,extra:{ids:['a'],candidate,limit:0}}))
})
test('local chat gives specific advice',async()=>{
  assert.match(await talk({bot:team[0],message:'what about duplicate tabs?'}),/Set/)
})
test('failed model requests give honest fallback',async t=>{
  process.env.OPENAI_API_KEY='test-only'
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')})
  try {assert.equal((await runTeam({team})).mode,'Local · rules')}
  finally {delete process.env.OPENAI_API_KEY}
})
test('review text cannot override a failing test',async t=>{
  process.env.OPENAI_API_KEY='test-only'
  const answers=['bad input','{"allowReturning":false,"countUnique":false}','looks fine']
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({output:[{content:[{type:'output_text',text:answers.shift()}]}]})}))
  try {
    const r=await runTeam({team})
    assert.match(r.summary,/Needs work/)
    assert.equal(r.cases.filter(c=>c.expected===c.after).length,2)
  } finally {delete process.env.OPENAI_API_KEY}
})

test('Daytona transport mock executes the actual isolated worker and reads its generated files', async t=>{
  const {Daytona}=await import('@daytona/sdk')
  const {mkdtemp,readFile,writeFile,rm}=await import('node:fs/promises')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {execFileSync}=await import('node:child_process')
  const cwd=await mkdtemp(join(tmpdir(),'supabots-test-'))
  const original=Object.getOwnPropertyDescriptor(Daytona.prototype,'v0')
  let closed=false, calls=0
  const fake={
    fs:{uploadFile:(buf,path)=>writeFile(join(cwd,path),buf)},
    process:{executeCommand:async(cmd,_,env)=>{
      calls++
      assert.equal(cmd,'node workshop.cjs')
      return {exitCode:0,result:execFileSync(process.execPath,['workshop.cjs'],{cwd,env,encoding:'utf8'})}
    }},
    delete:async()=>{closed=true}
  }
  t.after(async()=>{
    Object.defineProperty(Daytona.prototype,'v0',original)
    delete process.env.DAYTONA_API_KEY
    await rm(cwd,{recursive:true,force:true})
  })
  Object.defineProperty(Daytona.prototype,'v0',{configurable:true,get(){return {create:async()=>fake}}})
  process.env.DAYTONA_API_KEY='test-only'
  const r=await runTeam({team,extra:{ids:['Y','Y'],candidate:'Y',limit:1}})
  assert.equal(r.mode,'Daytona · rules')
  assert.equal(calls,4)
  assert.equal(closed,true)
  assert.equal(r.cases.filter(c=>c.after===c.expected).length,5)
  assert.equal(await readFile(join(cwd,'patched.cjs'),'utf8'),'module.exports = '+r.after)
})
