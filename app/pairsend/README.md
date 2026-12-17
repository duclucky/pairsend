# PairSend

## V2 mainnet verification

Gno Mainnet activated [PairSend V2](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow) at block 2349940 after deployment in block 2349018. [Approval status](https://gpas.gno.land/?path=gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow) and [V2 client](https://pairsend.vercel.app/v2/) can be checked without connecting a wallet. A visible pending tab checks every 30 seconds. Only the live package with the expected source and creator can open the payment interface.

Run `npm run build` and `node verify-v2.mjs` to check the signed package against two public RPC providers. Add `--require-live` to exit with code 2 while activation is pending. After activation the verifier compares both files and reads custody and recent receipts. It never requests a signature. Run `node test-v2.mjs --production` for browser checks.

Run `node verify-v2-payment.mjs` after building to check [receipt 1](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow:1), transaction inclusion, storage events and the transfer back to the sender. [Both signed calls](https://github.com/duclucky/pairsend/blob/main/proof/v2-payment.json) used Adena. Lock moved 0.001 GNOT at block 2350052 and Refund returned it at 2350117 after the 2350112 cutoff. Total storage was 0.0869 GNOT and fees were 0.009182 GNOT. The client offers this receipt under **How it works**. Future custody can change as other people use the realm.

V2 caps storage at 0.125 GNOT for Lock and 0.005 GNOT for either settlement. The review shows the amount plus the storage ceiling before gas. Check the actual deposit and network fee in Adena. Each settlement needs a separate signature. Keep a private copy of the ticket until the transfer is settled.

## Compact storage release

Historical receipts and the original clients use `realm/`. [V2 status](https://pairsend.vercel.app/v2/) checks the new mainnet package before enabling the wallet. The live mainnet package in `realm-v2/` stores up to 12 records per page, changes one state byte at settlement and archives wallet history in 12-ID pages. It uses the full SHA-256 digest of a fixed-width payer and public key for the reuse index. It preserves the receipt format and Ed25519 proof fields. A different realm path gives signatures a separate domain.

From this directory with the same Gno tools, Node dependencies and Chromium as the original tests, run these commands.

```powershell
npm run test:storage
npm run test:compact
```

The comparison uses two disposable local chains and reads storage events, gas and wallet balances for 26 locks, 25 claims and one refund per version. The compact suite includes a browser provider double backed by locally signed transactions. Run `npm run test:v2` after building to check the source gate and V2 flow. The compact benchmark uses separate test caps. No public endpoint is changed. The local cap is a test condition and does not determine actual storage charges.

Do not redirect a v1 ticket or receipt number to v2. V2 uses the separate /pairsend/v2/escrow path, ps2 tickets and explicit versioned links. Retain the v1 client for existing links and pending payments. Each realm has independent payment numbers and wallet histories.

## Public clients • 17 December 2026

[Mainnet V2](https://pairsend.vercel.app/v2/) · [Mainnet V1](https://pairsend.vercel.app/) · [Onyx test deployment](https://pairsend.vercel.app/onyx/) · [V1 realm](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow)

**This project is unaudited.** Use Onyx for experiments. Mainnet uses real GNOT. Anyone with both the recipient wallet and the ticket can collect. A refund needs a separate signed transaction after expiry. There is no administrator override.

Run `npm ci --ignore-scripts` and `npm run build` with Node 24. The clients share a UI and reject payment requests for another network. Older requests without a network are accepted only on Onyx. The app checks the wallet again before requesting a signature. V1 and Onyx storage deposit caps are 0.28 GNOT for Lock and 0.005 GNOT for Claim or Refund. Check the separate fees and final amounts in the wallet. Estimates assume four seconds per block. The on-chain cutoff is binding.

- `npm run preview` serves V2 at `/v2/`, V1 at the root and the separate test deployment at `/onyx/`. Both mainnet clients display a fixed network label. Use Verify to check a receipt. Shared receipt links contain the network and transfer ID, plus an explicit version for V2.
- `node verify-mainnet.mjs` and `node verify-onyx.mjs` compare public source, deployer, settlement heights and bank events. Current balances and block heights can change.
- `npm run test:release` runs Playwright and axe checks on both builds. Run `node test-release.mjs --production` to check the deployed files, receipts, network routing and layout.
- `npm run test:mainnet` and `npm run test:onyx` use local signers through a simulated wallet provider followed by read-only checks on the named public network. See the Gno setup below.
- `node brand.mjs` rebuilds the share image. `node record-public.mjs` records public receipts with Chromium and ffmpeg.

Save the private ticket before closing the tab. If the broadcast outcome is uncertain, keep the tab open and use **Check on chain**. PairSend queries the public key or receipt without resending. To recover an unclaimed payment without the site, open the correct network's realm in gnoweb. The sender can sign Refund with the receipt ID and no attached coins at or after cutoff. Never enter a ticket in a public realm.

## Onyx pilot • 14 December 2026

[Public realm](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow) · [Paid receipt](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:1) · [Refunded receipt](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:2)

PairSend locks test GNOT against a named wallet and an independent Ed25519 ticket. An unrelated wallet lacks the second factor. After expiry the sender can recover an unclaimed payment. Both public transfers were signed with gnokey. The Adena provider was exercised through an API test double with a separate signed local chain. Onyx extension signing remains unverified. The mainnet V1 extension test used Lock and Refund on receipt 3.

### Start the Onyx web client

Run in app/pairsend with Node 24. The live web client and test harness are separate applications. A static host needs only the generated client assets.

```powershell
npm ci --ignore-scripts
npm run preview:onyx
```

Open [the preview](http://127.0.0.1:4318/). No wallet is required to inspect the two public receipts. Check a receipt by number or open the Gno link. To start a new test, connect [Adena](https://adena.app/) set to onyx-1. The second user needs a separate self-custody wallet. Both need [test GNOT](https://faucet.gno.land/) to pay network fees and storage. Check all fields and charges in the extension. Only use test funds.

- **Send** validates the Gno address and decimal amount. Large first payments (10 test GNOT or more) and similar addresses in loaded contacts show heuristic warnings. Open Verified contacts to load older pages. A previous paid receipt fixes the recipient for repeat sends. Clearing a route creates a new pairing. No identity is inferred.
- **Request** generates an unsigned, public prefill link and QR. A link at a local origin only works on a machine running that same origin. Verify the recipient independently. A request cannot submit a transfer.
- **Receive** uses a text ticket. The recipient input is masked until Show is selected. The sender can reveal a QR locally. Use a trusted scanner to read its text, never an online decoding site. Tickets are private. They are not persisted. If the acknowledgement is interrupted, keep the tab open and select Check on chain before resubmitting. Closing or reloading the tab without saving the ticket means waiting for a refund.
- **Refund center** loads the sender’s unclaimed payments. Deadlines are block heights. Select a transfer after cutoff and approve Refund. A submitted transaction is required.
- **Independent recovery** is available by calling Refund with the original payment number on the [realm](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow) using the original sender. Confirm the package, chain, receipt and current block first. Attach no coins. Never enter a private ticket into a public realm input.
- The **verified contacts** list is derived from paid on-chain receipts. The realm stores an append-only index by wallet. Each history page contains at most twelve entries. Direction filters apply to the loaded pages. CSV downloads load all wallet pages and contain public fields, cutoff heights and Gno links. No signing material is exported. History, amounts and both addresses are public.

### Verification

Run `npm run build:onyx` then `node verify-onyx.mjs` to compare source, package metadata, seven public transaction results, bank events, both receipts and current custody. This only reads public data. The local module path is separate from the deployed module. The published realm uses `gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow`. The escrow.gno source is identical.

Run `npm run test:onyx` for the browser suite and the read-only public smoke test. The browser test needs the same local Gno and Playwright prerequisites as the sandbox. Run `npm run test:settlements` for history, conservation and opposing settlement order tests. The test changes the browser network constants in an isolated session and forwards wallet requests to disposable local signers. No signer is included in dist/onyx. External wallet interaction uses [Adena's DoContract API](https://docs.adena.app/integrations/transactions/sign-and-send-a-transaction). Review test results before any use outside the pilot. The public clients have not undergone an independent security audit.

## Separate local simulator

A protected transfer for two people who already know how to reach each other. A listed wallet and an independently delivered one-time ticket must agree before the recipient can collect. Once the claim window closes, the sender alone can reclaim unclaimed coins. The realm never tries to reverse an ordinary, completed wallet send.

**This is a disposable local Gno application.** It signs actual transactions on a fresh gnodev chain with three local test accounts. Anyone with access to the local signing service can operate all three. Keep it on loopback. Do not enter a seed phrase, use real funds, expose the server to a network or deploy this signing harness.

## Run the demo

On this Windows workspace, use PowerShell in `app/pairsend` with Node 24 and the prepared Gno tools.

```powershell
npm start
```

Open [PairSend on port 4317](http://127.0.0.1:4317). If it is already open, use that instance. Each new server starts a separate chain. Use `$env:PORT=4320` to select a different local port. Closing the server discards its live state. Use Ctrl+C in an interactive terminal to stop it. A running instance does not need npm dependencies to serve the browser.

### Fresh copy

Extract the source archive with the included app directory intact. Use Git, Go 1.26.5, PowerShell and Node 24. Start in the extracted app directory. The included setup script builds the [Gno source](https://github.com/gnolang/gno/tree/fc79041f4cd1a7b3ed4b316dc5ac14162eb78730) at v1.8.0-rc.1 and checks its commit. Caches stay within app. If the tools already exist, skip setup. The launcher also accepts a GNOROOT checkout and gno, gnodev and gnokey on PATH.

```powershell
./scripts/setup-tools.ps1
Set-Location pairsend
$env:npm_config_cache = Join-Path (Resolve-Path ..) '.cache/pairsend-npm'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Resolve-Path ..) '.cache/browsers'
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
```

Playwright is needed only for tests and video. Node supplies the local HTTP server and browser Web Crypto supplies ticket generation. Use a modern Chromium browser on the exact loopback origin for Ed25519 support and clipboard access.

## Walkthrough

1. Choose Ana in the wallet menu. Enter 12, choose Minh and select the 12-block demo. Review the exact wallet, sign and copy the ticket. The ticket is only displayed once. Press Done. This is the mistaken payment meant for Bao.
2. Switch to Bao, open Receive and paste the ticket. The browser rejects the mismatch before creating a signature. Minh has no separate ticket. In a real transfer the sender would pass the ticket using a trusted independent channel. The local switcher simulates different people and shares the operating system clipboard.
3. Switch back to Ana. Open the transfer under Activity. Once its cutoff is reached, press Refund. A network transaction is required. The sender gets the principal and pays the fee and any new storage deposit.
4. Send another payment from Ana to Bao with a longer window. Copy the new ticket. As Bao, check the ticket and collect. The receipt shows the transaction, gas and storage. The old ticket cannot collect twice.
5. As Ana, a check mark identifies a previously paid recipient in recent activity. A new payment reuses that exact route with a fresh ticket. The realm rejects a changed recipient for that reference. The automatic indicator uses the newest 30 records. Look up older payments by number under View all.
6. Use View Gno realm to check the latest ten settlements in the independent gnoweb renderer. The card's escrow line is the total balance across all three wallets.

## Protocol

- The Gno module lives at `gno.land/r/pairsend/escrow`. See [escrow.gno](realm/escrow.gno). Only direct calls are accepted. There is no application-level administrator payout, redirection or early cancellation.
- `Lock(destination, ticket, blocks, via)` accepts a positive native ugnot deposit. The ticket argument is a lowercase hex Ed25519 **public key**. The private material stays with the browser and the people who receive the ticket. The optional previous payment number is zero for a new route. The cutoff is the creation height plus 3 to 86,400 blocks. The UI offers 12, 60, 300 and 900 blocks. Block time varies.
- `Claim(id, proof)` requires the destination as the transaction signer, a height strictly below cutoff and a valid ticket signature. [ticket.mjs](web/ticket.mjs) encodes ordered ASCII fields using decimal byte length, a colon and field bytes. The fields are protocol tag, chain, package path, ID, payer, destination, integer amount, denomination, cutoff, public key and prior route ID. The realm derives these from chain state and actual signer. The private ticket never belongs in a transaction.
- `Refund(id)` is a direct sender call at or after cutoff. Both terminal calls accept no attached payment. The realm changes status and sends coins in one transaction. Bank or storage failure must roll back both effects.
- `Receipt(id)`, `Recent()`, `Balance(wallet)`, `Custody()` and `Render(path)` expose public state. Local transaction summaries are a display cache. Settlement and custody are read from Gno. The signed test calls the realm via gnokey independently of the application server.
- The local chain uses a 0.05 GNOT transaction fee and caps the storage deposit at 10 GNOT per call. The deposit actually charged varies. All amounts are test units.

## Reproduce evidence

`node test-unit.mjs` checks the exclusive cutoff and canonical field framing. `node test-chain.mjs` signs 27 local calls, checks rejected actions, a forced storage failure, route ownership, final balances and bank transfer events. `node test-browser.mjs` runs two browser contexts and checks six viewport widths, wrong wallet, swapped tickets, claims, refunds, replay, history, gnoweb and absence of private ticket strings in observed URLs, request bodies and local/session storage. `npm test` runs all three. Each integration test starts its own local node.

With ffmpeg on PATH and the subtitles filter enabled, `npm run record` creates a new local recording at `../../deliverables/pairsend-local.mp4`. It replaces the existing demo at that path. The proof of payment is the realm state, not an assertion of public availability.

## Trust boundaries

Both credentials in the same hands allow collection, including when a fraudulent contact controls both. The ticket is sensitive. The UI masks it in Chromium but the clipboard, the sender's device and the delivery channel must be trusted. Clear the clipboard after testing. Never share a wallet key. An offline or delayed recipient can miss expiry. Both transactions and pairings are public. The prototype stores historical receipts and key-use markers indefinitely. Review storage growth, fee limits, chain upgrades, direct-call assumptions, key handling and the signature encoding before production. The local simulator has no external wallet, production relay or cross-chain recovery. Use the separate Onyx client above for the public pilot.

The demo uses Gno and Playwright under their respective project licenses. See the [event rules](https://dorahacks.io/hackathon/gnome-tavern/detail) and [background research on address poisoning](https://www.usenix.org/conference/usenixsecurity25/presentation/tsuchiya).
