const amqp = require('amqplib');
const config = require('../../config/env');
const { newId } = require('../../utils/id');

const MAX_ATTEMPTS = 3;
const RECONNECT_MS = 5000;

let connection = null;
let channel = null;
let channelPromise = null;
let closing = false;
let reconnectTimer = null;
const workers = new Map();

const queueName = (name) =>
  `${config.queue.rabbitmq.emailQueue.replace(/\.email$/, '')}.${name}`.replace(
    /[^a-zA-Z0-9._-]/g,
    '.',
  );

const reset = () => {
  channel = null;
  channelPromise = null;
  connection = null;
};

const scheduleReconnect = () => {
  if (closing || reconnectTimer || workers.size === 0) {
    return;
  }
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (closing) {
      return;
    }
    try {
      for (const [name, handler] of workers) {
        await startWorker(name, handler);
      }
      console.log('RabbitMQ reconnected; email worker resumed');
    } catch (error) {
      console.error('RabbitMQ reconnect failed', error.message);
      scheduleReconnect();
    }
  }, RECONNECT_MS);
  reconnectTimer.unref?.();
};

const connect = async () => {
  if (channel) {
    return channel;
  }
  if (!channelPromise) {
    closing = false;
    channelPromise = (async () => {
      const nextConnection = await amqp.connect(config.queue.rabbitmq.url);
      nextConnection.on('error', (error) => {
        console.error('RabbitMQ connection error', error.message);
      });
      nextConnection.on('close', () => {
        if (!closing) {
          console.error('RabbitMQ connection closed');
        }
        reset();
        scheduleReconnect();
      });
      const nextChannel = await nextConnection.createChannel();
      nextChannel.on('error', (error) => {
        console.error('RabbitMQ channel error', error.message);
      });
      nextChannel.on('close', () => {
        if (!closing) {
          console.error('RabbitMQ channel closed');
        }
        reset();
        scheduleReconnect();
      });
      connection = nextConnection;
      channel = nextChannel;
      return nextChannel;
    })().catch((error) => {
      reset();
      throw error;
    });
  }
  return channelPromise;
};

const assertQueue = async (name) => {
  const activeChannel = await connect();
  const nameOnBroker = queueName(name);
  await activeChannel.assertQueue(nameOnBroker, { durable: true });
  return { activeChannel, nameOnBroker };
};

const enqueue = async (name, payload = {}) => {
  const { activeChannel, nameOnBroker } = await assertQueue(name);
  const job = {
    id: newId(),
    name,
    payload,
    enqueuedAt: new Date().toISOString(),
  };
  activeChannel.sendToQueue(nameOnBroker, Buffer.from(JSON.stringify(job)), {
    persistent: true,
    contentType: 'application/json',
    messageId: job.id,
  });
  return job;
};

const startWorker = async (name, handler) => {
  workers.set(name, handler);
  const { activeChannel, nameOnBroker } = await assertQueue(name);
  await activeChannel.prefetch(config.queue.rabbitmq.prefetch);
  await activeChannel.consume(
    nameOnBroker,
    async (message) => {
      if (!message) {
        return;
      }

      let job;
      try {
        job = JSON.parse(message.content.toString('utf8'));
      } catch (error) {
        console.error(`RabbitMQ dropped an invalid ${name} message`, error.message);
        activeChannel.nack(message, false, false);
        return;
      }

      try {
        await handler(job);
        activeChannel.ack(message);
      } catch (error) {
        const attempt = Number(message.properties.headers?.['x-attempts'] || 0) + 1;
        console.error(`RabbitMQ ${name} job failed (attempt ${attempt})`, error.message);
        if (attempt < MAX_ATTEMPTS) {
          activeChannel.sendToQueue(nameOnBroker, message.content, {
            persistent: true,
            contentType: message.properties.contentType || 'application/json',
            messageId: message.properties.messageId,
            headers: { ...message.properties.headers, 'x-attempts': attempt },
          });
          activeChannel.ack(message);
          return;
        }
        activeChannel.nack(message, false, false);
      }
    },
    { noAck: false },
  );
  return { name, queue: nameOnBroker };
};

const close = async () => {
  closing = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  workers.clear();

  const activeChannel = channel;
  const activeConnection = connection;
  reset();

  try {
    if (activeChannel) {
      await activeChannel.close();
    }
  } catch (error) {
    // The channel may already be closed by the broker.
  }
  try {
    if (activeConnection) {
      await activeConnection.close();
    }
  } catch (error) {
    // Ignore close races during shutdown.
  }
};

module.exports = { enqueue, startWorker, close, RECONNECT_MS };
