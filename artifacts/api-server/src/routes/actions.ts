import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, workItemsTable, toolLinksTable, eventsTable } from "@workspace/db";
import { ActOnItemBody, ActOnItemResponse } from "@workspace/api-zod";
import { getBoardCard } from "../lib/board";
import { updateLinearIssueStatus, postSlackComment } from "../lib/fanout";

const router: IRouter = Router();

const STATUSES = ["todo", "in_progress", "in_review", "done"];

router.post("/act", async (req, res): Promise<void> => {
  const parsed = ActOnItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { workItemId, action, payload } = parsed.data;

  const [item] = await db
    .select()
    .from(workItemsTable)
    .where(eq(workItemsTable.id, workItemId));
  if (!item) {
    res.status(404).json({ error: "Work item not found." });
    return;
  }

  if (action === "set_status") {
    const status = payload?.["status"];
    if (typeof status !== "string" || !STATUSES.includes(status)) {
      res.status(400).json({ error: "Invalid status value." });
      return;
    }

    await db
      .update(workItemsTable)
      .set({ status })
      .where(eq(workItemsTable.id, workItemId));
    await db.insert(eventsTable).values({
      workItemId,
      source: "throughline",
      kind: "status_changed",
      payload: { from: item.status, to: status },
    });

    const [linearLink] = await db
      .select()
      .from(toolLinksTable)
      .where(
        and(
          eq(toolLinksTable.workItemId, workItemId),
          eq(toolLinksTable.tool, "linear"),
        ),
      );
    if (linearLink?.externalId && linearLink.status !== "not_connected") {
      const sync = await updateLinearIssueStatus(linearLink.externalId, status);
      if (sync.status === "synced") {
        await db.insert(eventsTable).values({
          workItemId,
          source: "linear",
          kind: "status_synced",
          payload: { to: status },
        });
      }
    }

    const card = await getBoardCard(workItemId);
    res.json(ActOnItemResponse.parse({ ok: true, workItem: card ?? undefined }));
    return;
  }

  if (action === "comment_slack") {
    const text = payload?.["text"];
    if (typeof text !== "string" || text.trim().length === 0) {
      res.status(400).json({ error: "Comment text is required." });
      return;
    }

    const [slackLink] = await db
      .select()
      .from(toolLinksTable)
      .where(
        and(
          eq(toolLinksTable.workItemId, workItemId),
          eq(toolLinksTable.tool, "slack"),
        ),
      );

    if (!slackLink?.externalId || slackLink.status === "not_connected") {
      const card = await getBoardCard(workItemId);
      res.json(
        ActOnItemResponse.parse({
          ok: false,
          error: "Slack is not connected for this item.",
          workItem: card ?? undefined,
        }),
      );
      return;
    }

    const [channelId, threadTs] = slackLink.externalId.includes(":")
      ? slackLink.externalId.split(":")
      : [slackLink.externalId, null];

    const result = await postSlackComment(
      channelId,
      threadTs ?? null,
      text,
    );

    if (result.status === "posted") {
      await db.insert(eventsTable).values({
        workItemId,
        source: "slack",
        kind: "comment",
        payload: { text },
      });
      const card = await getBoardCard(workItemId);
      res.json(
        ActOnItemResponse.parse({ ok: true, workItem: card ?? undefined }),
      );
      return;
    }

    const card = await getBoardCard(workItemId);
    res.json(
      ActOnItemResponse.parse({
        ok: false,
        error:
          result.status === "not_connected"
            ? "Slack is not connected."
            : "Failed to post Slack comment.",
        workItem: card ?? undefined,
      }),
    );
    return;
  }

  res.status(400).json({ error: "Unsupported action." });
});

export default router;
