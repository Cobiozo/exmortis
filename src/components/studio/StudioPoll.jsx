import React,{useState} from "react";
export default function StudioPoll({poll,host,action,control,primary}) {
 const [question,setQuestion]=useState(""),[options,setOptions]=useState(["",""]),[compose,setCompose]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const submit=async(name,body)=>{setBusy(true);setError("");try{await action(name,body);return true;}catch(e){setError(e.message);return false;}finally{setBusy(false);}};
 const input="w-full bg-black p-2 rounded border border-white/20 text-sm";
 const create=async e=>{e.preventDefault();if(await submit("poll_start",{question,options:options.map(s=>s.trim()).filter(Boolean)})){setCompose(false);setQuestion("");setOptions(["",""]);}};
 return <div className="space-y-3">
  {error&&<p role="alert" className="text-red-300">{error}</p>}
  {host&&(compose||!poll)?<form className="space-y-2" onSubmit={create}>
   <label className="block text-sm">Pytanie<input className={input} value={question} onChange={e=>setQuestion(e.target.value)} maxLength={300} required/></label>
   {options.map((v,i)=><label className="block text-sm" key={i}>Odpowiedź {i+1}<input className={input} value={v} maxLength={200} onChange={e=>setOptions(a=>a.map((item,j)=>j===i?e.target.value:item))}/></label>)}
   {options.length<6&&<button type="button" className={control} onClick={()=>setOptions(a=>[...a,""])}>Dodaj odpowiedź</button>}
   <button className={primary} disabled={busy||!question.trim()||options.filter(x=>x.trim()).length<2}>Uruchom ankietę</button>
   {poll&&<button className={control} type="button" onClick={()=>setCompose(false)}>Anuluj</button>}
  </form>:poll?<><h3 className="font-semibold">{poll.question}</h3>
   {poll.options.map((v,i)=><button key={i} className={(poll.my_vote===i?primary:control)+" !block w-full text-left"} disabled={busy||!poll.is_active||poll.my_vote!==null||host} onClick={()=>submit("poll_vote",{poll_id:poll.id,option:i})}>
    <div className="flex items-center justify-between gap-2"><span>{v}</span>{poll.percents&&<span>{poll.percents[i]}%</span>}</div>
    {poll.percents&&<div className="h-1 rounded bg-white/10 mt-2"><div className="h-full bg-[#C9A24A]" style={{width:poll.percents[i]+"%"}}/></div>}
    {host&&poll.counts&&<div className="text-xs opacity-70">Głosy: {poll.counts[i]}</div>}
   </button>)}
   <p className="text-xs opacity-70">{poll.is_active?(poll.my_vote!==null?"Głos zapisany.":host?"Ankieta aktywna":"Wybierz odpowiedź."):"Ankieta zakończona."}{host&&poll.total!==null?" Łącznie: "+poll.total:""}</p>
   {host&&poll.is_active&&<button className={control} disabled={busy} onClick={()=>submit("poll_end",{poll_id:poll.id})}>Zakończ ankietę</button>}
   {host&&<button className={primary} disabled={busy} onClick={()=>setCompose(true)}>Nowa ankieta</button>}
  </>:<p className="text-sm opacity-70">Nie ma aktywnej ankiety.</p>}
 </div>;
}
