"use client";
import { useEffect, useRef, useState } from 'react';
import { mailboxFetch } from './mailbox';
import { ReceivedAttachments } from './replies/received-attachments';
import type { ReceivedFile } from '../lib/read-replies';
import { splitChatText } from './replies/chat-text';
import { fetchSentBody } from './sent-sync';
import { MessageContent } from './rich-composer';
import { SignaturePreview } from './email-signature';
import type { Receipt } from './receipts';
export function SyncedMessage({receipt,onLoaded,chat=false}:{receipt:Receipt;chat?:boolean;onLoaded?:(receipt:Receipt)=>void}) {
 const [body,setBody]=useState<Receipt|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const callback=useRef(onLoaded);callback.current=onLoaded;
 useEffect(()=>{
  if(!receipt.remote || receipt.bodyLoaded)return;
  const controller=new AbortController();setError('');
  fetchSentBody(receipt.id,controller.signal).then(value=>{if(!controller.signal.aborted){setBody(value);callback.current?.(value);}}).catch(cause=>{if(!controller.signal.aborted)setError(cause.message);});
  return()=>controller.abort();
 },[receipt.id,receipt.remote,receipt.bodyLoaded,attempt]);
 const value=body || receipt;
 return <>
  {receipt.remote && !value.bodyLoaded && !receipt.message && !receipt.messageHtml && <p role="status">{error || 'Loading message from Resend…'}</p>}
  {error && <button type="button" className="inbox-control" onClick={()=>setAttempt(value=>value+1)}>Retry loading message</button>}
  <MessageContent text={chat ? splitChatText(value.message).text : value.message} html={chat && value.message ? undefined : value.messageHtml}/>
  {value.attachmentNames?.map((name,index)=><small key={index}>Attachment: {name}</small>)}
  <SignaturePreview signature={value.signature}/>
  {receipt.remote && <SentFiles id={receipt.id}/>}
 </>;
}

function SentFiles({id}:{id:string}){
 const [files,setFiles]=useState<ReceivedFile[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(){setBusy(true);setError('');try{
  const response=await mailboxFetch('/api/replies?view=sent&files=1&id='+encodeURIComponent(id),{cache:'no-store'});
  const data=await response.json() as {files:ReceivedFile[];error?:string;hasMore?:boolean};
  if(!response.ok)throw Error(data.error || 'Could not load attachments.');setFiles(data.files);
  if(data.hasMore)setError('Showing the first 100 attachments. Open Resend for additional attachments.');
 }catch(cause){setError(cause instanceof Error?cause.message:'Could not load attachments.');}finally{setBusy(false);}}
 return <div>{files ? files.length ? <ReceivedAttachments files={files} messageId={id} sent/> : <small>No attachments.</small> : <button type="button" className="inbox-control" disabled={busy} onClick={()=>void load()}>{busy?'Loading attachments…':'Show attachments'}</button>}{error && <p role="alert">{error}</p>}</div>;
}
