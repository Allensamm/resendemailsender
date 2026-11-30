"use client";
import dynamic from "next/dynamic";
const SentFollowUp = dynamic(() => import("./sent-follow-up").then(module => module.SentFollowUp), { loading: () => <p>Loading follow-up composer…</p> });
import { useSentSync, mergeSent } from "./sent-sync";
import { SyncedMessage } from "./synced-message";
import { mailboxFetch, mailboxUrl } from "./mailbox";

import { useEffect, useRef, useState } from "react";
import { Check, Inbox, Mail, MailOpen, PenLine, RefreshCw } from "lucide-react";
import { isDeleted, onInboxChange } from "./replies/read-state";

import { saveReceipt, type Receipt } from "./receipts";

const labels: Record<string, [string, string, string]> = {
  accepted: ["Accepted", "neutral", "Resend accepted this message for sending."],
  queued: ["Queued", "neutral", "Resend is preparing to send this message."],
  scheduled: ["Scheduled", "neutral", "Resend has scheduled this message."],
  sent: ["Sent", "blue", "Resend sent the message toward the recipient’s mail server."],
  delivered: ["Delivered", "green", "The receiving mail server accepted the email. Folder placement is unknown."],
  opened: ["Opened", "green", "The tracking image loaded. Mail apps and privacy services can load it automatically."],
  clicked: ["Clicked", "green", "Resend recorded a tracked link click."],
  complained: ["Reported as spam", "red", "A mailbox provider reported a spam complaint for this message."],
  bounced: ["Bounced", "red", "The receiving mail server rejected the email."],
  delivery_delayed: ["Delivery delayed", "amber", "The receiving mail server temporarily delayed delivery."],
  failed: ["Failed", "red", "Resend reported that sending failed."],
  suppressed: ["Suppressed", "amber", "Resend skipped delivery to a suppressed address."],
  canceled: ["Canceled", "neutral", "The scheduled send was canceled."],
  unavailable: ["Status unavailable", "neutral", "Resend has no recognized delivery status available for this receipt."],
};

export function SentMail({ history, onCompose, onHistory }: { history: Receipt[]; onCompose: () => void; onHistory: (history: Receipt[]) => void }) {
  const [shown, setShown] = useState<string | null>(null);
  const sync = useSentSync(history);
  const {busy,locked,error:notice}=sync;
  const [,redraw]=useState(0);
  useEffect(()=>onInboxChange(change=>{if(change==='deleted')redraw(value=>value+1);}),[]);
  const visibleHistory = locked ? [] : sync.messages.filter(receipt => !isDeleted(receipt.id));
  return <section className="card sent"><header className="card-heading"><span className="tile"><Inbox/></span><h2>Sent messages</h2>
    <span className="count">{visibleHistory.length}</span>
    {<button type="button" className="inbox-control" disabled={busy} onClick={() => void sync.refresh()}><RefreshCw size={14}/>{busy ? "Updating…" : "Refresh"}</button>}
  </header>
    {locked && <p className="sent-notice"><a href={mailboxUrl("/inbox")}>Unlock Inbox</a> to sync all sent messages from Resend.</p>}
    {notice && <p className="sent-notice" role="status">{notice} Your saved messages remain available.</p>}
    <p className="sent-notice" role="status">{busy ? "Syncing sent mail from Resend…" : locked ? "Unlock Inbox to sync sent mail." : notice ? "Sync paused. Use Refresh to retry." : sync.synced ? "Synced with Resend · includes emails sent through Claude and other tools. Updates every 30 seconds." : "Connecting to Resend…"}</p>
    {!busy && !locked && sync.synced && visibleHistory.length === 0 ? <div className="empty"><MailOpen size={38}/><h3>No sent messages yet</h3><p>Your sent messages will appear here after Resend accepts them.</p><button className="primary" onClick={onCompose}><PenLine size={16}/>Compose email</button></div> :
      visibleHistory.map(r => {
        const event = r.canceled ? "canceled" : r.lastEvent || (r.scheduledAt ? "scheduled" : "accepted");
        const [label, color, description] = Object.hasOwn(labels, event) ? labels[event] : labels.unavailable;
        return <article className="receipt sent-receipt" key={r.id}>
          <button type="button" aria-expanded={shown === r.id} onClick={() => setShown(shown === r.id ? null : r.id)}>
            <Mail size={18}/><span className="sent-summary"><b>{r.subject}</b><small>{r.to}</small>{r.scheduledAt && <small>Send time: {new Date(r.scheduledAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} ({Intl.DateTimeFormat().resolvedOptions().timeZone})</small>}</span>
            <span className={"delivery-label " + color} title={description}>{label}</span><time>{new Date(r.at).toLocaleDateString()}</time>
          </button>
          {shown === r.id && <div className="details"><small>From {r.from}</small>{r.cc && <small>Cc {r.cc}</small>}{r.bcc && <small>Bcc {r.bcc}</small>}<SyncedMessage receipt={r} onLoaded={value=>sync.setMessages(previous=>mergeSent(previous,[value]))}/><small>{description}</small><small><Check size={14}/> Accepted · {r.id}</small>
            {r.scheduledAt && event === "scheduled" && <CancelSchedule id={r.id} locked={locked} disabled={busy} onCanceled={() => {
              onHistory(saveReceipt({ ...r, canceled: true }, history)); sync.setMessages(previous=>mergeSent(previous,[{...r,canceled:true,lastEvent:"canceled"}]));
            }}/>}
            {!r.canceled && !(r.scheduledAt && Date.parse(r.scheduledAt) > Date.now()) && <SentFollowUp receipt={r} locked={locked} onHistory={onHistory}/>}</div>}
        </article>;
      })}
    {sync.next && !locked && <div className="inbox-more"><button className="inbox-control" disabled={busy} onClick={()=>void sync.refresh(sync.next!)}>Load older sent emails</button></div>}
    {visibleHistory.length > 0 && <details className="status-guide"><summary>About delivery labels</summary>
      <p>Each label shows the latest event for the whole message. Delivered means the receiving server accepted it. Only the recipient’s provider knows which folder it landed in. Reported as spam means a complaint reached Resend.</p>
      <p>Opened means a tracking image loaded. Privacy tools can load it automatically or block it. To record opens on new emails, enable open tracking for your sending domain. <a href="https://resend.com/docs/dashboard/domains/tracking" target="_blank" rel="noreferrer">Tracking settings guide</a></p>
    </details>}
  </section>;
}


function CancelSchedule({ id, locked, disabled, onCanceled }: { id: string; locked: boolean; disabled: boolean; onCanceled: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function cancel() {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError("");
    try {
      const response = await mailboxFetch("/api/replies/scheduled?id=" + encodeURIComponent(id), { method: "DELETE", credentials: "same-origin" });
      const result = await response.json() as { canceled?: boolean; error?: string };
      if (!response.ok || !result.canceled) throw Error(result.error || "Could not confirm cancellation.");
      onCanceled();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not cancel. Try again."); }
    finally { pending.current = false; setBusy(false); }
  }
  if (locked) return <p><a href={mailboxUrl("/inbox")}>Unlock Inbox</a> to cancel this scheduled email.</p>;
  return <div className="schedule-cancel">
    {!confirm ? <button className="inbox-control" disabled={disabled} onClick={() => setConfirm(true)}>Cancel scheduled send</button> : <>
      <span>Stop this email from sending?</span>
      <button className="inbox-control" disabled={busy || disabled} onClick={() => void cancel()}>{busy ? "Canceling…" : "Yes, cancel send"}</button>
      <button className="inbox-control" disabled={busy} onClick={() => setConfirm(false)}>Keep scheduled</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
