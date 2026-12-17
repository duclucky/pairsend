# PairSend

Protect a GNOT payment when you know how to reach someone but might have copied the wrong wallet address.

[Use PairSend V2](https://pairsend.vercel.app/v2/) · [Mainnet realm](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow) · [V1 tickets and receipts](https://pairsend.vercel.app/) · [Watch the V2 demo on YouTube · 1:44](https://youtu.be/X_RtuTRkIno)

![PairSend V2 on mainnet with the refunded first payment](demo/v2-mainnet.png)

The [V2 walkthrough](https://youtu.be/X_RtuTRkIno) shows how a sender recovers a payment sent to the wrong wallet and how the intended recipient collects a new payment. These steps use signed local Gno transactions with a simulated wallet. [Jump to 01:10](https://youtu.be/X_RtuTRkIno?t=70) to verify V2 receipt #1 on Gno Mainnet and compare storage deposits and fees. The video includes English captions and synthetic narration.

## V2 on Gno Mainnet

[Inspect V2 receipt #1](https://pairsend.vercel.app/v2/#receipt=1&network=gnoland-1&version=2) · [Activation evidence](proof/v2-live-proof.json) · [V2 source](app/pairsend/realm-v2/escrow.gno)

**Verified on mainnet with Adena.** [V2 receipt #1](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow:1) locked 0.001 GNOT at block 2350052. The sender withheld the ticket. After cutoff 2350112, the sender signed Refund at block 2350117 and recovered the full principal. Escrow held zero at block 2350126. [Check both hashes and bank events](proof/v2-payment.json).

Storage deposits were 0.0869 GNOT for Lock and zero for Refund. Network fees totaled 0.009182 GNOT. For the same wallets, amount and 60-block window, V1 receipt #3 required 0.2065 GNOT in storage deposits and 0.007841 GNOT in fees. That is 57.9% less storage deposit on V2 in one comparison per version. The realms started with different histories. Fees rose, and costs still exceeded this small payment.

[View the V2 refund screenshot](demo/v2-refund.png) · [Compare V1 events](proof/v1-adena-refund.json)

The [V2 deployment](https://gpas.gno.land/?path=gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow) was submitted at block 2349018 and activated at block 2349940. The one-time package storage deposit was 2.5405 GNOT, plus a 0.019 GNOT transaction fee. Run `node verify-v2.mjs --require-live` in `app/pairsend` after building to check the transaction and package using two RPC providers. A pending deployment returns exit code 2.

The V2 page checks the mainnet package, creator and exact source before opening wallet access. The original website still handles V1 links, ps1 tickets and refunds. V2 uses separate receipt numbers and ps2 tickets.

In two isolated local runs with 26 locks, 25 claims and one refund per version, deposits fell from 4.8049 to 1.0283 test GNOT (78.6% lower) and total gas rose 8.9%. These measurements exclude package deployment and do not predict the cost of a particular mainnet transfer. Run `npm run test:storage` in `app/pairsend` to reproduce the comparison.

## Verify a payment without a wallet

Open a receipt and follow **Check independently on Gno**. The client reads public records directly from the selected network. Anyone can compare the amount, wallets, deadline, prior route and outcome against the on-chain renderer.

| Network | Collected before cutoff | Returned after expiry | Independent evidence |
| --- | --- | --- | --- |
| Mainnet V2 | No public claim in this test | [#1 · 0.001 GNOT](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow:1) | [Adena transactions](proof/v2-payment.json) |
| Mainnet V1 | [#1 · 0.01 GNOT](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:1) | [#2 · 0.005 GNOT](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:2) | [Transactions](proof/mainnet-proof.json) |
| Onyx | [#1 · 0.1 test GNOT](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:1) | [#2 · 0.05 test GNOT](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:2) | [Transactions](proof/onyx-proof.json) |

[Earlier narrated walkthrough](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend-story.mp4) · [V1 mainnet walkthrough](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend-mainnet.mp4) · [V1 English captions](demo/pairsend-story.srt)

The [original demo](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend.mp4) shows a wrong address, a refund and a successful claim on an isolated Gno chain. At 00:44 it switches to the earlier Onyx UI. The video includes English captions.

## Why a separate ticket?

Ana wants to pay Bao but pastes Minh’s address. She locks the payment against that address and shares a one-time ticket with Bao through a trusted channel. Bao has the ticket. Minh controls the wallet. Neither can collect. When the deadline arrives, Ana can sign a refund.

1. **Lock** deposits native GNOT into a realm. The browser generates an Ed25519 ticket and publishes only its verification key.
2. **Claim** requires the designated wallet and a ticket signature before the cutoff. The signature binds chain, realm, transfer, amount, both accounts, deadline and prior route.
3. **Refund** returns the unclaimed principal to the original sender on request at or after the cutoff. The realm enforces both paths even if the website disappears.
4. **Repeat** can pin a payment to the route on an earlier paid receipt. The realm checks the sender and recipient again. Every payment needs a fresh ticket.

**Use the [separate Onyx deployment](https://pairsend.vercel.app/onyx/) for experiments.** PairSend is unaudited. Mainnet uses real GNOT. Only deposits through this realm have these protections. A person controlling both factors can collect. Payment history is public. Fees and storage deposits are separate. A lost ticket means waiting for the sender to refund. Never put a ticket in a URL or public input.

## Reproduce the checks

V1 mainnet and Onyx share the [same namespaced source](proof/onyx-module) and [contract tests](app/pairsend/realm/escrow_test.gno). Project wallets signed receipts 1 and 2 on V1 and Onyx with gnokey. On V1, [receipt 3](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:3) used the Adena extension for Lock and Refund at blocks 2348262 and 2348346. [Event record](proof/v1-adena-refund.json). The automated browser suite uses a provider double with signed local transactions.

Run from the repository root with Node 24. The verification commands read public RPC and gnoweb, check the deployer, compare source and reconcile the bank events with both settlements.

```sh
cd app/pairsend
npm ci --ignore-scripts
npm run build
node verify-v2.mjs --require-live
node verify-v2-payment.mjs
node verify-mainnet.mjs
node verify-onyx.mjs
npm run preview
```

Open [the local preview](http://127.0.0.1:4318/). See [setup, recovery and tests](app/pairsend/README.md) for the pinned Gno toolchain and Playwright. Run `node test-security.mjs`, `npm test`, `npm run test:settlements`, `npm run test:mainnet`, `npm run test:onyx` and `npm run test:release` with those prerequisites.

For static hosting, copy a fresh build of `app/pairsend/dist/mainnet/` to the site root, `app/pairsend/dist/onyx/` to `onyx/` and `app/pairsend/dist/v2/` to `v2/`. Add [vercel.json](deployment/vercel.json) at the root. Keep the local simulator and its disposable signing service on loopback.

[Address poisoning research](https://www.usenix.org/conference/usenixsecurity25/presentation/tsuchiya) · [Gno](https://github.com/gnolang/gno) · [Adena](https://docs.adena.app/)
