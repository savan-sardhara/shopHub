const config = require('../../config/env');
const consoleMailer = require('./console');

const adapters = {
  console: consoleMailer,
};

const mailer = adapters[config.mail.driver];

module.exports = mailer;
