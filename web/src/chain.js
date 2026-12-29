// Talks to the Finda contract on Stellar testnet.
import "./patient.js";
import { told } from "./dom.js";
import { RPC_URL } from "./network.js";
import { Asset, Networks, contract, rpc } from "@stellar/stellar-sdk";

export { RPC_URL };
export const NETWORK = Networks.TESTNET;
export const explorer = (kind, id) => `https://stellar.expert/explorer/testnet/${kind}/${id}`;

let ready;
/** Loads the live contract's address, then its functions from the network itself. */
export const connect = () => (ready ??= (async () => {
  const answer = await fetch("/deployment.json");
  if (!answer.ok) throw told("Finda is being set up. Try again in a few minutes.");
  const live = await answer.json();
  const client = await contract.Client.from({ contractId: live.contract, rpcUrl: RPC_URL, networkPassphrase: NETWORK });
  return { live, client, server: new rpc.Server(RPC_URL) };
})().catch((error) => { ready = undefined; throw error; }));

/** Asks the contract what would happen. Throws the contract's own refusal. */
export async function prepare(name, args) {
  const { client } = await connect();
  // The SDK adds _ to names that JavaScript reserves, such as "case".
  const tx = await (client[name] ?? client[`${name}_`]).call(client, args);
  if (rpc.Api.isSimulationError(tx.simulation)) throw new Error(tx.simulation.error);
  return tx;
}

async function read(name, args) {
  const { result } = await prepare(name, args);
  return result?.unwrap ? result.unwrap() : result;
}

/** A sticker's owner and its newest case, or null when nobody has registered it. */
export async function look(tag) {
  let record;
  try { record = await read("tag", { tag }); } catch (error) {
    if (/#2\)/.test(error.message)) return null;
    throw error;
  }
  return { owner: record.owner, cases: record.cases, latest: record.cases ? await lookCase(tag, record.cases) : null };
}

export async function lookCase(tag, number) {
  const { reward, hold, charity, status } = await read("case", { tag, case: number });
  const [detail] = status.values ?? [];
  return { number, reward, hold, charity, status: status.tag, finder: detail?.finder, deadline: detail?.deadline, paidTo: status.tag === "Paid" ? detail : undefined };
}

export async function balance(address) {
  const { live, server } = await connect();
  const { balanceEntry } = await server.getSACBalance(address, new Asset(...live.asset.split(":")), NETWORK);
  return BigInt(balanceEntry?.amount ?? 0);
}

export async function post(path, body) {
  const answer = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const result = await answer.json().catch(() => ({}));
  if (!answer.ok || result.success === false) throw new Error(result.error ?? "Finda did not answer. Try again");
  return result;
}

/** Runs an action nobody's account has to approve. The sticker's proof is inside it. */
export async function relay(name, args) {
  const tx = await prepare(name, args);
  return post("/api/relay", { func: tx.built.operations[0].func.toXdr("base64"), auth: [] });
}
