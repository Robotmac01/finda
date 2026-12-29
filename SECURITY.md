# Security

Finda runs on Stellar testnet with test money. Nobody outside the project has audited it. Do not use it with real money.

## What the contract guarantees

| Rule | Test in `contracts/finda/src/test.rs` |
|---|---|
| Only someone holding the sticker can register it or claim | `registering_needs_the_sticker`, `a_claim_needs_the_sticker` |
| A claim names its finder, so copying it gains nothing | `a_claim_cannot_be_copied_by_someone_else` |
| After a claim, the owner cannot take the reward back | `an_owner_cannot_take_a_claimed_reward_back` |
| The owner can pay only the person who claimed | `an_owner_cannot_pay_someone_who_did_not_claim` |
| The reward goes to charity only after the deadline | `an_unsettled_reward_goes_to_charity_only_after_the_deadline` |
| A reward leaves the contract once | `a_reward_is_paid_once` |

The contract has no admin and cannot be upgraded. The list of charities is fixed when it is deployed.

## What the server can and cannot do

- It pays fees. It cannot move anyone's money, because each action needs its owner's fingerprint or the sticker's signature.
- It pays only for Finda's own actions, up to a maximum fee, with a limit of 60 requests a minute from one address.
- It stores messages it cannot read. The key is in the sticker's link after the `#`, and browsers do not send that part to a server.
- If it goes offline, the app stops. The money stays in the contract, and anyone can still call the contract directly.

## What can go wrong

- **A false claim.** Anyone who sees the QR code can claim without having the item. The owner then has the reward locked until the deadline, when it goes to charity. The owner can lock another reward for the real finder. Keep stickers where they are not easily photographed.
- **An owner who does not pay.** The finder gets nothing, but the owner loses the money too.
- **Messages.** Anyone who has scanned the sticker can read its messages. Do not write home addresses.
- **A lost phone.** The passkey is the account. If it is not backed up by the phone's maker, the account cannot be recovered. The sticker's secret is also kept in the browser.
- **A lost poster** is public. It shows the name of the thing and links it to its public record on Stellar. It holds the public half of the sticker, so it cannot be used to claim.
- **A blank sticker** belongs to whoever names it first. Keep a printed sheet to yourself until its stickers are used.
- **A shared place** is encrypted like any message, and rounded to about ten metres. Anyone with the sticker can open it. The map opens on Google Maps, which then sees the place.
- **Alerts** go through the browser maker's service, such as Google or Apple. They arrive empty, so that service learns the time but not what was found. The server tries three times. If all fail, no alert comes, but the app still shows the claim. Five phones can listen to one sticker, and the first ones stay. A finder who has scanned the sticker could also listen.
- **The film** on the home page comes from YouTube, which is contacted only after somebody presses play.
- **What the public can see.** The public half of each sticker, account addresses, amounts and times are on Stellar. The name of the item is not, unless its owner shares a poster.
- **Our server** sees IP addresses, and when messages are sent.

## Checks we ran

- 22 contract tests and 64 server and app tests.
- Three browser tests on the live site, with a virtual fingerprint reader. One plays the full journey. The other follows the README's steps for judges, word for word. The third uses alerts, posters, places, the card, a blank sticker and two languages.
- Four attempts to cheat against the live contract. They can be repeated at `/proof`.
- A search of the files and the git history for keys.

## What we did not check

- We did not audit `smart-account-kit` or the OpenZeppelin account contract. The kit's authors say it is not audited.
- We did not test on many real phones. The browser tests use Chrome.
- We did not test heavy use.
- No fluent speaker has checked the [translations](docs/TRANSLATIONS.md).

## Report a problem

Open an issue on this repository. Leave out private details.
