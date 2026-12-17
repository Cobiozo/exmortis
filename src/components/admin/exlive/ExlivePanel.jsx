import React,{useEffect,useState} from "react";
import { studioCall } from "@/api/studioRoom";
import StudioRoom from "@/components/studio/StudioRoom";
import { useAuth } from "@/lib/AuthContext";
import { Radio,CalendarDays,RefreshCw } from "lucide-react";
export default function ExlivePanel(){
 const {user}=useAuth();
 const [items,setItems]=useState([]),[selected,setSelected]=useState(""),[mode,setMode]=useState("broadcast"),[lobby,setLobby]=useState(true),[capacity,setCapacity]=useState(30);
 const [initial,setInitial]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const load=()=>{setLoading(true);studioCall("admin_events").then(d=>setItems(d.items||[])).catch(e=>setError(e.message)).finally(()=>setLoading(false));};
 useEffect(()=>{if(user?.role==="admin")load()},[user?.role]);
 const start=async()=>{setBusy(true);setError("");try{const data=await studioCall("host",{slug:selected,mode,lobby,capacity});setInitial(data);}catch(e){setError(e.message);}finally{setBusy(false);}};
 if(user?.role!=="admin")return <p>EXLIVE jest dostępne dla administratora.</p>;
 if(initial)return <StudioRoom key={initial.session} initial={initial} onExit={()=>{setInitial(null);load();}}/>;
 return <div className="space-y-5">
  <header className="flex items-start gap-3"><Radio className="gold-text mt-1"/><div><h2 className="relic-heading text-2xl">EXLIVE</h2><p className="text-sm text-foreground/60">Webinary i spotkania online w EXMORTIS. Odliczanie, przerwę i zakończenie przygotujesz w <a className="underline" href="/admin/studio">Studiu spotkań</a>.</p></div></header>
  <div className="border hairline p-5 space-y-4 max-w-3xl">
   <label className="block text-sm" htmlFor="studio-event"><CalendarDays className="inline mr-2" size={16}/> Wydarzenie</label>
   <div className="flex gap-2"><select id="studio-event" className="bg-[#0C0C0D] text-[#F5EFE1] border hairline p-3 w-full" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">{loading?"Wczytuję spotkania…":"Wybierz spotkanie"}</option>{items.map(ev=><option key={ev.id} value={ev.slug} disabled={ev.room_status==="ended"}>{ev.title} · {ev.start_datetime?new Date(ev.start_datetime).toLocaleString("pl-PL"):"bez daty"} {ev.room_status==="live"?"(na żywo)":ev.room_status==="ended"?"(zakończone)":""}</option>)}</select><button className="btn-ghost" onClick={load} aria-label="Odśwież"><RefreshCw size={17}/></button></div>
   <fieldset className="space-y-2"><legend className="text-sm mb-2">Tryb pokoju</legend><label className="flex gap-2 items-center"><input type="radio" name="studio-mode" checked={mode==="broadcast"} onChange={()=>setMode("broadcast")}/> Webinar – prowadzący i widzowie</label><label className="flex gap-2 items-center"><input type="radio" name="studio-mode" checked={mode==="meeting"} onChange={()=>setMode("meeting")}/> Spotkanie – kamera i mikrofon uczestników</label></fieldset>
   <label className="flex gap-2 items-center"><input type="checkbox" checked={lobby} onChange={e=>setLobby(e.target.checked)}/> Poczekalnia z ręcznym wpuszczaniem</label>
   <label className="block">Limit jednoczesnych uczestników <input type="number" min="2" max="100" value={capacity} onChange={e=>setCapacity(e.target.value)} className="bg-transparent border hairline p-2 ml-2 w-24"/></label>
   {error&&<p role="alert" className="text-red-400">{error}</p>}
   <button className="btn-relic" disabled={!selected||busy} onClick={start}>{busy?"Łączenie…":"Otwórz pokój prowadzącego"}</button>
  </div>
 </div>;
}
