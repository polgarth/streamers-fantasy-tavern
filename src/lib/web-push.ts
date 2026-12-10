// Web Push on WebCrypto only, so it runs in Cloudflare Workers.
// Payload encryption: RFC 8291 (aes128gcm, RFC 8188). Sender identity: VAPID, RFC 8292.

export type PushSubscriptionKeys = { endpoint: string; p256dh: string; auth: string };
export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

type Bytes = Uint8Array<ArrayBuffer>;

const encoder = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecode(value: string): Bytes {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8),
  );
}

/** Encrypts a message for one browser subscription (one record, aes128gcm). */
export async function encryptPayload(
  payload: Bytes,
  receiverPublicKey: Bytes,
  authSecret: Bytes,
  salt: Bytes = crypto.getRandomValues(new Uint8Array(16)),
  senderKeys?: CryptoKeyPair,
) {
  // senderKeys is only passed by tests (RFC 8291 test vector); normally a fresh key pair per message.
  const ephemeral =
    senderKeys ??
    ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ])) as CryptoKeyPair);
  const senderPublicKey = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const receiverKey = await crypto.subtle.importKey(
    "raw",
    receiverPublicKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: receiverKey },
      ephemeral.privateKey,
      256,
    ),
  );

  const keyInfo = concat(encoder.encode("WebPush: info\0"), receiverPublicKey, senderPublicKey);
  const ikm = await hkdf(authSecret, sharedSecret, keyInfo, 32);
  const contentKey = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);

  const aesKey = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  // 0x02 marks the last (and only) record.
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      aesKey,
      concat(payload, new Uint8Array([2])),
    ),
  );

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  return concat(
    salt,
    recordSize,
    new Uint8Array([senderPublicKey.length]),
    senderPublicKey,
    ciphertext,
  );
}

/** Signed VAPID token for the push service that owns the endpoint. */
export async function vapidAuthorization(
  endpoint: string,
  vapid: VapidKeys,
  now = Math.floor(Date.now() / 1000),
) {
  const publicKey = base64UrlDecode(vapid.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      d: vapid.privateKey,
      x: base64UrlEncode(publicKey.subarray(1, 33)),
      y: base64UrlEncode(publicKey.subarray(33, 65)),
      ext: true,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = base64UrlEncode(
    encoder.encode(
      JSON.stringify({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: vapid.subject }),
    ),
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      encoder.encode(`${header}.${claims}`),
    ),
  );
  return `vapid t=${header}.${claims}.${base64UrlEncode(signature)}, k=${vapid.publicKey}`;
}

export type PushResult = { endpoint: string; ok: boolean; gone: boolean; status: number };

/** Sends one notification. gone means the subscription no longer exists and should be forgotten. */
export async function sendPush(
  subscription: PushSubscriptionKeys,
  message: unknown,
  vapid: VapidKeys,
  options: { ttl?: number; topic?: string } = {},
): Promise<PushResult> {
  try {
    const body = await encryptPayload(
      encoder.encode(JSON.stringify(message)),
      base64UrlDecode(subscription.p256dh),
      base64UrlDecode(subscription.auth),
    );
    const headers: Record<string, string> = {
      authorization: await vapidAuthorization(subscription.endpoint, vapid),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: String(options.ttl ?? 3 * 3600),
      urgency: "high",
    };
    if (options.topic) headers["topic"] = options.topic;
    const response = await fetch(subscription.endpoint, { method: "POST", headers, body });
    return {
      endpoint: subscription.endpoint,
      ok: response.ok,
      gone: response.status === 404 || response.status === 410,
      status: response.status,
    };
  } catch {
    return { endpoint: subscription.endpoint, ok: false, gone: false, status: 0 };
  }
}
