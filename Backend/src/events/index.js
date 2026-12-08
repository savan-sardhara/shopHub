const { EventEmitter } = require('node:events');

const emitter = new EventEmitter();
emitter.setMaxListeners(50);

const publish = (name, payload) => {
  emitter.emit(name, payload);
};

const subscribe = (name, handler) => {
  emitter.on(name, handler);
  return () => emitter.off(name, handler);
};

module.exports = { publish, subscribe };
