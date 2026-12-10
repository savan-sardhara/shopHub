const { ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
const { internalClient } = require('../../../src/infra/storage/s3');
const storage = require('../../../src/infra/storage');
const env = require('../../../src/config/env');

const listAll = async (prefix) => {
  const keys = [];
  let token;
  do {
    const result = await internalClient.send(
      new ListObjectsV2Command({
        Bucket: env.storage.bucket,
        Prefix: prefix.endsWith('/') ? prefix : `${prefix}/`,
        ContinuationToken: token,
        MaxKeys: 1000,
      }),
    );
    for (const object of result.Contents || []) {
      keys.push(object.Key);
    }
    token = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (token);
  return keys;
};

const deleteKeys = async (keys) => {
  for (let start = 0; start < keys.length; start += 1000) {
    const batch = keys.slice(start, start + 1000);
    await internalClient.send(
      new DeleteObjectsCommand({
        Bucket: env.storage.bucket,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
  }
};

const cleanupStalePublicObjects = async ({ keepKeys, logger }) => {
  const keep = new Set(keepKeys.filter(Boolean));
  const stale = [];

  for (const prefix of storage.PUBLIC_PREFIXES) {
    const keys = await listAll(prefix);
    stale.push(...keys.filter((key) => !keep.has(key)));
  }

  if (stale.length === 0) {
    return 0;
  }

  await deleteKeys(stale);
  logger.step(`Removed ${stale.length} stale public image objects`);
  return stale.length;
};

module.exports = { cleanupStalePublicObjects };
