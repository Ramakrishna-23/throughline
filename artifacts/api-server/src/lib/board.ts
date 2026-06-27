import { eq, inArray, desc } from "drizzle-orm";
import {
  db,
  workItemsTable,
  toolLinksTable,
  eventsTable,
  type WorkItem,
  type ToolLink,
  type Event,
} from "@workspace/db";

export interface ToolLinkInfo {
  status: string;
  url?: string | null;
}

export interface BoardCard {
  id: string;
  title: string;
  status: "todo" | "in_progress" | "in_review" | "done";
  owner?: string | null;
  priority: "high" | "medium" | "low";
  acceptance?: string | null;
  service: string;
  links: {
    meeting?: ToolLinkInfo;
    linear?: ToolLinkInfo;
    notion?: ToolLinkInfo;
    slack?: ToolLinkInfo;
  };
  events: {
    source: string;
    kind: string;
    payload?: Record<string, unknown>;
    at: string;
  }[];
  updatedAt: string;
}

const STATUSES = ["todo", "in_progress", "in_review", "done"] as const;
const PRIORITIES = ["high", "medium", "low"] as const;

function normalizeStatus(value: string): BoardCard["status"] {
  return (STATUSES as readonly string[]).includes(value)
    ? (value as BoardCard["status"])
    : "todo";
}

function normalizePriority(value: string): BoardCard["priority"] {
  return (PRIORITIES as readonly string[]).includes(value)
    ? (value as BoardCard["priority"])
    : "medium";
}

function assemble(
  item: WorkItem,
  links: ToolLink[],
  events: Event[],
): BoardCard {
  const linkMap: BoardCard["links"] = {};
  for (const link of links) {
    const info: ToolLinkInfo = { status: link.status, url: link.url };
    if (link.tool === "meeting") linkMap.meeting = info;
    else if (link.tool === "linear") linkMap.linear = info;
    else if (link.tool === "notion") linkMap.notion = info;
    else if (link.tool === "slack") linkMap.slack = info;
  }

  return {
    id: item.id,
    title: item.title,
    status: normalizeStatus(item.status),
    owner: item.owner,
    priority: normalizePriority(item.priority),
    acceptance: item.acceptance,
    service: item.service,
    links: linkMap,
    events: events
      .slice()
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((e) => ({
        source: e.source,
        kind: e.kind,
        payload: (e.payload as Record<string, unknown> | null) ?? undefined,
        at: e.at.toISOString(),
      })),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export async function getBoardCards(): Promise<BoardCard[]> {
  const items = await db
    .select()
    .from(workItemsTable)
    .orderBy(desc(workItemsTable.updatedAt));
  if (items.length === 0) return [];

  const ids = items.map((i) => i.id);
  const links = await db
    .select()
    .from(toolLinksTable)
    .where(inArray(toolLinksTable.workItemId, ids));
  const events = await db
    .select()
    .from(eventsTable)
    .where(inArray(eventsTable.workItemId, ids));

  const linksByItem = new Map<string, ToolLink[]>();
  for (const link of links) {
    const arr = linksByItem.get(link.workItemId) ?? [];
    arr.push(link);
    linksByItem.set(link.workItemId, arr);
  }
  const eventsByItem = new Map<string, Event[]>();
  for (const event of events) {
    const arr = eventsByItem.get(event.workItemId) ?? [];
    arr.push(event);
    eventsByItem.set(event.workItemId, arr);
  }

  return items.map((item) =>
    assemble(item, linksByItem.get(item.id) ?? [], eventsByItem.get(item.id) ?? []),
  );
}

export async function getBoardCard(id: string): Promise<BoardCard | null> {
  const [item] = await db
    .select()
    .from(workItemsTable)
    .where(eq(workItemsTable.id, id));
  if (!item) return null;

  const links = await db
    .select()
    .from(toolLinksTable)
    .where(eq(toolLinksTable.workItemId, id));
  const events = await db
    .select()
    .from(eventsTable)
    .where(eq(eventsTable.workItemId, id));

  return assemble(item, links, events);
}
