const nodemailer = require('nodemailer');
const config = require('../../config/env');

const { host, port, secure, user, password } = config.mail.smtp;

const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  auth: user ? { user, pass: password } : undefined,
});

const sendMail = async ({ to, from = config.mail.from, subject, text, html }) => {
  const info = await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });

  return {
    id: info.messageId,
    provider: 'smtp',
    to,
    subject,
  };
};

module.exports = { sendMail };
