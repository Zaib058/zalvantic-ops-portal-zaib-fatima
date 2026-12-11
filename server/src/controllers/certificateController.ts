import { Request, Response } from "express";
import { Certificate } from "../models/Certificate";
import { Intern } from "../models/Intern";
import {
  REQUIRED_TASKS,
  countApprovedTasks,
} from "../services/certificateService";

// GET /api/certificates/mine  -> my progress and my certificate, if I have one
export async function getMyCertificate(req: Request, res: Response) {
  const intern = await Intern.findOne({ user: res.locals.userId }).lean();
  if (!intern) {
    return res.status(404).json({ message: "No intern profile for this user" });
  }

  const [approved, certificate] = await Promise.all([
    countApprovedTasks(intern._id),
    Certificate.findOne({ intern: intern._id }).lean(),
  ]);

  res.json({
    required: REQUIRED_TASKS,
    approved,
    certificate: certificate
      ? { code: certificate.code, issuedAt: certificate.issuedAt }
      : null,
  });
}
