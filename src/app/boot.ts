import { applyCssTokens } from "../theme/palette";
import { NO_WEBGL, webglAvailable } from "./webglModel";
import { setItalicText } from "../ui/italics";

/** Replaces the page with a calm message and a Reload button; nothing of the game is left behind. */
function showNoWebgl() {
  applyCssTokens(document.documentElement);
  document.getElementById("app")?.remove();
  document.getElementById("ui")?.remove();
  const wrap = document.createElement("div");
  wrap.setAttribute("role", "alert");
  // Styles are classes in src/theme/styles.css ("No WebGL page").
  wrap.className = "zw-nogl";
  const card = document.createElement("div");
  card.className = "zw-nogl-card";
  const h = document.createElement("h1");
  h.className = "zw-nogl-title";
  setItalicText(h, NO_WEBGL.title);
  const p = document.createElement("p");
  p.className = "zw-nogl-p";
  setItalicText(p, NO_WEBGL.body);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "zw-btn zw-btn--go zw-btn--touch zw-nogl-btn";
  setItalicText(b, NO_WEBGL.reload);
  b.addEventListener("click", () => window.location.reload());
  card.append(h, p, b);
  wrap.append(card);
  document.body.append(wrap);
  b.focus();
}

const probe = document.createElement("canvas");
if (webglAvailable((kind) => probe.getContext(kind))) {
  void import("./main");
} else {
  showNoWebgl();
}
