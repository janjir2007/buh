const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { uploadDir, privateDir } = require('../config/env');
const { bad } = require('./errors');

for (const d of [uploadDir, privateDir]) fs.mkdirSync(d, { recursive: true });

// Файлын нэр, mimetype-д итгэхгүй; эхний байтуудаар нь төрлийг танина
function extension(buf) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return '.jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  return null;
}

async function write(dir, file) {
  if (!file) throw bad('Зураг хавсаргана уу.');
  const ext = extension(file.buffer);
  if (!ext) throw bad('Зөвхөн JPG, PNG, WEBP зураг оруулна.');
  const name = crypto.randomUUID() + ext;
  await fs.promises.writeFile(path.join(dir, name), file.buffer);
  return name;
}

// Нийтийн зураг: /uploads/<нэр>
const savePublic = async (file) => `/uploads/${await write(uploadDir, file)}`;
async function removePublic(url) {
  if (url?.startsWith('/uploads/')) await fs.promises.rm(path.join(uploadDir, path.basename(url)), { force: true });
}

const removePrivate = (name) => fs.promises.rm(path.join(privateDir, path.basename(name)), { force: true });

// Хувийн зургийг хадгалаад fn(нэр)-ийг дуудна. fn бүтэлгүйтвэл файл үлдэхгүй.
async function withPrivate(file, fn) {
  const name = await write(privateDir, file);
  try {
    return await fn(name);
  } catch (err) {
    await removePrivate(name);
    throw err;
  }
}

// Зөвхөн requireAdmin-ий ард дуудна
function sendPrivate(res, name) {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  return new Promise((resolve, reject) => {
    res.sendFile(path.basename(name), { root: privateDir }, (err) => (err ? reject(err) : resolve()));
  });
}

module.exports = { savePublic, removePublic, removePrivate, withPrivate, sendPrivate };
