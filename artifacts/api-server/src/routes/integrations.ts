import { Router, type IRouter } from "express";
import { GetIntegrationsResponse } from "@workspace/api-zod";
import {
  isConnectorConnected,
  isAnthropicConnected,
} from "../lib/connectors";

const router: IRouter = Router();

router.get("/integrations", async (_req, res): Promise<void> => {
  const [linear, notion, slack] = await Promise.all([
    isConnectorConnected("linear"),
    isConnectorConnected("notion"),
    isConnectorConnected("slack"),
  ]);

  const integrations = [
    {
      id: "anthropic",
      name: "Anthropic Claude",
      category: "AI",
      description:
        "Extracts action items, owners, and decisions from meeting transcripts.",
      connected: isAnthropicConnected(),
      required: true,
      url: "https://www.anthropic.com",
    },
    {
      id: "linear",
      name: "Linear",
      category: "Issue tracker",
      description:
        "Creates a Linear issue for each action item and syncs status both ways.",
      connected: linear,
      required: false,
      url: "https://linear.app",
    },
    {
      id: "notion",
      name: "Notion",
      category: "Docs",
      description: "Publishes a page documenting each action item.",
      connected: notion,
      required: false,
      url: "https://www.notion.so",
    },
    {
      id: "slack",
      name: "Slack",
      category: "Chat",
      description:
        "Posts meeting summaries and lets you reply to threads from the board.",
      connected: slack,
      required: false,
      url: "https://slack.com",
    },
  ];

  res.json(GetIntegrationsResponse.parse({ integrations }));
});

export default router;
