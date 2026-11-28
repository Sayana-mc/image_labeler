"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMergeRouter = createMergeRouter;
const express_1 = require("express");
const imageMerger_1 = require("../services/imageMerger");
function createMergeRouter(uploadsDir) {
    const router = (0, express_1.Router)();
    router.post('/', async (req, res) => {
        try {
            const mergeReq = req.body;
            if (!mergeReq || !mergeReq.imageSrc) {
                res.status(400).json({ error: 'Missing imageSrc in request' });
                return;
            }
            if (!mergeReq.labels || !Array.isArray(mergeReq.labels)) {
                res.status(400).json({ error: 'Missing or invalid labels array' });
                return;
            }
            const mergedBuffer = await (0, imageMerger_1.mergeLabelsWithImage)(mergeReq, uploadsDir);
            const format = mergeReq.format || 'png';
            // If requested as direct download / raw image
            const returnAs = req.query.download === 'true' || req.headers.accept?.includes('image/');
            if (returnAs) {
                res.setHeader('Content-Type', `image/${format}`);
                res.setHeader('Content-Disposition', `attachment; filename="labelled-image.${format}"`);
                res.send(mergedBuffer);
            }
            else {
                // Return base64 data URL
                const base64 = `data:image/${format};base64,${mergedBuffer.toString('base64')}`;
                res.json({
                    success: true,
                    dataUrl: base64,
                    format,
                    byteLength: mergedBuffer.length,
                });
            }
        }
        catch (err) {
            console.error('Merge error:', err);
            res.status(500).json({ error: err.message || 'Failed to merge image with labels' });
        }
    });
    return router;
}
