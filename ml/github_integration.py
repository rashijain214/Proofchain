"""
ProofChain GitHub Integration (Phase 4)
========================================
Fetches commit history from a GitHub repo, computes
behavioral fingerprints, and submits them as ProofChain sessions.

Usage:
  python github_integration.py \
    --repo owner/repo \
    --gh-token ghp_yourToken \
    --pc-token yourProofChainJWT \
    --author your-github-username \
    --limit 30
"""

import sys
import json
import hashlib
import time
import argparse
import urllib.request
from datetime import datetime, timezone
from typing import Optional


def gh_get(path: str, token: str) -> dict | list:
    url = f"https://api.github.com{path}"
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "ProofChain/1.0",
    })
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read())


def sha256(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def fingerprint_commit(commit: dict) -> dict:
    stats = commit.get("stats", {})
    files = commit.get("files", [])

    total_patch_chars = sum(len(f.get("patch", "")) for f in files)
    avg_patch_size = total_patch_chars / max(len(files), 1)

    file_change_sizes = [f.get("changes", 0) for f in files]
    uniformity = 1.0
    if len(file_change_sizes) > 1:
        mean = sum(file_change_sizes) / len(file_change_sizes)
        variance = sum((x - mean) ** 2 for x in file_change_sizes) / len(file_change_sizes)
        std = variance ** 0.5
        uniformity = std / mean if mean > 0 else 1.0

    message = commit.get("commit", {}).get("message", "")
    msg_words = message.split()
    msg_quality = min(1.0, len(msg_words) / 10)

    try:
        ts = commit["commit"]["author"]["date"]
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        hour = dt.hour
    except Exception:
        hour = 12

    return {
        "sha": commit["sha"],
        "additions": stats.get("additions", 0),
        "deletions": stats.get("deletions", 0),
        "file_count": len(files),
        "avg_patch_size": round(avg_patch_size, 1),
        "uniformity": round(uniformity, 3),
        "msg_quality": round(msg_quality, 3),
        "hour_of_day": hour,
        "message_preview": message[:80],
    }


def analyze_commits(commits_detail: list[dict], author_login: str) -> dict:
    fps = [fingerprint_commit(c) for c in commits_detail]
    if not fps:
        return {}

    additions = [f["additions"] for f in fps]
    avg_additions = sum(additions) / len(additions)
    max_additions = max(additions)

    timestamps = []
    for c in commits_detail:
        try:
            ts = c["commit"]["author"]["date"]
            dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
            timestamps.append(dt.timestamp())
        except Exception:
            pass

    timestamps.sort()
    bursts = sum(
        1 for i in range(1, len(timestamps))
        if timestamps[i] - timestamps[i - 1] < 3600
    )
    burst_ratio = bursts / max(len(timestamps) - 1, 1)

    hours = [f["hour_of_day"] for f in fps]
    hour_spread = len(set(hours)) / 24

    avg_msg_quality = sum(f["msg_quality"] for f in fps) / len(fps)

    score = int(
        (1 - burst_ratio) * 30 +
        hour_spread * 25 +
        avg_msg_quality * 25 +
        min(1.0, avg_additions / 100) * 20
    )

    return {
        "commit_count": len(fps),
        "avg_additions": round(avg_additions, 1),
        "max_commit_size": max_additions,
        "burst_ratio": round(burst_ratio, 3),
        "hour_spread": round(hour_spread, 3),
        "avg_message_quality": round(avg_msg_quality, 3),
        "github_authenticity_score": score,
        "fingerprints": fps,
    }


def post_to_proofchain(api_url: str, pc_token: str, repo: str, analysis: dict) -> dict:
    import uuid, random

    now = int(time.time() * 1000)
    session_id = str(uuid.uuid4())

    events = []
    t = now - len(analysis.get("fingerprints", [])) * 3_600_000
    for fp in analysis.get("fingerprints", []):
        events.append({
            "timestamp": t,
            "type": "save",
            "file": sha256(fp["sha"])[:16],
            "charCount": fp["additions"] + fp["deletions"],
            "lineCount": fp["additions"],
        })
        for _ in range(min(fp["additions"] // 10, 20)):
            events.append({
                "timestamp": t + random.randint(100, 5000),
                "type": "keystroke",
                "charCount": 1,
            })
        t += 3_600_000

    prev_hash = sha256(f"github-{repo}")
    block_hash = sha256(json.dumps({
        "id": session_id, "repo": repo,
        "analysis": analysis, "prevHash": prev_hash,
    }))

    payload = {
        "id": session_id,
        "startTime": now - len(events) * 1000,
        "endTime": now,
        "events": events,
        "fileHashes": {sha256(fp["sha"])[:16]: sha256(fp["sha"]) for fp in analysis.get("fingerprints", [])},
        "source": "github",
        "repo": repo,
        "prevBlockHash": prev_hash,
        "blockHash": block_hash,
        "githubAnalysis": analysis,
    }

    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{api_url}/api/sessions",
        data=data, method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {pc_token}",
        },
    )
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read())


def main():
    parser = argparse.ArgumentParser(description="ProofChain GitHub Integration")
    parser.add_argument("--repo",     required=True,  help="GitHub repo (owner/name)")
    parser.add_argument("--gh-token", required=True,  help="GitHub personal access token")
    parser.add_argument("--pc-token", required=True,  help="ProofChain API JWT token")
    parser.add_argument("--api-url",  default="http://localhost:4000", help="ProofChain API URL")
    parser.add_argument("--author",   help="Filter by GitHub author login")
    parser.add_argument("--limit",    type=int, default=20, help="Max commits to analyze")
    args = parser.parse_args()

    print(f"Fetching commits from {args.repo}...")
    commits = gh_get(f"/repos/{args.repo}/commits?per_page={args.limit}", args.gh_token)

    if args.author:
        commits = [c for c in commits
                   if c.get("author") and c["author"].get("login") == args.author]

    print(f"Fetching details for {len(commits)} commits...")
    detailed = []
    for i, c in enumerate(commits):
        print(f"  [{i + 1}/{len(commits)}] {c['sha'][:8]}")
        detail = gh_get(f"/repos/{args.repo}/commits/{c['sha']}", args.gh_token)
        detailed.append(detail)
        time.sleep(0.3)

    analysis = analyze_commits(detailed, args.author or "unknown")

    print(f"\nGitHub Authenticity Score : {analysis.get('github_authenticity_score')}/100")
    print(f"Commits analyzed          : {analysis.get('commit_count')}")
    print(f"Burst ratio               : {analysis.get('burst_ratio')}")
    print(f"Hour spread               : {analysis.get('hour_spread')}")

    print("\nSubmitting to ProofChain...")
    result = post_to_proofchain(args.api_url, args.pc_token, args.repo, analysis)
    print(f"Done. Session ID : {result.get('sessionId')}")


if __name__ == "__main__":
    main()
```

---

## FILE 4 — `backend/.env.example`
```
PORT=4000
JWT_SECRET=change-this-to-a-long-random-string-in-production
DB_PATH=./data/proofchain.db
ML_SERVER_URL=http://localhost:5000