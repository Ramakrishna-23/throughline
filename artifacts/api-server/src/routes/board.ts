import { Router, type IRouter } from "express";
import { GetBoardResponse, GetStatsResponse } from "@workspace/api-zod";
import { getBoardCards } from "../lib/board";

const router: IRouter = Router();

router.get("/board", async (_req, res): Promise<void> => {
  const workItems = await getBoardCards();
  res.json(GetBoardResponse.parse({ workItems }));
});

router.get("/stats", async (_req, res): Promise<void> => {
  const cards = await getBoardCards();

  const byStatus = { todo: 0, in_progress: 0, in_review: 0, done: 0 };
  const byPriority = { high: 0, medium: 0, low: 0 };
  let totalLinked = 0;

  for (const card of cards) {
    byStatus[card.status] += 1;
    byPriority[card.priority] += 1;
    const linked = ["linear", "notion", "slack"].some((tool) => {
      const info = card.links[tool as "linear" | "notion" | "slack"];
      return (
        info &&
        info.status !== "not_connected" &&
        info.status !== "error"
      );
    });
    if (linked) totalLinked += 1;
  }

  const recentActivity = cards
    .flatMap((card) =>
      card.events.map((e) => ({
        workItemId: card.id,
        title: card.title,
        source: e.source,
        kind: e.kind,
        at: e.at,
      })),
    )
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 12);

  res.json(
    GetStatsResponse.parse({
      total: cards.length,
      byStatus,
      byPriority,
      totalLinked,
      recentActivity,
    }),
  );
});

export default router;
