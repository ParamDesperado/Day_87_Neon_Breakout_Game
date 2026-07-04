// ─── DOM ELEMENTS ────────────────────────────────────────────────────────────
const canvas         = document.getElementById('gameCanvas');
const ctx            = canvas.getContext('2d');
const scoreEl        = document.getElementById('score');
const highScoreEl    = document.getElementById('high-score');
const levelEl        = document.getElementById('level');
const livesEl        = document.getElementById('lives-display');

const startScreen     = document.getElementById('start-screen');
const gameOverScreen  = document.getElementById('game-over-screen');
const nameEntryScreen = document.getElementById('name-entry-screen');
const leaderboardScr  = document.getElementById('leaderboard-screen');
const pauseScreen     = document.getElementById('pause-screen');

const startBtn        = document.getElementById('start-btn');
const restartBtn      = document.getElementById('restart-btn');
const saveScoreBtn    = document.getElementById('save-score-btn');
const viewScoresBtn   = document.getElementById('view-scores-btn');
const goScoresBtn     = document.getElementById('go-scores-btn');
const backBtn         = document.getElementById('back-btn');
const resumeBtn       = document.getElementById('resume-btn');
const nameInput       = document.getElementById('player-name-input');
const finalScoreEl    = document.getElementById('final-score');
const finalLevelEl    = document.getElementById('final-level');
const nameEntryScoreEl = document.getElementById('name-entry-score');
const leaderboardList  = document.getElementById('leaderboard-list');
const diffBtns         = document.querySelectorAll('.diff-btn');

// ─── LEADERBOARD (localStorage) ──────────────────────────────────────────────
const LS_KEY = 'neonBreakoutLeaderboard_v2';

function loadLeaderboard() {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; }
    catch { return []; }
}
function saveLeaderboard(lb) {
    localStorage.setItem(LS_KEY, JSON.stringify(lb));
}
function addScore(name, score, diff) {
    const lb = loadLeaderboard();
    lb.push({ name: name.trim() || 'Anonymous', score, diff, date: Date.now() });
    lb.sort((a, b) => b.score - a.score);
    lb.splice(10); // Keep top 10
    saveLeaderboard(lb);
}
function getTopScore() {
    const lb = loadLeaderboard();
    return lb.length > 0 ? lb[0].score : 0;
}
function isHighScore(score) {
    const lb = loadLeaderboard();
    return score > 0 && (lb.length < 10 || score > lb[lb.length - 1].score);
}

// ─── DIFFICULTY SETTINGS ─────────────────────────────────────────────────────
const DIFFICULTIES = {
    easy:   { ballSpeed: 4,   paddleWidth: 120, speedInc: 0.5, label: 'easy'   },
    normal: { ballSpeed: 5.5, paddleWidth: 100, speedInc: 0.8, label: 'normal' },
    hard:   { ballSpeed: 7,   paddleWidth: 75,  speedInc: 1.2, label: 'hard'   },
};
let currentDiff = 'normal';

diffBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        diffBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentDiff = btn.dataset.diff;
    });
});

// ─── GAME STATE ──────────────────────────────────────────────────────────────
let score       = 0;
let level       = 1;
let lives       = 3;
let isPaused    = false;
let isRunning   = false;
let animationId = null;

// ─── PARTICLES ───────────────────────────────────────────────────────────────
let particles = [];

function spawnParticles(x, y, color) {
    for (let i = 0; i < 10; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 3;
        particles.push({
            x, y,
            dx: Math.cos(angle) * speed,
            dy: Math.sin(angle) * speed,
            radius: 1.5 + Math.random() * 2,
            color,
            life: 1.0,
            decay: 0.05 + Math.random() * 0.06
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.dx;
        p.y += p.dy;
        p.dy += 0.08; // gravity
        p.life -= p.decay;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = p.life;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
}

// ─── BALL ────────────────────────────────────────────────────────────────────
const ball = { x: 0, y: 0, radius: 8, speed: 5.5, dx: 0, dy: 0 };

function resetBall() {
    const cfg = DIFFICULTIES[currentDiff];
    ball.x = canvas.width / 2;
    ball.y = canvas.height - 60;
    const angle = (Math.random() * 0.6 - 0.3) + (Math.random() < 0.5 ? 0 : Math.PI); // left or right bias
    // Always launch upward
    ball.dx = ball.speed * Math.sin(Math.random() * 0.8 - 0.4);
    ball.dy = -ball.speed;
}

// ─── PADDLE ──────────────────────────────────────────────────────────────────
const paddle = {
    width: 100, height: 12,
    x: 0, y: canvas.height - 24,
    speed: 9, dx: 0
};

function resetPaddle() {
    paddle.width = DIFFICULTIES[currentDiff].paddleWidth;
    paddle.x = (canvas.width - paddle.width) / 2;
}

// ─── BRICKS ──────────────────────────────────────────────────────────────────
const BRICK = { rows: 5, cols: 9, w: 74, h: 20, pad: 10, marginTop: 45, marginLeft: 25 };
const ROW_COLORS = ['#ff3366', '#ff8800', '#ffee00', '#44ff88', '#44aaff', '#bb55ff'];

let bricks = [];

function createBricks() {
    bricks = [];
    for (let r = 0; r < BRICK.rows; r++) {
        bricks[r] = [];
        for (let c = 0; c < BRICK.cols; c++) {
            const bx = c * (BRICK.w + BRICK.pad) + BRICK.marginLeft;
            const by = r * (BRICK.h + BRICK.pad) + BRICK.marginTop;
            bricks[r][c] = { x: bx, y: by, status: 1 };
        }
    }
}

// ─── INPUT ───────────────────────────────────────────────────────────────────
let rightPressed = false;
let leftPressed  = false;

document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight' || e.key === 'Right') { rightPressed = true; e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'Left') { leftPressed = true; e.preventDefault(); }
    else if (e.key === 'p' || e.key === 'P') togglePause();
});

document.addEventListener('keyup', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight' || e.key === 'Right') rightPressed = false;
    else if (e.key === 'ArrowLeft' || e.key === 'Left') leftPressed = false;
});

canvas.addEventListener('mousemove', e => {
    if (!isRunning || isPaused) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const relX = (e.clientX - rect.left) * scaleX;
    paddle.x = Math.max(0, Math.min(canvas.width - paddle.width, relX - paddle.width / 2));
});

// ─── DRAW FUNCTIONS ──────────────────────────────────────────────────────────
function drawBall() {
    // Trail
    ctx.beginPath();
    ctx.arc(ball.x - ball.dx * 1.5, ball.y - ball.dy * 1.5, ball.radius * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(102,252,241,0.15)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#66fcf1';
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.closePath();
    ctx.shadowBlur = 0;
}

function drawPaddle() {
    const grad = ctx.createLinearGradient(paddle.x, 0, paddle.x + paddle.width, 0);
    grad.addColorStop(0, '#45a29e');
    grad.addColorStop(0.5, '#66fcf1');
    grad.addColorStop(1, '#45a29e');

    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddle.width, paddle.height, 6);
    ctx.fillStyle = grad;
    ctx.shadowColor = '#66fcf1';
    ctx.shadowBlur = 20;
    ctx.fill();
    ctx.closePath();
    ctx.shadowBlur = 0;
}

function drawBricks() {
    for (let r = 0; r < BRICK.rows; r++) {
        for (let c = 0; c < BRICK.cols; c++) {
            const b = bricks[r][c];
            if (!b.status) continue;
            const color = ROW_COLORS[r % ROW_COLORS.length];

            ctx.beginPath();
            ctx.roundRect(b.x, b.y, BRICK.w, BRICK.h, 5);

            // Gradient fill for depth
            const grd = ctx.createLinearGradient(b.x, b.y, b.x, b.y + BRICK.h);
            grd.addColorStop(0, color + 'dd');
            grd.addColorStop(1, color + '77');

            ctx.fillStyle = grd;
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;
            ctx.fill();
            ctx.closePath();
            ctx.shadowBlur = 0;

            // Highlight stripe
            ctx.beginPath();
            ctx.roundRect(b.x + 3, b.y + 3, BRICK.w - 6, 4, 2);
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fill();
        }
    }
}

// ─── LIVES DISPLAY ───────────────────────────────────────────────────────────
function updateLivesDisplay() {
    const hearts = livesEl.querySelectorAll('.heart');
    hearts.forEach((h, i) => {
        h.classList.toggle('lost', i >= lives);
    });
}

// ─── COLLISION ───────────────────────────────────────────────────────────────
function collisionDetection() {
    for (let r = 0; r < BRICK.rows; r++) {
        for (let c = 0; c < BRICK.cols; c++) {
            const b = bricks[r][c];
            if (!b.status) continue;
            if (ball.x + ball.radius > b.x &&
                ball.x - ball.radius < b.x + BRICK.w &&
                ball.y + ball.radius > b.y &&
                ball.y - ball.radius < b.y + BRICK.h) {

                b.status = 0;

                // Determine bounce axis: check how deep on each axis
                const fromLeft   = (ball.x + ball.radius) - b.x;
                const fromRight  = (b.x + BRICK.w) - (ball.x - ball.radius);
                const fromTop    = (ball.y + ball.radius) - b.y;
                const fromBottom = (b.y + BRICK.h) - (ball.y - ball.radius);
                const minOverlap = Math.min(fromLeft, fromRight, fromTop, fromBottom);

                if (minOverlap === fromTop || minOverlap === fromBottom) ball.dy = -ball.dy;
                else ball.dx = -ball.dx;

                // Score — higher rows worth more
                const pts = (BRICK.rows - r) * 10;
                score += pts;
                scoreEl.textContent = score;

                // Update display best
                const topScore = getTopScore();
                highScoreEl.textContent = Math.max(topScore, score);

                // Particles
                const color = ROW_COLORS[r % ROW_COLORS.length];
                spawnParticles(b.x + BRICK.w / 2, b.y + BRICK.h / 2, color);

                checkLevelComplete();
                return; // one brick per frame to prevent clipping through
            }
        }
    }
}

// ─── LEVEL COMPLETE ──────────────────────────────────────────────────────────
function checkLevelComplete() {
    const hasActive = bricks.some(row => row.some(b => b.status === 1));
    if (hasActive) return;

    level++;
    levelEl.textContent = level;

    // Gradually increase speed
    ball.speed += DIFFICULTIES[currentDiff].speedInc;
    paddle.width = Math.max(50, paddle.width - 4);

    createBricks();
    resetBall();
    resetPaddle();
}

// ─── MOVE ────────────────────────────────────────────────────────────────────
function movePaddle() {
    if (rightPressed) paddle.x = Math.min(canvas.width - paddle.width, paddle.x + paddle.speed);
    if (leftPressed)  paddle.x = Math.max(0, paddle.x - paddle.speed);
}

function moveBall() {
    ball.x += ball.dx;
    ball.y += ball.dy;

    // Left/right walls
    if (ball.x - ball.radius < 0) {
        ball.x = ball.radius;
        ball.dx = Math.abs(ball.dx);
    } else if (ball.x + ball.radius > canvas.width) {
        ball.x = canvas.width - ball.radius;
        ball.dx = -Math.abs(ball.dx);
    }

    // Top wall
    if (ball.y - ball.radius < 0) {
        ball.y = ball.radius;
        ball.dy = Math.abs(ball.dy);
    }

    // Paddle collision
    if (ball.dy > 0 &&
        ball.y + ball.radius >= paddle.y &&
        ball.y - ball.radius <= paddle.y + paddle.height &&
        ball.x + ball.radius >= paddle.x &&
        ball.x - ball.radius <= paddle.x + paddle.width) {

        // Snap ball above paddle to avoid sticking
        ball.y = paddle.y - ball.radius;

        // Angle based on hit position (-1 = left edge, +1 = right edge)
        const hitPos = (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
        const maxAngle = Math.PI / 3; // 60°
        const bounceAngle = hitPos * maxAngle;
        const speed = ball.speed;
        ball.dx = speed * Math.sin(bounceAngle);
        ball.dy = -speed * Math.cos(bounceAngle);
    }

    // Ball fell below canvas
    if (ball.y - ball.radius > canvas.height) {
        lives--;
        updateLivesDisplay();
        if (lives <= 0) {
            endGame();
        } else {
            resetBall();
            resetPaddle();
        }
    }
}

// ─── GAME LOOP ───────────────────────────────────────────────────────────────
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    updateParticles();
    drawParticles();
    drawBricks();
    drawPaddle();
    drawBall();
    collisionDetection();
    movePaddle();
    moveBall();

    animationId = requestAnimationFrame(draw);
}

// ─── GAME FLOW ───────────────────────────────────────────────────────────────
function startGame() {
    hideAll();

    score   = 0;
    level   = 1;
    lives   = 3;
    particles = [];
    isPaused  = false;
    isRunning = true;

    const cfg = DIFFICULTIES[currentDiff];
    ball.speed = cfg.ballSpeed;

    scoreEl.textContent = score;
    levelEl.textContent = level;
    highScoreEl.textContent = Math.max(getTopScore(), 0);
    updateLivesDisplay();

    createBricks();
    resetPaddle();
    resetBall();

    cancelAnimationFrame(animationId);
    draw();
}

function endGame() {
    cancelAnimationFrame(animationId);
    isRunning = false;

    finalScoreEl.textContent  = score;
    finalLevelEl.textContent  = level;

    // Always show name entry on game over to save score
    nameEntryScoreEl.textContent = score;
    nameInput.value = '';
    nameEntryScreen.classList.remove('hidden');
    
    // Automatically focus the input so the user can just type immediately
    setTimeout(() => nameInput.focus(), 50);
}

function togglePause() {
    if (!isRunning) return;
    if (isPaused) {
        isPaused = false;
        pauseScreen.classList.add('hidden');
        draw();
    } else {
        isPaused = true;
        cancelAnimationFrame(animationId);
        pauseScreen.classList.remove('hidden');
    }
}

function hideAll() {
    [startScreen, gameOverScreen, nameEntryScreen, leaderboardScr, pauseScreen]
        .forEach(el => el.classList.add('hidden'));
}

function showLeaderboard() {
    hideAll();
    cancelAnimationFrame(animationId);
    isRunning = false;

    const lb = loadLeaderboard();
    const medals = ['gold', 'silver', 'bronze'];

    if (lb.length === 0) {
        leaderboardList.innerHTML = `<div class="lb-empty">No scores yet. Be the first! 🎮</div>`;
    } else {
        leaderboardList.innerHTML = lb.map((entry, i) => {
            const cls = medals[i] || '';
            return `
              <div class="lb-row ${cls}">
                <div class="lb-rank">${cls ? '' : '#' + (i + 1)}</div>
                <div class="lb-name">${entry.name}</div>
                <div class="lb-diff ${entry.diff}">${entry.diff}</div>
                <div class="lb-score">${entry.score.toLocaleString()}</div>
              </div>`;
        }).join('');
    }

    leaderboardScr.classList.remove('hidden');
}

// ─── BUTTON EVENTS ───────────────────────────────────────────────────────────
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);
resumeBtn.addEventListener('click', togglePause);
viewScoresBtn.addEventListener('click', showLeaderboard);
goScoresBtn.addEventListener('click', showLeaderboard);

backBtn.addEventListener('click', () => {
    leaderboardScr.classList.add('hidden');
    startScreen.classList.remove('hidden');
});

saveScoreBtn.addEventListener('click', () => {
    const name = nameInput.value.trim() || 'Anonymous';
    addScore(name, score, currentDiff);
    nameEntryScreen.classList.add('hidden');
    gameOverScreen.classList.remove('hidden');
});

// Allow Enter to submit name
nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') saveScoreBtn.click();
});

// ─── INIT ────────────────────────────────────────────────────────────────────
highScoreEl.textContent = Math.max(getTopScore(), 0);

// Draw a decorative first frame
createBricks();
resetPaddle();
resetBall();
drawBricks();
drawPaddle();
drawBall();
