# PairSend

Protect a GNOT payment when you know how to reach someone but might have copied the wrong wallet address.

[Use PairSend](https://pairsend.vercel.app/) · [Try Onyx testnet](https://pairsend.vercel.app/onyx/) · [Mainnet realm](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow) · [Watch the narrated demo](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend-story.mp4)

![PairSend payment form and public receipts](demo/pairsend.png)

The 107-second [walkthrough](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend-story.mp4) shows a mistaken address, a refund and a successful payment. It uses signed local Gno transactions with a simulated wallet, skips the expiry wait, then switches to real mainnet receipts at 01:25. [English captions](demo/pairsend-story.srt) and synthesized voiceover are included. The [original 67-second demo](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend.mp4) is also available.

## Compact payments

[Check V2 status](https://pairsend.vercel.app/v2/) · [V2 source](app/pairsend/realm-v2/escrow.gno)

The [V2 deployment](https://gpas.gno.land/?path=gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow) was included in mainnet block 2349018. Run `node verify-v2.mjs --require-live` in `app/pairsend` after building to check the transaction and package using two RPC providers. A pending deployment returns exit code 2.

The V2 page checks the mainnet package, creator and exact source before opening wallet access. The original website still handles V1 links, ps1 tickets and refunds. V2 uses separate receipt numbers and ps2 tickets.

In two isolated local runs with 26 locks, 25 claims and one refund per version, deposits fell from 4.8049 to 1.0283 test GNOT and total gas rose 8.9%. These measurements exclude package deployment and do not predict the cost of a particular mainnet transfer. Run `npm run test:storage` in `app/pairsend` to reproduce the comparison.

## Verify a payment without a wallet

Open a receipt and follow **Check independently on Gno**. The client reads public records directly from the selected network. Anyone can compare the amount, wallets, deadline, prior route and outcome against the on-chain renderer.

| Network | Collected before cutoff | Returned after expiry | Independent evidence |
| --- | --- | --- | --- |
| Gno Mainnet | [#1 · 0.01 GNOT](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:1) | [#2 · 0.005 GNOT](https://gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:2) | [Transactions](proof/mainnet-proof.json) |
| Onyx | [#1 · 0.1 test GNOT](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:1) | [#2 · 0.05 test GNOT](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:2) | [Transactions](proof/onyx-proof.json) |

[Mainnet walkthrough](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend-mainnet.mp4) shows the production client. The [original demo](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend.mp4) shows a wrong address, a refund and a successful claim on an isolated Gno chain. At 00:44 it switches to the earlier Onyx UI. Both videos use English captions.

## Why a separate ticket?

Ana wants to pay Bao but pastes Minh’s address. She locks the payment against that address and shares a one-time ticket with Bao through a trusted channel. Bao has the ticket. Minh controls the wallet. Neither can collect. When the deadline arrives, Ana can sign a refund.

1. **Lock** deposits native GNOT into a realm. The browser generates an Ed25519 ticket and publishes only its verification key.
2. **Claim** requires the designated wallet and a ticket signature before the cutoff. The signature binds chain, realm, transfer, amount, both accounts, deadline and prior route.
3. **Refund** returns the unclaimed principal to the original sender on request at or after the cutoff. The realm enforces both paths even if the website disappears.
4. **Repeat** can pin a payment to the route on an earlier paid receipt. The realm checks the sender and recipient again. Every payment needs a fresh ticket.

**Use Onyx for experiments.** PairSend is unaudited. Mainnet uses real GNOT. Only deposits through this realm have these protections. A person controlling both factors can collect. Payment history is public. Fees and storage deposits are separate. A lost ticket means waiting for the sender to refund. Never put a ticket in a URL or public input.

## Reproduce the checks

The two deployments share the [same namespaced source](proof/onyx-module) and [contract tests](app/pairsend/realm/escrow_test.gno). Two project wallets signed the public checks with gnokey. Browser signing tests use an Adena API test double with real local transactions. Interactive approval in the wallet extension remains unverified.

Run from the repository root with Node 24. The verification commands read public RPC and gnoweb, check the deployer, compare source and reconcile the bank events with both settlements.

```sh
cd app/pairsend
npm ci --ignore-scripts
npm run build
node verify-mainnet.mjs
node verify-onyx.mjs
npm run preview
```

Open [the local preview](http://127.0.0.1:4318/). See [setup, recovery and tests](app/pairsend/README.md) for the pinned Gno toolchain and Playwright. Run `node test-security.mjs`, `npm test`, `npm run test:settlements`, `npm run test:mainnet`, `npm run test:onyx` and `npm run test:release` with those prerequisites.

For static hosting, copy a fresh build of `app/pairsend/dist/mainnet/` to the site root, `app/pairsend/dist/onyx/` to `onyx/` and `app/pairsend/dist/v2/` to `v2/`. Add [vercel.json](deployment/vercel.json) at the root. Keep the local simulator and its disposable signing service on loopback.

[Address poisoning research](https://www.usenix.org/conference/usenixsecurity25/presentation/tsuchiya) · [Gno](https://github.com/gnolang/gno) · [Adena](https://docs.adena.app/)
