const { v7: uuidv7 } = require('uuid');

const newId = () => uuidv7();

module.exports = { newId };
