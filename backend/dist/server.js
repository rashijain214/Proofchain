"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const sqlite3_1 = __importDefault(require("sqlite3"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'proofchain-dev-secret-change-in-prod';
const DB_PATH = process.env.DB_PATH || path_1.default.join(process.cwd(), 'data', 'proofchain.db');
fs_1.default.mkdirSync(path_1.default.dirname(DB_PATH), { recursive: true });
app.use((0, cors_1.default)());
app.use((0, helmet_1.default)());
app.use(express_1.default.json({ limit: '10mb' }));
const db = new sqlite3_1.default.Database(DB_PATH);
// Helper functions to promisify sqlite3 operations
function dbRun(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err)
                reject(err);
            else
                resolve({ id: this.lastID, changes: this.changes });
        });
    });
}
function dbGet(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err)
                reject(err);
            else
                resolve(row);
        });
    });
}
function dbAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err)
                reject(err);
            else
                resolve(rows);
        });
    });
}
db.serialize(() => {
    db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT,
      created_at INTEGER NOT NULL
    );`);
    db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      start_time INTEGER NOT NULL,
      end_time INTEGER,
      event_count INTEGER DEFAULT 0,
      block_hash TEXT,
      prev_block_hash TEXT,
      file_hashes TEXT,
      events TEXT,
      skill_signature TEXT,
      synced_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );`);
    db.run(`
    CREATE TABLE IF NOT EXISTS chain (
      position INTEGER PRIMARY KEY AUTOINCREMENT,
      block_hash TEXT NOT NULL,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      timestamp INTEGER NOT NULL
    );`);
    db.run(`
    CREATE TABLE IF NOT EXISTS verifications (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      verifier_email TEXT,
      result TEXT,
      verified_at INTEGER NOT NULL
    );`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_chain_hash ON chain(block_hash);`);
});
function authenticate(req, res, next) {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing token' });
        return;
    }
    try {
        const payload = jsonwebtoken_1.default.verify(auth.slice(7), JWT_SECRET);
        req.userId = payload.userId;
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid token' });
    }
}
function computeSkillSignature(session) {
    const events = session.events;
    const duration = (session.endTime || Date.now()) - session.startTime;
    const flags = [];
    const keystrokes = events.filter((e) => e.type === 'keystroke');
    let consistency = 50;
    if (keystrokes.length > 10) {
        const intervals = [];
        for (let i = 1; i < keystrokes.length; i++) {
            intervals.push(keystrokes[i].timestamp - keystrokes[i - 1].timestamp);
        }
        const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const variance = intervals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / intervals.length;
        const cv = Math.sqrt(variance) / mean;
        consistency = Math.max(0, Math.min(100, 100 - Math.abs(cv - 0.55) * 80));
    }
    const pastes = events.filter((e) => e.type === 'paste');
    const totalChars = events.reduce((a, e) => a + (e.charCount || 0), 0);
    const pastedChars = pastes.reduce((a, e) => a + (e.charCount || 0), 0);
    const pasteRatio = totalChars > 0 ? pastedChars / totalChars : 0;
    if (pasteRatio > 0.6)
        flags.push('high-paste-ratio');
    const originality = Math.max(0, Math.min(100, (1 - pasteRatio) * 100));
    const corrections = events.filter((e) => e.type === 'correction' || e.type === 'error');
    const effortRatio = keystrokes.length > 0 ? corrections.length / keystrokes.length : 0;
    const effortScore = effortRatio < 0.01
        ? 30
        : Math.max(0, Math.min(100, effortRatio < 0.25 ? effortRatio * 400 : 100 - (effortRatio - 0.25) * 200));
    const saves = events.filter((e) => e.type === 'save' && e.lineCount != null);
    let progressionRate = 50;
    if (saves.length >= 2) {
        let increasing = 0;
        for (let i = 1; i < saves.length; i++) {
            if ((saves[i].lineCount || 0) >= (saves[i - 1].lineCount || 0))
                increasing++;
        }
        progressionRate = (increasing / (saves.length - 1)) * 100;
    }
    const allTimestamps = events.map((e) => e.timestamp).sort((a, b) => a - b);
    for (let i = 1; i < allTimestamps.length; i++) {
        if (allTimestamps[i] - allTimestamps[i - 1] > 30 * 60 * 1000) {
            flags.push('anomalous-gap');
            break;
        }
    }
    const keystrokeRate = keystrokes.length / (duration / 1000);
    if (keystrokeRate > 20)
        flags.push('superhuman-typing-rate');
    const authenticityScore = Math.round(consistency * 0.25 + originality * 0.30 + effortScore * 0.30 + progressionRate * 0.15);
    return {
        sessionId: session.id,
        consistency: Math.round(consistency),
        originality: Math.round(originality),
        effortScore: Math.round(effortScore),
        progressionRate: Math.round(progressionRate),
        authenticityScore, flags,
        computedAt: Date.now(),
    };
}
function sha256(data) {
    return crypto_1.default.createHash('sha256').update(data).digest('hex');
}
async function verifyChainIntegrity(userId) {
    const blocks = await dbAll(`
    SELECT c.block_hash, c.position, s.prev_block_hash
    FROM chain c JOIN sessions s ON c.session_id = s.id
    WHERE c.user_id = ? ORDER BY c.position ASC
  `, [userId]);
    if (blocks.length === 0)
        return { valid: true };
    for (let i = 1; i < blocks.length; i++) {
        if (blocks[i - 1].block_hash !== blocks[i].prev_block_hash) {
            return { valid: false, broken_at: blocks[i].position };
        }
    }
    return { valid: true };
}
app.get('/api/health', (_, res) => res.json({ ok: true, ts: Date.now() }));
app.get('/', (_, res) => {
    res.json({
        message: 'ProofChain API Server',
        version: '1.0.0',
        endpoints: {
            health: '/api/health',
            auth: {
                register: 'POST /api/auth/register',
                login: 'POST /api/auth/login'
            },
            sessions: {
                create: 'POST /api/sessions',
                list: 'GET /api/sessions',
                get: 'GET /api/sessions/:id'
            },
            chain: {
                verify: 'GET /api/chain/verify',
                verifyBlock: 'GET /api/verify/:blockHash'
            },
            stats: 'GET /api/stats'
        }
    });
});
app.post('/api/auth/register', async (req, res) => {
    const { email, password, name } = req.body;
    if (!email || !password)
        return res.status(400).json({ error: 'email and password required' });
    const hash = await bcryptjs_1.default.hash(password, 10);
    const id = crypto_1.default.randomUUID();
    try {
        await dbRun(`INSERT INTO users(id,email,password_hash,name,created_at) VALUES(?,?,?,?,?)`, [id, email, hash, name || '', Date.now()]);
        const token = jsonwebtoken_1.default.sign({ userId: id }, JWT_SECRET, { expiresIn: '90d' });
        res.json({ token, userId: id });
    }
    catch {
        res.status(409).json({ error: 'Email already registered' });
    }
});
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    const user = await dbGet(`SELECT * FROM users WHERE email = ?`, [email]);
    if (!user || !(await bcryptjs_1.default.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jsonwebtoken_1.default.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '90d' });
    res.json({ token, userId: user.id, name: user.name });
});
app.post('/api/sessions', authenticate, async (req, res) => {
    const session = req.body;
    const userId = req.userId;
    if (!session.id || !session.startTime)
        return res.status(400).json({ error: 'Invalid session data' });
    const existing = await dbGet(`SELECT id FROM sessions WHERE id = ?`, [session.id]);
    if (existing)
        return res.status(409).json({ error: 'Session already exists' });
    const signature = computeSkillSignature(session);
    const trimmedEvents = session.events.map((e) => ({ t: e.timestamp, type: e.type, n: e.charCount }));
    await dbRun(`
    INSERT INTO sessions(id,user_id,start_time,end_time,event_count,block_hash,prev_block_hash,file_hashes,events,skill_signature,synced_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)
  `, [
        session.id, userId, session.startTime, session.endTime || null,
        session.events.length, session.blockHash || null, session.prevBlockHash || null,
        JSON.stringify(session.fileHashes), JSON.stringify(trimmedEvents),
        JSON.stringify(signature), Date.now()
    ]);
    if (session.blockHash) {
        await dbRun(`INSERT INTO chain(block_hash,session_id,user_id,timestamp) VALUES(?,?,?,?)`, [session.blockHash, session.id, userId, Date.now()]);
    }
    res.json({ ok: true, sessionId: session.id, signature });
});
app.get('/api/sessions', authenticate, async (req, res) => {
    const userId = req.userId;
    const sessions = await dbAll(`
    SELECT id, start_time, end_time, event_count, block_hash, skill_signature, synced_at
    FROM sessions WHERE user_id = ? ORDER BY start_time DESC LIMIT 50
  `, [userId]);
    res.json(sessions.map((s) => ({ ...s, skill_signature: JSON.parse(s.skill_signature || 'null') })));
});
app.get('/api/sessions/:id', authenticate, async (req, res) => {
    const userId = req.userId;
    const session = await dbGet(`SELECT * FROM sessions WHERE id = ? AND user_id = ?`, [req.params.id, userId]);
    if (!session)
        return res.status(404).json({ error: 'Not found' });
    res.json({ ...session, file_hashes: JSON.parse(session.file_hashes || '{}'), skill_signature: JSON.parse(session.skill_signature || 'null') });
});
app.get('/api/chain/verify', authenticate, async (req, res) => {
    const userId = req.userId;
    const result = await verifyChainIntegrity(userId);
    const chain = await dbAll(`SELECT * FROM chain WHERE user_id = ? ORDER BY position ASC`, [userId]);
    res.json({ ...result, blockCount: chain.length });
});
app.get('/api/verify/:blockHash', async (req, res) => {
    const block = await dbGet(`
    SELECT c.block_hash, c.timestamp, s.skill_signature, s.event_count, s.start_time, s.end_time, u.name
    FROM chain c JOIN sessions s ON c.session_id = s.id JOIN users u ON c.user_id = u.id
    WHERE c.block_hash = ?
  `, [req.params.blockHash]);
    if (!block)
        return res.status(404).json({ error: 'Block hash not found in chain' });
    const vId = crypto_1.default.randomUUID();
    await dbRun(`INSERT INTO verifications(id,session_id,verifier_email,result,verified_at) VALUES(?,?,?,?,?)`, [vId, block.session_id || '', req.query.verifier_email || null, JSON.stringify(block), Date.now()]);
    res.json({
        verified: true,
        blockHash: block.block_hash,
        developerName: block.name,
        sessionStart: block.start_time,
        sessionEnd: block.end_time,
        durationMin: block.end_time ? Math.round((block.end_time - block.start_time) / 60000) : null,
        eventCount: block.event_count,
        skillSignature: JSON.parse(block.skill_signature || 'null'),
        chainTimestamp: block.timestamp,
    });
});
app.get('/api/stats', authenticate, async (req, res) => {
    const userId = req.userId;
    const totalSessionsResult = await dbGet(`SELECT COUNT(*) as c FROM sessions WHERE user_id = ?`, [userId]);
    const totalSessions = totalSessionsResult.c;
    const totalEventsResult = await dbGet(`SELECT SUM(event_count) as s FROM sessions WHERE user_id = ?`, [userId]);
    const totalEvents = totalEventsResult.s || 0;
    const avgScoreResult = await dbGet(`SELECT AVG(json_extract(skill_signature,'$.authenticityScore')) as avg FROM sessions WHERE user_id = ?`, [userId]);
    const avgScore = avgScoreResult.avg || 0;
    const chainInfo = await verifyChainIntegrity(userId);
    const recentScores = await dbAll(`
    SELECT start_time, json_extract(skill_signature,'$.authenticityScore') as score
    FROM sessions WHERE user_id = ? ORDER BY start_time DESC LIMIT 10
  `, [userId]);
    res.json({ totalSessions, totalEvents, avgAuthenticityScore: Math.round(avgScore), chainIntegrity: chainInfo, recentScores });
});
app.listen(PORT, () => console.log(`ProofChain backend running on http://localhost:${PORT}`));
exports.default = app;
