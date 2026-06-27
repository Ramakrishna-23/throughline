import { getLinearClient, getNotionClient, getSlackClient } from "./connectors";
import { logger } from "./logger";

export interface FanoutResult {
  status: string;
  url: string | null;
  externalId: string | null;
}

const NOT_CONNECTED: FanoutResult = {
  status: "not_connected",
  url: null,
  externalId: null,
};

export interface FanoutItem {
  title: string;
  owner: string | null;
  priority: string;
  acceptance: string | null;
  service: string;
}

function describe(item: FanoutItem): string {
  const lines: string[] = [];
  if (item.acceptance) lines.push(`Acceptance: ${item.acceptance}`);
  lines.push(`Priority: ${item.priority}`);
  if (item.owner) lines.push(`Owner: ${item.owner}`);
  lines.push(`Area: ${item.service}`);
  lines.push("");
  lines.push("Created by Throughline from a meeting transcript.");
  return lines.join("\n");
}

export async function createLinearIssue(
  item: FanoutItem,
): Promise<FanoutResult> {
  try {
    const client = await getLinearClient();
    if (!client) return NOT_CONNECTED;

    const teams = await client.teams({ first: 1 });
    const team = teams.nodes[0];
    if (!team) {
      return { status: "error", url: null, externalId: null };
    }

    const payload = await client.createIssue({
      teamId: team.id,
      title: item.title,
      description: describe(item),
    });
    const issue = await payload.issue;
    return {
      status: "created",
      url: issue?.url ?? null,
      externalId: issue?.id ?? null,
    };
  } catch (err) {
    logger.warn({ err }, "Linear fan-out failed");
    return { status: "error", url: null, externalId: null };
  }
}

export async function createNotionPage(
  item: FanoutItem,
): Promise<FanoutResult> {
  try {
    const client = await getNotionClient();
    if (!client) return NOT_CONNECTED;

    const search = await client.search({
      filter: { property: "object", value: "page" },
      page_size: 1,
    });
    const parent = search.results[0];
    if (!parent) {
      return { status: "error", url: null, externalId: null };
    }

    const page = await client.pages.create({
      parent: { page_id: parent.id },
      properties: {
        title: {
          title: [{ text: { content: item.title } }],
        },
      },
      children: [
        {
          object: "block",
          type: "paragraph",
          paragraph: {
            rich_text: [{ type: "text", text: { content: describe(item) } }],
          },
        },
      ],
    });

    const url = "url" in page ? (page.url as string) : null;
    return { status: "created", url, externalId: page.id };
  } catch (err) {
    logger.warn({ err }, "Notion fan-out failed");
    return { status: "error", url: null, externalId: null };
  }
}

export async function postSlackSummary(
  item: FanoutItem,
): Promise<FanoutResult> {
  try {
    const client = await getSlackClient();
    if (!client) return NOT_CONNECTED;

    const list = await client.conversations.list({
      exclude_archived: true,
      limit: 100,
      types: "public_channel",
    });
    const channel =
      list.channels?.find((c) => c.is_member) ?? list.channels?.[0];
    if (!channel?.id) {
      return { status: "error", url: null, externalId: null };
    }

    const text = `*New action item:* ${item.title}\n${describe(item)}`;
    const result = await client.chat.postMessage({
      channel: channel.id,
      text,
    });

    let url: string | null = null;
    if (result.ts) {
      try {
        const permalink = await client.chat.getPermalink({
          channel: channel.id,
          message_ts: result.ts,
        });
        url = permalink.permalink ?? null;
      } catch {
        url = null;
      }
    }

    return {
      status: "posted",
      url,
      externalId: result.ts ? `${channel.id}:${result.ts}` : channel.id,
    };
  } catch (err) {
    logger.warn({ err }, "Slack fan-out failed");
    return { status: "error", url: null, externalId: null };
  }
}

const LINEAR_STATE_TYPE: Record<string, string> = {
  todo: "unstarted",
  in_progress: "started",
  in_review: "started",
  done: "completed",
};

export async function updateLinearIssueStatus(
  issueId: string,
  status: string,
): Promise<FanoutResult> {
  try {
    const client = await getLinearClient();
    if (!client) return NOT_CONNECTED;

    const issue = await client.issue(issueId);
    const team = await issue.team;
    if (!team) return { status: "error", url: null, externalId: null };

    const states = await team.states();
    const wanted = LINEAR_STATE_TYPE[status] ?? "unstarted";
    const reviewState =
      status === "in_review"
        ? states.nodes.find(
            (s) => s.type === "started" && /review/i.test(s.name),
          )
        : undefined;
    const target =
      reviewState ??
      states.nodes.find((s) => s.type === wanted) ??
      states.nodes[0];
    if (!target) return { status: "error", url: null, externalId: null };

    await client.updateIssue(issueId, { stateId: target.id });
    return { status: "synced", url: issue.url, externalId: issueId };
  } catch (err) {
    logger.warn({ err }, "Linear status sync failed");
    return { status: "error", url: null, externalId: null };
  }
}

export async function postSlackComment(
  channelId: string,
  threadTs: string | null,
  text: string,
): Promise<FanoutResult> {
  try {
    const client = await getSlackClient();
    if (!client) return NOT_CONNECTED;

    const result = await client.chat.postMessage({
      channel: channelId,
      ...(threadTs ? { thread_ts: threadTs } : {}),
      text,
    });
    return { status: "posted", url: null, externalId: result.ts ?? null };
  } catch (err) {
    logger.warn({ err }, "Slack comment failed");
    return { status: "error", url: null, externalId: null };
  }
}
