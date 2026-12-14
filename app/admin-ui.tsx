"use client"
import {useEffect,useState} from "react"
import {ShieldCheck,Radio,ClipboardList,ChartColumn,Plus,LogOut,Monitor,Search,Pencil,Copy,Mail,Smartphone,KeyRound,Download,Users} from "lucide-react"
import {options} from "./shared"

async function request(action:string,data?:any){
 const response=await fetch("/api",{method:"POST",headers:{"Content-Type":"application/json","x-pulse":"1"},body:JSON.stringify({action,data}),signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error("Please try again.")
 return await response.json() as any
}
export function SignIn({verify,testing}:{verify:boolean,testing:boolean}){
 const [identifier,setIdentifier]=useState(""),[code,setCode]=useState(""),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[err,setErr]=useState("")
 async function submit(check:boolean){
   setBusy(true);setErr("")
   try{
     const r=await request(check?"verifyCode":"sendCode",check?{code}:{identifier})
     if(r.accepted||r.login){location.reload();return}
     if(r.sent){setSent(true);setCode("")}
     else setErr(r.error||"Please try again.")
   }catch{setErr("Could not reach the service. Please try again.")}
   finally{setBusy(false)}
 }
 return <main className="access"><article>
 <i><ShieldCheck/></i><small>SMITAA Pulse</small><h1>{verify?(sent?"Enter your code":"Verify your identity"):"Admin sign-in"}</h1>
 {!verify?<><p>Sign in with the presenter account to manage surveys and view results.</p>
 <a className="primary" href="/signin-with-chatgpt?return_to=%2Fadmin" target="_top">Sign in with ChatGPT</a>
 <a className="student" href="/?join=live">Join as an attendee</a></>:
 <form onSubmit={e=>{e.preventDefault();submit(sent)}}>
 {testing&&<small className="testMode">Test mode · Delivery off</small>}
 <p>{testing?(sent?"Enter your four-digit test code. No email or SMS was sent.":"Enter your registered email or mobile number with country code. You’ll use your fixed test code on the next screen."):sent?"Use the same six-digit code from either message within five minutes.":"Enter your registered email or mobile number. We’ll send one code to both your email and phone."}</p>
 {sent?<label>Verification code<input required inputMode="numeric" type={testing?"password":"text"} pattern={testing?"[0-9]{4}":"[0-9]{6}"} maxLength={testing?4:6} autoComplete={testing?"off":"one-time-code"} value={code} onChange={e=>setCode(e.target.value)}/></label>:<label>Email or mobile number<input required autoComplete="username" placeholder="Email or +65 mobile number" value={identifier} onChange={e=>setIdentifier(e.target.value)}/></label>}
 {err&&<p role="alert">{err}</p>}
 <button className="primary" disabled={busy}>{busy?"Please wait…":sent?"Verify and continue":testing?"Continue":"Send code"}</button>
 {sent&&testing&&<button type="button" onClick={()=>{setSent(false);setCode("");setErr("")}}>Change email or number</button>}
 {sent&&!testing&&<button type="button" disabled={busy} onClick={()=>submit(false)}>Resend code</button>}
 <a className="student" href="/signout-with-chatgpt?return_to=%2Fadmin" target="_top">Use another account</a></form>}
 </article></main>
}
export function exportResults(s:any){
 const rows=[["Chapter","Survey","Question","Choice","Answer","Responses","Total","Percent"]]
 s.data.qs.forEach((q:any,i:number)=>options(q.a).forEach((a,j)=>{
 const n=s.counts[i][j]
 rows.push([s.data.chapter,s.data.title,q.title,"ABC"[j],a,n,s.n,s.n?(100*n/s.n).toFixed(1):"0"])
 }))
 const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}))
 link.download="Pulse-"+s.id+".csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
export function Dashboard({show,edit,qr}:{show:(id:string)=>void,edit:(session?:any,duplicate?:boolean)=>void,qr:()=>void}){
 const [filter,select]=useState("all"),[query,search]=useState(""),[list,update]=useState<any[]>([]),[sec,status]=useState<any>(),[error,fail]=useState("")
 useEffect(()=>{
 let active=true,pending=false
 async function load(){
 if(pending||document.hidden)return
 pending=true
 try{
 const [h,a]=await Promise.all([request("history"),request("security")])
 if(!active)return
 if(h.login||h.verify||a.login||a.verify){location.reload();return}
 update(h.list);status(a);fail("")
 }catch{if(active)fail("Connection interrupted. Retrying…")}
 finally{pending=false}
 }
 load()
 const t=setInterval(load,6000)
 return ()=>{active=false;clearInterval(t)}
 },[])
 const live=list.find(x=>x.state==="live")
 const items=list.filter(x=>(filter==="all"||x.state===filter)&&[x.data.chapter,x.data.title,...x.data.qs.map((q:any)=>q.title)].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
 const labels:Record<string,string>={ready:"Ready",live:"Live",closed:"Completed"}
 return <main className="admin">
 <div className="adminhead"><div><small>Presenter workspace</small><h1>{filter==="access"?"Account access":"Survey dashboard"}</h1></div>
 <button onClick={()=>{select(filter==="access"?"all":"access");search("")}}>{filter==="access"?<ClipboardList/>:<ShieldCheck/>}{filter==="access"?"Surveys":"Account"}</button>
 <button className="primary" onClick={()=>edit()}><Plus/>New survey</button></div>
 {error&&<p role="alert">{error}</p>}
 {!sec?<p>Loading workspace…</p>:filter==="access"?<article className="settings">
 <h2>Admin verification</h2><p>{sec.testing?"Test mode is active. A four-digit test code follows presenter sign-in. Email and SMS delivery are off.":sec.configured?"Sign in with the presenter account, then verify with the same code sent to both channels.":"Your presenter account is active. One-time codes will be required once both delivery services are configured."}</p>
 {[[KeyRound,"Presenter sign-in","ChatGPT"],[Mail,"Email · Resend",sec.email?"Configured":"Setup required"],[Smartphone,"SMS · Twilio",sec.sms?"Configured":"Setup required"]].map(([Icon,name,value]:any)=><div className="service" key={name}><Icon/>{name}<b>{value}</b></div>)}
 {!sec.configured&&<details><summary>Delivery setup</summary><p>Configure the following private site environment variables and redeploy. Use an authorised email sender and an SMS sender enabled for Singapore.</p>
 <p><b>Email</b> · RESEND_API_KEY, RESEND_FROM</p><p><b>SMS</b> · TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM</p></details>}
 <button onClick={async()=>{try{await request("logout")}finally{location.assign("/signout-with-chatgpt?return_to=%2Fadmin")}}}><LogOut/>Sign out</button>
 </article>:<>
 <div className="summaryGrid">
 {["ready","live","closed"].map((key,i)=>{const Icon=[ClipboardList,Radio,ChartColumn][i];return <button key={key} aria-pressed={filter===key} onClick={()=>select(filter===key?"all":key)}><i><Icon/></i><div>{labels[key]}<strong>{list.filter(x=>x.state===key).length}</strong></div></button>})}
 </div>
 <div className="room"><div><h2>{live?live.data.chapter+" is live":"One QR code for every chapter"}</h2><p>{live?live.n+" responses so far":"Attendees scan once and keep the same tab open."}</p></div>
 {live&&<button onClick={()=>show(live.id)}><Monitor/>Present</button>}<button onClick={qr}>Audience QR</button></div>
 <div className="toolbar"><h2>{filter==="all"?"All surveys":labels[filter]}</h2>{filter!=="all"&&<button onClick={()=>select("all")}>Show all</button>}<label><Search/><input aria-label="Search surveys" placeholder="Search surveys" value={query} onChange={e=>search(e.target.value)}/></label></div>
 <article className="registry">{items.map(x=><div className="entry" key={x.id}><div className="summaryTitle"><strong>{x.data.chapter} · {x.data.title}</strong><p>{x.data.qs[0].title}</p><span>{new Date(x.created).toLocaleString()} · {x.data.qs.length} question{x.data.qs.length===1?"":"s"}</span></div>
 <span className={"state "+x.state}>{labels[x.state]}</span><span className="count"><Users size={17}/>{x.n}</span>
 <div className="tools">{x.state==="ready"&&<button title="Edit survey" aria-label="Edit survey" onClick={()=>edit(x)}><Pencil/></button>}<button title="Duplicate survey" aria-label="Duplicate survey" onClick={()=>edit(x,true)}><Copy/></button><button onClick={()=>show(x.id)}>{x.state==="closed"?"Results":x.state==="live"?"Present":"Open"}</button></div></div>)}
 {!items.length&&<p>No matching surveys.</p>}</article></>}
 </main>
}
