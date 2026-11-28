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
    const metadata = await (0, sharp_1.default)(imageBuffer).metadata();
    const width = metadata.width || req.imageWidth || 1200;
    const height = metadata.height || req.imageHeight || 800;
    // Build SVG overlay containing drawings, labels and pointer lines
    const svgElements = [];
    // 1. Draw brush strokes
    if (req.strokes && req.strokes.length > 0) {
        for (const stroke of req.strokes) {
            if (!stroke.points || stroke.points.length === 0)
                continue;
            const pathData = strokeToSvgPath(stroke.points);
            svgElements.push(`
        <path d="${pathData}" fill="none" stroke="${stroke.color}"
              stroke-width="${stroke.size}" stroke-opacity="${stroke.opacity}"
              stroke-linecap="round" stroke-linejoin="round" />
      `);
        }
    }
    // 2. Draw pointer lines & multiline lines
    for (const label of req.labels) {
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
        const fontSize = label.fontSize || 16;
        const padding = label.padding || 8;
        const lines = label.text.split(/\r?\n/);
        const maxLineLen = Math.max(...lines.map((l) => l.length), 1);
        const lineHeightMultiplier = label.lineHeight || 1.35;
        const lineHeight = fontSize * lineHeightMultiplier;
        const estimatedTextWidth = Math.max(maxLineLen * fontSize * 0.62, 30);
        const boxWidth = estimatedTextWidth + padding * 2;
        const boxHeight = lines.length * lineHeight + padding * 2;
        const centerX = label.x + boxWidth / 2;
        const centerY = label.y + boxHeight / 2;
        for (const line of pointerLines) {
            const strokeColor = line.color || label.textColor || '#38bdf8';
            const strokeWidth = line.width || 2;
            const strokeDash = line.style === 'dashed' ? '5,3' : line.style === 'dotted' ? '2,3' : '';
            // Determine points: [start, ...waypoints, target]
            const pts = [{ x: centerX, y: centerY }];
            if (line.waypoints && line.waypoints.length > 0) {
                pts.push(...line.waypoints);
            }
            else if (line.lineType === 'elbow') {
                const midX = centerX + (line.target.x - centerX) * 0.6;
                pts.push({ x: midX, y: centerY }, { x: midX, y: line.target.y });
            }
            pts.push(line.target);
            const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
            svgElements.push(`
        <polyline points="${pointsAttr}" fill="none" stroke="${strokeColor}"
                  stroke-width="${strokeWidth}" ${strokeDash ? `stroke-dasharray="${strokeDash}"` : ''}
                  stroke-linecap="round" stroke-linejoin="round" />
      `);
            // End cap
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
    }
    // 3. Draw labels and text
    for (const label of req.labels) {
        if (label.visible === false)
            continue;
        const fontSize = label.fontSize || 16;
        const padding = label.padding || 8;
        const fontFamily = label.fontFamily || 'Inter, -apple-system, sans-serif';
        const isTransparent = !label.backgroundColor || label.backgroundColor === 'transparent';
        const textColor = label.textColor || (isTransparent ? '#0f172a' : '#ffffff');
        const bgColor = label.backgroundColor || 'transparent';
        const borderColor = label.borderColor || 'transparent';
        const borderWidth = label.borderWidth ?? 0;
        const borderRadius = label.borderRadius ?? 6;
        const lines = label.text.split(/\r?\n/);
        const maxLineLen = Math.max(...lines.map((l) => l.length), 1);
        const lineHeightMultiplier = label.lineHeight || 1.35;
        const lineHeight = fontSize * lineHeightMultiplier;
        const rotation = label.rotation || 0;
        // Approximate width and height for background pill
        const estimatedTextWidth = Math.max(maxLineLen * fontSize * 0.62, 30);
        const boxWidth = estimatedTextWidth + padding * 2;
        const boxHeight = lines.length * lineHeight + padding * 2;
        const boxX = label.x;
        const boxY = label.y;
        const centerX = boxX + boxWidth / 2;
        const centerY = boxY + boxHeight / 2;
        const tspans = lines
            .map((line, idx) => `<tspan x="${padding}" dy="${idx === 0 ? '0' : `${lineHeight}px`}">${escapeXml(line)}</tspan>`)
            .join('');
        let bgSvg = '';
        if (!isTransparent) {
            bgSvg = `<rect x="0" y="0" width="${boxWidth}" height="${boxHeight}"
              rx="${borderRadius}" ry="${borderRadius}"
              fill="${bgColor}" stroke="${borderColor}" stroke-width="${borderWidth}"
              filter="drop-shadow(0 2px 4px rgba(0,0,0,0.4))" />`;
        }
        else if (borderWidth > 0 && borderColor && borderColor !== 'transparent') {
            bgSvg = `<rect x="0" y="0" width="${boxWidth}" height="${boxHeight}"
              rx="${borderRadius}" ry="${borderRadius}"
              fill="none" stroke="${borderColor}" stroke-width="${borderWidth}" />`;
        }
        // Label background box + drop shadow filter rotated around its center
        svgElements.push(`
      <g transform="translate(${centerX}, ${centerY}) rotate(${rotation}) translate(${-boxWidth / 2}, ${-boxHeight / 2})">
        ${bgSvg}
        <text x="${padding}" y="${padding + fontSize * 0.95}"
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
    let sharpInstance = (0, sharp_1.default)(imageBuffer).composite([
        {
            input: svgBuffer,
            top: 0,
            left: 0,
        },
    ]);
    if (req.format === 'jpeg') {
        return await sharpInstance.jpeg({ quality: req.quality || 90 }).toBuffer();
    }
    else if (req.format === 'webp') {
        return await sharpInstance.webp({ quality: req.quality || 90 }).toBuffer();
    }
    else {
        return await sharpInstance.png().toBuffer();
    }
}
