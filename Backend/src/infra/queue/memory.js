const events = require('../../events');
const { newId } = require('../../utils/id');

const enqueue = async (name, payload = {}) => {
  const job = { id: newId(), name, payload, enqueuedAt: new Date().toISOString() };
  events.publish(name, job);
  return job;
};

module.exports = { enqueue };
