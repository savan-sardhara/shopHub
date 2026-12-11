const config = require('../../config/env');
const queue = require('../../infra/queue');

const JOB_NAME = 'email.send';

const formatDuration = (minutes) => {
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
};

const userData = (user) => ({
  email: user.email,
  fullName: user.fullName ?? user.full_name ?? '',
});

const queueEmail = async ({ to, subject, template, data }) => {
  return queue.enqueue(JOB_NAME, {
    to,
    from: config.mail.from,
    subject,
    template,
    data,
  });
};

const sendVerificationEmail = async ({ user, token }) => {
  const verifyUrl = `${config.app.frontendUrl.replace(/\/+$/, '')}/verify-email?token=${encodeURIComponent(token)}`;
  return queueEmail({
    to: user.email,
    subject: 'Welcome to ShopHub — confirm your email',
    template: 'verify-email',
    data: {
      ...userData(user),
      verifyUrl,
      expiresIn: formatDuration(config.mail.verificationTtlMinutes),
    },
  });
};

const sendWelcomeEmail = async ({ user }) => {
  return queueEmail({
    to: user.email,
    subject: "You're in — welcome to ShopHub",
    template: 'welcome',
    data: userData(user),
  });
};

const sendPasswordResetEmail = async ({ user, token }) => {
  const resetUrl = `${config.app.frontendUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
  return queueEmail({
    to: user.email,
    subject: 'Reset your ShopHub password',
    template: 'password-reset',
    data: {
      ...userData(user),
      resetUrl,
      expiresIn: formatDuration(config.mail.passwordResetTtlMinutes),
    },
  });
};

const sendPasswordChangedEmail = async ({ user }) => {
  return queueEmail({
    to: user.email,
    subject: 'Your ShopHub password was changed',
    template: 'password-changed',
    data: userData(user),
  });
};

module.exports = {
  JOB_NAME,
  sendVerificationEmail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
};
