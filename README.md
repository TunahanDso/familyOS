# FamilyOS — v0.1.0

Privacy-first personal and shared planner (Turkish UI). PWA for iOS, Android and desktop. Personal plans are private by default. Each member chooses which items to share, can revoke an unused invite, and can leave the shared space without losing their own records. No monitoring, location tracking or read receipts.

## Deploy
Cloudflare Dashboard → Workers & Pages → Create → Connect Git repository → familyOS/main. Root: /; build command: empty; deploy command: npx wrangler deploy. SQLite Durable Object binding is declared in wrangler.jsonc; no separate database or API key needed. Alternatively use npx wrangler login then npx wrangler deploy. Use HTTPS. Enable a workers.dev subdomain if prompted.

## Use
Create separate accounts. Save the generated 256-bit login key securely; do not share it. Use the same key on your own devices. The invite code is separate and single use, expires after 48 hours. The recipient creates their own account then voluntarily enters the code in Settings. Each item can be shared or private. A shared item remains editable only by its author. Leaving the space makes both members' items private again. API data is not cached offline; the app shell is. Polling sync while visible every 20 seconds. No account recovery if the login key is lost.

## Install
Safari iOS: Share → Add to Home Screen. Android Chrome: menu → Install app or Add to Home Screen. Desktop Chrome/Edge: install icon or menu. Browser support and actual installation must be checked after deployment.

## Validation checklist
- Create two accounts in different browser profiles; save keys securely.
- Verify private items never appear in the other account. Pair via invite and verify only shared items are visible.
- Test a third account, invite replay, owner-only editing, stale revision conflicts, leaving the space and sign-out.
- Test mobile layout, week/month navigation, task completion, date/time validation, account key rotation, reload, and cross-device sync.
- Production deployment and real device tests are pending. Recurring events, native push, full offline editing, account recovery and calendar import are not implemented in v0.1.

No user records, real names, access tokens or deployment secrets are stored in this public repository.