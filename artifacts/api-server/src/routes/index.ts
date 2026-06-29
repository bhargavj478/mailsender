import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import emailAccountsRouter from "./emailAccounts";
import contactsRouter from "./contacts";
import templatesRouter from "./templates";
import campaignsRouter from "./campaigns";
import logsRouter from "./logs";
import settingsRouter from "./settings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(dashboardRouter);
router.use(emailAccountsRouter);
router.use(contactsRouter);
router.use(templatesRouter);
router.use(campaignsRouter);
router.use(logsRouter);
router.use(settingsRouter);

export default router;
