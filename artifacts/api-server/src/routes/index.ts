import { Router, type IRouter } from "express";
import healthRouter from "./health";
import meetingsRouter from "./meetings";
import boardRouter from "./board";
import actionsRouter from "./actions";
import webhooksRouter from "./webhooks";
import integrationsRouter from "./integrations";

const router: IRouter = Router();

router.use(healthRouter);
router.use(meetingsRouter);
router.use(boardRouter);
router.use(actionsRouter);
router.use(webhooksRouter);
router.use(integrationsRouter);

export default router;
