import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";
import {
  getMyCertificate,
  downloadMyCertificatePdf,
} from "../controllers/certificateController";

const router = Router();
router.use(requireAuth);

router.get("/mine", requireRole("intern"), getMyCertificate);
router.get("/mine/pdf", requireRole("intern"), downloadMyCertificatePdf);

export default router;
