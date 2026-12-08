const bcrypt = require('bcryptjs');
const config = require('../config/env');

const hashPassword = (password) => bcrypt.hash(password, config.auth.bcryptRounds);

const verifyPassword = (password, passwordHash) => bcrypt.compare(password, passwordHash);

module.exports = { hashPassword, verifyPassword };
