"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const crypto = __importStar(require("crypto"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
let currentSession = null;
let statusBarItem;
let sessionTimer = null;
const SESSION_DIR = path.join(os.homedir(), '.proofchain', 'sessions');
const CHAIN_FILE = path.join(os.homedir(), '.proofchain', 'chain.json');
function sha256(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}
function hashContent(content) {
    return sha256(content).slice(0, 16);
}
function loadChain() {
    try {
        if (fs.existsSync(CHAIN_FILE)) {
            return JSON.parse(fs.readFileSync(CHAIN_FILE, 'utf8'));
        }
    }
    catch { }
    return [];
}
function appendToChain(blockHash) {
    const chain = loadChain();
    chain.push(blockHash);
    fs.writeFileSync(CHAIN_FILE, JSON.stringify(chain, null, 2));
}
function buildBlockHash(session) {
    const chain = loadChain();
    const prevHash = chain.length > 0 ? chain[chain.length - 1] : '0'.repeat(64);
    const payload = JSON.stringify({
        id: session.id,
        startTime: session.startTime,
        endTime: session.endTime,
        eventCount: session.events.length,
        fileHashes: session.fileHashes,
        prevHash,
    });
    return sha256(payload);
}
function ensureDir(dir) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}
function startSession() {
    if (currentSession)
        return;
    ensureDir(SESSION_DIR);
    const chain = loadChain();
    const prevHash = chain.length > 0 ? chain[chain.length - 1] : '0'.repeat(64);
    currentSession = {
        id: crypto.randomUUID(),
        startTime: Date.now(),
        events: [],
        fileHashes: {},
        prevBlockHash: prevHash,
    };
    updateStatusBar('recording');
    vscode.window.showInformationMessage('ProofChain: Session started.');
}
function endSession() {
    if (!currentSession)
        return;
    currentSession.endTime = Date.now();
    currentSession.blockHash = buildBlockHash(currentSession);
    appendToChain(currentSession.blockHash);
    const sessionPath = path.join(SESSION_DIR, `${currentSession.id}.json`);
    fs.writeFileSync(sessionPath, JSON.stringify(currentSession, null, 2));
    const duration = Math.round((currentSession.endTime - currentSession.startTime) / 1000 / 60);
    vscode.window.showInformationMessage(`ProofChain: Session saved — ${duration}min, ${currentSession.events.length} events`);
    currentSession = null;
    updateStatusBar('idle');
}
function recordEvent(event) {
    if (!currentSession)
        return;
    currentSession.events.push(event);
    if (currentSession.events.length % 50 === 0) {
        updateStatusBar('recording');
    }
}
function updateStatusBar(state) {
    if (state === 'recording' && currentSession) {
        statusBarItem.text = `$(shield) ProofChain: ${currentSession.events.length} events`;
        statusBarItem.tooltip = `Session ${currentSession.id.slice(0, 8)}… active`;
    }
    else {
        statusBarItem.text = '$(shield) ProofChain: idle';
        statusBarItem.tooltip = 'Click to start a ProofChain session';
    }
}
function activate(context) {
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.command = 'proofchain.toggleSession';
    updateStatusBar('idle');
    statusBarItem.show();
    context.subscriptions.push(vscode.commands.registerCommand('proofchain.startSession', startSession), vscode.commands.registerCommand('proofchain.endSession', endSession), vscode.commands.registerCommand('proofchain.toggleSession', () => {
        if (currentSession)
            endSession();
        else
            startSession();
    }), vscode.commands.registerCommand('proofchain.syncToServer', syncToServer));
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument((e) => {
        if (!currentSession)
            return;
        for (const change of e.contentChanges) {
            const charCount = change.text.length;
            const deletedCount = change.rangeLength;
            if (charCount > 5) {
                recordEvent({ timestamp: Date.now(), type: 'paste', file: hashContent(e.document.fileName), charCount });
                continue;
            }
            if (deletedCount > 0 && charCount === 0) {
                recordEvent({ timestamp: Date.now(), type: 'delete', file: hashContent(e.document.fileName), charCount: deletedCount });
                continue;
            }
            if (deletedCount > 0 && charCount > 0) {
                recordEvent({ timestamp: Date.now(), type: 'correction', file: hashContent(e.document.fileName), charCount });
                continue;
            }
            recordEvent({ timestamp: Date.now(), type: 'keystroke', file: hashContent(e.document.fileName), charCount });
        }
    }));
    context.subscriptions.push(vscode.workspace.onDidSaveTextDocument((doc) => {
        if (!currentSession)
            return;
        const fileHash = hashContent(doc.getText());
        const fileKey = hashContent(doc.fileName);
        currentSession.fileHashes[fileKey] = fileHash;
        recordEvent({ timestamp: Date.now(), type: 'save', file: fileKey, content: fileHash, lineCount: doc.lineCount });
    }));
    context.subscriptions.push(vscode.languages.onDidChangeDiagnostics((e) => {
        if (!currentSession)
            return;
        for (const uri of e.uris) {
            const errors = vscode.languages.getDiagnostics(uri)
                .filter((d) => d.severity === vscode.DiagnosticSeverity.Error);
            if (errors.length > 0) {
                recordEvent({ timestamp: Date.now(), type: 'error', file: hashContent(uri.fsPath), charCount: errors.length });
            }
        }
    }));
    const config = vscode.workspace.getConfiguration('proofchain');
    if (config.get('autoStart', false))
        startSession();
}
function deactivate() {
    if (currentSession)
        endSession();
    if (sessionTimer)
        clearInterval(sessionTimer);
}
async function syncToServer() {
    ensureDir(SESSION_DIR);
    const config = vscode.workspace.getConfiguration('proofchain');
    const serverUrl = config.get('serverUrl', 'http://localhost:4000');
    const token = config.get('apiToken', '');
    if (!token) {
        vscode.window.showErrorMessage('ProofChain: Set your API token in settings.');
        return;
    }
    const files = fs.readdirSync(SESSION_DIR).filter((f) => f.endsWith('.json'));
    let synced = 0;
    for (const file of files) {
        const sessionPath = path.join(SESSION_DIR, file);
        const session = JSON.parse(fs.readFileSync(sessionPath, 'utf8'));
        try {
            const res = await fetch(`${serverUrl}/api/sessions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(session),
            });
            if (res.ok) {
                const archiveDir = path.join(os.homedir(), '.proofchain', 'synced');
                ensureDir(archiveDir);
                fs.renameSync(sessionPath, path.join(archiveDir, file));
                synced++;
            }
        }
        catch (err) {
            console.error('ProofChain sync error:', err);
        }
    }
    vscode.window.showInformationMessage(`ProofChain: Synced ${synced}/${files.length} sessions.`);
}
