# Architecture

## Parts

| Part | Runs on | Knows |
|---|---|---|
| App | The phone's browser | The sticker's secret, the passkey |
| Worker | Cloudflare | The key that pays fees. No user keys |
| Mailbox | Cloudflare, one per sticker | Encrypted messages and their times, and the phones to ring |
| Contract | Stellar testnet | Sticker public keys, addresses, amounts, deadlines |

## A sticker is a key

The app makes 32 random bytes. They become an Ed25519 key pair. The secret half goes in the QR code, after the `#` in the link. The public half is stored in the contract. Whoever holds the sticker can sign, and the contract can check. A digit after the secret says which mood the sticker has, so the finder meets the same character.

## The life of a reward

1. **Register.** The sticker signs the owner's address. The contract stores the owner.
2. **Lock.** The owner approves with a fingerprint. The money moves into the contract. The owner picks a time limit from one minute to 30 days.
3. **Claim.** The finder scans. The sticker signs the finder's address and the case number. The time limit starts.
4. **End.** One of these:
   - The owner pays the finder.
   - The finder gives up the claim, and the owner gets the money back.
   - The time runs out, and anyone can send the money to charity.
   - Nobody claimed, and the owner takes it back.

An owner can lock a new reward once the last one is claimed, so a false claim does not block the real finder.

## How an action reaches Stellar

1. The app asks the contract what would happen. If the contract refuses, the person sees why, and nothing is sent.
2. The passkey approves the action.
3. The app sends the action to `/api/relay`.
4. The Worker reads the action, checks that it is one of Finda's, and signs as the account that pays the fee.
5. The Worker sends it, waits for the network, and answers.

The Worker writes Stellar's binary format by hand in `api/xdr.js`, to stay small. The tests read every result back with the official SDK.

## Accounts

Accounts are smart contracts from OpenZeppelin, made through `smart-account-kit` 0.11.1. We use code that its authors published on testnet:

- Account code: `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1`
- Passkey checker: `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F`

## Messages

The app makes an AES-256-GCM key from the sticker's secret with HKDF. Messages are encrypted on the phone and signed by the sticker. The Worker checks the signature, so only someone with the sticker can write. It keeps the last 100.

The finder's or owner's place is sent as a message too. After a payment, the owner's app sends the transaction's hash the same way, for the finder's card.

## Alerts

1. The owner turns alerts on. The browser gives the app an address at its maker's push service.
2. The sticker signs that address, and the Worker stores it with that sticker. Only the push services of Google, Apple, Mozilla and Microsoft are accepted.
3. When a claim succeeds on Stellar, the Worker sends an empty push to each address, signed with a key it made for this. If the push service is busy, it tries up to three times.
4. The phone shows the alert. The words are already in `web/src/sw.js`.

## Lost posters

A poster's link is `/lost#` with the sticker's public half and the thing's name. The page reads the reward from the contract. It cannot claim, because it does not have the secret half.

## Blank stickers and languages

A sheet holds 12 new secrets, made in the browser and kept nowhere else. Scanning one shows that the contract has no owner for it, and offers to use it.

The finder's pages pick the browser's language, or the one the finder chose. The English sentence is the key, so a missing translation shows English. A language loads only when it is used.

## Publishing

GitHub builds the site and sends it to the Worker. GitHub signs a short token that names this repository, branch and workflow, and the Worker checks it. No password is stored. The Worker's own code is bundled by the `site` workflow with **server** ticked, and installed by the owner of the Cloudflare account, with the settings in `wrangler.json`.

When testnet is reset, run the `site` workflow with **contract** ticked. It builds the contract, deploys it, runs the four endings again and publishes the new addresses. Then update `deployment.json` here.
