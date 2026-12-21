import { Intern } from "../models/Intern";
import { sendMail } from "./mailService";
import { certificateReadyMail, reviewReadyMail } from "./mailTemplates";

async function findInternUser(internId: unknown) {
  const intern = await Intern.findById(internId)
    .populate("user", "name email")
    .lean();
  return (
    (intern?.user as unknown as { name: string; email: string } | undefined) ??
    null
  );
}

// tells the intern that a reviewer looked at their work
export async function notifyReviewReady(p: {
  internId: unknown;
  week: number;
  title: string;
  decision: "approved" | "changes_requested";
}) {
  try {
    const user = await findInternUser(p.internId);
    if (!user) return;
    await sendMail(
      reviewReadyMail({
        to: user.email,
        name: user.name,
        week: p.week,
        title: p.title,
        decision: p.decision,
      }),
    );
  } catch (err) {
    console.error("could not notify about the review:", err);
  }
}

// tells the intern that the certificate was made
export async function notifyCertificateReady(internId: unknown, code: string) {
  try {
    const user = await findInternUser(internId);
    if (!user) return;
    await sendMail(
      certificateReadyMail({ to: user.email, name: user.name, code }),
    );
  } catch (err) {
    console.error("could not notify about the certificate:", err);
  }
}
