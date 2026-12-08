const config = require('../../config/env');
const memoryQueue = require('./memory');

const adapters = {
  memory: memoryQueue,
};

const queue = adapters[config.queue.driver];

module.exports = queue;
