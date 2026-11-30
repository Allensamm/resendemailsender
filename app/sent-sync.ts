"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { mailboxFetch } from './mailbox';
import { onInboxChange } from './replies/read-state';
import type { Receipt } from './receipts';
import type { SentPage, SyncedReceipt } from '../lib/sent-history';
export { mergeSent } from "./merge-sent.ts";
import { mergeSent } from "./merge-sent.ts";
export async function fetchSentBody(id:string,signal?:AbortSignal):Promise<SyncedReceipt> {
 const response=await mailboxFetch('/api/replies?view=sent&id='+encodeURIComponent(id),{cache:'no-store',signal});
 const data=await response.json();if(!response.ok)throw Error((data as {error?:string}).error || 'Could not load sent message.');
 return data as SyncedReceipt;
}
const empty:Receipt[]=[];
export function useSentSync(local:Receipt[]=empty) {
 const [messages,setMessages]=useState<Receipt[]>(local);
 const [next,setNext]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[error,setError]=useState('');
 const [synced,setSynced]=useState(false);
 const active=useRef<AbortController|null>(null);
 const generation=useRef(0);
 const paged=useRef(false);
 useEffect(()=>{setMessages(previous=>mergeSent(local,previous));},[local]);
 const refresh=useCallback(async(after?:string)=>{
  if(active.current || document.hidden || !navigator.onLine)return;
  const controller=new AbortController(); active.current=controller;
  const version=generation.current;
  if(after)paged.current=true;
  setBusy(true);setError('');
  try{
   let cursor=after;const seen=new Set<string>();
   // Skip other mailboxes' empty pages without hiding the rest of this mailbox's history.
   do{
    const response=await mailboxFetch('/api/replies?view=sent'+(cursor?'&after='+encodeURIComponent(cursor):''),{cache:'no-store',signal:controller.signal});
    const data=await response.json() as SentPage & {error?:string};
    if(controller.signal.aborted || generation.current!==version)return;
    if(!response.ok){if(response.status===401){setLocked(true);setMessages([]);setSynced(false);}throw Error(data.error || 'Could not sync sent mail.');}
    setLocked(false);setSynced(true);setMessages(previous=>mergeSent(previous,data.messages));
    setNext(previous=>after || !paged.current ? data.next : previous);
    if(data.messages.length || !data.next)break;
    if(seen.has(data.next))throw Error('Could not advance sent history. Please refresh.');
    seen.add(data.next);cursor=data.next;
    await new Promise(resolve=>setTimeout(resolve,650));
   }while(!controller.signal.aborted);
  }catch(cause){if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Could not sync sent mail.');}
  finally{if(active.current===controller){active.current=null;setBusy(false);}}
 },[]);
 useEffect(()=>{
  const reset=()=>{generation.current++;paged.current=false;active.current?.abort();active.current=null;setMessages([]);setNext(null);setSynced(false);setBusy(false);};
  const resume=()=>{if(!document.hidden)void refresh();};
  const off=onInboxChange(change=>{if(change==='lock'){reset();setLocked(true);}if(change==='unlock'){reset();setLocked(false);void refresh();}});
  void refresh();const timer=setInterval(resume,30000);
  window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
  return()=>{off();clearInterval(timer);active.current?.abort();window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
 },[refresh]);
 return {messages,setMessages,next,busy,locked,error,synced,refresh};
}
