import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import {
  OperationsDeskSection,
  OperationsPortalPage,
} from "./pages/adsgamon-operations/OperationsPortalPage.tsx";
import { MarketplacePage } from "./pages/marketplace/MarketplacePage.tsx";
import { AdminPortalPage } from "./pages/admin/AdminPortalPage.tsx";
import { AdministratorPortalPage } from "./pages/administrator/AdministratorPortalPage.tsx";
import { ManagerPortalPage } from "./pages/manager/ManagerPortalPage.tsx";
import { MovieHubAdminPortalPage } from "./pages/adsmoviehub-admin/MovieHubAdminPortalPage.tsx";
import { HearMusicAdminPortalPage } from "./pages/adshearmusic-admin/HearMusicAdminPortalPage.tsx";
import { GamesAdminPortalPage } from "./pages/adsgamon-games-admin/GamesAdminPortalPage.tsx";
import { MultiplayerAdminPortalPage } from "./pages/adsgamon-multiplayer-admin/MultiplayerAdminPortalPage.tsx";
import { CasinoAdminPortalPage } from "./pages/adsgamon-casino-admin/CasinoAdminPortalPage.tsx";
import { CasinoLobby } from "./pages/CasinoLobby.tsx";
import { RewardsExpressHub } from "./components/earnings/RewardsExpressHub.tsx";
import { FirebaseProvider } from "./lib/FirebaseContext.tsx";
import { isPublicFrontendOnlyHost, isRestrictedBackendPath } from "./utils/hostMode.ts";
import { goBackPage, navigateToPath } from "./utils/navigation.ts";
import "./index.css";

type ParsedRoute =
  | { view: "HOME" }
  | { view: "MARKETPLACE" }
  | { view: "ADMIN"; redirectFromLegacy?: boolean }
  | { view: "ADMINISTRATOR_PORTAL" }
  | { view: "MANAGER_PORTAL" }
  | { view: "MOVIEHUB_ADMIN" }
  | { view: "HEARMUSIC_ADMIN" }
  | { view: "GAMES_ADMIN" }
  | { view: "MULTIPLAYER_ADMIN" }
  | { view: "CASINO_ADMIN" }
  | { view: "CASINO" }
  | { view: "REWARDS" }
  | { view: "OPERATIONS"; section: OperationsDeskSection };

function parseAppRoute(pathname: string): ParsedRoute {
  const clean = pathname.toLowerCase();
  if (/^\/(casino-admin|adsgamon-casino-admin)(\/|$)/.test(clean)) {
    return { view: "CASINO_ADMIN" };
  }
  if (/^\/casino(\/|$)/.test(clean)) {
    return { view: "CASINO" };
  }
  if (/^\/(rewards|earnings)(\/|$)/.test(clean)) {
    return { view: "REWARDS" };
  }
  if (/^\/(multiplayer-admin|adsgamon-multiplayer-admin)(\/|$)/.test(clean)) {
    return { view: "MULTIPLAYER_ADMIN" };
  }
  if (/^\/(games-admin|adsgamon-games-admin)(\/|$)/.test(clean)) {
    return { view: "GAMES_ADMIN" };
  }
  if (/^\/(moviehub-admin|adsmoviehub-admin)(\/|$)/.test(clean)) {
    return { view: "MOVIEHUB_ADMIN" };
  }
  if (/^\/(hearmusic-admin|adshearmusic-admin)(\/|$)/.test(clean)) {
    return { view: "HEARMUSIC_ADMIN" };
  }
  if (/^\/(administrator-panel|administrator)(\/|$)/.test(clean)) {
    return { view: "ADMINISTRATOR_PORTAL" };
  }
  if (/^\/(manager-panel|manager)(\/|$)/.test(clean)) {
    return { view: "MANAGER_PORTAL" };
  }
  if (/^\/admin(\/|$)/.test(clean)) {
    return { view: "ADMIN" };
  }
  if (/^\/(operations|adsgamon-operations)(\/|$)/.test(clean)) {
    if (clean.includes("/admin") || clean.includes("/risk")) {
      return { view: "ADMIN", redirectFromLegacy: true };
    }
    if (clean.includes("/vouchers")) return { view: "OPERATIONS", section: "VOUCHERS" };
    if (clean.includes("/agent")) return { view: "OPERATIONS", section: "AGENT" };
    return { view: "OPERATIONS", section: "SHOP" };
  }
  if (/^\/marketplace(\/|$)/.test(clean)) {
    return { view: "MARKETPLACE" };
  }
  return { view: "HOME" };
}

const AUTH_TOKEN_KEY = "adslivetv_auth_token";

function readStoredAuthToken(): string | null {
  try {
    const val = window.localStorage.getItem(AUTH_TOKEN_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function RootRouter() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [authToken, setAuthTokenState] = useState<string | null>(() => readStoredAuthToken());

  const setAuthToken = (next: string | null) => {
    setAuthTokenState(next);
    try {
      if (next) {
        window.localStorage.setItem(AUTH_TOKEN_KEY, next);
      } else {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
      }
    } catch {
      // ignore storage failure
    }
  };

  useEffect(() => {
    const token = readStoredAuthToken();
    if (!token) return;
    let cancelled = false;
    fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!cancelled && res.status === 401) {
          setAuthToken(null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const frontendOnlyHost = isPublicFrontendOnlyHost();
  const isBlockedOnPublicHost = frontendOnlyHost && isRestrictedBackendPath(pathname);
  const route: ParsedRoute = isBlockedOnPublicHost ? { view: "HOME" } : parseAppRoute(pathname);

  useEffect(() => {
    if (isBlockedOnPublicHost) {
      window.history.replaceState({}, "", "/");
      setPathname("/");
      return;
    }
    if (route.view === "ADMIN" && route.redirectFromLegacy) {
      window.history.replaceState({}, "", "/admin");
      setPathname("/admin");
    }
  }, [isBlockedOnPublicHost, route]);

  if (route.view === "CASINO_ADMIN") {
    return <CasinoAdminPortalPage />;
  }

  if (route.view === "CASINO") {
    return <CasinoLobby authToken={authToken} onWalletUpdated={() => {}} />;
  }

  if (route.view === "REWARDS") {
    return (
      <RewardsExpressHub
        authToken={authToken}
        standalone
        onBack={() => goBackPage("/")}
        onRequireAuth={() => navigateToPath("/")}
        onOpenSection={() => navigateToPath("/")}
      />
    );
  }

  if (route.view === "MULTIPLAYER_ADMIN") {
    return <MultiplayerAdminPortalPage />;
  }

  if (route.view === "GAMES_ADMIN") {
    return <GamesAdminPortalPage />;
  }

  if (route.view === "MOVIEHUB_ADMIN") {
    return <MovieHubAdminPortalPage />;
  }

  if (route.view === "HEARMUSIC_ADMIN") {
    return <HearMusicAdminPortalPage />;
  }

  if (route.view === "ADMINISTRATOR_PORTAL") {
    return (
      <AdministratorPortalPage
        authToken={authToken}
        onNavigateHome={() => navigateToPath("/")}
      />
    );
  }

  if (route.view === "MANAGER_PORTAL") {
    return (
      <ManagerPortalPage
        authToken={authToken}
        onNavigateHome={() => navigateToPath("/")}
      />
    );
  }

  if (route.view === "ADMIN") {
    return <AdminPortalPage />;
  }

  if (route.view === "MARKETPLACE") {
    return <MarketplacePage authToken={authToken} onBack={() => goBackPage("/")} />;
  }

  if (route.view === "OPERATIONS") {
    return (
      <OperationsPortalPage
        authToken={authToken}
        initialSection={route.section}
        onNavigateHome={() => navigateToPath("/")}
      />
    );
  }

  return <App authToken={authToken} onAuthTokenChange={setAuthToken} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FirebaseProvider>
      <RootRouter />
    </FirebaseProvider>
  </StrictMode>
);
