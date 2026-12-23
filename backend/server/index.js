const express = require('express');
const cors = require('cors');
const multer = require('multer');
const dotenv = require('dotenv');
const {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const BUCKET_NAME = process.env.S3_BUCKET_NAME;

// Initialize S3 Client
const s3 = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

// Use memory storage so files go straight to S3
const upload = multer({ storage: multer.memoryStorage() });

// 1. Upload multiple files into a username/ folder
app.post('/api/upload', upload.array('files'), async (req, res) => {
  try {
    const username = (req.body.username || 'general').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const files = req.files;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No files selected.' });
    }

    const uploadedKeys = [];

    for (const file of files) {
      const key = `${username}/${file.originalname}`;
      const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      });

      await s3.send(command);
      uploadedKeys.push(key);
    }

    res.json({
      message: `Successfully uploaded ${uploadedKeys.length} file(s) to ${username}/`,
      keys: uploadedKeys,
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to upload files to S3.' });
  }
});

// 2. List all files grouped by folder (prefix)
app.get('/api/files', async (req, res) => {
  try {
    const command = new ListObjectsV2Command({ Bucket: BUCKET_NAME });
    const data = await s3.send(command);

    const folders = {};
    (data.Contents || []).forEach((item) => {
      const parts = item.Key.split('/');
      const folder = parts.length > 1 ? `${parts[0]}/` : 'root/';
      const fileName = parts.length > 1 ? parts.slice(1).join('/') : item.Key;

      if (!folders[folder]) folders[folder] = [];
      folders[folder].push({
        key: item.Key,
        name: fileName,
        size: item.Size,
        lastModified: item.LastModified,
      });
    });

    res.json({ folders });
  } catch (err) {
    console.error('List error:', err);
    res.status(500).json({ error: 'Failed to list files from S3.' });
  }
});

// 3. Generate a presigned URL with custom expiry
app.post('/api/presigned-url', async (req, res) => {
  try {
    const { key, expiresIn } = req.body;
    if (!key) {
      return res.status(400).json({ error: 'File key is required.' });
    }

    const seconds = Number(expiresIn) > 0 ? Number(expiresIn) : 60;

    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });

    const url = await getSignedUrl(s3, command, { expiresIn: seconds });
    res.json({ url, expiresIn: seconds });
  } catch (err) {
    console.error('Presigned URL error:', err);
    res.status(500).json({ error: 'Failed to generate presigned URL.' });
  }
});

app.listen(PORT, () => {
  console.log(`S3 backend running on http://localhost:${PORT}`);
});