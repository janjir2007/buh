const { sequelize } = require('../models');

// Гаднаас transaction өгвөл түүнд, үгүй бол шинээр
module.exports = (transaction, fn) => (transaction ? fn(transaction) : sequelize.transaction(fn));
