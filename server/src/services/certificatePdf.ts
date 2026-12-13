import PDFDocument from "pdfkit";
import QRCode from "qrcode";

export type CertificateData = {
  holder: string;
  domain: string;
  issuedAt: Date;
  code: string;
  verifyUrl: string;
};

// the address the QR code points to, for example http://localhost:5173/verify/abc
export function buildVerifyUrl(code: string) {
  const base = (process.env.CLIENT_URL || "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  return `${base}/verify/${encodeURIComponent(code)}`;
}

const NAVY = "#061a1c";
const GREEN = "#12b886";
const GREEN_DARK = "#0b7a5a";
const TEXT = "#14231f";
const MUTED = "#62736d";

export async function buildCertificatePdf(
  data: CertificateData,
): Promise<Buffer> {
  const qr = await QRCode.toBuffer(data.verifyUrl, {
    width: 360,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 0,
    info: {
      Title: `Internship certificate, ${data.holder}`,
      Author: "Zalvantic",
      Subject: "Zalvantic Internship Programme certificate",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const W = doc.page.width; // 841.89
  const H = doc.page.height; // 595.28
  const date = data.issuedAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // the dark side band
  doc.rect(0, 0, 190, H).fill(NAVY);
  doc.roundedRect(40, 44, 34, 34, 8).fill(GREEN);
  doc
    .fillColor(NAVY)
    .font("Helvetica-Bold")
    .fontSize(22)
    .text("Z", 40, 51, { width: 34, align: "center" });
  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(13)
    .text("ZALVANTIC", 40, 94, { characterSpacing: 2.5 });
  doc
    .fillColor("#9fb5b0")
    .font("Helvetica")
    .fontSize(8)
    .text("BUILDING WHAT'S NEXT.", 40, 112, { characterSpacing: 1.2 });
  doc
    .fillColor("#9fb5b0")
    .font("Helvetica")
    .fontSize(9)
    .text("Internship Programme", 40, H - 80, { width: 120 });
  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(11)
    .text("8 weeks", 40, H - 64, { width: 120 });

  // thin green line between the band and the page
  doc.rect(190, 0, 5, H).fill(GREEN);

  // main text
  const left = 250;
  const width = W - left - 60;
  doc
    .fillColor(GREEN_DARK)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text("CERTIFICATE OF COMPLETION", left, 70, {
      width,
      characterSpacing: 3,
    });

  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(13)
    .text("This certifies that", left, 130, { width });

  // the name gets smaller when it is long, so it always fits on one line
  const nameSize = data.holder.length > 28 ? 30 : 40;
  doc
    .fillColor(TEXT)
    .font("Helvetica-Bold")
    .fontSize(nameSize)
    .text(data.holder, left, 158, { width, lineBreak: false, ellipsis: true });
  doc
    .moveTo(left, 214)
    .lineTo(left + 130, 214)
    .lineWidth(3)
    .strokeColor(GREEN)
    .stroke();

  doc
    .fillColor(TEXT)
    .font("Helvetica")
    .fontSize(14)
    .text(
      "has successfully completed all eight weekly tasks of the Zalvantic Internship Programme, each one reviewed and approved, in the domain of",
      left,
      240,
      { width, lineGap: 4 },
    );
  doc
    .fillColor(GREEN_DARK)
    .font("Helvetica-Bold")
    .fontSize(22)
    .text(data.domain, left, 308, { width, lineBreak: false, ellipsis: true });

  // date and code
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(9)
    .text("ISSUED ON", left, 400, { characterSpacing: 1.5 });
  doc.fillColor(TEXT).font("Helvetica-Bold").fontSize(14).text(date, left, 416);

  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(9)
    .text("CERTIFICATE CODE", left, 460, { characterSpacing: 1.5 });
  doc
    .fillColor(TEXT)
    .font("Courier")
    .fontSize(9.5)
    .text(data.code, left, 476, { width: 330 });

  // the QR code with its caption
  const qrSize = 104;
  const qrX = W - 60 - qrSize;
  const qrY = H - 60 - qrSize - 34;
  doc
    .roundedRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 8)
    .lineWidth(1)
    .strokeColor("#dce6e2")
    .stroke();
  doc.image(qr, qrX, qrY, { width: qrSize });
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(8)
    .text("Scan to verify this certificate", qrX - 30, qrY + qrSize + 16, {
      width: qrSize + 60,
      align: "center",
    });

  doc.end();
  return finished;
}
