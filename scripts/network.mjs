// Small helpers for running real transactions on Stellar testnet from Node.
import { Keypair, Networks, Operation, TransactionBuilder, contract, rpc } from "@stellar/stellar-sdk";

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const NETWORK = Networks.TESTNET;
export const server = new rpc.Server(RPC_URL);
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Makes a new account with free test XLM. */
export async function newAccount() {
  const pair = Keypair.random();
  for (let i = 0; ; i++) {
    const answer = await fetch(`https://friendbot.stellar.org/?addr=${pair.publicKey()}`);
    if (answer.ok) return pair;
    if (i === 4) throw new Error(`The testnet faucet answered ${answer.status}`);
    await wait(3000);
  }
}

/** Sends operations and waits. Returns the hash and what the contract answered. */
export async function send(pair, ...operations) {
  const account = await server.getAccount(pair.publicKey());
  const builder = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: NETWORK });
  for (const operation of operations) builder.addOperation(operation);
  let tx = builder.setTimeout(120).build();
  if (operations.some((operation) => operation.body.type === "invokeHostFunction")) tx = await server.prepareTransaction(tx);
  tx.sign(pair);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`Refused: ${JSON.stringify(sent.errorResult ?? sent)}`);
  for (let i = 0; i < 60; i++) {
    const seen = await server.getTransaction(sent.hash);
    if (seen.status === "SUCCESS") return { hash: sent.hash, value: seen.returnValue };
    if (seen.status === "FAILED") throw new Error(`Failed: ${sent.hash}`);
    await wait(1000);
  }
  throw new Error(`No answer yet: ${sent.hash}`);
}

/** The contract as an object with one method per function, called by `pair`. */
export async function connect(contractId, pair) {
  const client = await contract.Client.from({ contractId, rpcUrl: RPC_URL, networkPassphrase: NETWORK, publicKey: pair.publicKey(), ...contract.basicNodeSigner(pair, NETWORK) });
  return async (name, args) => {
    const tx = await client[name](args);
    const sent = await tx.signAndSend();
    const result = sent.result?.unwrap ? sent.result.unwrap() : sent.result;
    return { hash: sent.sendTransactionResponse.hash, result };
  };
}
