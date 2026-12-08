const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const config = require('../../config/env');

const clientOptions = (endpoint) => ({
  region: config.storage.region,
  endpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: config.storage.accessKey,
    secretAccessKey: config.storage.secretKey,
  },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

const internalClient = new S3Client(clientOptions(config.storage.endpoint));
const publicClient = new S3Client(clientOptions(config.storage.publicEndpoint));

const encodeKey = (key) =>
  key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

const getPublicUrl = (key) => {
  const base = config.storage.publicEndpoint.replace(/\/+$/, '');
  return `${base}/${config.storage.bucket}/${encodeKey(key)}`;
};

const putObject = async ({ key, body, contentType, cacheControl }) => {
  await internalClient.send(
    new PutObjectCommand({
      Bucket: config.storage.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  );
  return { key, url: getPublicUrl(key) };
};

const deleteObject = async (key) => {
  await internalClient.send(
    new DeleteObjectCommand({ Bucket: config.storage.bucket, Key: key }),
  );
};

const createPresignedUpload = async ({
  key,
  contentType,
  expiresIn = config.storage.uploadTtlSeconds,
}) => {
  const command = new PutObjectCommand({
    Bucket: config.storage.bucket,
    Key: key,
    ContentType: contentType,
  });
  const url = await getSignedUrl(publicClient, command, { expiresIn });
  return { key, url, publicUrl: getPublicUrl(key), expiresIn };
};

const createPresignedDownload = async ({ key, expiresIn = config.storage.readTtlSeconds }) => {
  const command = new GetObjectCommand({ Bucket: config.storage.bucket, Key: key });
  const url = await getSignedUrl(publicClient, command, { expiresIn });
  return { key, url, expiresIn };
};

module.exports = {
  internalClient,
  publicClient,
  getPublicUrl,
  putObject,
  deleteObject,
  createPresignedUpload,
  createPresignedDownload,
};
