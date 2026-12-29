// An account is a Stellar smart account that opens with a fingerprint, face or
// screen lock. The key never leaves the phone, and Finda pays the network fees.
import "./patient.js";
import { IndexedDBStorage, SmartAccountKit } from "smart-account-kit";
import { told } from "./dom.js";
import { NETWORK, RPC_URL, post, prepare } from "./chain.js";

// Published on testnet by the kit's authors. See docs/ARCHITECTURE.md.
const ACCOUNT_CODE = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const PASSKEY_CHECKER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";

const kits = {};
// Owners and finders are kept apart, so one phone can be both.
const kit = (role) => (kits[role] ??= new SmartAccountKit({
  rpcUrl: RPC_URL, networkPassphrase: NETWORK, accountWasmHash: ACCOUNT_CODE, webauthnVerifierAddress: PASSKEY_CHECKER,
  storage: new IndexedDBStorage(`finda-${role}`), relayerUrl: `${location.origin}/api/relay`, rpName: "Finda",
}));

/** The account already open on this phone, without asking for anything. */
export async function current(role) {
  try { return (await kit(role).connectWallet())?.contractId ?? null; } catch (error) { console.warn(error); return null; }
}

export async function create(role) {
  const name = role === "owner" ? "My things" : "My rewards";
  const made = await kit(role).createWallet("Finda", name, { autoSubmit: true });
  if (made.submitResult && !made.submitResult.success) throw made.submitResult.error ?? told("The account was not created. Try again.");
  return made.contractId;
}

export async function signIn(role) {
  const found = await kit(role).connectWallet({ fresh: true });
  if (!found) throw told("No account was chosen.");
  return found.contractId;
}

export const signOut = (role) => kit(role).disconnect();
export const gift = (address) => post("/api/gift", { address });

/** Runs a contract action that the open account must approve. */
export async function approve(role, name, args) {
  const tx = await prepare(name, args);
  const sent = await kit(role).signAndSubmit(tx);
  if (!sent.success) throw sent.error ?? told("That did not go through. Try again.");
  return sent.hash;
}
