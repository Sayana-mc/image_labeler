import express from 'express';
import cors from 'cors';
import path from 'path';
import { createUploadRouter } from './routes/upload';
import { createMergeRouter } from './routes/merge';
import { createSamplesRouter } from './routes/samples';

const app = express();
const PORT = process.env.PORT || 5001;

const uploadsDir = path.join(__dirname, '../uploads');

// Enable CORS for frontend dev server
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}));

// Increase JSON payload limit to allow large base64 image strings
app.use(express.json({ limit: '60mb' }));
app.use(express.urlencoded({ extended: true, limit: '60mb' }));

// Static file serving for uploads
app.use('/uploads', express.static(uploadsDir));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'image-parts-labeller-backend',
  });
});

// Mount routes
app.use('/api/upload', createUploadRouter(uploadsDir));
app.use('/api/merge', createMergeRouter(uploadsDir));
app.use('/api/samples', createSamplesRouter());

app.listen(PORT, () => {
  console.log(`[Server] Image Labeller backend listening on http://localhost:${PORT}`);
});
