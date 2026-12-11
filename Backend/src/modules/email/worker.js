const config = require('../../config/env');
const queue = require('../../infra/queue');
const mailer = require('../../infra/mailer');
const { JOB_NAME } = require('./service');
const { renderEmail } = require('./template.service');

const RETRY_MS = 5000;

const deliverEmail = async (job) => {
  const payload = job?.payload;
  if (!payload?.to || !payload?.template) {
    throw new Error('Email job is missing recipient or template');
  }

  const { html, text } = renderEmail(payload.template, {
    ...payload.data,
    subject: payload.subject,
  });

  const info = await mailer.sendMail({
    to: payload.to,
    from: payload.from || config.mail.from,
    subject: payload.subject,
    text,
    html,
  });
  console.log(`Email sent: ${payload.template} -> ${payload.to} (${info.id})`);
  return info;
};

const startEmailWorker = async () => {
  try {
    await queue.startWorker(JOB_NAME, deliverEmail);
    console.log(`Email worker listening via ${config.queue.driver}`);
  } catch (error) {
    console.error(`Email worker could not start (${config.queue.driver}); retrying`, error.message);
    setTimeout(() => {
      startEmailWorker().catch((retryError) => {
        console.error('Email worker retry failed', retryError.message);
      });
    }, RETRY_MS).unref?.();
  }
};

module.exports = { deliverEmail, startEmailWorker };
