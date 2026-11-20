import { STORAGE_KEY } from "@/lib/theme";

const script = `(function () {
  try {
    var stored = window.localStorage.getItem("${STORAGE_KEY}");
    var mode = stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var theme = mode === "dark" || (mode === "system" && prefersDark) ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
  } catch (_) {}
})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
