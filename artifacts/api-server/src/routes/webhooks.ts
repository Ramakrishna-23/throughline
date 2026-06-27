import { createHmac, timingSafeEqual } from "node:crypto";
import { Router, type IRouter, type Request } from "express";
import { eq, and } from "drizzle-orm";
import { db, workItemsTable, toolLinksTable, eventsTable } from "@workspace/db";
import { LinearWebhookResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const LINEAR_TYPE_TO_STATUS: Record<string, string> = {
  backlog: "todo",
  unstarted: "todo",
  started: "in_progress",
  completed: "done",
  canceled: "done",
};

function mapLinearState(
  stateType: string,
  stateName: string | null,
): string | undefined {
  if (stateType === "started" && stateName && /review/i.test(stateName)) {
    return "in_review";
  }
  return LINEAR_TYPE_TO_STATUS[stateType];
}

function verifySignature(req: Request): boolean {
  const secret = process.env["LINEAR_WEBHOOK_SECRET"];
  if (!secret) {
    req.log.warn(
      "LINEAR_WEBHOOK_SECRET is not set; accepting webhook without signature verification",
    );
    return true;
  }
  const signature = req.get("linear-signature");
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!signature || !rawBody) return false;

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return timingSafeEqual(sigBuf, expBuf);
}

router.post("/webhook/linear", async (req, res): Promise<void> => {
  if (!verifySignature(req)) {
    res.status(401).json({ error: "Invalid webhook signature." });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const data = (body["data"] ?? {}) as Record<string, unknown>;
  const issueId = typeof data["id"] === "string" ? data["id"] : null;
  const state = (data["state"] ?? {}) as Record<string, unknown>;
  const stateType = typeof state["type"] === "string" ? state["type"] : null;
  const stateName = typeof state["name"] === "string" ? state["name"] : null;

  if (!issueId || !stateType) {
    res.json(LinearWebhookResponse.parse({ ok: true, ignored: true }));
    return;
  }

  const [link] = await db
    .select()
    .from(toolLinksTable)
    .where(
      and(
        eq(toolLinksTable.tool, "linear"),
        eq(toolLinksTable.externalId, issueId),
      ),
    );

  if (!link) {
    res.json(LinearWebhookResponse.parse({ ok: true, ignored: true }));
    return;
  }

  const status = mapLinearState(stateType, stateName);
  if (!status) {
    res.json(LinearWebhookResponse.parse({ ok: true, ignored: true }));
    return;
  }

  await db
    .update(workItemsTable)
    .set({ status })
    .where(eq(workItemsTable.id, link.workItemId));
  await db.insert(eventsTable).values({
    workItemId: link.workItemId,
    source: "linear",
    kind: "status_changed",
    payload: { to: status, via: "webhook" },
  });

  res.json(LinearWebhookResponse.parse({ ok: true, ignored: false }));
});

export default router;
