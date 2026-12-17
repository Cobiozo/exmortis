// Exmortis Studio: original EQApp WebRTC engine, isolated room access and server-generated ICE.
import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, rpc, clientIp } from "../_shared/supabase.ts";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:cors});
const STUN=[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}];
const str=(v:unknown,n=200)=>String(v??"").trim().slice(0,n);
const uuid=(v:unknown)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(v));
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const turnUrl=(v:unknown)=>str(v,200).replace(/^turns?:/i,"");
const allowedRelay=(v:string)=>/^[a-z0-9.-]+\.expressturn\.com:\d{1,5}$/i.test(v)&&Number(v.split(":").at(-1))>0&&Number(v.split(":").at(-1))<=65535;
async function config(base:any) {
 return (await runSql(base,"select enabled,turn_url,turns_url,username,credential,shared_secret from public.studio_turn_configuration where id=true",true))[0]||{};
}
async function ice(base:any,identity:string) {
 const c=await config(base);
 if(!c.enabled||!allowedRelay(c.turn_url)||!allowedRelay(c.turns_url))return {iceServers:STUN,turnEnabled:false,iceExpiresAt:null};
 let username=c.username,credential=c.credential;
 let expiresAt:number|null=null, url=c.turn_url;
 if(c.shared_secret){
  // ExpressTURN shared-secret configuration, short-lived HMAC credentials. Secret never leaves the server.
  expiresAt=Math.floor(Date.now()/1000)+3600;
  username=expiresAt+":"+identity;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(c.shared_secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  credential=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(username)))));
  url=url.replace(/:3478$/,":3480");
 }
 if(!username||!credential)return {iceServers:STUN,turnEnabled:false,iceExpiresAt:null};
 const iceServers=[...STUN,{urls:"turn:"+url,username,credential},{urls:"turn:"+url+"?transport=tcp",username,credential},
  {urls:"turns:"+c.turns_url,username,credential}];
 return {iceServers,turnEnabled:true,iceExpiresAt:expiresAt};
}
function eventState(ev:any) {
 if(ev.status==="Odwołane")return "odwolane";
 if(ev.format!=="Online")return "stacjonarne";
 const start=Date.parse(ev.start_datetime),now=Date.now();
 return now<start-(Number(ev.open_minutes??15))*60000?"przed":now>start+(Number(ev.duration_minutes||60)+30)*60000?"po":"otwarte";
}
async function eventBySlug(base:any,slug:string) {
 return (await runSql(base,`select id,title,slug,short_path,status,format,price,start_datetime,duration_minutes,open_minutes,recording_url,recording_until from public.events where slug=${escStr(slug)} or short_path=${escStr(slug)} order by (slug=${escStr(slug)}) desc limit 1`,true))[0];
}
async function reg(base:any,ev:any,b:any,me:any) {
 const t=str(b.t,64).toLowerCase(),email=str(b.email,200).toLowerCase();
 const clauses:string[]=[];
 if(/^[a-f0-9]{24}$/.test(t))clauses.push(`left(encode(sha256(convert_to('join:'||cancel_token,'UTF8')),'hex'),24)=${escStr(t)}`);
 // Verified account keeps access to its own registrations. Free events preserve the original email gate.
 if(me?.email)clauses.push(`lower(email)=${escStr(String(me.email).toLowerCase())}`);
 if(!Number(ev.price)&&email.includes("@"))clauses.push(`lower(email)=${escStr(email)}`);
 if(!clauses.length)return null;
 return (await runSql(base,`select id,first_name,cancel_token from public.registrations where event_id=${escStr(ev.id)} and status in ('Zapisany','Obecny') and (${clauses.join(" or ")}) limit 1`,true))[0];
}
async function limitAccess(base:any,req:Request,ev:string){
 const key=await sha(clientIp(req)+":"+ev);
 const result=await runSql(base,`insert into public.studio_access_attempts(key) values(${escStr(key)}) on conflict(key) do update set attempts=case when studio_access_attempts.at<now()-interval '10 minutes' then 1 else studio_access_attempts.attempts+1 end,at=case when studio_access_attempts.at<now()-interval '10 minutes' then now() else studio_access_attempts.at end returning attempts`,true);
 return Number(result[0]?.attempts||0)<=40;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json({error:"Metoda niedozwolona"},405);
 try{
  const raw=await req.text();if(raw.length>150000)return json({error:"Zbyt duże żądanie"},413);
  const b=JSON.parse(raw);const action=str(b.action,40);
  const base=createClientFromRequest(req);
  // High-frequency exchange authenticates opaque room tokens against the service-only table.
  if(action==="exchange"||action==="ice"){
   if(!/^[a-f0-9]{64}$/.test(String(b.session)))return json({error:"Brak sesji pokoju"},401);
   const hash=await sha(b.session);
   if(action==="exchange")return json(await rpc(base,"studio_exchange",{p_hash:hash,p_body:b.payload||{}}));
   const row=(await runSql(base,`select s.user_id from public.studio_room_sessions s join public.video_rooms r on r.id=s.room_id where s.token_hash=${escStr(hash)} and not s.revoked and s.admitted and s.expires_at>now() and r.status<>'ended'`,true))[0];
   if(!row)return json({error:"Brak dostępu do pokoju"},403);
   return json(await ice(base,row.user_id));
  }
  const me=await base.auth.me().catch(()=>null);
  const admin=me?.role==="admin";
  if(action.startsWith("turn_")){
   if(!admin)return json({error:"Brak uprawnień administratora"},403);
   if(action==="turn_get"){
    const c=await config(base);
    return json({enabled:!!c.enabled,turn_url:c.turn_url||"",turns_url:c.turns_url||"",username:c.username||"",has_credential:!!c.credential,has_secret:!!c.shared_secret});
   }
   if(action==="turn_save"){
    const old=await config(base);const enabled=b.enabled===true;
    const url=turnUrl(b.turn_url),tls=turnUrl(b.turns_url);const user=str(b.username,200);
    const secret=b.clear_secret===true?"":str(b.shared_secret,4096)||old.shared_secret||"";
    const cred=b.clear_credential===true?"":str(b.credential,4096)||old.credential||"";
    if(enabled&&(!allowedRelay(url)||!allowedRelay(tls)||(!secret&&(!user||!cred))))return json({error:"Podaj adresy relay ExpressTURN i sekret współdzielony lub login i hasło."},400);
    await runSql(base,`insert into public.studio_turn_configuration(id,enabled,turn_url,turns_url,username,credential,shared_secret) values(true,${enabled},${escStr(url)},${escStr(tls)},${escStr(user)},${escStr(cred)},${escStr(secret)}) on conflict(id) do update set enabled=excluded.enabled,turn_url=excluded.turn_url,turns_url=excluded.turns_url,username=excluded.username,credential=excluded.credential,shared_secret=excluded.shared_secret,updated_at=now()`);
    return json({ok:true});
   }
   if(action==="turn_test")return json(await ice(base,String(me.id)));
   return json({error:"Nieznana operacja"},400);
  }
  if(action==="admin_events"){
   if(!admin)return json({error:"Brak uprawnień"},403);
   return json({items:await runSql(base,"select e.id,e.title,e.slug,e.start_datetime,e.status,r.status as room_status,r.room_type as mode from public.events e left join public.video_rooms r on r.event_id=e.id where e.format='Online' and e.status<>'Odwołane' order by e.start_datetime desc limit 150",true)});
  }
  if(!["access","join","host"].includes(action))return json({error:"Nieznana operacja"},400);
  const ev=await eventBySlug(base,str(b.slug));
  if(!ev||(!admin&&!["Opublikowane","Odwołane"].includes(ev.status)))return json({error:"Nie znaleziono spotkania"},404);
  const state=eventState(ev);
  const info={title:ev.title,slug:ev.slug,short_path:ev.short_path,start_datetime:ev.start_datetime,duration_minutes:ev.duration_minutes,open_minutes:Number(ev.open_minutes??15),state,studio:true};
  // Preview is still admin-only; it cannot grant a guest access to a closed meeting.
  if(action==="access"&&(state!=="otwarte"||ev.format!=="Online"))return json({...info,recording_in_account:state==="po"&&!!ev.recording_url&&Date.parse(ev.recording_until)>Date.now()});
  if(action!=="host"&&state!=="otwarte")return json({error:"Pokój nie jest otwarty"},403);
  let registration:any=null;
  if(action==="host"){
   if(!admin||!uuid(me?.id)||ev.format!=="Online"||ev.status==="Odwołane")return json({error:"Brak uprawnień prowadzącego"},403);
  }else if(!admin){
   if(!await limitAccess(base,req,ev.id))return json({...info,need:true,error:"Zbyt wiele prób, spróbuj za kilka minut."},action==="access"?200:429);
   registration=await reg(base,ev,b,me);
   if(!registration)return json({...info,need:true,token_only:Number(ev.price)>0,error:"Nie znaleziono aktywnego zapisu. Użyj osobistego linku z wiadomości e-mail."},action==="access"?200:403);
  }
  const ok_token=registration?.cancel_token?(await sha("join:"+registration.cancel_token)).slice(0,24):null;
  if(action==="access")return json({...info,need:false,ok_token});
  let room=(await runSql(base,`select id,status,room_name,host_user_id,room_type from public.video_rooms where event_id=${escStr(ev.id)}`,true))[0];
  if(action==="host"){
   if(room&&room.host_user_id!==me.id)return json({error:"Pokój ma już innego prowadzącego."},409);
   const mode=b.mode==="meeting"?"webinar":"broadcast";
   const cap=Math.min(100,Math.max(2,Number(b.capacity)||30));
   if(room?.status==="ended")return json({error:"Spotkanie zostało zakończone. Utwórz nowe wydarzenie."},409);
   if(!room){
    // Concurrent host attempts cannot create duplicate rooms.
    await runSql(base,`insert into public.video_rooms(event_id,room_name,host_user_id,room_type,max_participants,enable_lobby,enable_recording,status) values(${escStr(ev.id)},${escStr("exmortis:"+ev.id)},${escStr(me.id)}::uuid,${escStr(mode)},${Math.trunc(cap)},${b.lobby!==false},true,'waiting') on conflict(event_id) do nothing`);
    room=(await runSql(base,`select id,status,room_name,host_user_id,room_type from public.video_rooms where event_id=${escStr(ev.id)}`,true))[0];
   }
  }
  if(!room)return json({...info,waiting:true});
  if(room.status==="ended")return json({error:"Spotkanie zakończone"},410);
  // Administrator joins as a host only through the host action and only for their own room.
  if(action==="join"&&!registration&&admin){
   if(room.host_user_id!==me.id)return json({error:"Otwórz pokój z panelu administratora."},403);
  }
  const host=action==="host"||(admin&&room.host_user_id===me.id);
  const secret=token(),uid=crypto.randomUUID();
  const result=await rpc(base,"studio_join_session",{p_room:room.id,p_user:uid,p_hash:await sha(secret),p_reg:registration?.id||null,p_admin:host?me.id:null,p_name:host?str(me.full_name,100)||"Prowadzący":str(registration?.first_name,100)||"Uczestnik"});
  return json({...result,title:ev.title,session:secret,...(result.admitted?await ice(base,uid):{iceServers:STUN,turnEnabled:false})});
 }catch(e){
  const msg=String(e?.message||e);
  if(msg.includes("ROOM_FULL"))return json({error:"Pokój jest pełny."},409);
  if(msg.includes("ROOM_CLOSED"))return json({error:"Spotkanie zakończone."},410);
  if(msg.includes("FORBIDDEN"))return json({error:"Brak uprawnień."},403);
  console.error("studioRoom:",msg.slice(0,160).replace(/\$q[^$]*\$.*?\$q[^$]*\$/g,"[redacted]"));
  return json({error:"Nie udało się wykonać operacji w Studio."},500);
 }
});
