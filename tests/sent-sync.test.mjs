import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readReplies} from '../lib/read-replies.ts';
import {mergeSent} from '../app/merge-sent.ts';
const id='ab5eaa10-55aa-4e3a-a59a-0728a4f66ad5',other='c86ecfd1-3b68-4b77-ab05-4fdcb37c0569';
const base={id,from:'Design <design@example.org>',to:['one@example.net'],cc:null,bcc:null,subject:'From Claude',created_at:'2026-11-30T12:00:00Z',message_id:'<sent@example.org>',last_event:'delivered',scheduled_at:null};
const req=(query='',password='private')=>new Request('https://example.org/api/replies?view=sent'+query,{headers:{authorization:'Bearer '+password}});
const settings=(key)=>({password:'private',apiKey:key,sender:'design@example.org',mailbox:'design@example.org'});
test('sent sync works with no browser receipts, scopes by mailbox and keeps raw-page cursor',async t=>{
 const urls=[];t.mock.method(globalThis,'fetch',async url=>{urls.push(String(url));return Response.json({data:[base,{...base,id:other,from:'samantha@example.org'}],has_more:true});});
 const response=await readReplies(req(),settings('list-test'));const page=await response.json();
 assert.equal(response.status,200);assert.equal(page.messages.length,1);assert.equal(page.messages[0].subject,'From Claude');assert.equal(page.messages[0].bodyLoaded,false);assert.equal(page.messages[0].messageId,'<sent@example.org>');assert.equal(page.next,other);assert.equal(urls.length,1);assert.match(urls[0],/limit=100/);assert.match(response.headers.get('cache-control'),/no-store/);
 await readReplies(req('&after='+other),settings('list-test'));assert.match(urls[1],new RegExp('after='+other));
});
test('sent body retrieval is authenticated, mailbox-scoped and preserves full content',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({...base,text:'Complete message',html:'<p>Complete message</p>'});});
 assert.equal((await readReplies(req('&id='+id,'wrong'),settings('detail-test'))).status,401);assert.equal(calls,0);
 const detail=await(await readReplies(req('&id='+id),settings('detail-test'))).json();assert.equal(detail.message,'Complete message');assert.equal(detail.bodyLoaded,true);
 const denied=await readReplies(req('&id='+id),{...settings('detail-test'),sender:'allen@example.org'});assert.equal(denied.status,404);
 assert.equal((await readReplies(req('&id=invalid'),settings('detail-test'))).status,400);
});
test('short-lived sent cache coalesces concurrent reads but isolates accounts and cursors',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;await new Promise(resolve=>setTimeout(resolve,5));return Response.json({data:[base],has_more:false});});
 await Promise.all([readReplies(req(),settings('cache-test')),readReplies(req(),settings('cache-test'))]);assert.equal(calls,1);
 await readReplies(req(),settings('different-account'));assert.equal(calls,2);
 await readReplies(req('&after='+other),settings('cache-test'));assert.equal(calls,3);
});
test('failed provider requests remain retryable rather than poisoning cache',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return calls===1?Response.json({name:'rate_limit_exceeded',message:'Rate limit',statusCode:429},{status:429}):Response.json({data:[base],has_more:false});});
 assert.equal((await readReplies(req(),settings('retry-test'))).status,429);assert.equal((await readReplies(req(),settings('retry-test'))).status,200);assert.equal(calls,2);
});
test('metadata refresh deduplicates receipts and preserves loaded bodies; provider body does not duplicate signature',()=>{
 const local={id,at:base.created_at,from:base.from,to:'one@example.net',cc:'',bcc:'',subject:'old',message:'draft',signature:{name:'Samantha'}};
 const meta={...local,subject:'From Claude',message:'',signature:undefined,remote:true,bodyLoaded:false,lastEvent:'delivered'};
 const merged=mergeSent([local],[meta]);assert.equal(merged.length,1);assert.equal(merged[0].message,'draft');assert.equal(merged[0].subject,'From Claude');
 const loaded=mergeSent(merged,[{...meta,bodyLoaded:true,message:'Full message plus signature'}]);assert.equal(loaded[0].signature,undefined);
 assert.equal(mergeSent(loaded,[meta])[0].message,'Full message plus signature');
});
test('synced sent attachments are scoped and download through the protected endpoint',async t=>{
 const fileId='d86ecfd1-3b68-4b77-ab05-4fdcb37c0569';let downloads=0;
 t.mock.method(globalThis,'fetch',async url=>{
  const value=String(url);
  if(value.startsWith('https://outbound-cdn.resend.com/')){downloads++;return new Response('file bytes');}
  if(value.endsWith('/attachments/'+fileId))return Response.json({id:fileId,filename:'notes.txt',content_type:'text/plain',size:10,download_url:'https://outbound-cdn.resend.com/file'});
  if(value.includes('/attachments'))return Response.json({data:[{id:fileId,filename:'notes.txt',content_type:'text/plain',size:10}],has_more:false});
  return Response.json({...base,text:'Body',html:null});
 });
 const files=await(await readReplies(req('&id='+id+'&files=1'),settings('files-test'))).json();assert.equal(files.files[0].filename,'notes.txt');assert.equal(files.files[0].download_url,undefined);
 const response=await readReplies(req('&id='+id+'&attachment='+fileId),settings('files-test'));assert.equal(await response.text(),'file bytes');assert.match(response.headers.get('content-disposition'),/^attachment/);assert.equal(downloads,1);
 const denied=await readReplies(req('&id='+id+'&attachment='+fileId),{...settings('files-test'),sender:'other@example.org'});assert.equal(denied.status,404);assert.equal(downloads,1);
});
