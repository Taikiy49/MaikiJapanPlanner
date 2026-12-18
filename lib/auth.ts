import { cookies } from "next/headers";
import { issueSession, lifetime, sessionUser, validSession } from "./session";

const secure = process.env.NODE_ENV === "production";
export const cookieName = secure ? "__Host-miaki" : "miaki-dev";
export const options = { httpOnly: true, secure, path: "/", sameSite: "lax" } as const;

export async function signedIn() {
  return validSession((await cookies()).get(cookieName)?.value);
}

export function sameOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}

export async function guard(request: Request) {
  const jar = await cookies();
  const user = await sessionUser(jar.get(cookieName)?.value);
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (request.method !== "GET" && !sameOrigin(request)) return new Response(null, { status: 403 });
  if (user.expires - Date.now() / 1000 < lifetime - 86400) {
    jar.set(cookieName, await issueSession(user.email), { ...options, maxAge: lifetime });
  }
}
