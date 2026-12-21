import { Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import InternsPage from "./pages/InternsPage";
import ImportPage from "./pages/ImportPage";
import CohortsPage from "./pages/CohortsPage";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import TasksPage from "./pages/TasksPage";
import MyTasksPage from "./pages/MyTasksPage";
import ReviewQueuePage from "./pages/ReviewQueuePage";
import ReviewPage from "./pages/ReviewPage";
import TimelinePage from "./pages/TimelinePage";
import VerifyPage from "./pages/VerifyPage";
import AuditPage from "./pages/AuditPage";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* public: no login needed */}
      <Route path="/verify/:code" element={<VerifyPage />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/interns" element={<InternsPage />} />
        <Route path="/interns/import" element={<ImportPage />} />
        <Route path="/cohorts" element={<CohortsPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/my-tasks" element={<MyTasksPage />} />
        <Route path="/review" element={<ReviewQueuePage />} />
        <Route path="/review/:id" element={<ReviewPage />} />
        <Route path="/timeline" element={<TimelinePage />} />
        <Route path="/audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
