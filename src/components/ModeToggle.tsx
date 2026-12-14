import { useAppMode } from "../lib/app-mode";

export function ModeToggle() {
  const { setMode, mode } = useAppMode();

  return (
    <div className="flex items-center gap-1 text-xs whitespace-nowrap">
      <span className="hidden sm:inline text-gray-500">Mode</span>
      <div className="rounded border border-gray-700 bg-gray-900/50 px-1">
        <button
          onClick={() => setMode("consumer")}
          className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
            mode === "consumer"
              ? "bg-gray-800 text-gray-100"
              : "text-gray-400 hover:text-gray-200"
          }`}
        >
          {mode === "consumer" ? "Consumer" : "Consumer"}
        </button>
        <button
          onClick={() => setMode("pro")}
          className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
            mode === "pro"
              ? "bg-gray-800 text-gray-100"
              : "text-gray-400 hover:text-gray-200"
          }`}
        >
          {mode === "pro" ? "Pro" : "Professional"}
        </button>
      </div>
    </div>
  );
}
