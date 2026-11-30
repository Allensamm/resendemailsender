# Letterpress

A private email composer powered by Resend. The browser sends recipient addresses, subject, and plain text to the server. Only the server contacts Resend. Drafts and recent send receipts are cached in the current browser. Sent mail is synced from Resend, including messages sent through Claude and other clients using the same Resend team and sender address.

## Run locally

Use Node.js 22.13 or newer.

```sh
npm ci
cp .env.example .dev.vars
npm run dev
```

Put your key in `RESEND_API_KEY` in the ignored `.dev.vars` file. Set `RESEND_FROM` to your sender address and restart the dev server. The local development fallback sender, `onboarding@resend.dev`, is for tests sent to your Resend account email. Production requires an explicit sender on your verified domain. Both a missing sender and the Resend test domain are rejected in production.

## Vercel

Deploy the repository root. The checked-in Vercel configuration runs the native Next.js build and serves the composer at `/`. The page loads before Resend credentials are configured. Protect the deployment before enabling email sending, then configure the server variables `RESEND_API_KEY` and `RESEND_FROM` in the Vercel project and redeploy.

## Sent mail status

Sent mail retrieves mailbox-scoped metadata from Resend when opened, every 30 seconds while visible, and on **Refresh**. Use **Load older sent emails** to page through the provider history. One upstream list request retrieves up to 100 summaries; the original message body and attachments load only when requested. Identical reads share a short-lived, bounded server cache, isolated by API account and sender. It uses the existing inbox sign-in. A new receipt initially shows **Accepted**. Resend can later report **Sent**, **Delivered**, **Opened**, **Clicked**, **Reported as spam**, a delay, or a delivery failure. Each label describes the message as a whole. **Delivered** confirms acceptance by the destination mail server. Automatic spam-folder placement is private to the receiving provider.

New sends include an escaped HTML copy alongside the original plain text. To receive open events, enable open tracking in the sending domain’s Resend configuration. **Opened** means the tracking image loaded. Image blockers and privacy proxies can affect this signal. Earlier plain-text-only sends can still show delivery and complaint events. [Resend tracking setup](https://resend.com/docs/dashboard/domains/tracking)

## Replies

Open `/replies` or select **Replies** in the navigation. Set the following Production variables in Vercel and redeploy.

- **INBOX_PASSWORD** is a new password from your password manager. Save it as a Sensitive variable. Enter it on the Replies page to open the inbox. The app remembers the browser with a persistent HTTP-only cookie and renews it during use. Select **Log out** or clear this site’s browser data to end the saved sign-in. Changing the inbox password invalidates existing sessions.
- New emails sent from `sovernpartners.com` direct replies to `replies@kronaesaex.resend.app`. The Replies inbox reads that same address. Set **RESEND_REPLY_TO** only to override the receiving address. Other sender domains default to their sender mailbox.
- The existing **RESEND_API_KEY** must have Full access for the server to read received mail. An in-place permission change uses the same key.

The **Replies** tab shows an unread badge while the inbox is unlocked. It shows zero when all messages are read and checks every 15 seconds on visible pages, including the home page, and when you return to the app. Opening a reply marks it as read in this browser. The count displays up to **99+**. Use **Refresh** to update the message list. The message list and detail endpoint are both password-protected and scoped to the receiving address. Messages stay in Resend and appear as plain text in the browser. Replies to older mail go to the address in the original message. Mail delivered to an existing external mailbox appears here only if it is forwarded to the configured receiving address. [Resend receiving setup](https://resend.com/docs/dashboard/receiving/introduction)

### Reply in a conversation

Open an incoming message and choose **Reply**. Check the displayed recipient, write your response and select **Send reply**. The server reads the original message from the protected inbox and uses its Reply-To or From address. Each response carries the original Internet Message-ID in In-Reply-To and preserves the References chain and subject. Further replies return to the same receiving mailbox. The conversation view includes local replies and synced sent messages connected by exact Internet Message-IDs. Use **Load earlier sent history** to bring older sent pages into the conversation. Incoming replies are grouped by their Internet Message-ID, References and In-Reply-To headers, with earlier messages shown as chat bubbles. Matching subjects alone never merge conversations. Use **Load older messages** to include earlier pages in grouping. Messages without thread headers remain separate. [Resend threading guide](https://resend.com/docs/dashboard/receiving/reply-to-emails)

## Private Sites configuration

Keep the Site owner-private. Its access policy controls who can use the send endpoint. Configure `RESEND_API_KEY` as a runtime secret and `RESEND_FROM` as a runtime variable, then redeploy. For a deployment outside private Sites, protect the entire app and its API with authentication before exposing it to the internet.

## Verification

```sh
node --experimental-strip-types --test tests/*.test.mjs
npm run build
```

The tests use a mock provider. A successful send returns Resend's email ID and indicates acceptance for delivery.


Use the trash button on a conversation or **Delete** beneath a message to hide it in this browser. **Undo** restores the last deletion until you leave or reload the page. Hidden incoming messages do not contribute to the unread badge. Hidden outgoing messages are also omitted from Sent mail, while retained receipt data can still connect future replies. Deletions are local browser markers, not Resend API deletions, and do not synchronize to other devices. Clearing site data restores hidden messages from Resend. New replies to a hidden conversation appear normally.

## Scheduled sending

In Compose, enable **Send later**, choose a date and time in the displayed browser timezone, and select **Schedule email**. Scheduling uses Resend's `scheduledAt` API, so emails send even when Letterpress is closed. Dates must be at least one minute ahead and no more than 30 days ahead. The backend validates the timestamp and sends an absolute UTC time. Drafts retain their selected time, and retries preserve their idempotency key.

Scheduled messages appear in Sent mail with the send time. Open one and select **Cancel scheduled send**, then confirm. Cancellation requires the saved Replies login and checks that the email belongs to the current sender. Already-sent emails cannot be canceled. Future scheduled receipts are kept beyond the usual last-30 receipt limit in this browser. Resend remains the source of delivery status; clearing browser storage removes local receipts but does not cancel scheduled sends. You can also manage scheduled messages in the Resend dashboard.

## Email signature

Mail sent as `samantha@sovernpartners.com` automatically includes the Sovern Partners signature: **Samantha**, Executive Search & Headhunting, sender email and company tagline. The navy-and-gold signature uses email-compatible inline HTML with a plain-text equivalent and no external images. It is appended on the server for new messages, scheduled messages and threaded replies. Composer and reply previews show it separately, so do not paste it into the message body. New browser receipts retain the signature snapshot; older receipts are unchanged. Previously scheduled emails already held by Resend are unchanged. Signature content and rendering are in `lib/signature.ts`.

## Mailboxes

Use the header's Mailbox selector to switch between Samantha and Design. The `mailbox=design` URL selects the server-approved `design@sovernpartners.com` identity for sending, replying, receiving, unread counts, and schedule cancellation. Design has no signature; Samantha retains her configured identity and signature. Both mailboxes share the existing inbox password/session and Resend API key. The verified domain's receiving setup serves both addresses.

Drafts, sent receipts, reply drafts, read markers, and local deletions are scoped to the selected mailbox. Samantha retains the existing browser storage keys. Different tabs can use different mailboxes. These are separate views within the same account, not separate user accounts; sent history remains browser-local as before.

Allen Samuel's mailbox (`?mailbox=allen`) sends as `Allen Samuel <allensamuel@grassrut.com>` and receives/replies at `allensamuel@grassrut.com`, using the existing Resend key and inbox login. It has no automatic signature. The domain must be verified for sending and configured for receiving in Resend.

Compose and reply forms support image and document attachments (up to 10 files and 2 MB combined per email). The limit keeps Base64 uploads within hosting request limits. Files are validated on both client and server, sent as Base64 to Resend, and retained in memory on failed sends for safe retries. Files are not saved in browser draft storage: reattach after refreshing or changing mailboxes. Sent receipts retain filenames only. Image thumbnails are previews; images are delivered as file attachments, not embedded in the message body.

## Allen’s individual sending sequence

Allen’s composer provides up to 20 separate recipient fields and sends one private email per address using the same subject, body, and attachments. The first is scheduled two minutes after clicking Send individually; remaining messages are spread evenly through minute 20. A single recipient is scheduled at minute 2. Sending is scheduled in Resend, so the browser can close after all schedules are confirmed. Each confirmation appears separately in Sent mail with its schedule and existing cancellation controls.

Submission uses a dedicated server endpoint restricted to the Allen mailbox, validates all recipients before scheduling, rejects duplicates, and paces provider requests. A saved immutable sequence (including attachments) in local browser storage preserves absolute send times and per-recipient idempotency keys across failures and reloads. Retries replay the same requests, never turn past slots into immediate sends, and expire before Resend’s 24-hour idempotency window ends. Stop retrying clears only the local retry record; already scheduled emails remain in Resend. Quota/provider failures are shown along with confirmed counts; scheduling does not bypass account sending limits.

## Rich-text composer

New messages and replies use a formatting toolbar with bold, italic, underline, strikethrough, bulleted/numbered lists, links, undo/redo, and clear formatting. Rich HTML is preserved in drafts, sent receipts, and Allen’s saved individual sequences. Existing plain-text drafts still work. Previews and outgoing email HTML are sanitized with a restrictive allowlist; scripts, event handlers, remote images, unsafe links, and arbitrary styles are removed. A plain-text email alternative is derived from the sanitized HTML on the server. Attachments and signatures remain separate from the editable message.

## Received attachments

Reply threads show attachment cards with filenames and sizes. Common raster images (PNG, JPEG, GIF, WebP, AVIF) can be previewed and opened at full size; all files can be downloaded. Each action retrieves a fresh Resend attachment URL and streams the content through the existing authenticated, mailbox-scoped Replies endpoint. The server checks the parent message and attachment ID before retrieving bytes. Downloads use attachment disposition and no-store headers; active formats such as HTML and SVG are download-only. Previews are loaded on request, with retryable errors, rather than fetching sender-hosted tracking images.

Sent sync requires the existing inbox sign-in and a Full access Resend key. It does not migrate read/unread markers, hidden-message flags, or drafts between browsers; those remain browser-local. Provider retention limits still apply. Synced message bodies already include their original signature and are not given a second signature.
