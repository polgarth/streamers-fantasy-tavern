import { afterEach, describe, expect, it, vi } from "vitest";
import {
  base64UrlDecode,
  base64UrlEncode,
  encryptPayload,
  sendPush,
  vapidAuthorization,
} from "@/lib/web-push";

type Bytes = Uint8Array<ArrayBuffer>;
const encoder = new TextEncoder();

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8),
  );
}

/** What a browser does with an incoming push (RFC 8291), written independently of the sender. */
async function browserDecrypt(body: Bytes, receiver: CryptoKeyPair, authSecret: Bytes) {
  const salt = body.subarray(0, 16);
  const recordSize = new DataView(body.buffer, body.byteOffset).getUint32(16);
  const keyLength = body[20]!;
  const senderPublic = body.subarray(21, 21 + keyLength);
  const ciphertext = body.subarray(21 + keyLength);
  const receiverPublic = new Uint8Array(await crypto.subtle.exportKey("raw", receiver.publicKey));
  const senderKey = await crypto.subtle.importKey(
    "raw",
    senderPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: senderKey }, receiver.privateKey, 256),
  );
  const info = new Uint8Array([
    ...encoder.encode("WebPush: info\0"),
    ...receiverPublic,
    ...senderPublic,
  ]);
  const ikm = await hkdf(authSecret, shared, info, 32);
  const key = await crypto.subtle.importKey(
    "raw",
    await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16),
    "AES-GCM",
    false,
    ["decrypt"],
  );
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ciphertext),
  );
  expect(plain.at(-1)).toBe(2);
  return { recordSize, keyLength, text: new TextDecoder().decode(plain.subarray(0, -1)) };
}

async function receiverKeys() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  return {
    pair,
    publicRaw: new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
    auth: crypto.getRandomValues(new Uint8Array(16)),
  };
}

async function vapidKeys() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return {
    pair,
    vapid: {
      publicKey: base64UrlEncode(publicRaw),
      privateKey: jwk.d!,
      subject: "mailto:test@example.com",
    },
  };
}

describe("Web Push encryption", () => {
  it("produces a message the browser can decrypt", async () => {
    const receiver = await receiverKeys();
    const message = JSON.stringify({
      title: "Aelicia is streaming",
      url: "https://www.twitch.tv/aelicia",
    });
    const body = await encryptPayload(encoder.encode(message), receiver.publicRaw, receiver.auth);
    const result = await browserDecrypt(body, receiver.pair, receiver.auth);
    expect(result).toEqual({ recordSize: 4096, keyLength: 65, text: message });
  });

  it("matches the RFC 8291 test vector (Appendix A)", async () => {
    const asPublic = base64UrlDecode(
      "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
    );
    const jwk = {
      kty: "EC",
      crv: "P-256",
      d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
      x: base64UrlEncode(asPublic.subarray(1, 33)),
      y: base64UrlEncode(asPublic.subarray(33)),
      ext: true,
    };
    const senderKeys = {
      privateKey: await crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveBits"],
      ),
      publicKey: await crypto.subtle.importKey(
        "raw",
        asPublic,
        { name: "ECDH", namedCurve: "P-256" },
        true,
        [],
      ),
    } as CryptoKeyPair;
    const body = await encryptPayload(
      encoder.encode("When I grow up, I want to be a watermelon"),
      base64UrlDecode(
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      ),
      base64UrlDecode("BTBZMqHH6r4Tts7J_aSIgg"),
      base64UrlDecode("DGv6ra1nlYgDCS1FRnbzlw"),
      senderKeys,
    );
    expect(base64UrlEncode(body)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("can't be read with the wrong auth secret", async () => {
    const receiver = await receiverKeys();
    const body = await encryptPayload(encoder.encode("secret"), receiver.publicRaw, receiver.auth);
    await expect(
      browserDecrypt(body, receiver.pair, crypto.getRandomValues(new Uint8Array(16))),
    ).rejects.toThrow();
  });
});

describe("VAPID", () => {
  it("signs a token the push service can verify", async () => {
    const { pair, vapid } = await vapidKeys();
    const header = await vapidAuthorization(
      "https://fcm.googleapis.com/fcm/send/abc",
      vapid,
      1_800_000_000,
    );
    const [, token, key] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(key).toBe(vapid.publicKey);
    const [head, claims, signature] = token!.split(".");
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(claims!)))).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: 1_800_000_000 + 43_200,
      sub: "mailto:test@example.com",
    });
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      base64UrlDecode(signature!),
      encoder.encode(`${head}.${claims}`),
    );
    expect(valid).toBe(true);
  });
});

describe("Sending", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts an encrypted body and reports expired subscriptions", async () => {
    const receiver = await receiverKeys();
    const { vapid } = await vapidKeys();
    const subscription = {
      endpoint: "https://push.example/sub/1",
      p256dh: base64UrlEncode(receiver.publicRaw),
      auth: base64UrlEncode(receiver.auth),
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 410 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(
      await sendPush(subscription, { title: "Hi" }, vapid, { topic: "live-abc" }),
    ).toMatchObject({ ok: true, gone: false });
    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      RequestInit & { headers: Record<string, string> },
    ];
    expect(url).toBe(subscription.endpoint);
    expect(init.headers).toMatchObject({
      "content-encoding": "aes128gcm",
      topic: "live-abc",
      urgency: "high",
    });
    expect((await browserDecrypt(init.body as Bytes, receiver.pair, receiver.auth)).text).toBe(
      '{"title":"Hi"}',
    );

    expect(await sendPush(subscription, { title: "Hi" }, vapid)).toMatchObject({
      ok: false,
      gone: true,
      status: 410,
    });
  });
});
