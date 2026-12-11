import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";
import { getMyCertificate } from "../controllers/certificateController";

const router = Router();
router.use(requireAuth);

router.get("/mine", requireRole("intern"), getMyCertificate);

export default router;
