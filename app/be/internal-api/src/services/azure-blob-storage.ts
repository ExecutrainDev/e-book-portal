import {
  BlobSASPermissions,
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
} from "@azure/storage-blob";
import { env } from "../config/env";
import { AppError } from "../errors/app-error";
import {
  presignedGetObjectUrl,
  s3DeleteBlob,
  s3DownloadBlob,
  s3UploadBlob,
  S3RequestError,
} from "./s3-minio-storage";
import type { S3StorageConfig } from "./s3-minio-storage";

export type BlobContainerKind = "image" | "video" | "documents";
export type StoredBlob = { blobKey: string; url: string; etag: string | null; container: BlobContainerKind };

let cached: { service: BlobServiceClient; credential: StorageSharedKeyCredential; accountName: string } | null = null;

function storage() {
  if (cached) return cached;
  if (!env.azureStorageConnectionString) throw new AppError(503, "Azure Blob Storage is not configured");
  const accountName = /(?:^|;)\s*AccountName=([^;]+)/i.exec(env.azureStorageConnectionString)?.[1];
  const accountKey = /(?:^|;)\s*AccountKey=([^;]+)/i.exec(env.azureStorageConnectionString)?.[1];
  if (!accountName || !accountKey) throw new AppError(503, "Azure Storage connection string must include AccountName and AccountKey");
  cached = {
    service: BlobServiceClient.fromConnectionString(env.azureStorageConnectionString),
    credential: new StorageSharedKeyCredential(accountName, accountKey),
    accountName,
  };
  return cached;
}

/**
 * S3-compatible object storage (e.g. MinIO) takes precedence over Azure Blob
 * Storage when configured via S3_* environment variables. Bucket names reuse
 * the AZURE_STORAGE_*_CONTAINER variables so blob keys stay backend-agnostic.
 */
function s3Storage(): S3StorageConfig | null {
  if (!env.s3Endpoint || !env.s3AccessKey || !env.s3SecretKey) return null;
  return {
    endpoint: env.s3Endpoint.replace(/\/+$/, ""),
    region: env.s3Region,
    accessKey: env.s3AccessKey,
    secretKey: env.s3SecretKey,
  };
}

export function storageContainer(kind: BlobContainerKind): string {
  if (kind === "image") return env.azureStorageImageContainer;
  if (kind === "video") return env.azureStorageVideoContainer;
  return env.azureStorageDocumentsContainer;
}

export function parseBlobKey(blobKey: string): { container: string; blobName: string } {
  const slash = blobKey.indexOf("/");
  if (slash < 1 || slash === blobKey.length - 1) throw new AppError(404, "Stored file reference is invalid");
  return { container: blobKey.slice(0, slash), blobName: blobKey.slice(slash + 1) };
}

export function isAzureBlobKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const known = [env.azureStorageImageContainer, env.azureStorageVideoContainer, env.azureStorageDocumentsContainer];
  return known.some((container) => value.startsWith(`${container}/`));
}

export async function uploadBlob(input: {
  container: BlobContainerKind;
  blobName: string;
  buffer: Buffer;
  contentType: string;
  downloadName?: string;
}): Promise<StoredBlob> {
  const s3 = s3Storage();
  if (s3) {
    const containerName = storageContainer(input.container);
    const blobName = input.blobName.replace(/^\/+/, "");
    let etag: string | null;
    try {
      ({ etag } = await s3UploadBlob(s3, containerName, blobName, input.buffer, input.contentType, input.downloadName));
    } catch (error) {
      if (error instanceof S3RequestError && error.status === 412) {
        throw new AppError(409, "Stored file already exists");
      }
      throw error;
    }
    const blobKey = `${containerName}/${blobName}`;
    // Persist a stable URL for lookup only. Generate short-lived presigned URLs at read time.
    return { blobKey, url: `${s3.endpoint}/${blobKey}`, etag, container: input.container };
  }
  const { service } = storage();
  const containerName = storageContainer(input.container);
  const container = service.getContainerClient(containerName);
  await container.createIfNotExists();
  const blob = container.getBlockBlobClient(input.blobName.replace(/^\/+/, ""));
  const result = await blob.uploadData(input.buffer, {
    blobHTTPHeaders: {
      blobContentType: input.contentType,
      blobContentDisposition: input.downloadName
        ? `inline; filename*=UTF-8''${encodeURIComponent(input.downloadName)}`
        : undefined,
      blobCacheControl: "private, no-store",
    },
    conditions: { ifNoneMatch: "*" },
  });
  const blobKey = `${containerName}/${blob.name}`;
  // Persist a stable URL for lookup only. Generate short-lived SAS URLs at read time.
  return { blobKey, url: blob.url, etag: result.etag ?? null, container: input.container };
}

export function createBlobReadUrl(blobKey: string, expiresInSeconds = 300): string {
  if (!isAzureBlobKey(blobKey)) throw new AppError(404, "Stored file is not in a configured Azure container");
  const { container, blobName } = parseBlobKey(blobKey);
  const s3 = s3Storage();
  if (s3) return presignedGetObjectUrl(s3, container, blobName, Math.max(60, expiresInSeconds));
  const { service, credential } = storage();
  const startsOn = new Date(Date.now() - 60_000);
  const expiresOn = new Date(Date.now() + Math.max(60, expiresInSeconds) * 1000);
  const sas = generateBlobSASQueryParameters({
    containerName: container,
    blobName,
    permissions: BlobSASPermissions.parse("r"),
    startsOn,
    expiresOn,
  }, credential).toString();
  const blob = service.getContainerClient(container).getBlobClient(blobName);
  return `${blob.url}?${sas}`;
}

export async function downloadBlob(blobKey: string): Promise<Buffer> {
  const s3 = s3Storage();
  if (s3) {
    const { container, blobName } = parseBlobKey(blobKey);
    try {
      return await s3DownloadBlob(s3, container, blobName);
    } catch (error) {
      if (error instanceof S3RequestError && error.status === 404) {
        throw new AppError(404, "Stored file was not found in object storage");
      }
      throw error;
    }
  }
  const { service } = storage();
  const { container, blobName } = parseBlobKey(blobKey);
  try {
    return await service.getContainerClient(container).getBlobClient(blobName).downloadToBuffer();
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404) throw new AppError(404, "Stored file was not found in Azure Blob Storage");
    throw error;
  }
}

export async function deleteBlob(blobKey: string): Promise<void> {
  const s3 = s3Storage();
  if (s3) {
    const { container, blobName } = parseBlobKey(blobKey);
    await s3DeleteBlob(s3, container, blobName);
    return;
  }
  const { service } = storage();
  const { container, blobName } = parseBlobKey(blobKey);
  await service.getContainerClient(container).getBlobClient(blobName).deleteIfExists();
}

export function blobKindForMime(mimeType: string): BlobContainerKind {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "documents";
}
