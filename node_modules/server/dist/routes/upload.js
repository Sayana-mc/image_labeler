"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUploadRouter = createUploadRouter;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const sharp_1 = __importDefault(require("sharp"));
function createUploadRouter(uploadsDir) {
    const router = (0, express_1.Router)();
    if (!fs_1.default.existsSync(uploadsDir)) {
        fs_1.default.mkdirSync(uploadsDir, { recursive: true });
    }
    const storage = multer_1.default.diskStorage({
        destination: (_req, _file, cb) => {
            cb(null, uploadsDir);
        },
        filename: (_req, file, cb) => {
            const ext = path_1.default.extname(file.originalname) || '.png';
            const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
            cb(null, uniqueName);
        },
    });
    const upload = (0, multer_1.default)({
        storage,
        limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
        fileFilter: (_req, file, cb) => {
            if (file.mimetype.startsWith('image/')) {
                cb(null, true);
            }
            else {
                cb(new Error('Only image files are allowed'));
            }
        },
    });
    router.post('/', upload.single('image'), async (req, res) => {
        try {
            if (!req.file) {
                res.status(400).json({ error: 'No image file uploaded' });
                return;
            }
            const filePath = req.file.path;
            const metadata = await (0, sharp_1.default)(filePath).metadata();
            res.json({
                url: `/uploads/${req.file.filename}`,
                originalName: req.file.originalname,
                size: req.file.size,
                width: metadata.width,
                height: metadata.height,
                format: metadata.format,
            });
        }
        catch (err) {
            console.error('Upload processing error:', err);
            res.status(500).json({ error: err.message || 'Failed to process uploaded image' });
        }
    });
    return router;
}
