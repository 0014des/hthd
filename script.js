// ================================================================
// 1. グローバル定数とDOM要素の参照
// ================================================================

// DOM要素の参照
const appContainer = document.getElementById('app-container');
const gameAreaPanel = document.getElementById('game-area');
const currentGameTitle = document.getElementById('current-game-title');
const gameInstructions = document.getElementById('game-instructions');
const difficultySelector = document.getElementById('difficulty-selector');
const stageDisplay = document.getElementById('stage-display');
const gameCanvas = document.getElementById('game-canvas');
const ctx = gameCanvas.getContext('2d');
const resetButton = document.getElementById('reset-button');
const continuousModeButton = document.getElementById('continuous-mode-button');
const exitContinuousModeButton = document.getElementById('exit-continuous-mode-button');
const gameOverlay = document.getElementById('game-overlay');
const overlayMessage = document.getElementById('overlay-message');
const overlayRestartButton = document.getElementById('overlay-restart-button');
const overlayNextButton = document.getElementById('overlay-next-button');
const overlayExitContinuousButton = document.getElementById('overlay-exit-continuous-button');

// キャンバスとグリッドの定数
const CANVAS_SIZE = 600; // キャンバスの幅と高さ
gameCanvas.width = CANVAS_SIZE;
gameCanvas.height = CANVAS_SIZE;

const LINE_WIDTH = 10; // 線の太さ
const START_GOAL_RADIUS = 20; // スタート/ゴールの円の半径
const START_GOAL_FONT_SIZE = 'bold 24px Noto Sans JP'; // スタート/ゴールの文字サイズ
const OBSTACLE_RADIUS = 25; // 障害物の円の半径 (PNGがない場合)

// 色の定数
const COLORS = {
    PRIMARY: '#4CAF50', // 緑 (パスの開始点)
    SECONDARY: '#03A9F4', // 青 (描画中のパス)
    ACCENT: '#FFC107', // 黄色 (パスの終了点、クリアメッセージ)
    WALL: '#78909C', // 障害物の代替色
    GRID: '#E0E0E0', // グリッド線
    BACKGROUND: '#FFFFFF',
    PATH_HIGHLIGHT: 'rgba(3, 169, 244, 0.3)' // パスのハイライト色 (半透明青)
};

// 障害物画像のパス (このパスにPNG画像を配置してください)
const OBSTACLE_IMAGE_PATH = 'obstacle.png';
let obstacleImage = new Image();
let isObstacleImageLoaded = false;
obstacleImage.src = OBSTACLE_IMAGE_PATH;
obstacleImage.onload = () => {
    isObstacleImageLoaded = true;
    // 画像ロード後に現在のゲームがあれば再描画
    if (appManager && appManager.oneStrokeGame) {
        appManager.oneStrokeGame.draw();
    }
};
obstacleImage.onerror = () => {
    console.warn(`Failed to load obstacle image from ${OBSTACLE_IMAGE_PATH}. Using fallback circle.`);
    isObstacleImageLoaded = false;
    // 画像ロード失敗後も現在のゲームがあれば再描画
    if (appManager && appManager.oneStrokeGame) {
        appManager.oneStrokeGame.draw();
    }
};


// ================================================================
// 2. ユーティリティ関数
// ================================================================

/**
 * キャンバスをクリアする
 * @param {CanvasRenderingContext2D} ctx
 */
function clearCanvas(ctx) {
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
}

/**
 * グリッド線を描画する
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cols - グリッドの列数
 * @param {number} rows - グリッドの行数
 * @param {number} cellSize - セルのサイズ
 */
function drawGridLines(ctx, cols, rows, cellSize) {
    ctx.strokeStyle = COLORS.GRID;
    ctx.lineWidth = 1;
    for (let i = 0; i <= cols; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cellSize, 0);
        ctx.lineTo(i * cellSize, rows * cellSize);
        ctx.stroke();
    }
    for (let i = 0; i <= rows; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * cellSize);
        ctx.lineTo(cols * cellSize, i * cellSize);
        ctx.stroke();
    }
}

/**
 * イベントからグリッド座標を取得する
 * @param {MouseEvent|TouchEvent} event
 * @param {number} cellSize
 * @returns {{x: number, y: number}|null}
 */
function getGridCoords(event, cellSize) {
    const rect = gameCanvas.getBoundingClientRect();
    let clientX, clientY;

    if (event.touches && event.touches.length > 0) {
        clientX = event.touches[0].clientX;
        clientY = event.touches[0].clientY;
    } else if (event.changedTouches && event.changedTouches.length > 0) {
        clientX = event.changedTouches[0].clientX;
        clientY = event.changedTouches[0].clientY;
    } else {
        clientX = event.clientX;
        clientY = event.clientY;
    }

    const scaleX = gameCanvas.width / rect.width;
    const scaleY = gameCanvas.height / rect.height;

    const canvasX = (clientX - rect.left) * scaleX;
    const canvasY = (clientY - rect.top) * scaleY;

    if (canvasX < 0 || canvasX >= CANVAS_SIZE || canvasY < 0 || canvasY >= CANVAS_SIZE) {
        return null; // キャンバス外
    }

    const gridX = Math.floor(canvasX / cellSize);
    const gridY = Math.floor(canvasY / cellSize);
    return { x: gridX, y: gridY };
}

/**
 * DOM要素を表示するヘルパー
 * @param {HTMLElement} element
 * @param {string} displayStyle - 'block', 'flex', 'inline-block'など
 */
function showElement(element, displayStyle = 'block') {
    if (element) {
        element.style.display = displayStyle;
        element.classList.remove('hidden');
    }
}

/**
 * DOM要素を非表示にするヘルパー
 * @param {HTMLElement} element
 */
function hideElement(element) {
    if (element) {
        element.style.display = 'none';
        element.classList.add('hidden');
    }
}

/**
 * 2つのグリッド座標が隣接しているかチェック（斜め移動なし）
 * @param {{x: number, y: number}} pos1
 * @param {{x: number, y: number}} pos2
 * @returns {boolean}
 */
function areAdjacent(pos1, pos2) {
    const dx = Math.abs(pos1.x - pos2.x);
    const dy = Math.abs(pos1.y - pos2.y);
    return (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
}

/**
 * 2つのグリッド座標が同じ位置かチェック
 * @param {{x: number, y: number}} pos1
 * @param {{x: number, y: number}} pos2
 * @returns {boolean}
 */
function isSamePos(pos1, pos2) {
    if (!pos1 || !pos2) return false; // nullやundefinedの場合を考慮
    return pos1.x === pos2.x && pos1.y === pos2.y;
}


// ================================================================
// 3. AppManager クラス (アプリケーション全体の管理)
// ================================================================

class AppManager {
    constructor() {
        this.oneStrokeGame = null; // OneStrokeGameのインスタンス
        this.currentDifficulty = difficultySelector.value;
        this.currentStage = 1;
        this.isContinuousMode = false;

        this._setupEventListeners();
        this.initGame(); // アプリケーション起動時にゲームを初期化
    }

    _setupEventListeners() {
        // 難易度セレクタ
        difficultySelector.addEventListener('change', (e) => {
            this.currentDifficulty = e.target.value;
            this.resetGame();
        });

        // コントロールボタン
        resetButton.addEventListener('click', () => this.resetGame());
        continuousModeButton.addEventListener('click', () => this.startContinuousMode());
        exitContinuousModeButton.addEventListener('click', () => this.exitContinuousMode());

        // オーバーレイボタン
        overlayRestartButton.addEventListener('click', () => {
            this._hideOverlay();
            this.resetGame();
        });
        overlayNextButton.addEventListener('click', () => {
            this._hideOverlay();
            this.currentStage++;
            this.resetGame(); // 次のステージに進む
        });
        overlayExitContinuousButton.addEventListener('click', () => this.exitContinuousMode());
    }

    initGame() {
        this.oneStrokeGame = new OneStrokeGame(ctx, CANVAS_SIZE, this);
        this.oneStrokeGame.init(this.currentDifficulty, this.currentStage);
        this._updateUIForInitialState();
    }

    _updateUIForInitialState() {
        stageDisplay.textContent = `ステージ: ${this.currentStage}`;
        difficultySelector.value = this.currentDifficulty;
        hideElement(exitContinuousModeButton);
        showElement(continuousModeButton, 'inline-block');
    }

    resetGame() {
        this.oneStrokeGame.resetGame(this.currentDifficulty, this.currentStage);
        stageDisplay.textContent = `ステージ: ${this.currentStage}`;
        this._hideOverlay();
    }

    startContinuousMode() {
        this.isContinuousMode = true;
        this.currentStage = 1; // 連戦モードはステージ1から開始
        this.resetGame();
        
        hideElement(continuousModeButton);
        showElement(exitContinuousModeButton, 'inline-block');
    }

    exitContinuousMode() {
        this.isContinuousMode = false;
        this.currentStage = 1; // 連戦モード終了でステージリセット
        this.resetGame(); // 通常モードのステージ1として再開
        
        hideElement(exitContinuousModeButton);
        showElement(continuousModeButton, 'inline-block');
        this._hideOverlay();
    }

    /**
     * ゲームオーバーレイを表示する
     * @param {string} message - 表示するメッセージ
     * @param {boolean} isGameClear - ゲームクリアの場合true (「次へ」ボタン表示のため)
     */
    showOverlay(message, isGameClear = false) {
        overlayMessage.textContent = message;
        
        // 連戦モード中のクリアなら「次へ」ボタンを表示
        overlayNextButton.classList.toggle('hidden', !(isGameClear && this.isContinuousMode));
        // 連戦モード中なら「連戦モード終了」ボタンを表示
        overlayExitContinuousButton.classList.toggle('hidden', !this.isContinuousMode);
        
        showElement(gameOverlay, 'flex');
        gameOverlay.classList.add('visible');
    }

    _hideOverlay() {
        gameOverlay.classList.remove('visible');
        // transitionが完了してからdisplay: noneにする
        gameOverlay.addEventListener('transitionend', () => {
            if (!gameOverlay.classList.contains('visible')) {
                hideElement(gameOverlay);
            }
        }, { once: true });
    }

    // UI更新ヘルパー (OneStrokeGameから呼び出す)
    updateStageDisplay(stage) {
        stageDisplay.textContent = `ステージ: ${stage}`;
    }
}

// ================================================================
// 4. OneStrokeGame クラス (一筆書きゲーム本体)
// ================================================================

class OneStrokeGame {
    constructor(ctx, canvasSize, appManager) {
        this.ctx = ctx;
        this.canvasSize = canvasSize;
        this.appManager = appManager;
        this.cols = 0;
        this.rows = 0;
        this.cellSize = 0;
        this.grid = []; // 0:空, 1:パスの一部, 2:障害物

        this.startPos = null;
        this.goalPos = null;
        this.obstacles = [];

        this.currentPath = []; // プレイヤーが描いたパス
        this.isDrawing = false;
        this.lastGridPos = null; // 最後に通過したグリッド座標

        // イベントリスナーのバインド
        this.handleMouseDown = this._handleMouseDown.bind(this);
        this.handleMouseMove = this._handleMouseMove.bind(this);
        this.handleMouseUp = this._handleMouseUp.bind(this);
        this.handleMouseLeave = this._handleMouseLeave.bind(this);
    }

    init(difficulty, stage) {
        this._setupCanvasListeners();
        this.generatePuzzle(difficulty, stage);
        this.draw();
    }

    resetGame(difficulty, stage) {
        this.appManager.updateStageDisplay(stage);
        this.generatePuzzle(difficulty, stage);
        this.currentPath = [];
        this.isDrawing = false;
        this.lastGridPos = null;
        this.draw();
    }

    generatePuzzle(difficulty, stage) {
        let size, numObstacles;

        if (difficulty === 'easy') {
            size = 6; numObstacles = 2;
        } else if (difficulty === 'normal') {
            size = 8; numObstacles = 5;
        } else { // hard
            size = 10; numObstacles = 8;
        }

        // ステージに応じて難易度を微調整
        size = Math.min(12, size + Math.floor(stage / 3)); // 3ステージごとにグリッドサイズ増加 (最大12x12)
        numObstacles = Math.min(Math.floor(size * size / 4), numObstacles + Math.floor(stage / 2)); // ステージごとに障害物増加 (最大グリッドの1/4程度)

        this.cols = size;
        this.rows = size;
        this.cellSize = this.canvasSize / this.cols;
        this.grid = Array(this.rows).fill(null).map(() => Array(this.cols).fill(0)); // 全マスを空(0)で初期化

        this.startPos = null;
        this.goalPos = null;
        this.obstacles = [];

        // スタートとゴールを配置
        let tempStart, tempGoal;
        do {
            tempStart = { x: Math.floor(Math.random() * this.cols), y: Math.floor(Math.random() * this.rows) };
            tempGoal = { x: Math.floor(Math.random() * this.cols), y: Math.floor(Math.random() * this.rows) };
        } while (isSamePos(tempStart, tempGoal) || // スタートとゴールが同じ位置でない
                 !this._isPathPossible(tempStart, tempGoal)); // ここで簡易的なパスの存在チェック
        
        this.startPos = tempStart;
        this.goalPos = tempGoal;
        this.grid[this.startPos.y][this.startPos.x] = 'start';
        this.grid[this.goalPos.y][this.goalPos.x] = 'goal';

        // 障害物を配置
        for (let i = 0; i < numObstacles; i++) {
            let obstaclePos;
            let attempts = 0;
            const maxAttempts = 1000;
            do {
                obstaclePos = { x: Math.floor(Math.random() * this.cols), y: Math.floor(Math.random() * this.rows) };
                attempts++;
                if (attempts > maxAttempts) {
                    console.warn("Could not place all obstacles.");
                    break; // 配置場所が見つからない
                }
            } while (this.grid[obstaclePos.y][obstaclePos.x] !== 0 || // 既に何かある (スタート/ゴール/既存障害物)
                     !this._isPathPossibleWithObstacle(this.startPos, this.goalPos, obstaclePos)); // この障害物を置いてもパスが存在するか簡易チェック

            if (attempts <= maxAttempts) {
                this.grid[obstaclePos.y][obstaclePos.x] = 2; // 2:障害物
                this.obstacles.push(obstaclePos);
            }
        }
    }

    // パス存在チェック (簡易BFS)
    _isPathPossible(start, end) {
        const tempGrid = Array(this.rows).fill(null).map(() => Array(this.cols).fill(0));
        // スタート地点とゴール地点はパスの一部ではないが、通過可能
        tempGrid[start.y][start.x] = 'S';
        tempGrid[end.y][end.x] = 'G';

        const queue = [start];
        const visited = new Set([`${start.x},${start.y}`]); // 訪問済みマスの記録
        
        while (queue.length > 0) {
            const current = queue.shift();
            if (isSamePos(current, end)) return true;

            const moves = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
            for (const move of moves) {
                const next = { x: current.x + move.dx, y: current.y + move.dy };
                const nextKey = `${next.x},${next.y}`;

                if (next.x >= 0 && next.x < this.cols && next.y >= 0 && next.y < this.rows &&
                    !visited.has(nextKey)) {
                    
                    visited.add(nextKey);
                    queue.push(next);
                }
            }
        }
        return false;
    }
    
    // 障害物を置いた場合のパス存在チェック
    _isPathPossibleWithObstacle(start, end, newObstacle) {
        const tempGrid = Array(this.rows).fill(null).map(() => Array(this.cols).fill(0));
        tempGrid[start.y][start.x] = 'S';
        tempGrid[end.y][end.x] = 'G';
        if (isSamePos(newObstacle, start) || isSamePos(newObstacle, end)) {
            // 新しい障害物がスタートまたはゴールをブロックしないように
            return false;
        }
        tempGrid[newObstacle.y][newObstacle.x] = 2; // 障害物を仮置き

        // 既存の障害物も考慮
        this.obstacles.forEach(obs => {
            if (!isSamePos(obs, newObstacle)) { // newObstacleは既に仮置き済み
                tempGrid[obs.y][obs.x] = 2;
            }
        });

        const queue = [start];
        const visited = new Set([`${start.x},${start.y}`]);
        
        while (queue.length > 0) {
            const current = queue.shift();
            if (isSamePos(current, end)) return true;

            const moves = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
            for (const move of moves) {
                const next = { x: current.x + move.dx, y: current.y + move.dy };
                const nextKey = `${next.x},${next.y}`;

                if (next.x >= 0 && next.x < this.cols && next.y >= 0 && next.y < this.rows &&
                    !visited.has(nextKey) &&
                    tempGrid[next.y][next.x] !== 2) { // 障害物マスは通れない
                    
                    visited.add(nextKey);
                    queue.push(next);
                }
            }
        }
        return false;
    }


    _setupCanvasListeners() {
        gameCanvas.addEventListener('mousedown', this.handleMouseDown);
        gameCanvas.addEventListener('mousemove', this.handleMouseMove);
        gameCanvas.addEventListener('mouseup', this.handleMouseUp);
        gameCanvas.addEventListener('mouseleave', this.handleMouseLeave);
        gameCanvas.addEventListener('touchstart', this.handleMouseDown);
        gameCanvas.addEventListener('touchmove', this.handleMouseMove);
        gameCanvas.addEventListener('touchend', this.handleMouseUp);
        gameCanvas.addEventListener('touchcancel', this.handleMouseLeave);
    }

    _removeCanvasListeners() {
        gameCanvas.removeEventListener('mousedown', this.handleMouseDown);
        gameCanvas.removeEventListener('mousemove', this.handleMouseMove);
        gameCanvas.removeEventListener('mouseup', this.handleMouseUp);
        gameCanvas.removeEventListener('mouseleave', this.handleMouseLeave);
        gameCanvas.removeEventListener('touchstart', this.handleMouseDown);
        gameCanvas.removeEventListener('touchmove', this.handleMouseMove);
        gameCanvas.removeEventListener('touchend', this.handleMouseUp);
        gameCanvas.removeEventListener('touchcancel', this.handleMouseLeave);
    }

    _handleMouseDown(e) {
        e.preventDefault();
        const gridPos = getGridCoords(e, this.cellSize);
        if (!gridPos) return;

        // 描画開始条件
        if (this.currentPath.length === 0) { // 初めての描画の場合
            if (isSamePos(gridPos, this.startPos)) { // スタート地点から開始
                this.isDrawing = true;
                this.currentPath.push(gridPos);
                this.lastGridPos = gridPos;
            }
        } else { // 既にパスがある場合
            const lastPoint = this.currentPath[this.currentPath.length - 1];
            if (isSamePos(gridPos, lastPoint)) { // 最後の点から再開
                this.isDrawing = true;
                this.lastGridPos = gridPos;
            }
        }
        this.draw();
    }

    _handleMouseMove(e) {
        if (!this.isDrawing) return;
        e.preventDefault();
        const gridPos = getGridCoords(e, this.cellSize);
        if (!gridPos || (this.lastGridPos && isSamePos(gridPos, this.lastGridPos))) {
            return; // 同じマス、またはキャンバス外
        }

        // 隣接マスへの移動チェック
        if (!areAdjacent(gridPos, this.lastGridPos)) {
            // 斜め移動や飛び越しは無効。現在の描画を中断（パスは保持）
            this.isDrawing = false;
            return; 
        }

        // 障害物マスチェック
        if (this.grid[gridPos.y][gridPos.x] === 2) {
            // 障害物の上は通れないので、描画を中断（パスは保持）
            this.isDrawing = false;
            return;
        }

        // --- ここから「後ろをたどって戻る」ロジックの追加 ---
        if (this.currentPath.length >= 2) { // 少なくとも2点以上ないと戻れない
            const secondLastPoint = this.currentPath[this.currentPath.length - 2];
            if (isSamePos(gridPos, secondLastPoint)) {
                // 最後から2番目の点に戻った場合、最後の点をパスから削除
                this.currentPath.pop();
                this.lastGridPos = secondLastPoint;
                this.draw();
                return; // ここで処理終了
            }
        }
        // --- 「後ろをたどって戻る」ロジックここまで ---


        // 既に現在のパスで通ったマスでないかチェック (一筆書きルール)
        // ただし、最後の一点はOK（再開の場合）
        for (let i = 0; i < this.currentPath.length; i++) { // length - 1 ではなく length に変更
            const pathCell = this.currentPath[i];
            if (isSamePos(pathCell, gridPos)) {
                // 既に通った点に戻ることは許可しない（ただし、「戻る」ロジックは除く）
                this.isDrawing = false; // 自分の線と交差したら中断
                return;
            }
        }

        this.currentPath.push(gridPos);
        this.lastGridPos = gridPos;
        this.draw();
    }

    _handleMouseUp(e) {
        if (!this.isDrawing) return;
        this.isDrawing = false; // 描画終了
        // 最後に到達したマスがゴールであればクリア判定
        this.checkWinCondition();
        this.draw();
    }

    _handleMouseLeave(e) {
        if (this.isDrawing) {
            this.isDrawing = false; // キャンバス外に出ても描画は途切れるが、パスは維持
            this.draw();
        }
    }

    checkWinCondition() {
        if (this.currentPath.length === 0) return false;

        const lastPoint = this.currentPath[this.currentPath.length - 1];
        if (!isSamePos(lastPoint, this.goalPos)) {
            // ゴールに到達していない場合、失敗メッセージは出さず、単にクリアではない状態
            // this.appManager.showOverlay("失敗...ゴールに到達していません。", false);
            return false;
        }

        // 全ての空のマス (スタートとゴールと障害物を除く) がパスで覆われているかチェック
        const visitedCells = new Set(this.currentPath.map(p => `${p.x},${p.y}`));
        
        let allCovered = true;
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                const cellType = this.grid[y][x];
                // スタート、ゴール、障害物マス以外で、パスが通っていないマスがあれば失敗
                if (cellType === 0 && !visitedCells.has(`${x},${y}`)) {
                    allCovered = false;
                    break;
                }
            }
            if (!allCovered) break;
        }

        if (allCovered) {
            this.appManager.showOverlay("ステージ" + this.appManager.currentStage + "クリア！", true);
            return true;
        } else {
            this.appManager.showOverlay("失敗...全ての空のマスを通っていません。", false);
            // 失敗時にパスをリセットするかどうかは検討の余地あり。ここでは保持
            // this.currentPath = []; 
            return false;
        }
    }

    draw() {
        clearCanvas(this.ctx);
        drawGridLines(this.ctx, this.cols, this.rows, this.cellSize);

        // 障害物を描画
        this.obstacles.forEach(obs => {
            const centerX = obs.x * this.cellSize + this.cellSize / 2;
            const centerY = obs.y * this.cellSize + this.cellSize / 2;

            if (isObstacleImageLoaded) {
                // PNG画像を描画
                const imgSize = this.cellSize * 0.9; // セルサイズより少し小さく
                this.ctx.drawImage(obstacleImage, centerX - imgSize / 2, centerY - imgSize / 2, imgSize, imgSize);
            } else {
                // PNGがない場合、大きい円を描画
                this.ctx.fillStyle = COLORS.WALL;
                this.ctx.beginPath();
                this.ctx.arc(centerX, centerY, OBSTACLE_RADIUS, 0, Math.PI * 2);
                this.ctx.fill();
            }
        });

        // プレイヤーが描いたパスを描画
        if (this.currentPath.length > 1) {
            this.ctx.beginPath();
            const startX = this.currentPath[0].x * this.cellSize + this.cellSize / 2;
            const startY = this.currentPath[0].y * this.cellSize + this.cellSize / 2;
            this.ctx.moveTo(startX, startY);

            for (let i = 1; i < this.currentPath.length; i++) {
                const { x, y } = this.currentPath[i];
                this.ctx.lineTo(x * this.cellSize + this.cellSize / 2, y * this.cellSize + this.cellSize / 2);
            }
            this.ctx.strokeStyle = COLORS.SECONDARY; // 描画中のパスの色
            this.ctx.lineWidth = LINE_WIDTH;
            this.ctx.lineCap = 'round';
            this.ctx.lineJoin = 'round';
            this.ctx.stroke();
        }
        
        // スタート/ゴールを描画
        [this.startPos, this.goalPos].forEach(pos => {
            if (!pos) return; // まだ設定されていない可能性
            const centerX = pos.x * this.cellSize + this.cellSize / 2;
            const centerY = pos.y * this.cellSize + this.cellSize / 2;
            const isStart = isSamePos(pos, this.startPos);

            // 背景の円
            this.ctx.fillStyle = isStart ? COLORS.PRIMARY : COLORS.ACCENT;
            this.ctx.beginPath();
            this.ctx.arc(centerX, centerY, START_GOAL_RADIUS, 0, Math.PI * 2);
            this.ctx.fill();

            // S/Gの文字
            this.ctx.fillStyle = 'white';
            this.ctx.font = START_GOAL_FONT_SIZE;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(isStart ? 'S' : 'G', centerX, centerY);
        });

        // 現在のパスの終点をハイライト
        if (this.currentPath.length > 0) {
            const lastPoint = this.currentPath[this.currentPath.length - 1];
            const centerX = lastPoint.x * this.cellSize + this.cellSize / 2;
            const centerY = lastPoint.y * this.cellSize + this.cellSize / 2;

            this.ctx.fillStyle = COLORS.ACCENT; // 終点の色
            this.ctx.beginPath();
            this.ctx.arc(centerX, centerY, START_GOAL_RADIUS * 0.7, 0, Math.PI * 2); // 少し小さい円
            this.ctx.fill();
        }
    }

    destroy() {
        this._removeCanvasListeners();
        // 必要に応じてその他のリソース解放
    }
}


// ================================================================
// 5. 初期化ロジック
// ================================================================

let appManager; // グローバルスコープにappManagerを定義

document.addEventListener('DOMContentLoaded', () => {
    // AppManagerのインスタンスを作成し、アプリケーションを起動
    appManager = new AppManager();
});