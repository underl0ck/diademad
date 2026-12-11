import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Landing from "./pages/Landing";
import SymbolPage from "./pages/SymbolPage";

const MethodologyPage = lazy(() => import("./pages/MethodologyPage"));

export default function App() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-gray-400">Loading…</div>}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/symbol/:ticker" element={<SymbolPage />} />
        <Route path="/methodology" element={<MethodologyPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
