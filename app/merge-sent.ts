import type { Receipt } from "./receipts";
export function mergeSent(current: Receipt[], incoming: Receipt[]): Receipt[] {
  const map=new Map(current.map(item=>[item.id,item]));
  for(const item of incoming){
    const previous=map.get(item.id);
    map.set(item.id,{...previous,...item,
      ...(item.remote && !item.bodyLoaded && previous ? {message:previous.message,messageHtml:previous.messageHtml,signature:previous.signature,bodyLoaded:previous.bodyLoaded} : {}),
      ...(item.bodyLoaded ? {signature:undefined} : {})});
  }
  return [...map.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
}
