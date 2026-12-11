const events = require('../../events');
const { newId } = require('../../utils/id');

const handlers = new Map();

const enqueue = async (name, payload = {}) => {
  const job = {
    id: newId(),
    name,
    payload,
    enqueuedAt: new Date().toISOString(),
  };
  events.publish(name, job);

  const handler = handlers.get(name);
  if (handler) {
    setTimeout(() => {
      Promise.resolve(handler(job)).catch((error) => {
        console.error(`Memory queue job failed: ${name}`, error);
      });
    }, 0);
  }

  return job;
};

const startWorker = async (name, handler) => {
  handlers.set(name, handler);
  return { name };
};

const close = async () => {
  handlers.clear();
};

module.exports = { enqueue, startWorker, close };
