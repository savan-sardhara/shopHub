const mailer = require('../../infra/mailer');

const formatMoney = (paise) => `INR ${(Number(paise || 0) / 100).toFixed(2)}`;

const send = async ({ to, subject, text, html }) => {
  try {
    await mailer.sendMail({ to, subject, text, html });
  } catch (error) {
    console.error('Payment notification failed', error);
  }
};

const notifyOrderPaid = ({ order, user }) =>
  send({
    to: user.email,
    subject: `Payment received for ${order.order_number}`,
    text: `We received ${formatMoney(order.total_paise)} for ${order.order_number}. Your order is confirmed.`,
    html: `<p>We received <strong>${formatMoney(order.total_paise)}</strong> for <strong>${order.order_number}</strong>.</p><p>Your order is confirmed and will move to dispatch shortly.</p>`,
  });

const notifyPaymentFailed = ({ order, user }) =>
  send({
    to: user.email,
    subject: `Payment could not be completed for ${order.order_number}`,
    text: `The payment for ${order.order_number} did not complete. You can retry from your orders page before the hold expires.`,
    html: `<p>The payment for <strong>${order.order_number}</strong> did not complete.</p><p>You can retry from your orders page before the hold expires.</p>`,
  });

const notifyOrderCancelled = ({ order, user, refunded }) =>
  send({
    to: user.email,
    subject: `${order.order_number} has been cancelled`,
    text: refunded
      ? `${order.order_number} has been cancelled and ${formatMoney(order.total_paise)} will be refunded.`
      : `${order.order_number} has been cancelled.`,
    html: refunded
      ? `<p><strong>${order.order_number}</strong> has been cancelled and <strong>${formatMoney(order.total_paise)}</strong> will be refunded.</p>`
      : `<p><strong>${order.order_number}</strong> has been cancelled.</p>`,
  });

module.exports = { notifyOrderPaid, notifyPaymentFailed, notifyOrderCancelled };
