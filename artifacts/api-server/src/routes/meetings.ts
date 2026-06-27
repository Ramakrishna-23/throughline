import { Router, type IRouter } from "express";
import { db, workItemsTable, toolLinksTable, eventsTable } from "@workspace/db";
import { IngestMeetingBody, IngestMeetingResponse } from "@workspace/api-zod";
import {
  extractFromTranscript,
  AnthropicNotConfiguredError,
} from "../lib/extract";
import {
  createLinearIssue,
  createNotionPage,
  postSlackSummary,
  type FanoutItem,
} from "../lib/fanout";
import { getBoardCard } from "../lib/board";

const router: IRouter = Router();

router.post("/ingest/meeting", async (req, res): Promise<void> => {
  const parsed = IngestMeetingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const transcript = parsed.data.transcript;
  if (typeof transcript !== "string" || transcript.trim().length === 0) {
    res.status(400).json({ error: "Transcript must not be empty." });
    return;
  }

  let extraction;
  try {
    extraction = await extractFromTranscript(transcript);
  } catch (err) {
    if (err instanceof AnthropicNotConfiguredError) {
      req.log.warn("Anthropic not configured during ingest");
      res.status(503).json({ error: err.message });
      return;
    }
    req.log.error({ err }, "Extraction failed");
    res.status(502).json({ error: "Failed to extract action items from transcript." });
    return;
  }

  const meetingId = crypto.randomUUID();
  const createdIds: string[] = [];

  for (const item of extraction.items) {
    const [workItem] = await db
      .insert(workItemsTable)
      .values({
        title: item.title,
        owner: item.owner,
        priority: item.priority,
        acceptance: item.acceptance,
        service: item.service,
        status: "todo",
        meetingId,
      })
      .returning();

    if (!workItem) continue;
    createdIds.push(workItem.id);

    await db.insert(toolLinksTable).values({
      workItemId: workItem.id,
      tool: "meeting",
      status: "captured",
      externalId: meetingId,
    });
    await db.insert(eventsTable).values({
      workItemId: workItem.id,
      source: "throughline",
      kind: "created",
      payload: { from: "meeting", meetingId },
    });

    const fanoutItem: FanoutItem = {
      title: item.title,
      owner: item.owner,
      priority: item.priority,
      acceptance: item.acceptance,
      service: item.service,
    };

    const [linear, notion, slack] = await Promise.all([
      createLinearIssue(fanoutItem),
      createNotionPage(fanoutItem),
      postSlackSummary(fanoutItem),
    ]);

    for (const [tool, result] of [
      ["linear", linear],
      ["notion", notion],
      ["slack", slack],
    ] as const) {
      await db.insert(toolLinksTable).values({
        workItemId: workItem.id,
        tool,
        status: result.status,
        url: result.url,
        externalId: result.externalId,
      });
      if (result.status !== "not_connected") {
        await db.insert(eventsTable).values({
          workItemId: workItem.id,
          source: tool,
          kind: result.status === "error" ? "fanout_failed" : "fanout",
          payload: { url: result.url, externalId: result.externalId },
        });
      }
    }
  }

  const workItems = (
    await Promise.all(createdIds.map((id) => getBoardCard(id)))
  ).filter((c): c is NonNullable<typeof c> => c !== null);

  const response = IngestMeetingResponse.parse({
    meetingId,
    summary: extraction.summary,
    decisions: extraction.decisions,
    workItems,
  });
  res.json(response);
});

export default router;
