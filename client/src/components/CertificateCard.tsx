import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  downloadMyCertificate,
  getMyCertificate,
  type MyCertificate,
} from "../api/certificates";

// the intern's progress towards the certificate, and the certificate itself
export default function CertificateCard() {
  const [data, setData] = useState<MyCertificate | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getMyCertificate()
      .then(setData)
      .catch(() => {}); // no intern profile or not logged in: show nothing
  }, []);

  if (!data) return null;

  const { required, approved, certificate } = data;

  async function handleDownload() {
    setError("");
    setBusy(true);
    try {
      await downloadMyCertificate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!certificate) return;
    try {
      await navigator.clipboard.writeText(
        window.location.origin + "/verify/" + certificate.code,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the link");
    }
  }

  return (
    <motion.div
      className={"card cert-card" + (certificate ? " ready" : "")}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
    >
      <div className="row between">
        <h2>
          {certificate ? "Your certificate is ready" : "Your certificate"}
        </h2>
        <span className="chip">
          {approved} / {required} approved
        </span>
      </div>

      <div
        className="segments"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={required}
        aria-valuenow={approved}
      >
        {Array.from({ length: required }, (_, i) => (
          <div className="segment" key={i}>
            <motion.div
              className="segment-fill"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: i < approved ? 1 : 0 }}
              transition={{
                delay: 0.2 + i * 0.07,
                duration: 0.35,
                ease: "easeOut",
              }}
            />
          </div>
        ))}
      </div>

      {certificate ? (
        <>
          <p className="muted">
            Issued on{" "}
            {new Date(certificate.issuedAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            . Anyone with the QR code or the link can check that it is real.
          </p>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button className="button" onClick={handleDownload} disabled={busy}>
              {busy ? "Preparing..." : "Download PDF"}
            </button>
            <button className="button secondary" onClick={handleCopy}>
              {copied ? "Link copied" : "Copy verify link"}
            </button>
            <a
              className="button secondary"
              href={"/verify/" + certificate.code}
              target="_blank"
              rel="noreferrer noopener"
            >
              Open verify page
            </a>
          </div>
        </>
      ) : (
        <p className="muted">
          {required - approved} more approved{" "}
          {required - approved === 1 ? "task" : "tasks"} and your certificate is
          made automatically.
        </p>
      )}

      {error && <p className="error">{error}</p>}
    </motion.div>
  );
}
