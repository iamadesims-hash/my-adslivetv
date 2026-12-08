import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import {
  OperationsDeskSection,
  OperationsPortalPage,
} from "./pages/adsgamon-operations/OperationsPortalPage.tsx";
import "./index.css";

function parseOperationsPath(pathname: string): { isOperations: boolean; section: OperationsDeskSection } {
  const clean = pathname.toLowerCase();
  if (/^\/(operations|adsgamon-operations)(\/|$)/.test(clean)) {
    if (clean.includes("/agent")) return { isOperations: true, section: "AGENT" };
    if (clean.includes("/admin") || clean.includes("/risk")) return { isOperations: true, section: "ADMIN" };
    return { isOperations: true, section: "SHOP" };
  }
  return { isOperations: false, section: "SHOP" };
}

function RootRouter() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const route = parseOperationsPath(pathname);

  if (route.isOperations) {
    return (
      <OperationsPortalPage
        initialSection={route.section}
        onNavigateHome={() => {
          window.history.pushState({}, "", "/");
          window.dispatchEvent(new PopStateEvent("popstate"));
        }}
      />
    );
  }

  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>
);
