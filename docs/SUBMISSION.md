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
| Video | Optional. Not made |

## Criteria

**Working product, 30.** The full journey runs on the live site: account, sticker, reward, claim, message, payment. [A browser test plays it](https://github.com/Robotmac01/finda/actions/runs/52415674403).

**Innovation, 25.** The sticker is a key that the contract checks. The finder's claim is bound to them and cannot be copied. The owner cannot keep the money by refusing to pay, so refusing gains nothing.

**Market fit, 25.** Everyone loses things. The finder needs only a camera and a fingerprint. Test money today. USDC and a way to cash out come next.

**Code quality, 20.** 22 contract tests, 26 server and app tests, and a browser test. Checks run on every push.

## Still to do by the entrant

- Register for the hackathon on DoraHacks.
- Submit the project before 21:00 Lagos time (20:00 UTC) on 29 December 2026.
