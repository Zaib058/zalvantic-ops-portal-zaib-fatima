import nodemailer, { Transporter } from "nodemailer";

export type Mail = { to: string; subject: string; html: string; text: string };

// in the tests no mail is sent, every mail is kept in this list instead
export const outbox: (Mail & { sentAt: Date })[] = [];

let transporter: Transporter | null = null;
let usingEthereal = false;

async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;

  if (process.env.SMTP_HOST) {
    // smtp settings from .env, for example the ones from your Ethereal account
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  } else {
    // nothing in .env: make a free Ethereal test account.
    // Nobody receives these mails, but the console prints a link to read each one.
    const account = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
    usingEthereal = true;
    console.log(
      "mail: using a free Ethereal test account (" + account.user + ")",
    );
  }
  return transporter;
}

// a problem with the mail must never break the request that started it,
// so this never throws
export async function sendMail(mail: Mail): Promise<void> {
  try {
    if (process.env.NODE_ENV === "test") {
      // nodemailer builds the message but sends it nowhere
      const t = nodemailer.createTransport({ jsonTransport: true });
      await t.sendMail({ from: from(), ...mail });
      outbox.push({ ...mail, sentAt: new Date() });
      return;
    }

    const t = await getTransporter();
    const info = await t.sendMail({ from: from(), ...mail });
    // only mails sent through an Ethereal account have a preview link
    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) {
      console.log("mail preview for " + mail.to + ": " + preview);
    }
  } catch (err) {
    console.error("could not send mail:", err);
  }
}

function from() {
  return process.env.MAIL_FROM || "Zalvantic Portal <no-reply@zalvantic.test>";
}
