import { EncryptJWT, jwtDecrypt } from "jose";

export type Field = { label: string; value: string; shared: boolean };
export type Owner = "Taiki" | "Mia";

export function validFields(fields: unknown): fields is Field[] {
  return Array.isArray(fields) && fields.length <= 60 && fields.every(f =>
    f && typeof f.label === "string" && f.label.trim() && f.label.length <= 64 &&
    typeof f.value === "string" && f.value.trim() && f.value.length <= 400 &&
    typeof f.shared === "boolean" && Object.keys(f).length === 3);
}

export function sharedFields(fields: Field[]) {
  return fields.filter(f => f.shared === true);
}

function key() {
  const secret = process.env.MIAKI_PROFILE_KEY;
  if (!secret || !/^[a-f0-9]{64}$/.test(secret)) throw new Error("Profile key unavailable");
  return Buffer.from(secret, "hex");
}

export function seal(owner: Owner, fields: Field[]) {
  if (!validFields(fields)) throw new Error("Invalid fields");
  return new EncryptJWT({ fields }).setSubject(owner)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" }).encrypt(key());
}

export async function unseal(owner: Owner, data: string) {
  const { payload } = await jwtDecrypt(data, key(), {
    subject: owner, keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
  });
  if (!validFields(payload.fields)) throw new Error("Invalid profile");
  return payload.fields;
}
