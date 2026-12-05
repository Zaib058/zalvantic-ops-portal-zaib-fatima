import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";
import {
  getQueue,
  getSubmission,
  createReview,
  getMyTimeline,
  setReviewer,
} from "../controllers/reviewController";

const router = Router();
router.use(requireAuth);

router.get("/timeline", requireRole("intern"), getMyTimeline);
router.get("/queue", requireRole("reviewer", "admin"), getQueue);
router.get("/submissions/:id", requireRole("reviewer", "admin"), getSubmission);
router.post("/submissions/:id", requireRole("reviewer", "admin"), createReview);
router.patch("/reviewers/:userId", requireRole("admin"), setReviewer);

export default router;
