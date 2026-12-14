import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_sessions.sql','utf8'))
globalThis.env={PRESENTER_EMAIL:'host@test.invalid',DB:{prepare(q){let s=db.prepare(q);return {bind(...p){this.p=p;return this},first(k){let r=s.get(...this.p||[]);return k?r?.[k]:r},run(){return s.run(...this.p||[])},all(){return {results:s.all(...this.p||[])}}}}}}
let src=readFileSync('app/api/verification.ts','utf8')+'\n'+readFileSync('app/shared.ts','utf8')+'\n'+readFileSync('app/api/route.ts','utf8').replace(/^import .*$/gm,'').replace('import.meta.env.DEV','false')
let {POST,first,second}=await import('data:text/javascript,'+encodeURIComponent(stripTypeScriptTypes(src)))
const call=async(action,id,more={},host=true)=>(await POST(new Request('http://localhost/api',{method:'POST',headers:{'x-pulse':'1',...(host?{'oai-authenticated-user-email':env.PRESENTER_EMAIL}:{})},body:JSON.stringify({action,id,...more})}))).json()
// Run with Node 22.13+ (use --experimental-strip-types on Node 22.13).
const student = {voter:crypto.randomUUID(),answers:[1,2]}
const room = () => call("join","live",student,false)
assert.deepEqual(await room(),{state:"waiting"})
await call("read")
const [two,one] = (await call("history")).list
assert.equal(one.data.chapter,"Chapter 1")
await call("start",one.id)
assert.equal((await room()).id,one.id)
assert.ok((await call("start",two.id)).error)
assert.equal((await room()).id,one.id)
for (const action of ["start","close","history","read","create"]) {
  assert.deepEqual(await call(action,one.id,student,false),{login:true})
}
assert.equal((await call("vote",one.id,student,false)).done,true)
assert.equal((await room()).done,true)
await call("vote",one.id,student,false)
assert.equal((await call("close",one.id)).n,1)
assert.deepEqual(await room(),{state:"waiting"})
await call("start",two.id)
const next=await room()
assert.equal(next.id,two.id)
assert.equal(next.done,false)
assert.deepEqual(next.data.qs,second.qs)
assert.equal(next.counts,undefined)
assert.equal(next.data.takeaway,undefined)
await call("vote",one.id,{...student,voter:crypto.randomUUID()},false)
assert.equal((await call("read",two.id)).n,0)
assert.equal((await call("read",one.id)).n,1)
await call("vote",two.id,{...student,answers:[0,1]},false)
assert.deepEqual((await call("close",two.id)).counts,[[1,0,0],[0,1,0]])
assert.deepEqual((await call("read",one.id)).counts,[[0,1,0],[0,0,1]])
assert.deepEqual(await room(),{state:"waiting"})
console.log("Single-link chapter cycle passed")
