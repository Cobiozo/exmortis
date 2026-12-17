import React,{useState,useRef,useEffect,useCallback,useMemo} from "react";
import { Mic,MicOff,Video,VideoOff,MonitorUp,MonitorOff,PhoneOff,Hand,Users,MessageCircle,Radio,Crown,RefreshCw,Maximize2 } from "lucide-react";
import { useWebRTCPeer, DEFAULT_VIDEO_RESOLUTION, HD_VIDEO_RESOLUTION } from "@/hooks/useWebRTCPeer";
import { useRoomSignaling } from "@/hooks/useRoomSignaling";
import { useDeviceInfo } from "@/hooks/useDeviceInfo";
import { useMultiVoiceActivity } from "@/hooks/useVoiceActivity";
import { useCameraBackground } from "@/hooks/useCameraBackground";
import StudioPoll from "./StudioPoll";
import { useSceneBridge, SceneHostBar, SceneView, CtaHostForm, CtaView } from "./StudioScene";
import LobbyCheck from "./LobbyCheck";
import useLobbyAlert from "./useLobbyAlert";
import { studioCall } from "@/api/studioRoom";

const control="inline-flex items-center gap-2 justify-center min-h-11 rounded-md border border-white/15 bg-[#1a1a1b] px-3 py-2 text-sm text-[#F5EFE1] hover:border-[#C9A24A] disabled:opacity-40";
const primary=control+" border-[#C9A24A] text-[#E6C57C]";
const danger=control+" border-red-800 text-red-300";
const noStreams={};
function VideoTile({stream,name,local=false,off=false,muted=false,share=false,speaking=false}){
 const ref=useRef(null);const [blocked,setBlocked]=useState(false);
 const play=useCallback(()=>{const el=ref.current;if(el){el.play().then(()=>setBlocked(false)).catch(()=>setBlocked(true));}},[]);
 useEffect(()=>{const el=ref.current;if(!el)return;el.srcObject=stream||null;if(stream)play();return()=>{el.srcObject=null;};},[stream,play]);
 useEffect(()=>{const fn=()=>{if(document.visibilityState==="visible")play()};document.addEventListener("visibilitychange",fn);return()=>document.removeEventListener("visibilitychange",fn)},[play]);
 return <div className={`relative overflow-hidden rounded-lg bg-[#151515] border ${speaking?"border-emerald-500":"border-white/10"} aspect-video min-w-0`}>
  <video ref={ref} autoPlay playsInline muted={local} className={`h-full w-full object-contain ${off?"opacity-0":""}`} />
  {(!stream||off)&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pointer-events-none"><div className="rounded-full w-14 h-14 grid place-content-center bg-[#292420] text-[#E6C57C] text-xl">{name?.slice(0,2).toUpperCase()||"?"}</div><span className="text-sm">{name}</span></div>}
  {blocked&&stream&&!local&&<button className={control+" absolute top-2 left-2"} onClick={play}>Włącz dźwięk</button>}
  <div className="absolute bottom-0 inset-x-0 bg-black/70 px-3 py-2 text-xs flex items-center justify-between"><span className="truncate">{share?"Ekran · ":""}{name}{local?" (Ty)":""}</span>{muted?<MicOff size={16}/>:<Mic size={16}/>}</div>
 </div>;
}
export default function StudioRoom({initial,onExit}){
 const {session,user_id:userId,room_id:roomId,is_host:isHost,title}=initial;
 const [streams,setStreams]=useState(noStreams),[screens,setScreens]=useState(noStreams);
 const [ice,setIce]=useState({iceServers:initial.iceServers,turnEnabled:initial.turnEnabled,iceExpiresAt:initial.iceExpiresAt});
 const [iceReady,setIceReady]=useState(!!initial.admitted);
 const [closed,setClosed]=useState(""),[note,setNote]=useState(""),[text,setText]=useState(""),[tab,setTab]=useState("people"),[raised,setRaised]=useState(false);
 const [quality,setQuality]=useState(DEFAULT_VIDEO_RESOLUTION),[layout,setLayout]=useState("stage");
 const [busy,setBusy]=useState(false);
 const [recording,setRecording]=useState(false);
 const recorder=useRef(null), recordingStream=useRef(null), active=useRef(true);
 const signalRef=useRef(async()=>{});
 const onSignal=useCallback(s=>signalRef.current(s),[]);
 const onClosed=useCallback(reason=>{setClosed(reason);},[]);
 // Widz webinaru (bez głosu) pyta serwer rzadziej — mniejsze obciążenie przy dużej liczbie osób (EXLIVE, 17.12.2026).
 const idleMs=useRef(750);
 const signaling=useRoomSignaling({session,enabled:!closed,onSignal,onClosed,idleMs});
 const snap=signaling.snapshot, self=snap.participants?.find(p=>p.user_id===userId);
 // Scena Studia spotkań (odliczanie, przerwa, zakończenie) — stan od prowadzącego.
 const bridge=useSceneBridge({isHost,action:signaling.action});
 useLobbyAlert(snap.lobby,isHost);
 const scene=snap.state?.scene;
 const sceneOn=!!(scene?.on&&scene?.live?.on);
 useEffect(()=>{if(snap.poll?.is_active)setTab("poll");},[snap.poll?.id]);
 const canSpeak=isHost||((snap.mode||initial.mode)!=="broadcast")||!!self?.is_speaker;
 idleMs.current=canSpeak?750:2000;
 const permitted=useRef(canSpeak);permitted.current=canSpeak;
 const onStream=useCallback((id,stream)=>setStreams(prev=>({...prev,[id]:stream})),[]);
 const onRemoved=useCallback(id=>setStreams(prev=>{const n={...prev};delete n[id];return n}),[]);
 const onScreen=useCallback((id,stream)=>setScreens(prev=>({...prev,[id]:stream})),[]);
 const removeScreen=useCallback(id=>setScreens(prev=>{const n={...prev};delete n[id];return n}),[]);
 const deviceInfo=useDeviceInfo();
 const peer=useWebRTCPeer({roomId,userId,displayName:self?.display_name||"Ja",isHost,onRemoteStream:onStream,onRemoteStreamRemoved:onRemoved,onRemoteScreenStream:onScreen,onRemoteScreenStreamRemoved:removeScreen,sendSignal:signaling.sendSignal,deviceInfo,videoResolution:quality,iceServers:ice.iceServers});
 const peerRef=useRef(peer);peerRef.current=peer;
 const background=useCameraBackground({stream:peer.localStream,userKey:userId,onTrack:peer.setVideoOverride});
 const [showBackground,setShowBackground]=useState(false);
 const ownInput=useRef(null);
 signalRef.current=async signal=>{
   if(!iceReady||!peerRef.current.isInitialized)throw new Error("Media pending");
   await peerRef.current.handleSignal(signal);
 };
 useEffect(()=>{
   if(!snap.admitted||closed)return;
   let cancelled=false;
   const refresh=async()=>{try{const data=await studioCall("ice",{session});if(!cancelled){setIce(data);setIceReady(true);}}catch(e){if(!cancelled){setNote(e.message);}}};
   if(!iceReady)refresh();
   const id=setInterval(refresh,iceReady?45*60*1000:3000);
   return()=>{cancelled=true;clearInterval(id);};
 },[snap.admitted,session,closed,iceReady]);
 useEffect(()=>{
   if(!iceReady||!snap.admitted||closed)return;
   if(!peerRef.current.isInitialized)peerRef.current.setExistingStream(new MediaStream(),false,false);
 },[iceReady,snap.admitted,closed]);
 // Initiate exactly one side of each pair. A webinar connects the presenter(s) to
 // viewers; a meeting uses a mesh. The migrated peer engine handles glare/recovery.
 const previous=useRef(new Set());
 useEffect(()=>{
   if(!iceReady||!peer.isInitialized||!snap.admitted||closed)return;
   const members=(snap.participants||[]).filter(p=>p.user_id!==userId && ((snap.mode||initial.mode)!=="broadcast"||isHost||self?.is_speaker||p.is_host||p.is_speaker));
   const next=new Set(members.map(p=>p.user_id));
   for(const id of previous.current)if(!next.has(id)){peerRef.current.closePeerConnection(id);onRemoved(id);removeScreen(id);}
   const newMembers=members.filter(p=>!previous.current.has(p.user_id));
   previous.current=next;
   // Presenter/speaker initiates links to viewers. In symmetric calls the higher ID initiates.
   const initiators=newMembers.filter(p=>{
     if((snap.mode||initial.mode)==="broadcast"){
       const mine=isHost||!!self?.is_speaker,theirs=p.is_host||p.is_speaker;
       if(mine!==theirs)return mine;
     }
     return userId>p.user_id;
   });
   if(initiators.length)peerRef.current.connectToParticipants(initiators).catch(console.warn);
 },[snap.participants,snap.admitted,snap.mode,iceReady,peer.isInitialized,closed,userId,isHost,self?.is_speaker,initial.mode,onRemoved,removeScreen]);
 useEffect(()=>{
   if(!snap.admitted||!peer.isInitialized)return;
   signaling.updateParticipantStatus({is_muted:peer.isMuted,is_video_off:peer.isVideoOff,is_screen_sharing:peer.isScreenSharing,hand_raised:raised});
 },[peer.isMuted,peer.isVideoOff,peer.isScreenSharing,peer.isInitialized,snap.admitted,raised,signaling.updateParticipantStatus]);
 useEffect(()=>{
   if(!canSpeak||self?.force_muted){
     if(!peer.isMuted)peerRef.current.toggleMute().catch(console.warn); // sync UI and disable
   }
   if(!canSpeak){
     if(!peer.isVideoOff)peerRef.current.toggleVideo().catch(console.warn);
     if(peer.isScreenSharing)peerRef.current.toggleScreenShare().catch(console.warn);
   }
 },[canSpeak,self?.force_muted]); // server moderation, not participant-controlled
 const cleanup=useCallback(()=>{peerRef.current.cleanup();if(recorder.current?.state==="recording")recorder.current.stop();recordingStream.current?.getTracks().forEach(t=>t.stop());},[]);
 useEffect(()=>{if(closed)cleanup();},[closed,cleanup]);
 useEffect(()=>{active.current=true;return()=>{active.current=false;cleanup();};},[cleanup]);
 const run=async(action,params={})=>{setNote("");try{await signaling.action(action,params);}catch(e){setNote(e.message);}};
 const leave=async()=>{cleanup();await signaling.action("leave").catch(()=>{});onExit();};
 const media=async(kind)=>{
   setNote("");setBusy(true);
   try{await (kind==="mic"?peerRef.current.toggleMute():kind==="cam"?peerRef.current.toggleVideo():peerRef.current.toggleScreenShare());}catch(e){setNote(e.message);}finally{setBusy(false);}
 };
 const record=async()=>{
  if(recording){recorder.current?.stop();return;}
  try{
   if(!window.MediaRecorder||!navigator.mediaDevices?.getDisplayMedia)throw new Error("Nagrywanie ekranu nie jest obsługiwane w tej przeglądarce.");
   const s=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});recordingStream.current=s;
   const rec=new MediaRecorder(s);recorder.current=rec;const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onstop=()=>{const blob=new Blob(chunks,{type:rec.mimeType});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="exmortis-studio-"+Date.now()+(rec.mimeType.includes("mp4")?".mp4":".webm");a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);s.getTracks().forEach(t=>t.stop());setRecording(false);};
   s.getVideoTracks()[0].addEventListener("ended",()=>{if(rec.state==="recording")rec.stop()});
   rec.start(1000);setRecording(true);
  }catch(e){setNote(e.message);}
 };
 const members=(snap.participants||[]).filter(p=>p.user_id!==userId);
 const streamMap=useMemo(()=>new Map(Object.entries(streams)),[streams]);
 const speaking=useMultiVoiceActivity(streamMap);
 const stage=Object.entries(screens).filter(([id])=>members.some(p=>p.user_id===id&&p.is_screen_sharing));
 const showShare=peer.isScreenSharing||stage.length>0;
 if(closed)return <section className="min-h-[65svh] p-8 text-center grid place-content-center gap-5"><h2 className="text-2xl">{closed}</h2><button className={primary} onClick={onExit}>Wróć</button></section>;
 if(!snap.admitted||!iceReady)return <section className="min-h-[65svh] p-8 text-center grid place-content-center gap-5">{sceneOn?<div className="w-full max-w-3xl mx-auto"><SceneView scene={scene}/></div>:<Radio className="mx-auto text-[#C9A24A] animate-pulse"/>}<h2 className="text-2xl">{title}</h2><p>{snap.status==="waiting"?"Poczekalnia — prowadzący jeszcze nie rozpoczął spotkania.":"Oczekiwanie na wpuszczenie do pokoju."}</p>{!isHost&&<LobbyCheck/>}{signaling.error&&<p role="alert">{signaling.error}</p>}<button className={control} onClick={leave}>Opuść poczekalnię</button></section>;
 return <section className="bg-[#0C0C0D] text-[#F5EFE1] min-h-[80svh] rounded-xl border border-white/10 p-3 md:p-5 space-y-4" aria-label="Studio spotkań WebRTC">
  <header className="flex flex-wrap gap-3 items-center justify-between"><div><div className="text-xs uppercase tracking-wider text-[#C9A24A]">Exmortis · Studio spotkań</div><h2 className="text-xl md:text-2xl font-semibold">{title}</h2></div><div className="text-sm text-white/65 flex flex-wrap items-center gap-3"><span>{signaling.isConnected?"● Połączono":"○ Ponawianie"}</span><span>{ice.turnEnabled?"ExpressTURN":"P2P / STUN"}</span><span><Users size={15} className="inline"/> {members.length+1}</span></div></header>
  {note||signaling.error||peer.error?<p className="text-sm text-amber-200" role="status">{note||signaling.error||peer.error}</p>:null}
  <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
   <div className="space-y-3">
    {!isHost&&<CtaView cta={snap.state?.cta}/>}
    {sceneOn&&<SceneView scene={scene} preview={isHost}/>}
    {(!sceneOn||isHost)&&<>
    {showShare&&layout==="stage"&&<div className="grid gap-2">{peer.isScreenSharing&&<VideoTile stream={peer.screenStream} name="Mój ekran" local share/>}{stage.map(([id,s])=><VideoTile key={id} stream={s} name={members.find(p=>p.user_id===id)?.display_name} share/>)}</div>}
    <div className={`grid gap-2 ${layout==="stage"&&showShare?"grid-cols-2 md:grid-cols-3":"grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"}`}>
      {layout==="grid"&&showShare&&<>{peer.isScreenSharing&&<VideoTile stream={peer.screenStream} name="Mój ekran" local share/>}{stage.map(([id,s])=><VideoTile key={"screen"+id} stream={s} name={members.find(p=>p.user_id===id)?.display_name} share/>)}</>}
      {canSpeak&&<VideoTile stream={background.viewStream} name={self?.display_name||"Ja"} local off={peer.isVideoOff} muted={peer.isMuted}/>}
      {members.filter(p=>snap.mode!=="broadcast"||p.is_host||p.is_speaker).map(p=><VideoTile key={p.user_id} stream={streams[p.user_id]} name={p.display_name} off={p.is_video_off} muted={p.is_muted} speaking={speaking?.get?.(p.user_id)}/>)}
      {!canSpeak&&!members.some(p=>p.is_host||p.is_speaker)&&<div className="p-8 text-center">Oczekiwanie na prowadzącego.</div>}
    </div>
    </>}
    <div className="flex flex-wrap gap-2 justify-center">
     {canSpeak&&<><button className={control} onClick={()=>media("mic")} disabled={busy||!!self?.force_muted}>{peer.isMuted?<MicOff size={18}/>:<Mic size={18}/>} Mikrofon</button><button className={control} onClick={()=>media("cam")} disabled={busy}>{peer.isVideoOff?<VideoOff size={18}/>:<Video size={18}/>} Kamera</button><button className={control} onClick={()=>media("screen")} disabled={busy||!navigator.mediaDevices?.getDisplayMedia}>{peer.isScreenSharing?<MonitorOff size={18}/>:<MonitorUp size={18}/>} Ekran</button></>}
     {canSpeak&&background.supported&&<button className={control} onClick={()=>setShowBackground(v=>!v)}>Tło kamery</button>}
     {!isHost&&<button className={raised?primary:control} onClick={()=>setRaised(v=>!v)}><Hand size={18}/> {raised?"Opuść rękę":"Podnieś rękę"}</button>}
     <button className={control} onClick={()=>setLayout(v=>v==="stage"?"grid":"stage")}><Maximize2 size={18}/> Widok</button>
     <button className={control} onClick={()=>members.filter(p=>snap.mode!=="broadcast"||canSpeak||p.is_host||p.is_speaker).forEach(p=>peerRef.current.reconnectToPeer(p.user_id))}><RefreshCw size={17}/> Ponów</button>
     <button className={danger} onClick={leave}><PhoneOff size={17}/> Wyjdź</button>
    </div>
    {showBackground&&canSpeak&&<section className="rounded border border-white/10 p-3 space-y-3">
      <h3 className="text-sm font-semibold">Tło kamery {background.busy?"· przygotowanie…":""}</h3>
      <div className="flex flex-wrap gap-2">
        {[["none","Bez tła"],["blur-light","Lekkie rozmycie"],["blur-strong","Silne rozmycie"]].map(([kind,label])=><button key={kind} className={background.choice.kind===kind?primary:control} onClick={()=>background.choose({kind})}>{label}</button>)}
        {background.presets.map(p=><button key={p.id} className={background.choice.imageId===p.id?primary:control} onClick={()=>background.choose({kind:"image",imageId:p.id})}><img src={p.url} alt="" className="w-10 h-7 rounded object-cover"/>{p.name}</button>)}
        <input hidden ref={ownInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)background.setOwnImage(file);e.target.value="";}}/>
        <button className={control} onClick={()=>ownInput.current?.click()}>Własny obraz</button>
        {background.ownUrl&&<button className={control} onClick={()=>background.choose({kind:"image",imageId:"own"})}>Użyj własnego obrazu</button>}
        {background.ownUrl&&<button className={control} onClick={background.clearOwnImage}>Usuń obraz</button>}
      </div>
    </section>}
    {isHost&&<SceneHostBar bridge={bridge} control={control} primary={primary} onSceneShown={()=>{if(!peerRef.current.isMuted)peerRef.current.toggleMute().catch(console.warn);setNote("Mikrofon wyciszony na czas sceny Studia. Włącz go, gdy zaczniesz mówić.");}}/>}
    {isHost&&<CtaHostForm bridge={bridge} control={control} primary={primary} title={title}/>}
    {isHost&&<div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
     {snap.status==="waiting"&&<button className={primary} onClick={()=>run("start")}><Radio size={17}/> Rozpocznij spotkanie</button>}
     <button className={control} onClick={()=>{const q=quality.width===1280?HD_VIDEO_RESOLUTION:DEFAULT_VIDEO_RESOLUTION;setQuality(q);peerRef.current.changeVideoQuality(q);}}>Jakość: {quality.width===1280?"720p":"1080p"}</button>
     <button className={control} onClick={record}>{recording?"Zakończ nagranie":"Nagraj ekran lokalnie"}</button>
     <button className={danger} onClick={()=>{if(window.confirm("Zakończyć spotkanie dla wszystkich?"))run("end")}}>Zakończ dla wszystkich</button>
    </div>}
   </div>
   <aside className="min-w-0 border border-white/10 rounded-lg p-3">
    <div className="flex gap-2 mb-3"><button className={tab==="people"?primary:control} onClick={()=>setTab("people")}><Users size={15}/> Osoby</button><button className={tab==="chat"?primary:control} onClick={()=>setTab("chat")}><MessageCircle size={15}/> Czat</button><button className={tab==="poll"?primary:control} onClick={()=>setTab("poll")}>Ankieta</button></div>
    {tab==="people"?<div className="space-y-3 max-h-[60svh] overflow-auto">
     {isHost&&snap.lobby?.length>0&&<div className="space-y-2 border-b border-white/10 pb-3"><h3 className="font-semibold text-[#C9A24A]">Poczekalnia ({snap.lobby.length})</h3>{snap.lobby.map(p=><div key={p.user_id} className="flex flex-wrap items-center gap-2 text-sm"><span>{p.display_name}</span><button className={primary} onClick={()=>run("admit",{target:p.user_id})}>Wpuść</button><button className={danger} onClick={()=>run("kick",{target:p.user_id})}>Odrzuć</button></div>)}</div>}
     {(snap.participants||[]).map(p=><div key={p.user_id} className="border-b border-white/10 pb-2 space-y-2"><div className="flex gap-2 items-center text-sm">{p.is_host&&<Crown size={15} className="text-[#C9A24A]"/>}{p.hand_raised&&<Hand size={15} className="text-[#C9A24A]"/>}<span>{p.display_name}{p.user_id===userId?" (Ty)":""}</span>{p.is_muted?<MicOff size={15}/>:<Mic size={15}/>}</div>{isHost&&p.user_id!==userId&&<div className="flex flex-wrap gap-1"><button className={control+" !text-xs"} onClick={()=>run("speaker",{target:p.user_id,value:!p.is_speaker})}>{p.is_speaker?"Odbierz głos":"Udziel głosu"}</button><button className={control+" !text-xs"} onClick={()=>run("force_mute",{target:p.user_id,value:!p.force_muted})}>{p.force_muted?"Zezwól na mikrofon":"Wycisz"}</button><button className={control+" !text-xs"} onClick={()=>run("chat_mute",{target:p.user_id,value:!p.chat_muted})}>{p.chat_muted?"Odblokuj czat":"Wycisz czat"}</button><button className={danger+" !text-xs"} onClick={()=>run("kick",{target:p.user_id})}>Usuń</button></div>}</div>)}
    </div>:tab==="poll"?<StudioPoll poll={snap.poll} host={isHost} action={signaling.action} control={control} primary={primary}/>:<><div className="max-h-[45svh] min-h-44 overflow-auto space-y-3" aria-live="polite">{(snap.messages||[]).map(m=><div key={m.id} className="text-sm break-words"><span className="text-[#C9A24A]">{m.display_name}{m.message_type==="question"?" · pytanie":""}</span><p>{m.content}</p></div>)}</div><form className="mt-3 space-y-2" onSubmit={e=>{e.preventDefault();signaling.sendChat(text);setText("");}}><input className="w-full bg-black border border-white/20 p-2 rounded" aria-label="Wiadomość" placeholder="Napisz wiadomość" value={text} onChange={e=>setText(e.target.value)} maxLength={2000}/><div className="flex gap-2 flex-wrap"><button className={primary} type="submit" disabled={!text.trim()||self?.chat_muted}>Wyślij</button><button className={control} type="button" disabled={!text.trim()||self?.chat_muted} onClick={()=>{signaling.sendChat(text,"question");setText("")}}>Pytanie</button>{["👍","❤️","👏"].map(v=><button type="button" key={v} disabled={self?.chat_muted} className={control} onClick={()=>signaling.sendChat(v,"reaction")}>{v}</button>)}</div></form></>}
   </aside>
  </div>
 </section>;
}
