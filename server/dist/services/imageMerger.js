"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mergeLabelsWithImage = mergeLabelsWithImage;
const sharp_1 = __importDefault(require("sharp"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
function escapeXml(unsafe) {
    return unsafe.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case '\'': return '&apos;';
            case '"': return '&quot;';
            default: return c;
        }
    });
}
function isZeroLengthStroke(points) {
    if (points.length <= 1)
        return true;
    const first = points[0];
    return points.every((p) => p.x === first.x && p.y === first.y);
}
function strokeToSvgPath(points) {
    if (!points || points.length === 0)
        return '';
    if (points.length === 1) {
        return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y + 0.1}`;
    }
    let pathStr = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
        pathStr += ` L ${points[i].x} ${points[i].y}`;
    }
    return pathStr;
}
function getBestAnchorPoint(bounds, nextPoint) {
    const dx = nextPoint.x - bounds.cx;
    const dy = nextPoint.y - bounds.cy;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (absDx * (bounds.height / Math.max(bounds.width, 1)) >= absDy) {
        return dx > 0
            ? { x: bounds.x + bounds.width, y: bounds.cy }
            : { x: bounds.x, y: bounds.cy };
    }
    return dy > 0
        ? { x: bounds.cx, y: bounds.y + bounds.height }
        : { x: bounds.cx, y: bounds.y };
}
function calculateArrowhead(from, to, size = 10) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const angle1 = angle + Math.PI * 0.85;
    const angle2 = angle - Math.PI * 0.85;
    return [
        to,
        {
            x: to.x + size * Math.cos(angle1),
            y: to.y + size * Math.sin(angle1),
        },
        {
            x: to.x + size * Math.cos(angle2),
            y: to.y + size * Math.sin(angle2),
        },
    ];
}
/**
 * Composites text labels and brush drawings directly onto the base image using Sharp + SVG overlay
 */
async function mergeLabelsWithImage(req, uploadsDir) {
    let imageBuffer;
    if (req.imageSrc.startsWith('data:image/')) {
        if (req.imageSrc.includes(';base64,')) {
            const base64Data = req.imageSrc.split(';base64,')[1];
            imageBuffer = Buffer.from(base64Data, 'base64');
        }
        else if (req.imageSrc.includes('data:image/svg+xml')) {
            const rawSvg = decodeURIComponent(req.imageSrc.replace(/^data:image\/svg\+xml;?(utf8)?,?/, ''));
            imageBuffer = Buffer.from(rawSvg, 'utf-8');
        }
        else {
            const dataPart = req.imageSrc.split(',')[1] || '';
            imageBuffer = Buffer.from(dataPart, 'base64');
        }
    }
    else if (req.imageSrc.startsWith('/uploads/')) {
        const filename = path_1.default.basename(req.imageSrc);
        const filePath = path_1.default.join(uploadsDir, filename);
        imageBuffer = await fs_1.default.promises.readFile(filePath);
    }
    else {
        // If it's a relative path or direct file
        const cleanPath = req.imageSrc.replace(/^\//, '');
        const candidatePath = path_1.default.join(process.cwd(), cleanPath);
        if (fs_1.default.existsSync(candidatePath)) {
            imageBuffer = await fs_1.default.promises.readFile(candidatePath);
        }
        else {
            throw new Error(`Unable to resolve image source: ${req.imageSrc}`);
        }
    }
    const oriented = await (0, sharp_1.default)(imageBuffer).rotate().toBuffer({ resolveWithObject: true });
    const width = oriented.info.width || req.imageWidth || 1200;
    const height = oriented.info.height || req.imageHeight || 800;
    // Build SVG overlay containing cutMasks, patches, drawings, shapes, labels and pointer lines
    const svgElements = [];
    // 0a. Draw cut-out masks
    if (req.cutMasks && req.cutMasks.length > 0) {
        for (const mask of req.cutMasks) {
            svgElements.push(`
        <rect x="${mask.x}" y="${mask.y}" width="${mask.width}" height="${mask.height}" fill="#ffffff" />
      `);
        }
    }
    // 0b. Draw transformed image patches
    if (req.patches && req.patches.length > 0) {
        const sortedPatches = [...req.patches].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
        for (const patch of sortedPatches) {
            if (patch.visible === false)
                continue;
            const cx = patch.x + patch.width / 2;
            const cy = patch.y + patch.height / 2;
            const rot = patch.rotation || 0;
            const sx = patch.flipH ? -1 : 1;
            const sy = patch.flipV ? -1 : 1;
            svgElements.push(`
        <g transform="translate(${cx}, ${cy}) rotate(${rot}) scale(${sx}, ${sy}) translate(${-patch.width / 2}, ${-patch.height / 2})">
          <image href="${escapeXml(patch.imageDataUrl)}" x="0" y="0" width="${patch.width}" height="${patch.height}" preserveAspectRatio="none" />
        </g>
      `);
        }
    }
    // 1. Draw brush & eraser strokes
    if (req.strokes && req.strokes.length > 0) {
        for (const stroke of req.strokes) {
            if (!stroke.points || stroke.points.length === 0)
                continue;
            if (isZeroLengthStroke(stroke.points)) {
                const pt = stroke.points[0];
                const r = (stroke.size || 2) / 2;
                svgElements.push(`
          <circle cx="${pt.x}" cy="${pt.y}" r="${r}" fill="${stroke.color}" fill-opacity="${stroke.opacity ?? 1}" />
        `);
            }
            else {
                const pathData = strokeToSvgPath(stroke.points);
                svgElements.push(`
          <path d="${pathData}" fill="none" stroke="${stroke.color}"
                stroke-width="${stroke.size}" stroke-opacity="${stroke.opacity ?? 1}"
                stroke-linecap="round" stroke-linejoin="round" />
        `);
            }
        }
    }
    // 1b. Draw shapes (on top of brush strokes, below labels)
    if (req.shapes && req.shapes.length > 0) {
        const sortedShapes = [...req.shapes].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
        for (const shape of sortedShapes) {
            if (shape.visible === false)
                continue;
            const color = shape.color || '#ef4444';
            const strokeWidth = shape.strokeWidth || 2;
            const rotation = shape.rotation || 0;
            const fill = shape.fillColor && shape.fillColor !== 'transparent' ? shape.fillColor : 'none';
            let cx = shape.x + shape.width / 2;
            let cy = shape.y + shape.height / 2;
            if ((shape.type === 'line' || shape.type === 'arrow') &&
                shape.x1 !== undefined &&
                shape.y1 !== undefined &&
                shape.x2 !== undefined &&
                shape.y2 !== undefined) {
                cx = (shape.x1 + shape.x2) / 2;
                cy = (shape.y1 + shape.y2) / 2;
            }
            const transform = rotation !== 0 ? `transform="rotate(${rotation} ${cx} ${cy})"` : '';
            if (shape.type === 'line' || shape.type === 'arrow') {
                const x1 = shape.x1 ?? shape.x;
                const y1 = shape.y1 ?? shape.y;
                const x2 = shape.x2 ?? shape.x + shape.width;
                const y2 = shape.y2 ?? shape.y + shape.height;
                let arrowSvg = '';
                if (shape.type === 'arrow') {
                    const arrow = calculateArrowhead({ x: x1, y: y1 }, { x: x2, y: y2 }, 10 + strokeWidth * 1.8);
                    const polyPoints = arrow.map((p) => `${p.x},${p.y}`).join(' ');
                    arrowSvg = `<polygon points="${polyPoints}" fill="${color}" />`;
                }
                svgElements.push(`
          <g ${transform}>
            <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" />
            ${arrowSvg}
          </g>
        `);
            }
            else if (shape.type === 'rectangle' || shape.type === 'square') {
                svgElements.push(`
          <rect ${transform} x="${shape.x}" y="${shape.y}" width="${Math.max(shape.width, 1)}" height="${Math.max(shape.height, 1)}"
                fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linejoin="miter" />
        `);
            }
            else if (shape.type === 'circle' || shape.type === 'ellipse') {
                const rx = Math.max(shape.width / 2, 0.5);
                const ry = Math.max(shape.height / 2, 0.5);
                svgElements.push(`
          <ellipse ${transform} cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"
                   fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}" />
        `);
            }
        }
    }
    // 2. Sort labels by zIndex and render pointer lines + labels in stacking order
    const sortedLabels = [...req.labels].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
    for (const label of sortedLabels) {
        if (label.visible === false)
            continue;
        const pointerLines = label.pointerLines && label.pointerLines.length > 0
            ? label.pointerLines
            : label.hasPointer && label.pointerTarget
                ? [
                    {
                        id: `pl-${label.id}-default`,
                        target: label.pointerTarget,
                        lineType: 'straight',
                        arrowType: 'dot',
                        style: 'dashed',
                        width: 2,
                    },
                ]
                : [];
        const fontSize = label.fontSize ?? 16;
        const padding = label.padding ?? 8;
        const fontFamily = label.fontFamily || 'Inter, -apple-system, sans-serif';
        const isTransparent = !label.backgroundColor || label.backgroundColor === 'transparent';
        const textColor = label.textColor || (isTransparent ? '#0f172a' : '#ffffff');
        const bgColor = label.backgroundColor || 'transparent';
        const borderColor = label.borderColor || 'transparent';
        const hasBorder = !isTransparent && (label.borderWidth ?? 0) > 0 && borderColor !== 'transparent';
        const effectiveBorderWidth = hasBorder ? label.borderWidth : 0;
        const borderRadius = label.borderRadius ?? 6;
        const lines = label.text.split(/\r?\n/);
        const maxLineLen = Math.max(...lines.map((l) => l.length), 1);
        const lineHeightMultiplier = label.lineHeight ?? 1.35;
        const lineHeight = fontSize * lineHeightMultiplier;
        const rotation = label.rotation || 0;
        const estimatedTextWidth = Math.max(maxLineLen * fontSize * 0.65, 30);
        const boxWidth = estimatedTextWidth + padding * 2 + effectiveBorderWidth * 2;
        const boxHeight = lines.length * lineHeight + padding * 2 + effectiveBorderWidth * 2;
        const boxX = label.x;
        const boxY = label.y;
        const centerX = boxX + boxWidth / 2;
        const centerY = boxY + boxHeight / 2;
        const bounds = { x: boxX, y: boxY, width: boxWidth, height: boxHeight, cx: centerX, cy: centerY };
        // 2a. Pointer lines anchored to label edge
        for (const line of pointerLines) {
            const strokeColor = line.color || label.textColor || '#38bdf8';
            const strokeWidth = line.width || 2;
            const strokeDash = line.style === 'dashed' ? '5,3' : line.style === 'dotted' ? '2,3' : '';
            const firstDest = line.waypoints && line.waypoints.length > 0 ? line.waypoints[0] : line.target;
            const start = getBestAnchorPoint(bounds, firstDest);
            const pts = [start];
            if (line.waypoints && line.waypoints.length > 0) {
                pts.push(...line.waypoints);
            }
            else if (line.lineType === 'elbow') {
                const midX = start.x + (line.target.x - start.x) * 0.6;
                pts.push({ x: midX, y: start.y }, { x: midX, y: line.target.y });
            }
            pts.push(line.target);
            const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
            svgElements.push(`
        <polyline points="${pointsAttr}" fill="none" stroke="${strokeColor}"
                  stroke-width="${strokeWidth}" ${strokeDash ? `stroke-dasharray="${strokeDash}"` : ''}
                  stroke-linecap="round" stroke-linejoin="round" />
      `);
            const lastPoint = pts[pts.length - 1];
            const prevPoint = pts[pts.length - 2] || pts[0];
            if (line.arrowType === 'arrow') {
                const arrow = calculateArrowhead(prevPoint, lastPoint, 10 + strokeWidth * 1.5);
                const polyPoints = arrow.map((p) => `${p.x},${p.y}`).join(' ');
                svgElements.push(`<polygon points="${polyPoints}" fill="${strokeColor}" />`);
            }
            else if (line.arrowType === 'dot') {
                svgElements.push(`<circle cx="${lastPoint.x}" cy="${lastPoint.y}" r="${Math.max(4, strokeWidth * 2)}" fill="${strokeColor}" />`);
            }
        }
        // 2b. Label background box & text
        const textStartX = padding + effectiveBorderWidth;
        const tspans = lines
            .map((line, idx) => `<tspan x="${textStartX}" dy="${idx === 0 ? '0' : `${lineHeight}px`}">${escapeXml(line)}</tspan>`)
            .join('');
        let bgSvg = '';
        if (!isTransparent) {
            const inset = effectiveBorderWidth / 2;
            bgSvg = `<rect x="${inset}" y="${inset}" width="${Math.max(1, boxWidth - effectiveBorderWidth)}" height="${Math.max(1, boxHeight - effectiveBorderWidth)}"
              rx="${Math.max(0, borderRadius - inset)}" ry="${Math.max(0, borderRadius - inset)}"
              fill="${bgColor}" stroke="${hasBorder ? borderColor : 'none'}" stroke-width="${effectiveBorderWidth}"
              filter="drop-shadow(0 2px 4px rgba(0,0,0,0.4))" />`;
        }
        const firstLineY = padding + effectiveBorderWidth + lineHeight / 2 + fontSize * 0.35;
        svgElements.push(`
      <g transform="translate(${centerX}, ${centerY}) rotate(${rotation}) translate(${-boxWidth / 2}, ${-boxHeight / 2})">
        ${bgSvg}
        <text x="${textStartX}" y="${firstLineY}"
              font-family="${fontFamily}" font-size="${fontSize}px" font-weight="600"
              fill="${textColor}">
          ${tspans}
        </text>
      </g>
    `);
    }
    const svgContent = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      ${svgElements.join('\n')}
    </svg>
  `;
    const svgBuffer = Buffer.from(svgContent);
    let sharpInstance = (0, sharp_1.default)(oriented.data).composite([
        {
            input: svgBuffer,
            top: 0,
            left: 0,
        },
    ]);
    if (req.format === 'jpeg') {
        return await sharpInstance.flatten({ background: '#ffffff' }).jpeg({ quality: req.quality || 90 }).toBuffer();
    }
    else if (req.format === 'webp') {
        return await sharpInstance.webp({ quality: req.quality || 90 }).toBuffer();
    }
    else {
        return await sharpInstance.png().toBuffer();
    }
}
