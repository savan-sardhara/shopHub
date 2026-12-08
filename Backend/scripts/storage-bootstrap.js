const { bootstrapStorage } = require('../src/infra/storage/bootstrap');

bootstrapStorage()
  .then((result) => {
    console.log(
      `Storage ready: bucket="${result.bucket}" created=${result.created} public=${result.publicPrefixes.join(',')}`,
    );
    process.exit(0);
  })
  .catch((error) => {
    console.error('Storage bootstrap failed', error);
    process.exit(1);
  });
