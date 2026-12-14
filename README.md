# PairSend

Protect a payment when you know how to reach someone but might have copied the wrong wallet address.

[Open PairSend on Onyx](https://pairsend.vercel.app/) · [Watch the 67-second demo](https://raw.githubusercontent.com/duclucky/pairsend/main/demo/pairsend.mp4) · [Read the Gno realm](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow)

## Try it without a wallet

Open the app and verify payment **1**. The recipient collected 0.1 test GNOT. Verify payment **2** to see 0.05 test GNOT returned to the sender after expiry. Follow the link in either receipt to compare it with the independent Gno renderer.

[Receipt 1](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:1) · [Receipt 2](https://onyx.testnets.gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow:2) · [Public transactions and events](proof/onyx-proof.json)

The video starts on an isolated Gno chain with disposable accounts. At 00:44 it switches to the two public Onyx receipts. The recording has English captions and no audio.

## Why a separate ticket?

A sender wants to pay Bao but pastes Minh’s address. With PairSend, the sender locks funds for that address and shares a one-time ticket with Bao over a separate, trusted channel. Bao has the ticket. Minh controls the wallet. Neither can collect. Once the deadline arrives, the sender can submit a refund.

1. **Lock** deposits native test GNOT in a Gno realm. The browser generates an Ed25519 ticket and publishes only its verification key.
2. **Claim** requires the named wallet and a ticket signature before the cutoff block. The signature binds the chain, realm, transfer, amount, participants, deadline and prior route.
3. **Refund** returns the principal to the original sender on request at or after the cutoff, provided the payment is still open. The realm enforces both settlement paths even if the website disappears.
4. **Repeat** can pin a recipient to an earlier paid receipt. The realm checks the previous sender and destination before accepting the deposit.

Only payments created through PairSend have this protection. A person who controls both factors can collect. A compromised communication channel, lost ticket, public payment history, storage costs and network fees matter. Never put a private ticket in a URL or public realm input.

## Inspect the pilot

- Network `onyx-1` · [deployed module](proof/onyx-module) · [contract tests](app/pairsend/realm/escrow_test.gno)
- Realm `gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow`
- Two project wallets signed the public pilot with gnokey. The automated signing suite uses a simulated Adena provider backed by signed local transactions. Use only test funds. The prototype has no security audit or mainnet deployment.

Use Node 24 and start at the repository root. The verification command queries public RPC and gnoweb, compares the deployed code and checks the seven recorded transactions, both settlements and their bank events.

```sh
cd app/pairsend
npm ci --ignore-scripts
npm run build:onyx
node verify-onyx.mjs
npm run preview:onyx
```

Open [the local preview](http://127.0.0.1:4318). See [setup, protocol and test instructions](app/pairsend/README.md) for the pinned Gno toolchain and Playwright. Run `npm test`, `npm run test:onyx` and `npm run test:settlements` with those prerequisites.

For static hosting, copy the contents of `app/pairsend/dist/onyx/` and [vercel.json](deployment/vercel.json) into a clean directory. Deploy that directory alone. Keep the local simulator and its disposable signing service on loopback.

[Address poisoning research](https://www.usenix.org/conference/usenixsecurity25/presentation/tsuchiya) · [Gno](https://github.com/gnolang/gno) · [Adena](https://docs.adena.app/)
