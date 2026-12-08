const {
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketPolicyCommand,
} = require('@aws-sdk/client-s3');
const config = require('../../config/env');
const { internalClient } = require('./s3');
const { PUBLIC_PREFIXES } = require('./keys');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isMissingBucket = (error) =>
  error?.$metadata?.httpStatusCode === 404 ||
  error?.name === 'NotFound' ||
  error?.name === 'NoSuchBucket';

const bucketExists = async () => {
  try {
    await internalClient.send(new HeadBucketCommand({ Bucket: config.storage.bucket }));
    return true;
  } catch (error) {
    if (isMissingBucket(error)) {
      return false;
    }
    throw error;
  }
};

const waitForStorage = async ({ attempts = 30, delayMs = 1000 } = {}) => {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await bucketExists();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await sleep(delayMs);
      }
    }
  }
  throw lastError;
};

const ensureBucket = async () => {
  const exists = await waitForStorage();
  if (exists) {
    return false;
  }

  try {
    await internalClient.send(new CreateBucketCommand({ Bucket: config.storage.bucket }));
  } catch (error) {
    const alreadyExists =
      error?.name === 'BucketAlreadyOwnedByYou' || error?.name === 'BucketAlreadyExists';
    if (!alreadyExists) {
      throw error;
    }
  }

  return true;
};

const applyPublicReadPolicy = async () => {
  const resources = PUBLIC_PREFIXES.map(
    (prefix) => `arn:aws:s3:::${config.storage.bucket}/${prefix}/*`,
  );

  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'PublicCatalogRead',
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: resources,
      },
    ],
  };

  await internalClient.send(
    new PutBucketPolicyCommand({
      Bucket: config.storage.bucket,
      Policy: JSON.stringify(policy),
    }),
  );
};

const bootstrapStorage = async () => {
  const created = await ensureBucket();
  await applyPublicReadPolicy();
  return { bucket: config.storage.bucket, created, publicPrefixes: PUBLIC_PREFIXES };
};

module.exports = { bootstrapStorage };
