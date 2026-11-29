import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import profileRouter from "./profile";
import dataRouter from "./data";
import scoresRouter from "./scores";
import loansRouter from "./loans";
import accountRouter from "./account";
import billingRouter from "./billing";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(accountRouter);
router.use(profileRouter);
router.use(dataRouter);
router.use(scoresRouter);
router.use(loansRouter);
router.use(billingRouter);

export default router;
