import { Router } from "express";
import { verifyCertificate } from "../controllers/verifyController";
import { verifyLimiter } from "../middleware/rateLimit";

// public routes: no requireAuth here on purpose
const router = Router();

router.get("/:code", verifyLimiter, verifyCertificate);

export default router;
