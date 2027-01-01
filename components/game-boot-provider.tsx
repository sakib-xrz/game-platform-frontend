"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  GameLoadingScreen,
  type LoadingGame,
} from "@/components/game-loading-screen";

export type BootGame = LoadingGame;

type GameBootContextValue = {
  bootGame: BootGame | null;
  showBoot: (game: BootGame) => void;
  hideBoot: () => void;
};

const GameBootContext = createContext<GameBootContextValue | null>(null);

const TARGET_PATH: Record<BootGame, string> = {
  greedy: "/games/greedy",
  "greedy-classic": "/games/greedy-classic",
  "teen-patti": "/games/teen-patti",
  "lucky-77": "/games/lucky-77",
};

function isTargetPath(pathname: string, target: string) {
  return pathname === target || pathname.startsWith(`${target}/`);
}

export function GameBootProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [bootGame, setBootGame] = useState<BootGame | null>(null);
  const originPathRef = useRef<string | null>(null);
  const reachedTargetRef = useRef(false);
  // Each game calls hideBoot once it has a snapshot or a fatal error.
  const hideBoot = useCallback(() => {
    setBootGame(null);
    originPathRef.current = null;
    reachedTargetRef.current = false;
  }, []);

  const showBoot = useCallback((game: BootGame) => {
    originPathRef.current = pathname;
    reachedTargetRef.current = false;
    setBootGame(game);
  }, [pathname]);

  useEffect(() => {
    if (!bootGame) return;

    const target = TARGET_PATH[bootGame];
    if (isTargetPath(pathname, target)) {
      reachedTargetRef.current = true;
      return;
    }

    // Still on the page where the open started (usually "/").
    if (!reachedTargetRef.current && pathname === originPathRef.current) {
      return;
    }

    // The requested game was never reached, or the user navigated away from it.
    // In that case there is no handoff to protect, so remove the takeover now.
    hideBoot();
  }, [bootGame, hideBoot, pathname]);

  const value = useMemo(
    () => ({ bootGame, showBoot, hideBoot }),
    [bootGame, showBoot, hideBoot],
  );

  return (
    <GameBootContext.Provider value={value}>
      {children}
      {bootGame ? <GameLoadingScreen game={bootGame} overlay /> : null}
    </GameBootContext.Provider>
  );
}

export function useGameBoot() {
  const context = useContext(GameBootContext);
  if (!context) {
    throw new Error("useGameBoot must be used within GameBootProvider");
  }
  return context;
}
