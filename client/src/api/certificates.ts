import { request } from "./request";
import { getToken } from "./auth";

export type MyCertificate = {
  required: number;
  approved: number;
  certificate: { code: string; issuedAt: string } | null;
};

export type VerifyResult =
  | { valid: true; holder: string; domain: string; issuedAt: string }
  | { valid: false };

export function getMyCertificate() {
  return request<MyCertificate>("/api/certificates/mine");
}

// the pdf is a file, not json, so it has its own fetch and the browser saves it
export async function downloadMyCertificate() {
  const res = await fetch("/api/certificates/mine/pdf", {
    headers: { Authorization: "Bearer " + getToken() },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || "Could not download the certificate");
  }

  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "zalvantic-certificate.pdf";
  link.click();
  URL.revokeObjectURL(url);
}

// public: no token, anybody with the code can check it
export async function verifyCertificate(code: string): Promise<VerifyResult> {
  const res = await fetch("/api/verify/" + encodeURIComponent(code));
  if (res.status === 404) return { valid: false };
  if (!res.ok)
    throw new Error("Could not check the certificate, please try again");
  return res.json();
}
