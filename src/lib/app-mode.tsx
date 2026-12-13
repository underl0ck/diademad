import { createContext, useCallback, useContext, useEffect, useState } from "react";

type AppMode = "consumer" | "pro";

const MODE_KEY = "mode";
const STORAGE_KEY = "diademad:mode";

interface AppModeContextType {
  isPro: boolean;
  setMode: (mode: AppMode) => void;
  mode: AppMode;
}

const AppModeContext = createContext<AppModeContextType | undefined>(undefined);

export function AppModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<AppMode>("consumer");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlMode = params.get(MODE_KEY) as AppMode | null;
    if (urlMode === "pro" || urlMode === "consumer") {
      setModeState(urlMode);
      return;
    }
    const stored = localStorage.getItem(STORAGE_KEY) as AppMode | null;
    if (stored === "pro" || stored === "consumer") {
      setModeState(stored);
    }
  }, []);

  const setMode = useCallback((next: AppMode) => {
    setModeState(next);
    localStorage.setItem(STORAGE_KEY, next);
    const params = new URLSearchParams(window.location.search);
    params.set(MODE_KEY, next);
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}?${params.toString()}`,
    );
  }, []);

  return (
    <AppModeContext.Provider value={{ isPro: mode === "pro", setMode, mode }}>
      {children}
    </AppModeContext.Provider>
  );
}

export function useAppMode(): AppModeContextType {
  const context = useContext(AppModeContext);
  if (context === undefined) {
    throw new Error("useAppMode must be used within an AppModeProvider");
  }
  return context;
}
