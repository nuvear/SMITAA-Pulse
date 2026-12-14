declare global {
  namespace Cloudflare {
    interface Env {
      ADMIN_TEST_PIN?:string
      ADMIN_EMAIL?:string
      ADMIN_MOBILE?:string
      RESEND_API_KEY?:string
      RESEND_FROM?:string
      TWILIO_ACCOUNT_SID?:string
      TWILIO_AUTH_TOKEN?:string
      TWILIO_FROM?:string
    }
  }
}
const cookieName="__Host-smitaa-check"
async function digest(value:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")
}
function codeValue(){
  const a=new Uint32Array(1)
  do {crypto.getRandomValues(a)} while(a[0]>=4294000000)
  return String(a[0]%1000000).padStart(6,"0")
}
async function deliver(e:Cloudflare.Env,code:string){
  const text="Your SMITAA Pulse admin code is "+code+". It expires in 5 minutes. Do not share it."
  const result=await Promise.allSettled([
    fetch("https://api.resend.com/emails",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(9000),
      headers:{Authorization:"Bearer "+e.RESEND_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({from:e.RESEND_FROM,to:[e.ADMIN_EMAIL],subject:"SMITAA Pulse verification",text})
    }),
    fetch("https://api.twilio.com/2010-04-01/Accounts/"+encodeURIComponent(e.TWILIO_ACCOUNT_SID!)+"/Messages.json",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(9000),
      headers:{Authorization:"Basic "+btoa(e.TWILIO_ACCOUNT_SID+":"+e.TWILIO_AUTH_TOKEN)},
      body:new URLSearchParams({From:e.TWILIO_FROM!,To:e.ADMIN_MOBILE!,Body:text})
    })
  ])
  return result.every(r=>r.status==="fulfilled" && r.value.ok)
}
// Only called after Sites has authenticated the configured presenter.
export async function verification(req:Request,e:Cloudflare.Env,action:string,input:any){
  const email=!!(e.ADMIN_EMAIL && e.RESEND_FROM && e.RESEND_API_KEY)
  const sms=!!(e.ADMIN_MOBILE && e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_FROM)
  const configured=email && sms
  const testing=!!(!configured && e.ADMIN_EMAIL && e.ADMIN_MOBILE && /^\d{4}$/.test(e.ADMIN_TEST_PIN||""))
  const status={email,sms,configured,testing}
  const mode=testing?"test":"delivery"
  function response(data:any,token?:string){
    const headers=new Headers({"Cache-Control":"private, no-store"})
    if(token!==undefined)headers.set("Set-Cookie",cookieName+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+(token?28800:0))
    return Response.json(data,{headers})
  }
  const owner=req.headers.get("oai-authenticated-user-id")
  const raw=req.headers.get("cookie")?.split(/;\s*/).find(k=>k.startsWith(cookieName+"="))?.slice(cookieName.length+1)
  const now=Date.now()
  const sql=(q:string,...a:any[])=>e.DB.prepare(q).bind(...a)
  if(action==="logout"){
    if(owner && raw)await sql("UPDATE admin_checks SET verified=NULL,digest=NULL WHERE owner=? AND (verified=? OR challenge=?)",owner,await digest(JSON.stringify([owner,mode,e.ADMIN_EMAIL,e.ADMIN_MOBILE,raw])),await digest(raw)).run()
    return response({signedOut:true},"")
  }
  if(!configured && !testing){
    if(action==="security")return response(status)
    if(action==="sendCode"||action==="verifyCode")return response({error:"Delivery setup is incomplete."})
    return null
  }
  if(!owner)return response({login:true})
  const binding=await digest(JSON.stringify([owner,mode,e.ADMIN_EMAIL,e.ADMIN_MOBILE,raw]))
  const verified=raw && await sql("SELECT 1 FROM admin_checks WHERE owner=? AND verified=? AND expires>?",owner,binding,now).first()
  if(verified)return action==="security"?response(status):null
  const challenge=await digest(raw||"")
  if(action==="sendCode"){
    const id=String(input?.identifier||"").trim().toLowerCase()
    if(id!==e.ADMIN_EMAIL!.toLowerCase() && id.replace(/[ ()-]/g,"")!==e.ADMIN_MOBILE)
      return response({verify:true,error:"Use the registered email or mobile number with country code."})
    const token=crypto.randomUUID()
    const key=await digest(token)
    const claimed=await sql(`INSERT INTO admin_checks(owner,challenge,issued,attempts) VALUES(?,?,?,0)
      ON CONFLICT(owner) DO UPDATE SET challenge=excluded.challenge,issued=excluded.issued,attempts=0,digest=NULL
      WHERE admin_checks.issued<=? RETURNING owner`,owner,key,now,now-60000).first()
    if(!claimed)return response({verify:true,error:"Wait one minute between code requests."})
    const code=testing?e.ADMIN_TEST_PIN!:codeValue()
    if(!testing && !await deliver(e,code))return response({verify:true,error:"Both delivery services must accept the code. This code is invalid. Try again in a minute."})
    await sql("UPDATE admin_checks SET digest=? WHERE owner=? AND challenge=?",await digest(token+":"+code),owner,key).run()
    return response({verify:true,sent:true},token)
  }
  if(action==="verifyCode"){
    const code=String(input?.code||"")
    if(!raw || !(testing?/^\d{4}$/:/^\d{6}$/).test(code))return response({verify:true,error:"Enter the code in the same browser."})
    const hash=await digest(raw+":"+code)
    const token=crypto.randomUUID()
    const proof=await digest(JSON.stringify([owner,mode,e.ADMIN_EMAIL,e.ADMIN_MOBILE,token]))
    const row=await sql(`UPDATE admin_checks SET attempts=attempts+1,
      verified=CASE WHEN digest=? THEN ? ELSE verified END,
      expires=CASE WHEN digest=? THEN ? ELSE expires END,
      digest=CASE WHEN digest=? THEN NULL ELSE digest END
      WHERE owner=? AND challenge=? AND attempts<5 AND issued>? AND digest IS NOT NULL RETURNING verified`,
      hash,proof,hash,now+28800000,hash,owner,challenge,now-300000).first<{verified:string}>()
    if(row?.verified===proof)return response({accepted:true},token)
    return response({verify:true,error:"Incorrect or expired code. Request another after five attempts."})
  }
  return response({verify:true,testing})
}
