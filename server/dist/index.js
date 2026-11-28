"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const path_1 = __importDefault(require("path"));
const upload_1 = require("./routes/upload");
const merge_1 = require("./routes/merge");
const samples_1 = require("./routes/samples");
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5001;
const uploadsDir = path_1.default.join(__dirname, '../uploads');
// Enable CORS for frontend dev server
app.use((0, cors_1.default)({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}));
// Increase JSON payload limit to allow large base64 image strings
app.use(express_1.default.json({ limit: '60mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: '60mb' }));
// Static file serving for uploads
app.use('/uploads', express_1.default.static(uploadsDir));
// Health check
app.get('/api/health', (_req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'image-parts-labeller-backend',
    });
});
// Mount routes
app.use('/api/upload', (0, upload_1.createUploadRouter)(uploadsDir));
app.use('/api/merge', (0, merge_1.createMergeRouter)(uploadsDir));
app.use('/api/samples', (0, samples_1.createSamplesRouter)());
app.listen(PORT, () => {
    console.log(`[Server] Image Labeller backend listening on http://localhost:${PORT}`);
});
