"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sampleImages = void 0;
exports.createSamplesRouter = createSamplesRouter;
const express_1 = require("express");
exports.sampleImages = [
    {
        id: 'motherboard',
        name: 'Computer Motherboard',
        description: 'Diagram of a modern computer motherboard layout',
        width: 1000,
        height: 750,
        defaultLabels: [
            'CPU Socket AM5',
            'DDR5 RAM Slots',
            'PCIe 5.0 x16 Slot',
            'M.2 NVMe Gen4 Shield',
            'AMD B650 Chipset',
            'Rear I/O Shield',
            'VRM Power Delivery',
            '24-Pin ATX Power',
            'CMOS Battery',
            'Front Panel Audio',
        ],
        svgDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg width="1000" height="750" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="pcb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0f172a" />
            <stop offset="100%" stop-color="#1e293b" />
          </linearGradient>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#334155" stroke-width="0.5" />
          </pattern>
        </defs>
        <!-- PCB Base -->
        <rect width="1000" height="750" fill="url(#pcb)" rx="16" />
        <rect width="1000" height="750" fill="url(#grid)" opacity="0.3" rx="16" />
        
        <!-- Header / Label -->
        <text x="40" y="50" font-family="system-ui, sans-serif" font-size="22" font-weight="bold" fill="#38bdf8">MOTHERBOARD ARCHITECTURE DIAGRAM</text>
        <text x="40" y="75" font-family="system-ui, sans-serif" font-size="14" fill="#94a3b8">Drag the component labels from the panel onto each corresponding area.</text>
        
        <!-- CPU Socket -->
        <rect x="360" y="160" width="220" height="220" rx="12" fill="#334155" stroke="#94a3b8" stroke-width="3" />
        <rect x="390" y="190" width="160" height="160" fill="#1e293b" stroke="#e2e8f0" stroke-dasharray="4" stroke-width="1.5" />
        <text x="470" y="275" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#60a5fa" text-anchor="middle">[ CPU SOCKET ]</text>

        <!-- VRM Heatsink Left & Top -->
        <rect x="250" y="150" width="80" height="240" rx="6" fill="#475569" stroke="#64748b" stroke-width="2" />
        <text x="290" y="270" font-family="system-ui, sans-serif" font-size="13" fill="#cbd5e1" text-anchor="middle" transform="rotate(-90 290 270)">VRM HEATSINK</text>
        
        <rect x="360" y="100" width="220" height="40" rx="4" fill="#475569" stroke="#64748b" stroke-width="1.5" />

        <!-- RAM Slots -->
        <g transform="translate(630, 140)">
          <rect x="0" y="0" width="22" height="260" rx="4" fill="#0284c7" stroke="#38bdf8" />
          <rect x="32" y="0" width="22" height="260" rx="4" fill="#0369a1" stroke="#38bdf8" />
          <rect x="64" y="0" width="22" height="260" rx="4" fill="#0284c7" stroke="#38bdf8" />
          <rect x="96" y="0" width="22" height="260" rx="4" fill="#0369a1" stroke="#38bdf8" />
          <text x="59" y="135" font-family="system-ui, sans-serif" font-size="13" font-weight="bold" fill="#ffffff" text-anchor="middle" transform="rotate(-90 59 135)">DDR5 CHANNELS</text>
        </g>

        <!-- 24-Pin ATX Power -->
        <rect x="800" y="180" width="45" height="180" rx="4" fill="#f59e0b" stroke="#d97706" stroke-width="2" />
        <text x="822" y="270" font-family="system-ui, sans-serif" font-size="12" font-weight="bold" fill="#18181b" text-anchor="middle" transform="rotate(-90 822 270)">24-PIN ATX</text>

        <!-- PCIe x16 Slot 1 -->
        <rect x="220" y="440" width="440" height="26" rx="4" fill="#10b981" stroke="#34d399" stroke-width="2" />
        <text x="440" y="458" font-family="system-ui, sans-serif" font-size="13" font-weight="bold" fill="#022c22" text-anchor="middle">PCIe 5.0 x16 (GRAPHICS / GPU)</text>

        <!-- M.2 NVMe Slot -->
        <rect x="220" y="490" width="240" height="40" rx="6" fill="#6366f1" stroke="#818cf8" stroke-width="2" />
        <text x="340" y="515" font-family="system-ui, sans-serif" font-size="13" font-weight="bold" fill="#ffffff" text-anchor="middle">M.2 NVMe Gen4</text>

        <!-- PCIe Slot 2 -->
        <rect x="220" y="560" width="440" height="22" rx="4" fill="#059669" stroke="#6ee7b7" stroke-width="1.5" />
        <text x="440" y="576" font-family="system-ui, sans-serif" font-size="12" fill="#ffffff" text-anchor="middle">PCIe 4.0 x4 SLOT</text>

        <!-- Chipset Heatsink -->
        <rect x="680" y="460" width="160" height="140" rx="10" fill="#e11d48" stroke="#fb7185" stroke-width="2" />
        <text x="760" y="535" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="#ffffff" text-anchor="middle">CHIPSET</text>

        <!-- Rear I/O Panel -->
        <rect x="120" y="100" width="80" height="300" rx="8" fill="#475569" stroke="#94a3b8" stroke-width="2" />
        <text x="160" y="250" font-family="system-ui, sans-serif" font-size="13" font-weight="bold" fill="#f8fafc" text-anchor="middle" transform="rotate(-90 160 250)">REAR I/O PORTS</text>

        <!-- CMOS Battery -->
        <circle cx="580" cy="510" r="28" fill="#cbd5e1" stroke="#64748b" stroke-width="3" />
        <text x="580" y="515" font-family="system-ui, sans-serif" font-size="11" font-weight="bold" fill="#1e293b" text-anchor="middle">CR2032</text>

        <!-- Front Audio & USB Headers -->
        <rect x="150" y="680" width="120" height="24" rx="3" fill="#8b5cf6" />
        <text x="210" y="696" font-family="system-ui, sans-serif" font-size="11" fill="#ffffff" text-anchor="middle">FRONT AUDIO</text>

        <rect x="320" y="680" width="140" height="24" rx="3" fill="#3b82f6" />
        <text x="390" y="696" font-family="system-ui, sans-serif" font-size="11" fill="#ffffff" text-anchor="middle">USB 3.2 HEADERS</text>
      </svg>
    `)}`,
    },
    {
        id: 'engine',
        name: 'Engine Anatomy',
        description: 'Internal combustion 4-stroke engine cross-section',
        width: 900,
        height: 700,
        defaultLabels: [
            'Spark Plug',
            'Camshaft',
            'Intake Valve',
            'Exhaust Valve',
            'Combustion Chamber',
            'Piston Crown',
            'Connecting Rod',
            'Crankshaft Counterweight',
            'Cylinder Wall',
            'Oil Pan (Sump)',
        ],
        svgDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg width="900" height="700" xmlns="http://www.w3.org/2000/svg">
        <rect width="900" height="700" fill="#0f172a" rx="16" />
        <text x="40" y="50" font-family="system-ui, sans-serif" font-size="22" font-weight="bold" fill="#f97316">INTERNAL COMBUSTION ENGINE DIAGRAM</text>
        <text x="40" y="75" font-family="system-ui, sans-serif" font-size="14" fill="#94a3b8">Drag the engine component labels onto the mechanical parts below.</text>
        
        <!-- Cylinder Block Outline -->
        <path d="M 280 180 L 620 180 L 620 540 L 560 620 L 340 620 L 280 540 Z" fill="#1e293b" stroke="#475569" stroke-width="4" />
        
        <!-- Cylinder Bore Inside -->
        <rect x="340" y="240" width="220" height="280" fill="#0f172a" stroke="#334155" stroke-width="2" />
        
        <!-- Spark Plug at top center -->
        <rect x="435" y="110" width="30" height="80" rx="4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2" />
        <line x1="450" y1="190" x2="450" y2="215" stroke="#f59e0b" stroke-width="4" />
        <circle cx="450" cy="218" r="4" fill="#ef4444" />

        <!-- Valves -->
        <!-- Intake Valve -->
        <line x1="380" y1="140" x2="400" y2="225" stroke="#38bdf8" stroke-width="8" stroke-linecap="round" />
        <circle cx="375" cy="130" r="14" fill="#0284c7" />

        <!-- Exhaust Valve -->
        <line x1="520" y1="140" x2="500" y2="225" stroke="#f87171" stroke-width="8" stroke-linecap="round" />
        <circle cx="525" cy="130" r="14" fill="#dc2626" />

        <!-- Piston -->
        <rect x="350" y="280" width="200" height="110" rx="8" fill="#64748b" stroke="#94a3b8" stroke-width="3" />
        <line x1="350" y1="310" x2="550" y2="310" stroke="#334155" stroke-width="3" />
        <line x1="350" y1="330" x2="550" y2="330" stroke="#334155" stroke-width="3" />

        <!-- Wrist Pin -->
        <circle cx="450" cy="340" r="14" fill="#cbd5e1" stroke="#334155" stroke-width="2" />

        <!-- Connecting Rod -->
        <polygon points="440,340 460,340 470,490 430,490" fill="#94a3b8" stroke="#475569" stroke-width="2" />

        <!-- Crankshaft -->
        <circle cx="450" cy="490" r="45" fill="#e2e8f0" stroke="#475569" stroke-width="4" />
        <circle cx="450" cy="490" r="18" fill="#334155" />

        <!-- Oil Sump -->
        <path d="M 330 580 Q 450 660 570 580" fill="#ca8a04" opacity="0.4" stroke="#eab308" stroke-width="3" />
      </svg>
    `)}`,
    },
];
function createSamplesRouter() {
    const router = (0, express_1.Router)();
    router.get('/', (_req, res) => {
        res.json(exports.sampleImages);
    });
    router.get('/:id', (req, res) => {
        const sample = exports.sampleImages.find((s) => s.id === req.params.id);
        if (!sample) {
            res.status(404).json({ error: 'Sample image not found' });
            return;
        }
        res.json(sample);
    });
    return router;
}
