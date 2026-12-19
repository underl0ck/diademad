import { useAppMode } from "../lib/app-mode";

export function ModeToggle() {
  const { setMode, mode } = useAppMode();

  return (
    <div className="flex items-center gap-1 text-xs whitespace-nowrap">
      <span className="hidden sm:inline text-gray-500">Mode</span>
      <div className="rounded border border-gray-700 bg-gray-900/50 px-1">
        <button
          onClick={() => setMode("consumer")}
          aria-label="Consumer mode"
          title="Consumer"
          className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors duration-150 ${
            mode === "consumer"
              ? "bg-gray-700 font-semibold text-white"
              : "text-gray-500 hover:text-gray-300"
          }`}
        >
          Consumer
        </button>
        <button
          onClick={() => setMode("pro")}
          aria-label="Pro mode"
          title="Professional"
          className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors duration-150 ${
            mode === "pro"
              ? "bg-gray-700 font-semibold text-white"
              : "text-gray-500 hover:text-gray-300"
          }`}
        >
          <span className="hidden sm:inline">Professional</span>
          <span className="sm:hidden">Pro</span>
        </button>
      </div>
    </div>
  );
}
