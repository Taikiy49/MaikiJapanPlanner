import { NextResponse } from "next/server";
import { cookieName, options, sameOrigin } from "@/lib/auth";
import { googleUser, issueSession, lifetime } from "@/lib/session";

export async function POST(request: Request) {
  if (!sameOrigin(request) || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.credential !== "string") return new Response(null, { status: 400 });
  try {
    const email = await googleUser(body.credential);
    if (!email) return new Response(null, { status: 403 });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(cookieName, await issueSession(email), { ...options, maxAge: lifetime });
    return response;
  } catch {
    return new Response(null, { status: 401 });
  }
}
