<img src="web/src/icon-192.png" width="72" alt="Finda's logo, a green face with big eyes">

# Finda

A QR sticker for your things, with a reward locked on Stellar for whoever brings them back.

**Live:** https://finda.mobin-api.workers.dev (Stellar testnet, test money, no install)  
**Video:** [110 seconds on YouTube](https://youtu.be/Bj9R1ngrx2A)  
**Built for:** Stellar Hacks: Full Orbit

![Five phone screens: the finder meets the talking sticker, the same page in Yorùbá, a sheet of 12 blank stickers, a lost poster, and the dashboard when it was found](docs/screens.jpg)

## Check it yourself first

| Claim | Where to check |
|---|---|
| Nobody can take a claimed reward back | [Press the four cheat buttons](https://finda.mobin-api.workers.dev/proof). Each one asks the live contract |
| The contract is live | [CAMSKSJD...YLSPJD](https://stellar.expert/explorer/testnet/contract/CAMSKSJD6JCJEP47BT46PCHHSWTTG77EMDPFCBS75UDR73ZFWXYLSPJD) |
| An owner paid a finder | [Transaction](https://stellar.expert/explorer/testnet/tx/05eaa9b11822c8b4fbb2ef6d15ea51d1a91f495f2ac7943b1f109532f58fb87b) |
| An owner never paid, so charity got it | [Transaction](https://stellar.expert/explorer/testnet/tx/c3e89b46128475670b4d4c4f40c2f3a60fa90e1f2a6f22cea28326e279b895e8) |
| The live code is this code | [Compare the two hashes](https://finda.mobin-api.workers.dev/proof), at the bottom of the page |
| The whole app works, and the steps below work as written | [Browser tests on the live site](https://github.com/Robotmac01/finda/actions/runs/52518026325) |

## For judges, three minutes

1. Open [the site](https://finda.mobin-api.workers.dev) on a phone, press **Make a sticker**, then **Create my account**. Use your fingerprint or screen lock. You get $20 in test money.
2. Press **Add your first thing**, type a name and press **Make its sticker**. Press **Lock the reward**.
3. Press **Copy link** under the sticker and open the link in a new tab, or scan it with another phone. You are now the finder. Press **Claim it**.
4. Go back to the first tab. In a few seconds it says **Someone has it**. Press **Pay $5**. The finder's tab shows the money.
5. Open [/proof](https://finda.mobin-api.workers.dev/proof) and try to cheat.

## The problem

You lose a bag. A stranger finds it. They do not know who you are, and they have no reason to trust that a promised reward is real. So the bag goes in a drawer.

People do want to return things. In a study of 17,303 lost wallets in 40 countries, 51% of those with a small sum of money were reported, and more when the sum was larger ([Cohn and others, Science, 2019](https://doi.org/10.1126/science.aau8712)). Finda makes returning easy and makes the reward certain.

It is for anyone who carries keys, a bag, a laptop or a wallet.

**Why Stellar.** The finder must see that the money exists, and that the owner cannot take it back. A company could promise that. A contract can show it. Stellar also gives us accounts that open with a fingerprint, fees we can pay for people, and payments that settle in seconds, so a finder with no wallet can be paid on the spot.

## Features

| Feature | File |
|---|---|
| Lock, claim, pay, cancel, give up, donate | [contracts/finda/src/lib.rs](contracts/finda/src/lib.rs) |
| Sticker that is a key, so only someone holding it can claim | [web/src/sticker.js](web/src/sticker.js) |
| Four sticker faces, to print or save as a picture | [web/src/face.js](web/src/face.js) |
| The sticker's character talks to the finder, in the mood its owner picked | [web/src/talk.js](web/src/talk.js) |
| An alert on the owner's phone when a claim goes through | [api/push.js](api/push.js), [web/src/app/alerts.js](web/src/app/alerts.js) |
| Lost poster that proves the reward, without the sticker's key | [web/src/public.js](web/src/public.js), [web/src/art.js](web/src/art.js) |
| Finder and owner can share where they are | [web/src/thread.js](web/src/thread.js) |
| A card for the finder, linked to the payment | [web/src/art.js](web/src/art.js) |
| Account made with a fingerprint | [web/src/wallet.js](web/src/wallet.js) |
| No network fees for anyone | [api/sponsor.js](api/sponsor.js) |
| The finder's pages speak 24 languages, from Hausa, Yorùbá and Igbo to Arabic | [web/src/language.js](web/src/language.js), [docs/TRANSLATIONS.md](docs/TRANSLATIONS.md) |
| A sheet of 12 blank stickers to print, stick on and name later | [web/src/app/sheet.js](web/src/app/sheet.js) |
| A history of every reward, linked to its payment | [web/src/app/history.js](web/src/app/history.js) |
| Private messages between finder and owner | [web/src/mail.js](web/src/mail.js), [api/mailbox.js](api/mailbox.js) |
| Page where anyone can try to cheat | [web/src/proof.js](web/src/proof.js) |

## How Stellar is used

- **Soroban contract** holds the reward and decides who can be paid. [lib.rs](contracts/finda/src/lib.rs)
- **`ed25519_verify`** in the contract checks the sticker's signature. The signature names the finder, so a copied claim is useless. [lib.rs](contracts/finda/src/lib.rs)
- **Stellar Asset Contract** moves the test dollars in and out. [lib.rs](contracts/finda/src/lib.rs)
- **Smart accounts with passkeys** replace seed phrases, through `smart-account-kit` and OpenZeppelin's account contract. [wallet.js](web/src/wallet.js)
- **Sponsored transactions.** Our server is the source account, so people need no XLM. [sponsor.js](api/sponsor.js)
- **Simulation** lets the proof page ask the real contract without spending anything. [proof.js](web/src/proof.js)

## What runs where

```mermaid
flowchart LR
  O[Owner's phone] -->|approves with fingerprint| W[Cloudflare Worker]
  F[Finder's phone] -->|signs with the sticker| W
  W -->|pays the fee and sends| C[Finda contract on Stellar testnet]
  C -->|reward| F
  O <-->|sealed messages| M[(Mailbox)]
  F <-->|sealed messages| M
```

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Finished and not finished

| Finished and running on testnet | Not finished |
|---|---|
| Contract, with every ending run as real transactions | No security audit |
| Fingerprint accounts, stickers, messages, payment | Test dollars that we issue, not USDC |
| Fees paid for everyone | No way to turn the reward into local money |
| Printing a sticker | One charity, and it is a test account we made |
| Four live cheat attempts | A false claim locks that reward until its deadline. The owner can lock another for the real finder |
| Alerts, posters, places, finder's card | Losing the phone and the passkey loses the account |
| Finder's pages in 24 languages | The translations were written with AI. Fluent speakers have not checked them. The owner's app is in English |

What can go wrong, and what we checked, is in [SECURITY.md](SECURITY.md).

## How to run

You need Node 22.12 or newer. There are no settings and no keys.

```
git clone https://github.com/Robotmac01/finda && cd finda && npm ci
npm start
```

`npm start` is the one command. Open http://localhost:8787. It runs the full app against the contract on testnet. The $20 gift comes from our live site, because only that server can make test dollars.

## Tests

- `cargo test`: 22 tests of the contract. They cover every ending, copied claims, early donations, wrong payees and limits.
- `npm test`: 64 tests. Transactions built by our server are read back with the official Stellar SDK.
- `node e2e/journey.mjs`: plays the owner and the finder in a real browser on the live site.
- `node e2e/judge.mjs`: follows the judge steps above, word for word, in two tabs.
- `xvfb-run node e2e/extras.mjs`: turns on alerts in real Chrome, checks that a claim rings the phone, and uses the poster, the talking sticker, places, the card, the history, a blank sticker, signing out and in, and pages in Yorùbá and Arabic.

## Layout

```
contracts/finda   the contract and its tests
api               the server: fees, messages, site
web               the site and the app, with one file per screen in web/src/app
scripts           run, deploy and publish
e2e               the browser tests, and the script that filmed the video
docs              architecture, video, demo script, translations, submission
```

## Credits and license

The design is [Linea](https://21st.dev) by 8B. Photos and libraries are in [CREDITS.md](CREDITS.md). Claude, an AI model by Anthropic, wrote most of the code and these documents, directed by INDUSTRIALIST. [MIT license](LICENSE).
