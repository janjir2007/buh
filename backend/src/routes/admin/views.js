const { matchView } = require('../../services/views');

// Админд нэмэлт: "Ирсэн" тэмдэг
module.exports.adminMatch = (m) => ({ ...matchView(m), redReadyAt: m.redReadyAt, blueReadyAt: m.blueReadyAt, resultNo: m.resultNo, undoNo: m.undoNo });
