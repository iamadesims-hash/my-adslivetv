import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import {
  OperationsDeskSection,
  OperationsPortalPage,
} from "./pages/adsgamon-operations/OperationsPortalPage.tsx";
import { MarketplacePage } from "./pages/marketplace/MarketplacePage.tsx";
import { AdminPortalPage } from "./pages/admin/AdminPortalPage.tsx";
import { MovieHubAdminPortalPage } from "./pages/adsmoviehub-admin/MovieHubAdminPortalPage.tsx";
import { goBackPage, navigateToPath } from "./utils/navigation.ts";
import "./index.css";

type ParsedRoute =
  | { view: "HOME" }
  | { view: "MARKETPLACE" }
  | { view: "ADMIN"; redirectFromLegacy?: boolean }
  | { view: "MOVIEHUB_ADMIN" }
  | { view: "OPERATIONS"; section: OperationsDeskSection };

function parseAppRoute(pathname: string): ParsedRoute {
  const clean = pathname.toLowerCase();
  if (/^\/(moviehub-admin|adsmoviehub-admin)(\/|$)/.test(clean)) {
    return { view: "MOVIEHUB_ADMIN" };
  }
  if (/^\/admin(\/|$)/.test(clean)) {
    return { view: "ADMIN" };
  }
  if (/^\/(operations|adsgamon-operations)(\/|$)/.test(clean)) {
    if (clean.includes("/admin") || clean.includes("/risk")) {
      return { view: "ADMIN", redirectFromLegacy: true };
    }
    if (clean.includes("/agent")) return { view: "OPERATIONS", section: "AGENT" };
    return { view: "OPERATIONS", section: "SHOP" };
  }
  if (/^\/marketplace(\/|$)/.test(clean)) {
    return { view: "MARKETPLACE" };
  }
  return { view: "HOME" };
}

function RootRouter() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [authToken, setAuthToken] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const route = parseAppRoute(pathname);

  useEffect(() => {
    if (route.view === "ADMIN" && route.redirectFromLegacy) {
      window.history.replaceState({}, "", "/admin");
      setPathname("/admin");
    }
  }, [route]);

  if (route.view === "MOVIEHUB_ADMIN") {
    return <MovieHubAdminPortalPage />;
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
        initialSection={route.section}
        onNavigateHome={() => navigateToPath("/")}
      />
    );
  }

  return <App authToken={authToken} onAuthTokenChange={setAuthToken} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>
);
