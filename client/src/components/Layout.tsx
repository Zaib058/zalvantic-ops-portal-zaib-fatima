import { useEffect, useState } from "react";
import { getMe, clearToken, type User } from "../api/auth";
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { AnimatePresence } from "motion/react";
import PageTransition from "./PageTransition";

export default function Layout() {
  const [user, setUser] = useState<User | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet();
  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => {
        // token is missing, expired or fake
        clearToken();
        navigate("/login");
      });
  }, [navigate]);

  function handleLogout() {
    clearToken();
    navigate("/login");
  }

  return (
    <div>
      <nav className="nav">
        <strong>Internship Portal</strong>
        <NavLink to="/" end>
          Dashboard
        </NavLink>
        {user?.role === "admin" && (
          <>
            <NavLink to="/interns">Interns</NavLink>
            <NavLink to="/cohorts">Cohorts</NavLink>
            <NavLink to="/tasks">Tasks</NavLink>
            <NavLink to="/audit">Audit</NavLink>
          </>
        )}
        {user?.role === "intern" && (
          <>
            <NavLink to="/my-tasks">My tasks</NavLink>
            <NavLink to="/timeline">Timeline</NavLink>
          </>
        )}{" "}
        {(user?.role === "reviewer" || user?.role === "admin") && (
          <NavLink to="/review">Reviews</NavLink>
        )}
        <button className="link" onClick={handleLogout}>
          Log out
        </button>
      </nav>

      <main className="page">
        <AnimatePresence mode="wait">
          <PageTransition key={location.pathname}>{outlet}</PageTransition>
        </AnimatePresence>
      </main>
    </div>
  );
}
