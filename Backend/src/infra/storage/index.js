const keys = require('./keys');
const s3 = require('./s3');
const { bootstrapStorage } = require('./bootstrap');

module.exports = { ...keys, ...s3, bootstrapStorage };
