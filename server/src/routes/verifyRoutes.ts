import { Router } from "express";
import { verifyCertificate } from "../controllers/verifyController";

// public routes: no requireAuth here on purpose
const router = Router();

router.get("/:code", verifyCertificate);

export default router;
