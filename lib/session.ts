import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const allowed = new Set(["mimiumesurf@gmail.com", "taikiy49@gmail.com", "taiemammy@gmail.com"]);
export const lifetime = 90 * 24 * 3600;

export function approvedEmail(email: unknown, verified: unknown) {
  if (verified !== true || typeof email !== "string") return null;
  return allowed.has(email.toLowerCase()) ? email.toLowerCase() : null;
}

export async function googleUser(token: string) {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) throw new Error("Missing client ID");
  const { payload } = await jwtVerify(token, googleKeys, {
    audience, issuer: ["accounts.google.com", "https://accounts.google.com"],
    algorithms: ["RS256"], requiredClaims: ["exp", "iat", "sub", "email", "email_verified"],
  });
  if (payload.azp && payload.azp !== audience) return null;
  return approvedEmail(payload.email, payload.email_verified);
}

function key() {
  const secret = process.env.MIAKI_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Missing session key");
  return new TextEncoder().encode(secret);
}

export function issueSession(email: string) {
  if (!allowed.has(email)) throw new Error("Access denied");
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setIssuer("miaki").setAudience("planner").setSubject(email).setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + lifetime).sign(key());
}

export async function validSession(token?: string) {
  return Boolean(await sessionUser(token));
}

export async function sessionUser(token?: string) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), {
      algorithms: ["HS256"], issuer: "miaki", audience: "planner", requiredClaims: ["exp", "sub"],
    });
    return payload.sub && allowed.has(payload.sub) ? { email: payload.sub, expires: payload.exp! } : null;
  } catch {
    return null;
  }
}
