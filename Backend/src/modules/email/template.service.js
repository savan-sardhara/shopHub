const fs = require('node:fs');
const path = require('node:path');
const Handlebars = require('handlebars');
const config = require('../../config/env');

const templateDir = path.join(__dirname, 'templates');
const cache = new Map();

const readTemplate = (filename) => {
  if (!cache.has(filename)) {
    cache.set(filename, fs.readFileSync(path.join(templateDir, filename), 'utf8'));
  }
  return cache.get(filename);
};

const compile = (filename) => Handlebars.compile(readTemplate(filename), { noEscape: false });

const firstNameOf = (fullName = '') => {
  const trimmed = String(fullName).trim();
  return trimmed ? trimmed.split(/\s+/)[0] : 'there';
};

const renderEmail = (template, data = {}) => {
  const context = {
    appName: config.app.name,
    frontendUrl: config.app.frontendUrl.replace(/\/+$/, ''),
    supportEmail: config.mail.smtp.user || 'support@shophub.local',
    year: new Date().getFullYear(),
    firstName: firstNameOf(data.fullName),
    ...data,
  };

  const body = compile(`${template}.hbs`)(context);
  const html = compile('layout.hbs')({ ...context, body });
  const textTemplate = `${template}.txt.hbs`;
  const text = fs.existsSync(path.join(templateDir, textTemplate))
    ? compile(textTemplate)(context).trim()
    : body
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

  return { html, text };
};

module.exports = { renderEmail };
