/**
 * ============================================================================
 * الحرب الذرية (Atomic War) - محاكي المعركة الخلفية الحية (4 روبوتات تتنافس في الخلفية)
 * يعمل تلقائياً على Canvas الشاشة الترحيبية خلف طبقة البلور
 * مع نظام إقصاء دقيق: الروبوت الذي يُباد تماماً يخرج من المعركة ولا يعود إطلاقاً
 * ============================================================================
 */
class WelcomeBackgroundSimulation {
    constructor(canvasId = 'welcomeBgCanvas') {
        this.canvasId = canvasId;
        this.canvas = null;
        this.ctx = null;
        this.isRunning = false;
        this.liteMode = false;
        this.stepInterval = null;
        this.animFrameId = null;
        this.lastDrawTime = 0;
        this.frameIntervalMs = 42; // ~24 FPS سلس جداً لخلفية ترحيبية ويقلل استهلاك المعالج والبطارية بأكثر من 60%

        this.rows = 7;
        this.cols = 7;
        this.bots = [];
        this.board = [];
        this.currentBot = 0;
        this.turnCount = 0;
        this.matchEndCountdown = -1;
        this.flyingParticles = [];

        this.handleResize = this.resize.bind(this);
        this.handleVisibilityChange = this.onVisibilityChange.bind(this);
        if (typeof window !== 'undefined') {
            window.addEventListener('resize', this.handleResize, { passive: true });
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.handleVisibilityChange);
        }
        this.init();
    }

    init() {
        if (typeof document === 'undefined') return;
        this.canvas = document.getElementById(this.canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d', { alpha: true, desynchronized: true }) || this.canvas.getContext('2d');
        this.resize();
        this.initBoard();
    }

    resize() {
        if (typeof window === 'undefined') return;
        if (!this.canvas && typeof document !== 'undefined') {
            this.canvas = document.getElementById(this.canvasId);
        }
        if (!this.canvas) return;
        // تقليل الدقة الداخلية للكانفاس الخلفي لتقليل حمل الرسم على كرت الشاشة (يُعرض خلف طبقة التعتيم)
        const maxDim = 640;
        const w = Math.max(240, window.innerWidth || 640);
        const h = Math.max(240, window.innerHeight || 480);
        const scale = Math.min(0.6, maxDim / Math.max(w, h));
        this.canvas.width = Math.max(180, Math.round(w * scale));
        this.canvas.height = Math.max(180, Math.round(h * scale));
        if (this.liteMode && this.board.length > 0) {
            this.draw(Date.now());
        }
    }

    setLiteMode(enabled) {
        this.liteMode = !!enabled;
        if (this.liteMode) {
            // في الوضع الخفيف: إيقاف حلقة الرسم المستمرة والاكتفاء بلقطة ثابتة خفيفة (0% استهلاك معالج)
            this.stopTimers();
            if (this.canvas && this.ctx) {
                if (this.board.length === 0) this.initBoard();
                if (this.turnCount === 0) {
                    for (let i = 0; i < 8; i++) this.step();
                    this.flyingParticles = [];
                }
                this.draw(Date.now());
            }
        } else if (this.isRunning) {
            this.startTimers();
        }
    }

    onVisibilityChange() {
        if (typeof document === 'undefined') return;
        if (document.hidden) {
            this.stopTimers();
        } else if (this.isRunning && !this.liteMode) {
            this.startTimers();
        }
    }

    stopTimers() {
        if (this.stepInterval) {
            clearInterval(this.stepInterval);
            this.stepInterval = null;
        }
        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
            this.animFrameId = null;
        }
    }

    startTimers() {
        if (this.liteMode || (typeof document !== 'undefined' && document.hidden)) return;
        this.stopTimers();
        this.stepInterval = setInterval(() => this.step(), 440);
        this.lastDrawTime = 0;

        const renderLoop = (now) => {
            if (!this.isRunning || this.liteMode) return;
            if (!this.lastDrawTime || (now - this.lastDrawTime) >= this.frameIntervalMs) {
                this.lastDrawTime = now;
                this.draw(now);
            }
            this.animFrameId = requestAnimationFrame(renderLoop);
        };
        this.animFrameId = requestAnimationFrame(renderLoop);
    }

    initBoard() {
        this.bots = [
            { id: 0, name: 'يورانيوم', color: '#10b981', dark: '#064e3b', alive: true, hasPlayed: false, atoms: 0, cells: 0 },
            { id: 1, name: 'بلوتونيوم', color: '#ef4444', dark: '#7f1d1d', alive: true, hasPlayed: false, atoms: 0, cells: 0 },
            { id: 2, name: 'كوبالت',   color: '#0284c7', dark: '#0c4a6e', alive: true, hasPlayed: false, atoms: 0, cells: 0 },
            { id: 3, name: 'سيزيوم',  color: '#f59e0b', dark: '#78350f', alive: true, hasPlayed: false, atoms: 0, cells: 0 }
        ];

        this.board = [];
        for (let r = 0; r < this.rows; r++) {
            const row = [];
            for (let c = 0; c < this.cols; c++) {
                const isCorner = (r === 0 || r === this.rows - 1) && (c === 0 || c === this.cols - 1);
                const isEdge = (r === 0 || r === this.rows - 1 || c === 0 || c === this.cols - 1);
                const crit = isCorner ? 2 : (isEdge ? 3 : 4);
                row.push({ owner: null, atoms: 0, crit: crit });
            }
            this.board.push(row);
        }

        this.turnCount = 0;
        this.currentBot = 0;
        this.matchEndCountdown = -1;
        this.flyingParticles = [];
    }

    start() {
        if (this.isRunning) return;
        if (!this.canvas || !this.ctx) this.init();
        if (!this.canvas) return;

        this.isRunning = true;
        this.resize();
        if (this.board.length === 0) this.initBoard();

        if (this.liteMode) {
            if (this.turnCount === 0) {
                for (let i = 0; i < 8; i++) this.step();
                this.flyingParticles = [];
            }
            this.draw(Date.now());
            return;
        }

        this.startTimers();
    }

    stop() {
        this.isRunning = false;
        this.stopTimers();
    }

    /**
     * تحديث إحصائيات الذرات وفحص الإقصاء التام
     */
    updateEliminations() {
        for (const b of this.bots) {
            b.atoms = 0;
            b.cells = 0;
        }

        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const cell = this.board[r][c];
                if (cell.owner !== null && cell.atoms > 0) {
                    this.bots[cell.owner].atoms += cell.atoms;
                    this.bots[cell.owner].cells += 1;
                }
            }
        }

        // إقصاء أي روبوت لعب ضربته الافتتاحية وفقد جميع ذراته (لا يمكنه العودة إطلاقاً)
        for (const b of this.bots) {
            if (b.hasPlayed && b.atoms === 0) {
                b.alive = false;
            }
        }
    }

    step() {
        if (!this.canvas || !this.isRunning) return;

        // إذا انتهت المباراة، ننتظر مهلة قصيرة لعرض الانتصار ثم نبدأ مباراة جديدة
        if (this.matchEndCountdown > 0) {
            this.matchEndCountdown--;
            if (this.matchEndCountdown === 0) {
                this.initBoard();
            }
            return;
        }

        this.updateEliminations();

        const aliveBots = this.bots.filter(b => b.alive);
        const playedCount = this.bots.filter(b => b.hasPlayed).length;

        // إذا بقي روبوت واحد فقط بعد لعب الجميع للضربة الافتتاحية، تعلن نهاية المباراة
        if (playedCount >= this.bots.length && aliveBots.length <= 1) {
            this.matchEndCountdown = 5; // انتظار 5 نبضات ثم إعادة
            return;
        }

        // إذا تجاوزت المباراة 120 حركة، إعادة ضبط
        if (this.turnCount > 120 || aliveBots.length === 0) {
            this.initBoard();
            return;
        }

        // التأكد من أن الروبوت الحالي لا يزال حياً، وإلا الانتقال للحي التالي
        if (!this.bots[this.currentBot].alive) {
            this.advanceToNextAliveBot();
            if (!this.bots[this.currentBot].alive) {
                this.initBoard();
                return;
            }
        }

        const bot = this.bots[this.currentBot];
        const isOpening = !bot.hasPlayed;
        const validMoves = [];

        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const cell = this.board[r][c];
                if (isOpening) {
                    // في الضربة الأولى، يضع في غرفة فارغة فقط
                    if (cell.owner === null) {
                        validMoves.push({ r, c });
                    }
                } else {
                    // في الأدوار العادية: يضع حصرياً في غرفه الخاصة (ممنوع وضع ذرات جديدة في أماكن فارغة حتى لا يعود الموتى)
                    if (cell.owner === this.currentBot) {
                        validMoves.push({ r, c });
                    }
                }
            }
        }

        if (validMoves.length === 0) {
            bot.alive = false;
            this.advanceToNextAliveBot();
            return;
        }

        // اختيار أفضل حركة تكتيكية للروبوت
        let chosen = null;
        for (const m of validMoves) {
            const cell = this.board[m.r][m.c];
            if (cell.atoms + 1 >= cell.crit) {
                chosen = m;
                break;
            }
        }
        if (!chosen) {
            chosen = validMoves[Math.floor(Math.random() * validMoves.length)];
        }

        const cell = this.board[chosen.r][chosen.c];
        cell.owner = this.currentBot;
        cell.atoms += isOpening ? 3 : 1;
        bot.hasPlayed = true;
        this.turnCount++;

        // معالجة الانشطار المتسلسل
        let fissionQueue = [];
        if (cell.atoms >= cell.crit) {
            fissionQueue.push({ r: chosen.r, c: chosen.c });
        }

        let safety = 0;
        while (fissionQueue.length > 0 && safety < 120) {
            safety++;
            const cur = fissionQueue.shift();
            const cCell = this.board[cur.r][cur.c];
            if (cCell.atoms < cCell.crit) continue;

            cCell.atoms -= cCell.crit;
            if (cCell.atoms <= 0) {
                cCell.atoms = 0;
                cCell.owner = null;
            }

            const dirs = [[-1, 0], [1, 0], [0, 1], [0, -1]];
            for (const [dr, dc] of dirs) {
                const nr = cur.r + dr;
                const nc = cur.c + dc;
                if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
                    const target = this.board[nr][nc];
                    target.owner = this.currentBot;
                    target.atoms += 1;

                    this.flyingParticles.push({
                        fromR: cur.r, fromC: cur.c,
                        toR: nr, toC: nc,
                        progress: 0,
                        color: this.bots[this.currentBot].color
                    });

                    if (target.atoms >= target.crit) {
                        fissionQueue.push({ r: nr, c: nc });
                    }
                }
            }
        }

        this.updateEliminations();
        this.advanceToNextAliveBot();
    }

    advanceToNextAliveBot() {
        const total = this.bots.length;
        let attempts = 0;
        do {
            this.currentBot = (this.currentBot + 1) % total;
            attempts++;
        } while (!this.bots[this.currentBot].alive && attempts <= total);
    }

    draw(now = Date.now()) {
        if (!this.ctx || !this.canvas) return;
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        ctx.clearRect(0, 0, w, h);

        const padding = Math.min(w, h) * 0.08;
        const size = Math.min(w - padding, h - padding) * 0.95;
        const cellSize = size / this.cols;
        const startX = (w - size) / 2;
        const startY = (h - size) / 2;
        const angleTime = now * 0.002;
        const radius = cellSize * 0.12;
        const haloRadius = radius * 1.9;
        const padCell = Math.max(1.5, cellSize * 0.05);
        const boxSize = cellSize - padCell * 2;
        const cornerR = Math.max(3, cellSize * 0.12);

        ctx.lineWidth = 1.2;

        for (let r = 0; r < this.rows; r++) {
            const y = startY + r * cellSize;
            for (let c = 0; c < this.cols; c++) {
                const cell = this.board[r][c];
                const x = startX + c * cellSize;

                ctx.strokeStyle = cell.owner !== null ? this.bots[cell.owner].color + '70' : 'rgba(51, 65, 85, 0.45)';
                ctx.fillStyle = cell.owner !== null ? this.bots[cell.owner].color + '1a' : 'rgba(15, 23, 42, 0.45)';

                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(x + padCell, y + padCell, boxSize, boxSize, cornerR);
                } else {
                    ctx.rect(x + padCell, y + padCell, boxSize, boxSize);
                }
                ctx.fill();
                ctx.stroke();

                if (cell.atoms > 0 && cell.owner !== null) {
                    const bot = this.bots[cell.owner];
                    const cx = x + cellSize * 0.5;
                    const cy = y + cellSize * 0.5;
                    const count = Math.min(cell.atoms, 4);

                    // هالة إشعاعية خفيفة بدون shadowBlur البطيء في Canvas 2D
                    ctx.fillStyle = bot.color;
                    ctx.globalAlpha = 0.2;
                    ctx.beginPath();
                    ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.globalAlpha = 1;

                    if (count === 1) {
                        ctx.beginPath();
                        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (count === 2) {
                        const offset = radius * 1.15;
                        ctx.beginPath();
                        ctx.arc(cx - offset, cy, radius, 0, Math.PI * 2);
                        ctx.arc(cx + offset, cy, radius, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        const step = (Math.PI * 2) / count;
                        const dist = radius * 1.35;
                        ctx.beginPath();
                        for (let i = 0; i < count; i++) {
                            const px = cx + Math.cos(step * i + angleTime) * dist;
                            const py = cy + Math.sin(step * i + angleTime) * dist;
                            ctx.moveTo(px + radius, py);
                            ctx.arc(px, py, radius, 0, Math.PI * 2);
                        }
                        ctx.fill();
                    }
                }
            }
        }

        const pRadius = cellSize * 0.1;
        for (let i = this.flyingParticles.length - 1; i >= 0; i--) {
            const p = this.flyingParticles[i];
            p.progress += 0.14;
            if (p.progress >= 1) {
                this.flyingParticles.splice(i, 1);
                continue;
            }
            const x1 = startX + p.fromC * cellSize + cellSize * 0.5;
            const y1 = startY + p.fromR * cellSize + cellSize * 0.5;
            const x2 = startX + p.toC * cellSize + cellSize * 0.5;
            const y2 = startY + p.toR * cellSize + cellSize * 0.5;

            const curX = x1 + (x2 - x1) * p.progress;
            const curY = y1 + (y2 - y1) * p.progress;

            ctx.fillStyle = p.color;
            ctx.globalAlpha = 0.28;
            ctx.beginPath();
            ctx.arc(curX, curY, pRadius * 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(curX, curY, pRadius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

if (typeof window !== 'undefined') {
    window.WelcomeBackgroundSimulation = WelcomeBackgroundSimulation;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { WelcomeBackgroundSimulation };
}
