const APP_NAV_HISTORY: string[] = [];

export function navigateToPath(targetPath: string) {
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === targetPath) return;
  APP_NAV_HISTORY.push(current);
  if (APP_NAV_HISTORY.length > 40) {
    APP_NAV_HISTORY.shift();
  }
  window.history.pushState({}, "", targetPath);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function goBackPage(fallbackPath = "/") {
  if (APP_NAV_HISTORY.length > 0) {
    const prev = APP_NAV_HISTORY.pop() || fallbackPath;
    window.history.pushState({}, "", prev);
    window.dispatchEvent(new PopStateEvent("popstate"));
    return;
  }
  if (window.history.length > 1 && window.location.pathname !== fallbackPath) {
    window.history.back();
    return;
  }
  window.history.pushState({}, "", fallbackPath);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function hasPreviousAppRoute(): boolean {
  return APP_NAV_HISTORY.length > 0 || window.location.pathname !== "/";
}
