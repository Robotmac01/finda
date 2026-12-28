// Lets this project's own GitHub workflow publish the site. GitHub signs a short
// lived token naming the repository, branch and workflow, so no password is stored.

const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "finda-site";

export const githubKeys = async () => (await (await fetch(`${ISSUER}/.well-known/jwks`)).json()).keys;

export async function trusted(token, env, keys, now = Date.now() / 1000) {
  const parts = (token ?? "").split(".");
  if (parts.length !== 3) return false;
  const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  try {
    const [head, claims] = parts.slice(0, 2).map((part) => JSON.parse(new TextDecoder().decode(bytes(part))));
    if (head.alg !== "RS256") return false;
    const jwk = (await keys()).find((key) => key.kid === head.kid);
    if (!jwk) return false;
    const rsa = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, rsa, false, ["verify"]);
    const message = new TextEncoder().encode(parts.slice(0, 2).join("."));
    if (!await crypto.subtle.verify(rsa.name, key, bytes(parts[2]), message)) return false;
    return claims.iss === ISSUER && claims.aud === AUDIENCE && claims.exp > now && claims.nbf <= now + 30
      && claims.repository === env.REPOSITORY && String(claims.repository_id) === env.REPOSITORY_ID
      && claims.job_workflow_ref === `${env.REPOSITORY}/.github/workflows/site.yml@refs/heads/main`
      && claims.ref === "refs/heads/main" && ["push", "workflow_dispatch"].includes(claims.event_name);
  } catch { return false; }
}
