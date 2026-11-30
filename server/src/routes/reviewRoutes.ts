import { Router, Request, Response, NextFunction } from "express";
import { requireAuth } from "../middleware/requireAuth";
import {
  getQueue,
  getSubmission,
  createReview,
  getMyTimeline,
} from "../controllers/reviewController";

// small role gate; swap for your week 2 role middleware if you prefer
const allow =
  (...roles: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (!user || !roles.includes(user.role))
      return res.status(403).json({ message: "Forbidden" });
    next();
  };

// wrap async handlers so errors reach Express (Express 4 doesn't do this itself)
const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

const router = Router();
router.use(requireAuth);

router.get("/timeline", allow("intern"), wrap(getMyTimeline));
router.get("/queue", allow("reviewer", "admin"), wrap(getQueue));
router.get("/submissions/:id", allow("reviewer", "admin"), wrap(getSubmission));
router.post("/submissions/:id", allow("reviewer", "admin"), wrap(createReview));

export default router;
