const multer = require('multer');

// multipart/form-data, "image" талбар, 5MB хүртэл
module.exports = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('image');
