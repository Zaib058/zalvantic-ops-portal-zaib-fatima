import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "motion/react";
import { verifyCertificate, type VerifyResult } from "../api/certificates";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; result: VerifyResult };

// a circle and a tick that draw themselves
function Tick() {
  return (
    <motion.svg
      viewBox="0 0 52 52"
      className="verify-icon ok"
      aria-hidden="true"
    >
      <motion.circle
        cx="26"
        cy="26"
        r="23"
        fill="none"
        strokeWidth="3"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
      <motion.path
        d="M15 27l8 8 14-16"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.5, duration: 0.4, ease: "easeOut" }}
      />
    </motion.svg>
  );
}

// a circle and a cross, and the cross shakes once
function Cross() {
  return (
    <motion.svg
      viewBox="0 0 52 52"
      className="verify-icon bad"
      aria-hidden="true"
      animate={{ x: [0, -8, 8, -6, 6, 0] }}
      transition={{ delay: 0.7, duration: 0.5 }}
    >
      <motion.circle
        cx="26"
        cy="26"
        r="23"
        fill="none"
        strokeWidth="3"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
      <motion.path
        d="M18 18l16 16M34 18L18 34"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.5, duration: 0.35, ease: "easeOut" }}
      />
    </motion.svg>
  );
}

// the public page: nobody has to log in to see it
export default function VerifyPage() {
  const { code = "" } = useParams();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    verifyCertificate(code)
      .then((result) => !cancelled && setState({ status: "done", result }))
      .catch(
        (err) =>
          !cancelled && setState({ status: "error", message: err.message }),
      );
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <div className="verify-wrap">
      <div className="verify-brand">
        <span className="verify-dot" /> Zalvantic
      </div>

      <motion.div
        className="verify-card"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        {state.status === "loading" && (
          <div aria-busy="true" aria-label="Checking the certificate">
            <div className="verify-spinner" />
            <p className="verify-muted">Checking this certificate...</p>
          </div>
        )}

        {state.status === "error" && (
          <>
            <h1>Something went wrong</h1>
            <p className="verify-muted">{state.message}</p>
            <button className="button" onClick={() => location.reload()}>
              Try again
            </button>
          </>
        )}

        {state.status === "done" && state.result.valid && (
          <>
            <Tick />
            <motion.span
              className="verify-badge"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.9 }}
            >
              Verified certificate
            </motion.span>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1, duration: 0.4 }}
            >
              <p className="verify-muted">This certifies that</p>
              <h1 className="verify-name">{state.result.holder}</h1>
              <p className="verify-muted">
                completed the Zalvantic Internship Programme in
              </p>
              <p className="verify-domain">{state.result.domain}</p>
              <p className="verify-date">
                Issued on{" "}
                {new Date(state.result.issuedAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </motion.div>
          </>
        )}

        {state.status === "done" && !state.result.valid && (
          <>
            <Cross />
            <h1>Certificate not found</h1>
            <p className="verify-muted">
              We have no certificate with this code. Check the code or the QR
              code and try again.
            </p>
          </>
        )}

        <p className="verify-code">Code: {code}</p>
      </motion.div>

      <Link to="/login" className="verify-link">
        Zalvantic Internship Portal
      </Link>
    </div>
  );
}
