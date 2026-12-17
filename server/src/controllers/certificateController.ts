import { Request, Response } from "express";
import { Certificate } from "../models/Certificate";
import { Intern } from "../models/Intern";
import {
  REQUIRED_TASKS,
  countApprovedTasks,
} from "../services/certificateService";
import {
  buildCertificatePdf,
  buildVerifyUrl,
} from "../services/certificatePdf";
import { writeAudit } from "../services/auditService";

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

// GET /api/certificates/mine/pdf  -> my certificate as a PDF file
export async function downloadMyCertificatePdf(req: Request, res: Response) {
  const intern: any = await Intern.findOne({ user: res.locals.userId })
    .populate("user", "name")
    .lean();
  if (!intern) {
    return res.status(404).json({ message: "No intern profile for this user" });
  }

  const certificate = await Certificate.findOne({ intern: intern._id }).lean();
  if (!certificate) {
    return res
      .status(404)
      .json({ message: "You do not have a certificate yet" });
  }

  const pdf = await buildCertificatePdf({
    holder: intern.user.name,
    domain: intern.domain,
    issuedAt: certificate.issuedAt,
    code: certificate.code,
    verifyUrl: buildVerifyUrl(certificate.code),
  });
  await writeAudit({
    actor: res.locals.userId,
    action: "certificate.downloaded",
    targetType: "Certificate",
    targetId: String(certificate._id),
    ip: req.ip,
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="zalvantic-certificate.pdf"',
  );
  res.send(pdf);
}
