import {verification} from "./verification"
import {env} from 'cloudflare:workers'
import {first,second} from '../shared'
declare global {namespace Cloudflare {interface Env {DB:D1Database;PRESENTER_EMAIL?:string}}}
export const dynamic="force-dynamic"
const send=(data:any,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
export async function POST(req:Request){
 if(req.headers.get("x-pulse")!=="1")return send({},403)
 const {action,id,data,voter,answers}=await req.json() as any
 const db=env.DB, sql=(q:string,...args:any[])=>db.prepare(q).bind(...args)
 const host=import.meta.env.DEV||!!env.PRESENTER_EMAIL&&req.headers.get("oai-authenticated-user-email")?.toLowerCase()===env.PRESENTER_EMAIL.toLowerCase()
 const join=action==="join"||action==="vote"
 if(!host&&!join)return send({login:true})
 if(!join){
   const gate=await verification(req,env,action,data)
   if(gate)return gate
   if(action==="sendCode"||action==="verifyCode")return send({accepted:true})
 }
 // A shared audience link follows only the current live survey. Votes always
 // carry the exact session ID shown on the phone, even during a chapter change.
 if (action === "join" && id === "live") {
   if (typeof voter !== "string" || !/^[a-f0-9-]{36}$/.test(voter)) return send({},400)
   const current = await sql(
     `SELECT id, data, EXISTS(SELECT 1 FROM votes v WHERE v.session=s.id AND v.voter=?) AS done
      FROM sessions s WHERE state='live' ORDER BY created DESC, rowid DESC LIMIT 1`, voter
   ).first<{id:string,data:string,done:number}>()
   if (!current) return send({state:"waiting"})
   const {chapter,title,prompt,qs} = JSON.parse(current.data)
   return send({id:current.id,state:"live",done:!!current.done,
     data:current.done ? {chapter,title} : {chapter,title,prompt,qs}})
 }
 const create=async(d:any,initial=false)=>{
 const key=crypto.randomUUID()
 await sql("INSERT INTO sessions(id,data,created) SELECT ?,?,?"+(initial?" WHERE NOT EXISTS(SELECT 1 FROM sessions)":""),key,JSON.stringify(d),Date.now()).run()
 return key}
 if(action==="history")return send({list:(await db.prepare("SELECT id,data,state,created,(SELECT count(*) FROM votes WHERE session=s.id) n FROM sessions s ORDER BY created DESC, rowid DESC").all()).results.map((r:any)=>({...r,data:JSON.parse(r.data)}))})
 let key=id
 if(action==="create"||action==="edit"){
 const ok=(s:any)=>typeof s==="string"&&s.trim()&&s.length<=1000
 if(!ok(data?.chapter)||!ok(data.title)||!ok(data.prompt)||!Array.isArray(data.qs)||!data.qs.length||data.qs.length>12||!data.qs.every((q:any)=>ok(q.title)&&ok(q.body)&&ok(q.a)))return send({error:"Please complete all fields."},400)
 if(action==="edit"){
   const updated=await sql("UPDATE sessions SET data=? WHERE id=? AND state='ready' RETURNING id",JSON.stringify(data),id).first()
   if(!updated)return send({error:"Only surveys that have not started can be edited."},409)
 }else key=await create(data)
 }
 if (!key && !join) {
   await create(first, true)
   // Seed once for both existing and new presenters. Keep each session's QR link and votes.
   await sql(
     `INSERT INTO sessions(id,data,created)
      SELECT ?,?,? WHERE NOT EXISTS (
        SELECT 1 FROM sessions WHERE json_extract(data, '$.template') = ?
      )`,
     crypto.randomUUID(), JSON.stringify(second), Date.now(), second.template
   ).run()
   key = await db.prepare(
     "SELECT id FROM sessions ORDER BY (state='live') DESC, created DESC, rowid DESC LIMIT 1"
   ).first("id")
 }
 if(!key||typeof key!=="string")return send({error:"Invalid survey link."},404)
 if (action === "start") {
   await sql(`UPDATE sessions SET state='live' WHERE id=? AND state='ready'
     AND NOT EXISTS (SELECT 1 FROM sessions WHERE state='live')`, key).run()
 }
 if (action === "close") {
   await sql("UPDATE sessions SET state='closed' WHERE id=? AND state='live'",key).run()
 }
 const row=await sql("SELECT * FROM sessions WHERE id=?",key).first<any>()
 if(!row)return send({error:"Survey not found."},404)
 if (action==="start" && row.state==="ready") {
   return send({error:"Another survey is live. Open Sessions, select the live survey and close voting first."},409)
 }
 const d=JSON.parse(row.data)
 if(join){
 if(!/^[a-f0-9-]{36}$/.test(voter))return send({},400)
 if(action==="vote"){
 if(!Array.isArray(answers)||answers.length!==d.qs.length||!answers.every((a:number)=>[0,1,2].includes(a)))return send({},400)
 await sql("INSERT OR IGNORE INTO votes SELECT id,?,? FROM sessions WHERE id=? AND state='live'",voter,JSON.stringify(answers),key).run()}
 return send({id:key,state:row.state,data:row.state==="live"?d:{chapter:d.chapter,title:d.title},done:!!await sql("SELECT 1 FROM votes WHERE session=? AND voter=?",key,voter).first()})}
 const n=await sql("SELECT count(*) n FROM votes WHERE session=?",key).first("n")
 const counts=d.qs.map(()=>[0,0,0])
 if(row.state==="closed")for(const v of (await sql("SELECT answers,count(*) n FROM votes WHERE session=? GROUP BY answers",key).all<any>()).results)JSON.parse(v.answers).forEach((a:number,i:number)=>counts[i][a]+=v.n)
 return send({...row,data:d,n,counts})
}
