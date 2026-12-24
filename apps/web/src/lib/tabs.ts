/** Whether `pathname` is in the tab at `path`: home only on "/" itself, the others for everything under them. */
export const isTabActive = (path: string, pathname: string) => (path === "/" ? pathname === "/" : pathname.startsWith(path));

/** Whether `pathname` is a tab's own page (nothing is "behind" it, so the bar shows no back button). */
export const isTabPage = (tabs: { path: string }[], pathname: string) => {
  const bare = (p: string) => p.replace(/\/$/, "");
  return tabs.some((tab) => bare(tab.path) === bare(pathname));
};

/** `?next=` for the login and register links: after signing in the visitor comes back to where they were (those pages excepted). */
export const nextQuery = (pathname: string) => (/\/(login|register)(\/|$)/.test(pathname) ? "" : `?next=${encodeURIComponent(pathname)}`);
