# Submission

## Requirements

| Asked for | Proof |
|---|---|
| Public repository with full source | https://github.com/Robotmac01/finda |
| README: what, for whom, how to run | [README](../README.md) |
| Says what is unfinished | [README, Finished and not finished](../README.md#finished-and-not-finished) |
| Runs on testnet or mainnet, with IDs | Testnet: `CAMSKSJD6JCJEP47BT46PCHHSWTTG77EMDPFCBS75UDR73ZFWXYLSPJD`. Hashes in [deployment.json](../deployment.json) |
| One command to start | `npm start`, in [How to run](../README.md#how-to-run) |
| Live link | https://finda.mobin-api.workers.dev |
| Work done in the event | First commit is on 29 December 2026 |
| Video, optional | [110 seconds on YouTube](https://youtu.be/Bj9R1ngrx2A), and [the file](finda.mp4) |

## Criteria

**Working product, 30.** The full journey runs on the live site: account, sticker, reward, claim, message, payment. [Browser tests play it](https://github.com/Robotmac01/finda/actions/runs/52518026325).

**Innovation, 25.** The sticker is a key that the contract checks. The finder's claim is bound to them and cannot be copied. The owner cannot keep the money by refusing to pay, so refusing gains nothing. A poster proves the reward to anyone without giving away the key to claim it.

**Market fit, 25.** Everyone loses things. The finder needs only a camera and a fingerprint. The owner's phone rings when something is found, and a poster can go on WhatsApp. The finder can be anyone, so their pages speak 24 languages. A family can print 12 stickers at once. Test money today. USDC and a way to cash out come next.

**Code quality, 20.** 22 contract tests, 64 server and app tests, and three browser tests. Checks run on every push.
