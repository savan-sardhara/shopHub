const config = require('../../config/env');
const consoleMailer = require('./console');
const smtpMailer = require('./smtp');

const adapters = {
  console: consoleMailer,
  smtp: smtpMailer,
};

const mailer = adapters[config.mail.driver];

module.exports = mailer;
