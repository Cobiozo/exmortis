export interface RoomSignal {
  id: string;
  room_id: string;
  from_user_id: string;
  to_user_id: string | null;
  signal_type: "offer" | "answer" | "ice-candidate" | "join" | "leave" | "end_meeting";
  signal_data: Record<string, any>;
  created_at: string;
}

export interface RoomParticipant {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  is_host: boolean;
  is_muted: boolean;
  is_video_off: boolean;
  is_screen_sharing: boolean;
  joined_at: string;
  last_ping_at: string;
  is_speaker?: boolean | null;
  is_kicked?: boolean | null;
  chat_muted?: boolean | null;
  /** Raised hand, visible to the host and in the allowed people list. */
  hand_raised?: boolean | null;
  /** Partner side of the room (host, moderator, admin, leader, partner); set by the database. */
  is_staff?: boolean | null;
}

import { useState, useRef, useEffect, useCallback } from "react";
import { studioCall } from "@/api/studioRoom";

// Original engine signal/participant contract; transport is an authenticated
// batched exchange for Exmortis accounts AND guests with personal event links.
export function useRoomSignaling({ session, enabled, onSignal, onClosed, idleMs }: {
  session: string; enabled: boolean; idleMs?: { current: number };
  onSignal: (signal:RoomSignal)=>Promise<void>|void; onClosed: (reason:string)=>void;
}) {
  const [snapshot,setSnapshot]=useState<any>({participants:[],lobby:[],messages:[],admitted:false});
  const [isConnected,setConnected]=useState(false);
  const [error,setError]=useState("");
  const outgoing=useRef<any[]>([]), chat=useRef<any[]>([]), ack=useRef<string[]>([]);
  const seen=useRef(new Set<string>());
  const pendingStatus=useRef<Record<string,boolean>>({});
  const callbacks=useRef({onSignal,onClosed});
  callbacks.current={onSignal,onClosed};
  const wake=useRef<()=>void>(()=>{});
  const sendSignal=useCallback(async (signal_type:RoomSignal["signal_type"],signal_data:Record<string,any>,to_user_id?:string)=>{
    if(!session)return false;
    outgoing.current.push({id:crypto.randomUUID(),signal_type,signal_data,to_user_id:to_user_id||null});
    wake.current();
    return true;
  },[session]);
  const updateParticipantStatus=useCallback((status:Record<string,boolean>)=>{
    pendingStatus.current={...pendingStatus.current,...status};wake.current();
  },[]);
  const sendChat=useCallback((content:string,type="chat")=>{
    if(!content.trim())return null;
    const id=crypto.randomUUID();
    chat.current.push({id,content:content.trim().slice(0,2000),type});wake.current();
    return id;
  },[]);
  // EXLIVE v2: treść sceny (slajdy, YouTube, tablica) przychodzi tylko po zmianie wersji — przy wielu widzach
  // odpowiedź na zapytanie zostaje mała. Ostatnią znaną treść trzymamy tutaj i dokładamy do snapshotu.
  const contentRef=useRef<{v:number;value:any}>({v:-1,value:null});
  const action=useCallback(async(action:string,params:Record<string,any>={})=>{
    const data=await studioCall("exchange",{session,payload:{action,...params}});
    if(data.closed)callbacks.current.onClosed(data.reason||"Spotkanie zakończone.");
    else wake.current();
    return data;
  },[session]);
  useEffect(()=>{
    if(!enabled||!session)return;
    let active=true,busy=false,closed=false,timer:ReturnType<typeof setTimeout>;
    let failures=0;
    const schedule=(delay:number)=>{clearTimeout(timer);if(active&&!closed)timer=setTimeout(tick,delay);};
    async function tick(){
      if(!active||busy||closed)return;
      busy=true;
      let n=Math.min(16,outgoing.current.length); while(n>1&&JSON.stringify(outgoing.current.slice(0,n)).length>90000)n--;
      const batch=outgoing.current.slice(0,n),messages=chat.current.slice(0,5),acks=ack.current.slice(0,500);
      const status=pendingStatus.current;
      try{
        const data=await studioCall("exchange",{session,payload:{action:"poll",outgoing:batch,chat:messages,acks,status,content_v:contentRef.current.v}});
        if(!active)return;
        if(data.closed){closed=true;setConnected(false);callbacks.current.onClosed(data.reason||"Spotkanie zakończone.");return;}
        if(typeof data.content_v==="number"&&data.content_v!==contentRef.current.v)contentRef.current={v:data.content_v,value:data.content??null};
        setSnapshot({...data,content:contentRef.current.value});setConnected(true);setError("");failures=0;
        if(data.admitted){
          outgoing.current.splice(0,batch.length);chat.current.splice(0,messages.length);ack.current.splice(0,acks.length);
          for(const [key,value] of Object.entries(status))if(pendingStatus.current[key]===value)delete pendingStatus.current[key];
          for(const signal of data.signals||[]){
            if(seen.current.has(signal.id))continue;
            try{await callbacks.current.onSignal(signal);seen.current.add(signal.id);ack.current.push(signal.id);}
            catch(e){console.warn("Studio signal processing",e);}
          }
          if(seen.current.size>10000)seen.current=new Set(ack.current);
        }
      }catch(e:any){
        if(!active)return;setConnected(false);failures++;setError(e.message||"Ponawianie połączenia");
      }finally{
        busy=false;
        if(active&&!closed)schedule(failures?Math.min(8000,500*2**Math.min(failures,4)):outgoing.current.length?80:(idleMs?.current||750));
      }
    }
    wake.current=()=>{if(!busy)schedule(20);};
    tick();
    return()=>{active=false;clearTimeout(timer);wake.current=()=>{};};
  },[session,enabled]);
  return {snapshot,isConnected,error,sendSignal,updateParticipantStatus,sendChat,action};
}
