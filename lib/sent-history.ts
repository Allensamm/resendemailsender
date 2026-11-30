import { convert } from 'html-to-text';
import { createHash } from 'node:crypto';
import { Resend, type ListEmail, type GetEmailResponseSuccess } from 'resend';
import type { Receipt } from '../app/receipts';

export type SyncedReceipt = Receipt & { remote: true; messageId?: string; lastEvent: string; bodyLoaded: boolean };
export type SentPage = { messages: SyncedReceipt[]; next: string | null };
const address = (value: string) => (value.match(/<([^<>]+)>\s*$/)?.[1] || value).trim().toLowerCase();
function record(email: ListEmail | GetEmailResponseSuccess): SyncedReceipt {
  const detail = 'text' in email;
  const raw = (email.message_id || '').trim();
  return { id: email.id, from: email.from, to: email.to.join(', '), cc: (email.cc || []).join(', '), bcc: (email.bcc || []).join(', '),
    subject: email.subject, at: new Date(email.created_at).toISOString(), message: detail ? email.text || convert(email.html || '', {wordwrap:false,selectors:[{selector:'img',format:'skip'},{selector:'a',options:{ignoreHref:true}}]}) : '',
    ...(detail && email.html ? {messageHtml: email.html} : {}),
    ...(email.scheduled_at ? {scheduledAt:new Date(email.scheduled_at).toISOString()} : {}), canceled:email.last_event === 'canceled',
    remote:true, lastEvent:email.last_event, bodyLoaded:detail,
    ...(raw ? {messageId:raw.startsWith('<') ? raw : '<'+raw+'>'} : {}) };
}
// Bounded, short-lived private server cache; authorization runs before this module.
const cache = new Map<string, { expires: number; value: Promise<SentPage | SyncedReceipt> }>();
export async function sentHistory(apiKey: string, sender: string, after?: string, id?: string): Promise<SentPage | SyncedReceipt> {
  const key = createHash('sha256').update(apiKey).digest('hex') + ':' + address(sender) + ':' + (id ? 'id:'+id : 'page:'+(after || ''));
  const hit=cache.get(key); if(hit && hit.expires>Date.now()) return hit.value;
  const value=(async()=>{
    const resend=new Resend(apiKey), options={signal:AbortSignal.timeout(12000)};
    if(id){
      const {data,error}=await resend.emails.get(id,options);
      if(error) throw Object.assign(new Error(error.message),{status:error.statusCode});
      if(data.id!==id || address(data.from)!==address(sender)) throw Object.assign(new Error('Message not found in this mailbox.'),{status:404});
      return record(data);
    }
    const {data,error}=await resend.emails.list({limit:100,...(after?{after}:{})},options);
    if(error) throw Object.assign(new Error(error.message),{status:error.statusCode});
    return {messages:data.data.filter(email=>address(email.from)===address(sender)).map(record),next:data.has_more ? data.data.at(-1)?.id || null : null};
  })();
  if(cache.size>=100) cache.delete(cache.keys().next().value!);
  cache.set(key,{expires:Date.now()+(id?30000:8000),value});
  try{return await value;}catch(error){cache.delete(key);throw error;}
}
