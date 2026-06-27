import { LinearClient } from "@linear/sdk";
import { Client as NotionClient } from "@notionhq/client";
import { WebClient as SlackClient } from "@slack/web-api";
import { logger } from "./logger";

export type ToolName = "linear" | "notion" | "slack";

function getXReplitToken(): string | null {
  if (process.env["REPL_IDENTITY"]) {
    return "repl " + process.env["REPL_IDENTITY"];
  }
  if (process.env["WEB_REPL_RENEWAL"]) {
    return "depl " + process.env["WEB_REPL_RENEWAL"];
  }
  return null;
}

interface ConnectionSettings {
  access_token?: string;
  oauth?: { credentials?: { access_token?: string } };
  [key: string]: unknown;
}

async function getConnectionSettings(
  connectorName: ToolName,
): Promise<ConnectionSettings | null> {
  const hostname = process.env["REPLIT_CONNECTORS_HOSTNAME"];
  const xReplitToken = getXReplitToken();
  if (!hostname || !xReplitToken) {
    return null;
  }
  try {
    const res = await fetch(
      `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=${connectorName}`,
      {
        headers: {
          Accept: "application/json",
          X_REPLIT_TOKEN: xReplitToken,
        },
      },
    );
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { items?: { settings?: ConnectionSettings }[] };
    const settings = data.items?.[0]?.settings ?? null;
    return settings;
  } catch (err) {
    logger.warn({ err, connectorName }, "Failed to fetch connector settings");
    return null;
  }
}

function extractAccessToken(settings: ConnectionSettings | null): string | null {
  if (!settings) return null;
  return (
    settings.access_token ??
    settings.oauth?.credentials?.access_token ??
    null
  );
}

export async function getLinearClient(): Promise<LinearClient | null> {
  const token = extractAccessToken(await getConnectionSettings("linear"));
  if (!token) return null;
  return new LinearClient({ accessToken: token });
}

export async function getNotionClient(): Promise<NotionClient | null> {
  const token = extractAccessToken(await getConnectionSettings("notion"));
  if (!token) return null;
  return new NotionClient({ auth: token });
}

export async function getSlackClient(): Promise<SlackClient | null> {
  const token = extractAccessToken(await getConnectionSettings("slack"));
  if (!token) return null;
  return new SlackClient(token);
}

export async function isConnectorConnected(name: ToolName): Promise<boolean> {
  const token = extractAccessToken(await getConnectionSettings(name));
  return token !== null;
}

export function isAnthropicConnected(): boolean {
  return Boolean(
    process.env["AI_INTEGRATIONS_ANTHROPIC_BASE_URL"] &&
      process.env["AI_INTEGRATIONS_ANTHROPIC_API_KEY"],
  );
}
