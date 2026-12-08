const { newId } = require('../../utils/id');

const sendMail = async ({ to, subject, text, html }) => {
  console.log(`[mail:console] to=${to} subject="${subject}"`);
  return { id: newId(), provider: 'console', to, subject, text, html };
};

module.exports = { sendMail };
