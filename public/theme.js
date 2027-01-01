// Applies light or dark before the first paint, so the page never flashes in the other one. Material UI takes over once
// the app has loaded: it reads the same saved choice and sets the same attribute.
/* global document, getComputedStyle, localStorage, matchMedia, MutationObserver */
(() => {
  const root = document.documentElement;
  const savedMode = () => {
    try {
      return localStorage.getItem("mui-mode");
    } catch {
      return null;
    }
  };
  const mode = savedMode();
  const isDark = mode === "dark" || (mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.setAttribute("data-theme", isDark ? "dark" : "light");

  // The bars around the page take the colour of the page itself, now and whenever the choice changes.
  const colorBars = () => document.querySelector('meta[name="theme-color"]').setAttribute("content", getComputedStyle(root).backgroundColor);
  colorBars();
  new MutationObserver(colorBars).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
})();
