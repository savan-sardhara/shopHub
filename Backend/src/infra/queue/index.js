const config = require('../../config/env');
const memoryQueue = require('./memory');
const rabbitQueue = require('./rabbitmq');

const adapters = {
  memory: memoryQueue,
  rabbitmq: rabbitQueue,
};

const queue = adapters[config.queue.driver];

module.exports = queue;
