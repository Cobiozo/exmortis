import React,{useEffect,useState} from "react";
import { Server,Save,CheckCircle } from "lucide-react";
import { studioCall } from "@/api/studioRoom";
const input="w-full bg-transparent border hairline px-3 py-2 text-sm focus:outline-none focus:border-[#C9A24A]";
export default function ExpressTurnSettings(){
 const [cfg,setCfg]=useState({enabled:false,turn_url:"",turns_url:"",username:"",credential:"",shared_secret:"",has_secret:false,has_credential:false});
 const [busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
 const set=(key,value)=>setCfg(p=>({...p,[key]:value}));
 const load=async()=>{try{const data=await studioCall("turn_get");setCfg({...data,credential:"",shared_secret:""});setLoaded(true);}catch(e){setError(e.message);}};
 useEffect(()=>{load()},[]);
 const save=async e=>{e.preventDefault();setBusy(true);setSuccess("");setError("");try{await studioCall("turn_save",cfg);setSuccess("Zapisano konfigurację ExpressTURN.");await load();}catch(e){setError(e.message);}finally{setBusy(false);}};
 const test=async()=>{setBusy(true);setSuccess("");setError("");let pc;
  try{
   const data=await studioCall("turn_test");if(!data.turnEnabled)throw new Error("ExpressTURN nie jest włączony lub konfiguracja jest niepełna.");
   pc=new RTCPeerConnection({iceServers:data.iceServers,iceTransportPolicy:"relay"});
   pc.createDataChannel("test");
   const result=new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(new Error("Brak kandydata relay w ciągu 12 sekund.")),12000);
    pc.onicecandidate=e=>{if(e.candidate?.type==="relay"||e.candidate?.candidate.includes(" typ relay ")){clearTimeout(timer);resolve(true);}else if(!e.candidate){clearTimeout(timer);reject(new Error("Serwer nie zwrócił kandydata relay."));}};
   });
   await pc.setLocalDescription(await pc.createOffer());await result;setSuccess("ExpressTURN działa — przeglądarka uzyskała kandydata relay.");
  }catch(e){setError(e.message);}finally{pc?.close();setBusy(false);}
 };
 return <section className="border hairline p-6 md:p-8 lg:col-span-2">
  <div className="flex items-center gap-3 mb-4"><Server className="gold-text" size={20}/><h2 className="relic-heading text-xl">ExpressTURN</h2></div>
  <p className="text-sm text-foreground/60 mb-4">Konfiguracja serwerów przekaźnikowych dla spotkań WebRTC. Sekret współdzielony pozostaje na serwerze; uczestnicy otrzymują czasowe dane połączenia.</p>
  <form onSubmit={save} className="space-y-4">
   <label className="flex items-center gap-3"><input type="checkbox" checked={cfg.enabled} onChange={e=>set("enabled",e.target.checked)}/> Włącz ExpressTURN</label>
   <div className="grid md:grid-cols-2 gap-4">
    <label className="text-sm">Adres TURN (UDP / TCP)<input className={input} placeholder="relayXX.expressturn.com:3478" value={cfg.turn_url} onChange={e=>set("turn_url",e.target.value)}/></label>
    <label className="text-sm">Adres TURNS (TLS)<input className={input} placeholder="relayXX.expressturn.com:5349" value={cfg.turns_url} onChange={e=>set("turns_url",e.target.value)}/></label>
    <label className="text-sm">Sekret współdzielony (zalecane)<input className={input} type="password" autoComplete="new-password" placeholder={cfg.has_secret?"Zapisano — puste zachowa sekret":"Wprowadź sekret"} value={cfg.shared_secret} onChange={e=>set("shared_secret",e.target.value)}/></label>
    <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={!!cfg.clear_secret} onChange={e=>set("clear_secret",e.target.checked)}/> Usuń zapisany sekret</label>
    <label className="text-sm">Login (tryb stałych danych)<input className={input} value={cfg.username} onChange={e=>set("username",e.target.value)}/></label>
    <label className="text-sm">Hasło (tryb stałych danych)<input className={input} type="password" autoComplete="new-password" placeholder={cfg.has_credential?"Zapisano — puste zachowa hasło":"Wprowadź hasło"} value={cfg.credential} onChange={e=>set("credential",e.target.value)}/></label>
   </div>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!cfg.clear_credential} onChange={e=>set("clear_credential",e.target.checked)}/> Usuń zapisane hasło</label>
   <div className="flex gap-3 flex-wrap"><button type="submit" className="btn-relic" disabled={busy||!loaded}><Save className="inline mr-2" size={16}/> Zapisz</button><button type="button" className="btn-ghost" disabled={busy||!loaded} onClick={test}><CheckCircle className="inline mr-2" size={16}/> Test połączenia</button></div>
   {error&&<p role="alert" className="text-red-400">{error}</p>}{success&&<p role="status" className="gold-text">{success}</p>}
  </form>
 </section>;
}
