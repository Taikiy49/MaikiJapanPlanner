import { cookies } from "next/headers";
import { get, put } from "@vercel/blob";
import { cookieName, sameOrigin } from "@/lib/auth";
import { sessionUser } from "@/lib/session";
import { seal, unseal, validFields, type Owner } from "@/lib/profile";

async function viewer(): Promise<Owner | null> {
  const user = await sessionUser((await cookies()).get(cookieName)?.value);
  if (user?.email === "taikiy49@gmail.com") return "Taiki";
  if (user?.email === "mimiumesurf@gmail.com") return "Mia";
  return null;
}

const path = (owner: Owner) => "profiles/" + owner + ".jwe";
const headers = { "Cache-Control": "private, no-store" };

async function read(owner: Owner) {
  const file = await get(path(owner), { access: "private", useCache: false });
  if (!file) return { fields: [], version: null };
  if (file.statusCode !== 200) throw new Error("Profile unavailable");
  return { fields: await unseal(owner, await new Response(file.stream).text()), version: file.blob.etag };
}

export async function GET() {
  const owner = await viewer();
  if (!owner) return new Response(null, { status: 401 });
  const partner = owner === "Taiki" ? "Mia" : "Taiki";
  const [mine, other] = await Promise.all([read(owner), read(partner)]);
  return Response.json({ owner, partner, ...mine, shared: other.fields }, { headers });
}

export async function PUT(request: Request) {
  const owner = await viewer();
  if (!owner) return new Response(null, { status: 401 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!validFields(body?.fields)) return new Response(null, { status: 400 });
  const current = await read(owner);
  if (current.version !== body.version) return new Response(null, { status: 409 });
  const file = await put(path(owner), await seal(owner, body.fields.map((field: import("@/lib/profile").Field) => ({ ...field, shared: true }))), {
    access: "private", addRandomSuffix: false, allowOverwrite: !!current.version,
    ifMatch: current.version ?? undefined,
  });
  return Response.json({ version: file.etag }, { headers });
}
