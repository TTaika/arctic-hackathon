# CREEM: steps for a human

The app invites sources to a CREEM affiliate program and reads back their sales. A few steps
only work in the CREEM dashboard. Do them once, in this order. **Everything here is test mode:
no real money moves, and every invite and sale the app shows is labelled as test data.**

> The dashboard button names below come from memory, not from the docs. In this session the CREEM
> docs could not be fetched. If a label differs, follow the matching page on
> https://docs.creem.io (test mode, affiliate program). The API facts were checked against the
> `creem` SDK (v2.3).

1. **Test mode and an API key.** In the CREEM dashboard, turn on the **Test mode** toggle at the top.
   Then open **Developers → API keys** and create a key. A test key starts with `creem_test_` and
   only works against `https://test-api.creem.io`. Put it in the repo-root `.env`:
   ```
   CREEM_API_KEY=creem_test_...
   INVITE_INBOX=you@yourmail.com   # an inbox you can read; it must support plus-addressing
   ```
   The app never mails a source's real contact. It sends each invitation to a plus-address of
   that inbox, for example `you+example-org@yourmail.com` for `example.org` (dots become dashes),
   so you receive every invite yourself. The bare inbox is never used. The mapping from alias back
   to source domain is stored in `data/creem/invites.json`. Keep that file, or synced sales lose
   their domain.

   The app checks the key with `status()` (also `GET /api/creem/status`). On first use it creates
   the demo product in your test store: external id `affiliate-radar-demo`, USD 29, one-time
   payment. Without a key, the status shows "not configured", invites come back `failed`, and
   listing invites, syncing sales and test checkouts return an error.
2. **Affiliate program.** Still in test mode, open the **Affiliate Hub** and create the program.
   Set **one** commission rate (for example 20 %). That rate is what CREEM really pays. The
   gold/silver/bronze tier and percentage the app suggests per source are advice for you, not the
   program rate.
3. **Send and accept an invitation.** Run `npx tsx src/creem/scripts/invite-demo.ts [domain]`
   (or use **Invite** in the app). CREEM emails the alias. Open that mail in your inbox and accept
   the invitation, creating the affiliate account if CREEM asks. Until then the invite stays
   `pending`, and the affiliate does not appear in the sales list.
4. **Make a test sale.** Take the affiliate's `referralCode` (printed under `getSales` by
   `invite-demo.ts`, or shown in the app). Open a checkout carrying that code, either from the
   app's **Test checkout** button or with
   `npx tsx src/creem/scripts/checkout.ts <affiliateCode>`. Pay with card
   `4111 1111 1111 1111`, any future expiry date and any CVC. CREEM records a real test-mode sale
   and a commission for that affiliate.
5. **See it come back.** Press **Sync sales** in the app (`POST /api/analyses/:id/sync-sales`),
   or run `invite-demo.ts` again. The affiliate now shows a conversion, earnings and a commission
   (`pending` until CREEM approves it). The app re-ranks the sources with those sales and steers
   the next round toward what sold. The same numbers are visible under **Affiliate Hub** in the
   dashboard.

**Outreach and our own subscription.** `npx tsx src/creem/scripts/outreach-demo.ts [analysisId] [domain]`
prints the personal message for one source of a stored analysis. It is the text that goes with
the CREEM invitation, written by Claude when `ANTHROPIC_API_KEY` is set and from a template
otherwise. Read it before you send it. The script then prints a test checkout for our own
subscription, "LIFO Agent Visibility" at 149 EUR a month. The product (external id
`lifo-agent-visibility`) is created in the test store on first use.

**Disclosure.** Affiliates earn a commission on sales they refer. That relationship is disclosed
to readers. Nothing in this app suggests hiding it.

Scripts in `scripts/` call the real CREEM API. They are typechecked but never run by tests.
