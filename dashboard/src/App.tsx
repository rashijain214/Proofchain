import { useState, useEffect, useCallback } from "react";

const API = "http://localhost:4000";

interface SkillSignature {
  consistency: number;
  originality: number;
  effortScore: number;
  progressionRate: number;
  authenticityScore: number;
  flags: string[];
  computedAt: number;
}

interface Session {
  id: string;
  start_time: number;
  end_time: number;
  event_count: number;
  block_hash: string;
  skill_signature: SkillSignature | null;
  synced_at: number;
}

interface Stats {
  totalSessions: number;
  totalEvents: number;
  avgAuthenticityScore: number;
  chainIntegrity: { valid: boolean; broken_at?: number };
  recentScores: { start_time: number; score: number }[];
}

function fmtDate(ts: number) {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function fmtDuration(start: number, end: number) {
  const min = Math.round((end - start) / 60000);
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h ${min % 60}m`;
}

function ScoreRing({ value, label, color }: { value: number; label: string; color: string }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = (value / 100) * circ;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <svg width={72} height={72} viewBox="0 0 72 72">
        <circle cx={36} cy={36} r={r} fill="none" stroke="var(--color-border-tertiary)" strokeWidth={5} />
        <circle
          cx={36} cy={36} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeDasharray={`${dash} ${circ - dash}`}
          strokeLinecap="round"
          transform="rotate(-90 36 36)"
        />
        <text x={36} y={40} textAnchor="middle" fontSize={14} fontWeight={500}
          fill="var(--color-text-primary)">{value}</text>
      </svg>
      <span style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>{label}</span>
    </div>
  );
}

function Badge({ text, warning }: { text: string; warning?: boolean }) {
  return (
    <span style={{
      fontSize: 11, padding: "2px 8px", borderRadius: 12,
      background: warning ? "var(--color-background-danger)" : "var(--color-background-info)",
      color: warning ? "var(--color-text-danger)" : "var(--color-text-info)",
      border: `1px solid ${warning ? "var(--color-border-danger)" : "var(--color-border-info)"}`,
    }}>{text}</span>
  );
}

function AuthScreen({ onLogin }: { onLogin: (token: string, name: string) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setLoading(true);
    setError("");
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body = mode === "login" ? { email, password } : { email, password, name };
      const res = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Auth failed");
      localStorage.setItem("pc_token", data.token);
      localStorage.setItem("pc_name", data.name || name || email);
      onLogin(data.token, data.name || name || email);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "var(--color-background-tertiary)",
    }}>
      <div style={{
        background: "var(--color-background-primary)", borderRadius: 16,
        border: "1px solid var(--color-border-tertiary)",
        padding: "40px 36px", width: 360, boxSizing: "border-box",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 28 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8,
            background: "var(--color-background-info)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <svg width={18} height={18} viewBox="0 0 18 18" fill="none">
              <rect x={2} y={2} width={14} height={14} rx={3} stroke="var(--color-text-info)" strokeWidth={1.5}/>
              <path d="M5 9l3 3 5-5" stroke="var(--color-text-info)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span style={{ fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)" }}>ProofChain</span>
        </div>

        <h2 style={{ fontSize: 20, fontWeight: 500, marginBottom: 6, color: "var(--color-text-primary)" }}>
          {mode === "login" ? "Sign in" : "Create account"}
        </h2>
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", marginBottom: 24 }}>
          {mode === "login" ? "Access your verified skill proofs" : "Start building your proof chain"}
        </p>

        {mode === "register" && (
          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, color: "var(--color-text-secondary)", display: "block", marginBottom: 4 }}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Your full name" style={inputStyle} />
          </div>
        )}

        <div style={{ marginBottom: 14 }}>
          <label style={{ fontSize: 12, color: "var(--color-text-secondary)", display: "block", marginBottom: 4 }}>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com" style={inputStyle} />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 12, color: "var(--color-text-secondary)", display: "block", marginBottom: 4 }}>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••" style={inputStyle}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
        </div>

        {error && <p style={{ color: "var(--color-text-danger)", fontSize: 13, marginBottom: 16 }}>{error}</p>}

        <button onClick={submit} disabled={loading} style={btnPrimaryStyle}>
          {loading ? "Loading…" : mode === "login" ? "Sign in" : "Create account"}
        </button>

        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", textAlign: "center", marginTop: 16 }}>
          {mode === "login" ? "No account? " : "Have an account? "}
          <span onClick={() => setMode(mode === "login" ? "register" : "login")}
            style={{ color: "var(--color-text-info)", cursor: "pointer" }}>
            {mode === "login" ? "Register" : "Sign in"}
          </span>
        </p>
      </div>
    </div>
  );
}

function VerifyPanel() {
  const [hash, setHash] = useState("");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function verify() {
    if (!hash.trim()) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const res = await fetch(`${API}/api/verify/${hash.trim()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Not found");
      setResult(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const sig: SkillSignature | null = result?.skillSignature;

  return (
    <div>
      <h2 style={{ fontSize: 18, fontWeight: 500, marginBottom: 6 }}>Recruiter verification</h2>
      <p style={{ fontSize: 14, color: "var(--color-text-secondary)", marginBottom: 20 }}>
        Paste a candidate's block hash to verify their proof of work.
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
        <input value={hash} onChange={(e) => setHash(e.target.value)}
          placeholder="Paste block hash (64 hex chars)…"
          style={{ ...inputStyle, flex: 1, fontFamily: "monospace", fontSize: 13 }}
          onKeyDown={(e) => e.key === "Enter" && verify()} />
        <button onClick={verify} disabled={loading}
          style={{ ...btnPrimaryStyle, width: "auto", padding: "0 20px" }}>
          {loading ? "…" : "Verify"}
        </button>
      </div>

      {error && (
        <div style={{ ...cardStyle, borderColor: "var(--color-border-danger)" }}>
          <p style={{ color: "var(--color-text-danger)", margin: 0 }}>{error}</p>
        </div>
      )}

      {result && sig && (
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
            <div style={{
              width: 10, height: 10, borderRadius: "50%",
              background: result.verified ? "var(--color-text-success)" : "var(--color-text-danger)",
            }} />
            <span style={{ fontWeight: 500 }}>
              {result.verified ? "Verified — proof exists in chain" : "Not verified"}
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
            <div><p style={metaLabel}>Developer</p><p style={metaValue}>{result.developerName || "—"}</p></div>
            <div><p style={metaLabel}>Session date</p><p style={metaValue}>{fmtDate(result.sessionStart)}</p></div>
            <div><p style={metaLabel}>Duration</p><p style={metaValue}>{fmtDuration(result.sessionStart, result.sessionEnd)}</p></div>
            <div><p style={metaLabel}>Events recorded</p><p style={metaValue}>{result.eventCount?.toLocaleString()}</p></div>
          </div>
          <div style={{ display: "flex", gap: 20, justifyContent: "center", flexWrap: "wrap", marginBottom: 20 }}>
            <ScoreRing value={sig.authenticityScore} label="Authenticity" color="#1D9E75" />
            <ScoreRing value={sig.consistency} label="Consistency" color="#378ADD" />
            <ScoreRing value={sig.originality} label="Originality" color="#7F77DD" />
            <ScoreRing value={sig.effortScore} label="Effort" color="#BA7517" />
          </div>
          {sig.flags.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {sig.flags.map((f) => <Badge key={f} text={f} warning />)}
            </div>
          )}
          <div style={{
            marginTop: 16, padding: "10px 14px", borderRadius: 8,
            background: "var(--color-background-secondary)",
            fontFamily: "monospace", fontSize: 11, wordBreak: "break-all",
            color: "var(--color-text-secondary)",
          }}>
            {result.blockHash}
          </div>
        </div>
      )}
    </div>
  );
}

function SessionRow({ s, onClick }: { s: Session; onClick: () => void }) {
  const sig = s.skill_signature;
  const score = sig?.authenticityScore ?? "—";
  const scoreColor = sig
    ? sig.authenticityScore >= 70 ? "var(--color-text-success)"
      : sig.authenticityScore >= 40 ? "var(--color-text-warning)"
      : "var(--color-text-danger)"
    : "var(--color-text-secondary)";

  return (
    <div onClick={onClick} style={{ ...cardStyle, cursor: "pointer", display: "flex", alignItems: "center", gap: 16, padding: "14px 16px" }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--color-border-primary)")}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--color-border-tertiary)")}>
      <div style={{ flex: 1 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>{fmtDate(s.start_time)}</p>
        <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--color-text-secondary)", fontFamily: "monospace" }}>
          {s.block_hash?.slice(0, 20)}…
        </p>
      </div>
      <div style={{ textAlign: "right" }}>
        <p style={{ margin: 0, fontSize: 18, fontWeight: 500, color: scoreColor }}>{score}</p>
        <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--color-text-secondary)" }}>
          {s.event_count} events · {fmtDuration(s.start_time, s.end_time)}
        </p>
      </div>
    </div>
  );
}

function SessionDetail({ session, onClose }: { session: Session; onClose: () => void }) {
  const sig = session.skill_signature;
  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: "var(--color-background-primary)", borderRadius: 16,
        border: "1px solid var(--color-border-tertiary)",
        padding: 28, width: 480, maxWidth: "90vw", maxHeight: "80vh", overflowY: "auto",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
          <div>
            <h3 style={{ margin: 0, fontWeight: 500 }}>Session detail</h3>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--color-text-secondary)" }}>
              {fmtDate(session.start_time)}
            </p>
          </div>
          <button onClick={onClose} style={{
            background: "none", border: "none", cursor: "pointer",
            color: "var(--color-text-secondary)", fontSize: 20, lineHeight: 1,
          }}>×</button>
        </div>

        {sig && (
          <>
            <div style={{ display: "flex", gap: 16, justifyContent: "center", marginBottom: 24 }}>
              <ScoreRing value={sig.authenticityScore} label="Authenticity" color="#1D9E75" />
              <ScoreRing value={sig.consistency} label="Consistency" color="#378ADD" />
              <ScoreRing value={sig.originality} label="Originality" color="#7F77DD" />
              <ScoreRing value={sig.effortScore} label="Effort" color="#BA7517" />
            </div>
            {sig.flags.length > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
                {sig.flags.map((f) => <Badge key={f} text={f} warning />)}
              </div>
            )}
          </>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
          <div style={{ ...cardStyle, padding: "10px 14px" }}>
            <p style={metaLabel}>Events</p>
            <p style={metaValue}>{session.event_count?.toLocaleString()}</p>
          </div>
          <div style={{ ...cardStyle, padding: "10px 14px" }}>
            <p style={metaLabel}>Duration</p>
            <p style={metaValue}>{fmtDuration(session.start_time, session.end_time)}</p>
          </div>
        </div>

        <p style={{ fontSize: 12, color: "var(--color-text-secondary)", marginBottom: 6 }}>Block hash</p>
        <div style={{
          padding: "10px 12px", borderRadius: 8, background: "var(--color-background-secondary)",
          fontFamily: "monospace", fontSize: 11, wordBreak: "break-all",
          color: "var(--color-text-secondary)", marginBottom: 16,
          border: "1px solid var(--color-border-tertiary)",
        }}>
          {session.block_hash}
        </div>
        <button onClick={() => navigator.clipboard.writeText(session.block_hash)}
          style={{ ...btnSecondaryStyle, width: "100%" }}>
          Copy hash to share with recruiter
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("pc_token") || "");
  const [userName, setUserName] = useState(() => localStorage.getItem("pc_name") || "");
  const [tab, setTab] = useState<"dashboard" | "sessions" | "verify">("dashboard");
  const [stats, setStats] = useState<Stats | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selected, setSelected] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);

  const authHeader = useCallback(
    () => ({ "Content-Type": "application/json", Authorization: `Bearer ${token}` }),
    [token]
  );

  const fetchStats = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${API}/api/stats`, { headers: authHeader() });
    if (res.ok) setStats(await res.json());
  }, [token, authHeader]);

  const fetchSessions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const res = await fetch(`${API}/api/sessions`, { headers: authHeader() });
    if (res.ok) setSessions(await res.json());
    setLoading(false);
  }, [token, authHeader]);

  useEffect(() => {
    if (token) { fetchStats(); fetchSessions(); }
  }, [token, fetchStats, fetchSessions]);

  function logout() {
    localStorage.removeItem("pc_token");
    localStorage.removeItem("pc_name");
    setToken("");
  }

  if (!token) {
    return <AuthScreen onLogin={(t, n) => { setToken(t); setUserName(n); }} />;
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background-tertiary)" }}>
      <nav style={{
        background: "var(--color-background-primary)",
        borderBottom: "1px solid var(--color-border-tertiary)",
        padding: "0 24px", display: "flex", alignItems: "center", height: 56,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginRight: 32 }}>
          <svg width={18} height={18} viewBox="0 0 18 18" fill="none">
            <rect x={2} y={2} width={14} height={14} rx={3} stroke="var(--color-text-info)" strokeWidth={1.5}/>
            <path d="M5 9l3 3 5-5" stroke="var(--color-text-info)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span style={{ fontWeight: 500, fontSize: 15 }}>ProofChain</span>
        </div>
        {(["dashboard", "sessions", "verify"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} style={{
            background: "none", border: "none", cursor: "pointer",
            padding: "0 14px", height: "100%", fontSize: 14,
            color: tab === t ? "var(--color-text-primary)" : "var(--color-text-secondary)",
            borderBottom: tab === t ? "2px solid var(--color-text-info)" : "2px solid transparent",
            fontWeight: tab === t ? 500 : 400,
          }}>
            {t === "dashboard" ? "Dashboard" : t === "sessions" ? "Sessions" : "Verify"}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 13, color: "var(--color-text-secondary)", marginRight: 14 }}>{userName}</span>
        <button onClick={logout} style={btnSecondaryStyle}>Log out</button>
      </nav>

      <div style={{ maxWidth: 800, margin: "0 auto", padding: "32px 24px" }}>

        {tab === "dashboard" && (
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 500, marginBottom: 24 }}>Your proof chain</h1>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 28 }}>
              {[
                { label: "Sessions", value: stats?.totalSessions ?? "—" },
                { label: "Avg authenticity", value: stats ? `${stats.avgAuthenticityScore}/100` : "—" },
                { label: "Chain status", value: stats?.chainIntegrity.valid ? "✓ Intact" : "✗ Broken" },
              ].map((c) => (
                <div key={c.label} style={cardStyle}>
                  <p style={{ margin: "0 0 6px", fontSize: 12, color: "var(--color-text-secondary)" }}>{c.label}</p>
                  <p style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>{c.value}</p>
                </div>
              ))}
            </div>

            {stats?.recentScores && stats.recentScores.length > 1 && (
              <div style={cardStyle}>
                <p style={{ margin: "0 0 14px", fontSize: 14, fontWeight: 500 }}>Recent authenticity trend</p>
                <svg width="100%" height={80} viewBox="0 0 600 80" preserveAspectRatio="none">
                  {(() => {
                    const scores = [...stats.recentScores].reverse();
                    const points = scores.map((s, i) => ({
                      x: (i / (scores.length - 1)) * 580 + 10,
                      y: 70 - (s.score / 100) * 60,
                    }));
                    const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
                    return (
                      <>
                        <path d={d} fill="none" stroke="var(--color-text-info)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                        {points.map((p, i) => (
                          <circle key={i} cx={p.x} cy={p.y} r={3} fill="var(--color-text-info)" />
                        ))}
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}

            <div style={{ ...cardStyle, marginTop: 20 }}>
              <p style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 500 }}>Quick setup</p>
              {[
                "Install the VS Code extension",
                'Set your API token in VS Code settings under "proofchain.apiToken"',
                "Start a session: Ctrl+Shift+P → ProofChain: Start Session",
                "Sync sessions: Ctrl+Shift+P → ProofChain: Sync Sessions to Server",
                "Share your block hash with recruiters using the Sessions tab",
              ].map((step, i) => (
                <div key={i} style={{ display: "flex", gap: 10, marginBottom: 8 }}>
                  <span style={{
                    width: 20, height: 20, borderRadius: "50%",
                    background: "var(--color-background-info)",
                    color: "var(--color-text-info)", fontSize: 11, fontWeight: 500,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}>{i + 1}</span>
                  <span style={{ fontSize: 13, color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{step}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "sessions" && (
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
              <h1 style={{ fontSize: 22, fontWeight: 500, margin: 0 }}>Sessions</h1>
              <button onClick={fetchSessions} style={btnSecondaryStyle}>Refresh</button>
            </div>
            {loading && <p style={{ color: "var(--color-text-secondary)" }}>Loading…</p>}
            {!loading && sessions.length === 0 && (
              <p style={{ color: "var(--color-text-secondary)", fontSize: 14 }}>
                No sessions yet. Sync from VS Code to get started.
              </p>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {sessions.map((s) => (
                <SessionRow key={s.id} s={s} onClick={() => setSelected(s)} />
              ))}
            </div>
          </div>
        )}

        {tab === "verify" && <VerifyPanel />}
      </div>

      {selected && <SessionDetail session={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%", padding: "9px 12px", borderRadius: 8, boxSizing: "border-box",
  border: "1px solid var(--color-border-tertiary)",
  background: "var(--color-background-secondary)",
  color: "var(--color-text-primary)", fontSize: 14, outline: "none",
};

const cardStyle: React.CSSProperties = {
  background: "var(--color-background-primary)",
  border: "1px solid var(--color-border-tertiary)",
  borderRadius: 12, padding: "18px 20px",
};

const btnPrimaryStyle: React.CSSProperties = {
  width: "100%", padding: "10px 0", borderRadius: 8, border: "none",
  background: "var(--color-text-info)", color: "#fff",
  fontSize: 14, fontWeight: 500, cursor: "pointer",
};

const btnSecondaryStyle: React.CSSProperties = {
  padding: "7px 14px", borderRadius: 8,
  border: "1px solid var(--color-border-tertiary)",
  background: "var(--color-background-secondary)",
  color: "var(--color-text-primary)", fontSize: 13, cursor: "pointer",
};

const metaLabel: React.CSSProperties = { margin: 0, fontSize: 11, color: "var(--color-text-secondary)" };
const metaValue: React.CSSProperties = { margin: "3px 0 0", fontSize: 14, fontWeight: 500 };