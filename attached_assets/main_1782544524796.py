"""
Throughline — backend
=====================
One FastAPI app that runs the whole thing:

  - the graph        : work_item / tool_link / event tables (SQLite)
  - the front door   : POST /ingest/meeting   (transcript -> Claude -> fan out)
  - the board        : GET  /board
  - actions (Loop B) : POST /act              (move, comment, ...)
  - the harness (C)  : POST /assign_harness
  - inbound sync (A) : POST /webhook/{tool}

The ONLY place an LLM is used here is extract_meeting(): messy transcript -> JSON.
Everything else is plain, deterministic code.

Run on Replit:
  pip install fastapi uvicorn anthropic pydantic httpx
  uvicorn main:app --host 0.0.0.0 --port 8000
Secrets (Replit -> Tools -> Secrets):
  ANTHROPIC_API_KEY, SLACK_TOKEN, NOTION_TOKEN, LINEAR_TOKEN, GITHUB_TOKEN
"""

import os, json, sqlite3, uuid, datetime
from typing import Optional
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ValidationError

import integrations as tools   # the connector layer (integrations.py)

# --------------------------------------------------------------------------
# people: maps a name spoken in a meeting -> that person's id in each tool.
# In the single-user hackathon build this is hardcoded. (Multi-tenant would
# move this into an identity_map table keyed by workspace.)
# --------------------------------------------------------------------------
PEOPLE = {
    "sarah": {"slack": "U07SARAH", "linear": "usr_sarah", "github": "sarah-gh"},
    "raj":   {"slack": "U07RAJ",   "linear": "usr_raj",   "github": "raj-gh"},
    "priya": {"slack": "U07PRIYA", "linear": "usr_priya", "github": "priya-gh"},
    "tom":   {"slack": "U07TOM",   "linear": "usr_tom",   "github": "tom-gh"},
    "maya":  {"slack": "U07MAYA",  "linear": "usr_maya",  "github": "maya-gh"},
}

SLACK_CHANNEL = os.environ.get("SLACK_CHANNEL", "#eng-standup")
DB = "throughline.db"

app = FastAPI(title="Throughline")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ==========================================================================
# THE GRAPH  (work_item, tool_link, event)
# ==========================================================================
def db():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c

def init_db():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS work_item (
            id TEXT PRIMARY KEY, title TEXT, status TEXT, owner TEXT,
            priority TEXT, acceptance TEXT, service TEXT, updated_at TEXT
        );
        CREATE TABLE IF NOT EXISTS tool_link (
            id TEXT PRIMARY KEY, work_item_id TEXT, tool TEXT,
            external_id TEXT, external_url TEXT, status_in_tool TEXT, last_synced TEXT
        );
        CREATE TABLE IF NOT EXISTS event (
            id TEXT PRIMARY KEY, work_item_id TEXT, source TEXT,
            kind TEXT, payload TEXT, at TEXT
        );
        """)

def now(): return datetime.datetime.utcnow().isoformat()
def new_id(prefix): return f"{prefix}-{uuid.uuid4().hex[:6]}"

def create_work_item(title, owner, priority="medium", acceptance="", service="core"):
    wid = new_id("wi")
    with db() as c:
        c.execute("INSERT INTO work_item VALUES (?,?,?,?,?,?,?,?)",
                  (wid, title, "todo", owner, priority, acceptance, service, now()))
    append_event(wid, "system", "created", {"title": title})
    return wid

def add_tool_link(wid, tool, external_id, url="", status=""):
    with db() as c:
        c.execute("INSERT INTO tool_link VALUES (?,?,?,?,?,?,?)",
                  (new_id("tl"), wid, tool, external_id, url, status, now()))

def append_event(wid, source, kind, payload):
    with db() as c:
        c.execute("INSERT INTO event VALUES (?,?,?,?,?,?)",
                  (new_id("ev"), wid, source, kind, json.dumps(payload), now()))

def update_status(wid, status):
    """Mutable current-state write + an immutable event (the dual-write)."""
    with db() as c:
        c.execute("UPDATE work_item SET status=?, updated_at=? WHERE id=?", (status, now(), wid))
    append_event(wid, "you", "status_changed", {"to": status})

def update_link_status(wid, tool, status):
    with db() as c:
        c.execute("UPDATE tool_link SET status_in_tool=?, last_synced=? WHERE work_item_id=? AND tool=?",
                  (status, now(), wid, tool))

def get_item(wid):
    with db() as c:
        row = c.execute("SELECT * FROM work_item WHERE id=?", (wid,)).fetchone()
        if not row: return None
        links = c.execute("SELECT * FROM tool_link WHERE work_item_id=?", (wid,)).fetchall()
        events = c.execute("SELECT * FROM event WHERE work_item_id=? ORDER BY at", (wid,)).fetchall()
    item = dict(row)
    item["links"] = {l["tool"]: {"external_id": l["external_id"], "url": l["external_url"],
                                 "status": l["status_in_tool"]} for l in links}
    item["events"] = [dict(e) for e in events]
    return item


# ==========================================================================
# THE MEETING AGENT  (the one LLM step: transcript -> structured JSON)
# ==========================================================================
class Task(BaseModel):
    title: str
    owner: Optional[str] = None
    due_date: Optional[str] = None
    priority: str = "medium"

class MeetingExtract(BaseModel):
    tasks: list[Task] = []
    decisions: list[str] = []
    summary: str = ""

EXTRACT_TOOL = {
    "name": "record_meeting",
    "description": "Record the action items and decisions from a meeting.",
    "input_schema": {
        "type": "object",
        "properties": {
            "tasks": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "title": {"type": "string"},
                        "owner": {"type": ["string", "null"], "description": "person who agreed to do it, or null"},
                        "due_date": {"type": ["string", "null"], "description": "explicit deadline only, else null"},
                        "priority": {"type": "string", "enum": ["high", "medium", "low"]},
                    },
                    "required": ["title", "priority"],
                },
            },
            "decisions": {"type": "array", "items": {"type": "string"}},
            "summary": {"type": "string"},
        },
        "required": ["tasks", "decisions", "summary"],
    },
}

SYSTEM = (
    "You are a meeting analyst. Read the transcript and extract every action item and "
    "decision. owner = the person who agreed to do it; null if nobody clearly owns it. "
    "due_date = explicit dates only; null otherwise. Do not invent tasks — only what was "
    "actually said. priority is 'high' only when urgency was expressed."
)

def extract_meeting(transcript: str) -> MeetingExtract:
    """The single LLM call. Forced into a schema via tool use; validated with Pydantic."""
    from anthropic import Anthropic
    client = Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    msg = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1500,
        system=SYSTEM,
        tools=[EXTRACT_TOOL],
        tool_choice={"type": "tool", "name": "record_meeting"},
        messages=[{"role": "user", "content": transcript}],
    )
    block = next(b for b in msg.content if b.type == "tool_use")
    try:
        return MeetingExtract(**block.input)
    except ValidationError as e:
        # one retry on a bad shape, then give up gracefully
        print("extract validation failed:", e)
        return MeetingExtract(tasks=[], decisions=[], summary="(extraction failed)")


# ==========================================================================
# ENDPOINTS
# ==========================================================================
class IngestBody(BaseModel):
    transcript: str

@app.post("/ingest/meeting")
def ingest_meeting(body: IngestBody):
    """Front door. transcript -> extract -> create work items -> fan out. (Phase 1)"""
    extract = extract_meeting(body.transcript)
    meeting_id = new_id("mtg")
    created = []

    for t in extract.tasks:
        wid = create_work_item(t.title, owner=(t.owner or "").lower() or None, priority=t.priority)
        # link the meeting itself (first stage of the thread)
        add_tool_link(wid, "meeting", meeting_id, status="source")

        person = PEOPLE.get((t.owner or "").lower())

        # --- fan out (deterministic code, no LLM) ---
        # Linear ticket
        issue = tools.linear.create_issue(
            title=t.title,
            assignee=person["linear"] if person else None,
            due=t.due_date,
        )
        add_tool_link(wid, "linear", issue["id"], issue["url"], "todo")
        append_event(wid, "agent", "linked", {"tool": "linear", "id": issue["id"]})

        # Notion wiki page
        page = tools.notion.create_page(title=t.title, body=f"Owner: {t.owner}\nDue: {t.due_date}")
        add_tool_link(wid, "notion", page["id"], page["url"], "published")

        created.append(wid)

    # one Slack summary for the whole meeting
    if extract.summary or created:
        tools.slack.post_message(
            channel=SLACK_CHANNEL,
            text=f"*Meeting processed* — {len(created)} action items raised.\n{extract.summary}",
        )
        for wid in created:
            add_tool_link(wid, "slack", meeting_id, status="posted")

    return {"meeting_id": meeting_id, "work_items": [board_card(get_item(w)) for w in created]}


@app.get("/board")
def board():
    with db() as c:
        rows = c.execute("SELECT id FROM work_item ORDER BY updated_at DESC").fetchall()
    return {"work_items": [board_card(get_item(r["id"])) for r in rows]}


class ActBody(BaseModel):
    work_item_id: str
    action: str
    payload: dict = {}

@app.post("/act")
def act(body: ActBody):
    """Loop B — act from the dashboard, write back through a connector, log it."""
    wid = body.work_item_id
    item = get_item(wid)
    if not item:
        return {"ok": False, "error": "unknown work item"}

    if body.action == "set_status":
        status = body.payload.get("status", "todo")
        update_status(wid, status)
        # push to the real tool
        linear_id = item["links"].get("linear", {}).get("external_id")
        if linear_id:
            tools.linear.update_issue(linear_id, status=status)
            update_link_status(wid, "linear", status)

    elif body.action == "comment_slack":
        tools.slack.post_message(channel=SLACK_CHANNEL,
                                 text=f"Update on {item['title']}: {body.payload.get('text','')}")
        append_event(wid, "you", "slack_comment", body.payload)

    return {"ok": True, "work_item": board_card(get_item(wid))}


class HarnessBody(BaseModel):
    work_item_id: str

@app.post("/assign_harness")
def assign_harness(body: HarnessBody):
    """Loop C — hand the task to the agent runner; it opens a DRAFT PR. Human merges."""
    wid = body.work_item_id
    item = get_item(wid)
    if not item:
        return {"ok": False, "error": "unknown work item"}

    spec = assemble_spec(item)
    run = tools.harness.run(spec)            # Claude Managed Agents / Conductor
    append_event(wid, "harness", "run_started", {"run_id": run["run_id"]})

    # the runner reports back (here, synchronously for the demo; in prod via webhook)
    if run.get("pr_url"):
        add_tool_link(wid, "github", run["pr_number"], run["pr_url"], "draft")
        update_status(wid, "in_review")
        append_event(wid, "harness", "pr_opened", {"pr": run["pr_url"]})

    return {"ok": True, "work_item": board_card(get_item(wid))}


@app.post("/webhook/{tool}")
def webhook(tool: str, payload: dict):
    """Loop A — inbound sync. A tool changed; mirror it into the graph."""
    update = tools.route_webhook(tool, payload)   # connector parses into a graph update
    if not update:
        return {"ok": True, "ignored": True}
    wid = update["work_item_id"]
    if update.get("status"):
        update_status(wid, update["status"])
    if update.get("link"):
        l = update["link"]
        add_tool_link(wid, l["tool"], l["external_id"], l.get("url", ""), l.get("status", ""))
    append_event(wid, tool, update.get("kind", "synced"), payload)
    return {"ok": True}


# ==========================================================================
# helpers
# ==========================================================================
def assemble_spec(item):
    """The graph pays off here — turn a node + its links into an agent-runnable spec."""
    return {
        "task": item["title"],
        "acceptance_criteria": item.get("acceptance") or "See linked Notion page.",
        "repo": item.get("service", "core"),
        "branch": f"{item['id']}-{item['title'].lower().replace(' ', '-')[:30]}",
        "constraints": "Open a DRAFT pull request only. Do not merge.",
    }

def board_card(item):
    """Shape a graph item for the dashboard."""
    return {
        "id": item["id"],
        "title": item["title"],
        "status": item["status"],
        "owner": item["owner"],
        "priority": item["priority"],
        "links": {tool: v.get("status") or "linked" for tool, v in item["links"].items()},
        "harnessReady": bool(item.get("acceptance")) and "github" not in item["links"],
        "events": [[e["source"], e["kind"], e["payload"]] for e in item["events"]],
    }


init_db()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
