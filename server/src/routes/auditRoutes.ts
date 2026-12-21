import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";
import { listAudit, listAuditActions } from "../controllers/auditController";

const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/", listAudit);
router.get("/actions", listAuditActions);

export default router;
