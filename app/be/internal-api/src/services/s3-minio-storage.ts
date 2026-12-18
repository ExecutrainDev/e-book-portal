/**
 * Minimal dependency-free S3-compatible client (AWS Signature Version 4).
 *
 * Implemented for S3-compatible object storage such as MinIO so the platform
 * can run without Azure Blob Storage. Uses only Node built-ins (crypto + fetch)
 * so no additional npm dependencies are required at build time.
 *
 * The module is intentionally self-contained (no imports of app code) so it can
 * be exercised directly by tooling: copy it next to an ESM test harness and
 * run with Node's TypeScript type-stripping.
 */

import { createHash, createHmac } from "node:crypto";

export type S3StorageConfig = {
  /** Public S3 endpoint, e.g. https://s3.example.com (no trailing slash). */
  endpoint: string;
  region: string;
  accessKey: string;
  secretKey: string;
};

export class S3RequestError extends Error {
  status: number;
  body: string;

  constructor(status: number, body: string) {
    super(`S3 request failed with status ${status}`);
    this.status = status;
    this.body = body;
  }
}

const sha256hex = (data: Buffer | string): string => createHash("sha256").update(data).digest("hex");
const hmac = (key: Buffer | string, data: string): Buffer => createHmac("sha256", key).update(data).digest();

/** AWS URI encoding (RFC 3986 unreserved characters stay literal). */
export function awsUriEncode(value: string, encodeSlash = true): string {
  return encodeURIComponent(value)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%2F/g, encodeSlash ? "%2F" : "/");
}

/** Canonical request path for an object, path-style: /bucket/key. */
export function objectPath(container: string, blobName: string): string {
  return `/${awsUriEncode(container, false)}/${blobName.split("/").map((segment) => awsUriEncode(segment)).join("/")}`;
}

function hostOf(endpoint: string): string {
  return new URL(endpoint).host;
}

function amzTimestamps(): { amzDate: string; dateStamp: string } {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function signingKey(secretKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmac(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  return hmac(kService, "aws4_request");
}

/** Signed S3 REST request using Authorization header SigV4 (for PUT/GET/DELETE). */
async function signedS3Request(
  config: S3StorageConfig,
  method: "GET" | "PUT" | "DELETE" | "HEAD",
  path: string,
  options: {
    body?: Buffer;
    extraHeaders?: Record<string, string>;
  } = {},
): Promise<Response> {
  const { amzDate, dateStamp } = amzTimestamps();
  const body = options.body ?? Buffer.alloc(0);
  const headers: Record<string, string> = {
    host: hostOf(config.endpoint),
    "x-amz-date": amzDate,
    "x-amz-content-sha256": sha256hex(body),
    ...(options.extraHeaders ?? {}),
  };
  for (const [name, value] of Object.entries(headers)) {
    if (name !== name.toLowerCase()) {
      headers[name.toLowerCase()] = value;
      delete headers[name];
    }
  }
  const signedNames = Object.keys(headers).sort();
  const canonicalHeaders = signedNames.map((name) => `${name}:${String(headers[name]).trim()}\n`).join("");
  const payloadHash = headers["x-amz-content-sha256"];
  const canonicalRequest = [method, path, "", canonicalHeaders, signedNames.join(";"), payloadHash].join("\n");
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256hex(canonicalRequest)].join("\n");
  const signature = createHmac("sha256", signingKey(config.secretKey, dateStamp, config.region))
    .update(stringToSign)
    .digest("hex");
  headers.authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${scope}, ` +
    `SignedHeaders=${signedNames.join(";")}, Signature=${signature}`;

  // GET/HEAD must not carry a body, even an empty one (undici rejects it).
  // Cast: Node's Buffer types as ArrayBufferView<ArrayBufferLike> while this
  // build's BodyInit expects ArrayBuffer-backed views; they are compatible at
  // runtime, so bridge the stricter typing via the fetch signature itself.
  const fetchInit = {
    method,
    headers,
    ...(options.body ? { body: options.body } : {}),
  } as unknown as Parameters<typeof fetch>[1];
  return fetch(`${config.endpoint}${path}`, fetchInit);
}

async function requestOrThrow(
  config: S3StorageConfig,
  method: "GET" | "PUT" | "DELETE" | "HEAD",
  path: string,
  options: { body?: Buffer; extraHeaders?: Record<string, string> } = {},
): Promise<Response> {
  const response = await signedS3Request(config, method, path, options);
  if (!response.ok) {
    const body = (await response.text()).slice(0, 500);
    throw new S3RequestError(response.status, body);
  }
  return response;
}

async function ensureBucket(config: S3StorageConfig, container: string): Promise<void> {
  await requestOrThrow(config, "PUT", `/${awsUriEncode(container, false)}`);
}

/** Presigned GET URL (query string SigV4). Synchronous, like the Azure SAS variant. */
export function presignedGetObjectUrl(
  config: S3StorageConfig,
  container: string,
  blobName: string,
  expiresInSeconds: number,
): string {
  const { amzDate, dateStamp } = amzTimestamps();
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKey}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.max(60, Math.min(604_800, expiresInSeconds))),
    "X-Amz-SignedHeaders": "host",
  };
  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((name) => `${awsUriEncode(name)}=${awsUriEncode(queryParams[name])}`)
    .join("&");
  const path = objectPath(container, blobName);
  const canonicalRequest = `GET\n${path}\n${canonicalQuery}\nhost:${hostOf(config.endpoint)}\n\nhost\nUNSIGNED-PAYLOAD`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256hex(canonicalRequest)].join("\n");
  const signature = createHmac("sha256", signingKey(config.secretKey, dateStamp, config.region))
    .update(stringToSign)
    .digest("hex");
  return `${config.endpoint}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/** Upload an object. Creates the bucket when it does not exist yet. */
export async function s3UploadBlob(
  config: S3StorageConfig,
  container: string,
  blobName: string,
  buffer: Buffer,
  contentType: string,
  downloadName?: string,
): Promise<{ etag: string | null }> {
  const path = objectPath(container, blobName);
  const extraHeaders: Record<string, string> = {
    "content-type": contentType,
    "cache-control": "private, no-store",
    "if-none-match": "*",
  };
  if (downloadName) {
    extraHeaders["content-disposition"] = `inline; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
  }
  try {
    const response = await requestOrThrow(config, "PUT", path, { body: buffer, extraHeaders });
    return { etag: response.headers.get("etag") };
  } catch (error) {
    const isMissingBucket = error instanceof S3RequestError && error.status === 404 && /NoSuchBucket/.test(error.body);
    if (!isMissingBucket) throw error;
    await ensureBucket(config, container);
    const response = await requestOrThrow(config, "PUT", path, { body: buffer, extraHeaders });
    return { etag: response.headers.get("etag") };
  }
}

/** Download an object as a Buffer. Throws S3RequestError with status 404 when missing. */
export async function s3DownloadBlob(config: S3StorageConfig, container: string, blobName: string): Promise<Buffer> {
  const response = await signedS3Request(config, "GET", objectPath(container, blobName));
  if (response.status === 404) throw new S3RequestError(404, "NoSuchKey");
  if (!response.ok) throw new S3RequestError(response.status, (await response.text()).slice(0, 500));
  return Buffer.from(await response.arrayBuffer());
}

/** Delete an object. Missing objects are treated as success (deleteIfExists semantics). */
export async function s3DeleteBlob(config: S3StorageConfig, container: string, blobName: string): Promise<void> {
  const response = await signedS3Request(config, "DELETE", objectPath(container, blobName));
  if (!response.ok && response.status !== 404) {
    throw new S3RequestError(response.status, (await response.text()).slice(0, 500));
  }
}
