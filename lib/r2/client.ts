import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

function getEnv(name: string, defaultValue = ''): string {
  const val = process.env[name];
  return typeof val === 'string' ? val.trim() : defaultValue.trim();
}

export function getR2BucketName(): string {
  return getEnv('CLOUDFLARE_R2_BUCKET_NAME', 'amex-courier-cloud');
}

export function getR2RootFolder(): string {
  return getEnv('CLOUDFLARE_R2_ROOT_FOLDER', 'PORTAL_CLIENTES_AMEX').replace(/^\/+|\/+$/g, '');
}

export function isR2Configured(): boolean {
  const accountId = getEnv('CLOUDFLARE_R2_ACCOUNT_ID');
  const accessKeyId = getEnv('CLOUDFLARE_R2_ACCESS_KEY_ID');
  const secretAccessKey = getEnv('CLOUDFLARE_R2_SECRET_ACCESS_KEY');
  return Boolean(accountId && accessKeyId && secretAccessKey);
}

export function getR2Client(): S3Client {
  const rawAccountId = getEnv('CLOUDFLARE_R2_ACCOUNT_ID');
  const accessKeyId = getEnv('CLOUDFLARE_R2_ACCESS_KEY_ID');
  const secretAccessKey = getEnv('CLOUDFLARE_R2_SECRET_ACCESS_KEY');
  const customEndpoint = getEnv('CLOUDFLARE_R2_ENDPOINT');

  const accountId = rawAccountId
    .replace(/^https?:\/\//i, '')
    .replace(/\.r2\.cloudflarestorage\.com.*$/i, '')
    .trim();

  if (!accountId && !customEndpoint) {
    throw new Error('Falta CLOUDFLARE_R2_ACCOUNT_ID en las variables de entorno.');
  }
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('Faltan credenciales CLOUDFLARE_R2_ACCESS_KEY_ID o CLOUDFLARE_R2_SECRET_ACCESS_KEY.');
  }

  const endpoint = customEndpoint
    ? customEndpoint.startsWith('http')
      ? customEndpoint
      : `https://${customEndpoint}`
    : `https://${accountId}.r2.cloudflarestorage.com`;

  return new S3Client({
    region: 'auto',
    endpoint: endpoint.replace(/\/+$/, ''),
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

export async function verifyR2BucketAccess(): Promise<{ ok: boolean; bucket: string; error?: string }> {
  const bucket = getR2BucketName();
  try {
    const client = getR2Client();
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    return { ok: true, bucket };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, bucket, error: msg };
  }
}

export async function uploadFileToR2(
  fileBuffer: Buffer,
  subPath: string,
  contentType: string
): Promise<{ key: string; bucket: string }> {
  const bucket = getR2BucketName();
  const rootFolder = getR2RootFolder();
  const cleanSubPath = subPath.replace(/^\/+/, '');
  const key = rootFolder ? `${rootFolder}/${cleanSubPath}` : cleanSubPath;

  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fileBuffer,
      ContentType: contentType,
    })
  );

  return { key, bucket };
}

export async function getSignedR2ReadUrl(
  key: string,
  options?: {
    download?: boolean;
    fileName?: string;
    expiresInSeconds?: number;
  }
): Promise<string> {
  const bucket = getR2BucketName();
  const client = getR2Client();
  const safeName = (options?.fileName || key.split('/').pop() || 'archivo').replace(/["\r\n]/g, '_');
  const disposition = options?.download
    ? `attachment; filename="${encodeURIComponent(safeName)}"`
    : `inline; filename="${encodeURIComponent(safeName)}"`;

  await client.send(
    new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );

  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: disposition,
    }),
    { expiresIn: options?.expiresInSeconds ?? 300 }
  );
}

export async function getFileFromR2(key: string) {
  const client = getR2Client();
  return client.send(
    new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: key,
    })
  );
}

export async function deleteFileFromR2(key: string): Promise<void> {
  if (!key) return;
  try {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: getR2BucketName(),
        Key: key,
      })
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[R2] Advertencia al eliminar objeto (${key}): ${msg}`);
  }
}
