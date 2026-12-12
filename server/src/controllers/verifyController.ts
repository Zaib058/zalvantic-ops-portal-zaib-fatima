import { Request, Response } from "express";
import { Certificate } from "../models/Certificate";

// our codes are 32 characters of letters, numbers, - and _
// anything else can't be a real code, so we don't even ask the database
const CODE_FORMAT = /^[A-Za-z0-9_-]{16,64}$/;

// GET /api/verify/:code  -> public, nobody needs to log in
export async function verifyCertificate(req: Request, res: Response) {
  // the answer must always be fresh, a browser should not keep it
  res.setHeader("Cache-Control", "no-store");

  // a wrong code and a code in a wrong format get the same answer
  const notFound = () =>
    res.status(404).json({ valid: false, message: "Certificate not found" });

  const code = String(req.params.code);
  if (!CODE_FORMAT.test(code)) return notFound();

  const certificate: any = await Certificate.findOne({ code })
    .populate({
      path: "intern",
      select: "domain user",
      populate: { path: "user", select: "name" },
    })
    .lean();
  if (!certificate || !certificate.intern?.user) return notFound();

  // only what the page needs: no email, no ids
  res.json({
    valid: true,
    holder: certificate.intern.user.name,
    domain: certificate.intern.domain,
    issuedAt: certificate.issuedAt,
  });
}
