import { NextResponse } from "next/server";
import { cookieName, options, sameOrigin } from "@/lib/auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.set(cookieName, "", { ...options, maxAge: 0 });
  return response;
}
