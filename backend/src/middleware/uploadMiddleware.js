const multer = require('multer');

const allowedImageMimes = [
  'image/jpeg',
  'image/png',
  'image/webp'
];

const allowedAudioMimes = [
  'audio/mpeg',
  'audio/mp3',
  'audio/x-mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/webm'
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();

    if (
      allowedImageMimes.includes(baseMime) ||
      allowedAudioMimes.includes(baseMime) ||
      baseMime.startsWith('audio/') ||
      baseMime === 'video/webm'
    ) {
      cb(null, true);
    } else {
      cb(new Error('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP) และไฟล์เสียง (MP3, WAV, OGG, M4A, WEBM)'));
    }
  }
});

module.exports = upload;