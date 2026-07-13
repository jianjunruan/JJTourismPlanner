import { promises as fs } from "node:fs";
import { join } from "node:path";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const LOCAL_PREFIX = "local:";
const S3_PREFIX = "s3:";
const LOCAL_STORAGE_ROOT = join(__dirname, "..", "..", "storage");

/**
 * Stores generated documents (PDFs) either in S3-compatible object storage
 * (AWS S3, or a Lightsail bucket via S3_ENDPOINT) when configured, or on
 * local disk for development when no bucket credentials are present. The
 * returned key is prefixed ("s3:" / "local:") so a single string column
 * (Document.fileUrl) can round-trip through either backend without a
 * schema change.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: S3Client | null;
  private readonly bucket: string | undefined;

  constructor(private readonly config: ConfigService) {
    this.bucket = this.config.get<string>("S3_BUCKET");
    const accessKey = this.config.get<string>("S3_ACCESS_KEY");
    const secretKey = this.config.get<string>("S3_SECRET_KEY");

    if (this.bucket && accessKey && secretKey) {
      this.s3 = new S3Client({
        region: this.config.get<string>("S3_REGION", "us-east-1"),
        endpoint: this.config.get<string>("S3_ENDPOINT") || undefined,
        forcePathStyle: !!this.config.get<string>("S3_ENDPOINT"),
        credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
      });
      this.logger.log(`Storage backend: S3 bucket "${this.bucket}"`);
    } else {
      this.s3 = null;
      this.logger.warn("Storage backend: local disk (S3 not configured) — do not use in production");
    }
  }

  async putObject(key: string, buffer: Buffer, contentType: string): Promise<string> {
    if (this.s3 && this.bucket) {
      await this.s3.send(
        new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: buffer, ContentType: contentType }),
      );
      return `${S3_PREFIX}${key}`;
    }

    const filePath = join(LOCAL_STORAGE_ROOT, key);
    await fs.mkdir(join(filePath, ".."), { recursive: true });
    await fs.writeFile(filePath, buffer);
    return `${LOCAL_PREFIX}${key}`;
  }

  /** Returns a short-lived download URL for S3 objects, or a readable stream for local files. */
  async resolveDownload(fileUrl: string): Promise<{ kind: "redirect"; url: string } | { kind: "stream"; buffer: Buffer; contentType: string }> {
    if (fileUrl.startsWith(S3_PREFIX)) {
      if (!this.s3 || !this.bucket) {
        throw new NotFoundException("S3 storage is not configured");
      }
      const key = fileUrl.slice(S3_PREFIX.length);
      const url = await getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
        expiresIn: 300,
      });
      return { kind: "redirect", url };
    }

    if (fileUrl.startsWith(LOCAL_PREFIX)) {
      const key = fileUrl.slice(LOCAL_PREFIX.length);
      const filePath = join(LOCAL_STORAGE_ROOT, key);
      try {
        const buffer = await fs.readFile(filePath);
        return { kind: "stream", buffer, contentType: "application/pdf" };
      } catch {
        throw new NotFoundException("Stored file no longer exists");
      }
    }

    throw new NotFoundException("Unrecognized storage reference");
  }
}
