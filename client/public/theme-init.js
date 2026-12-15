// Aplica el tema guardado ANTES de pintar la página (evita el parpadeo claro/oscuro).
(function () {
  try {
    var t = localStorage.getItem("vk-theme") || "system";
    var dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var r = document.documentElement;
    r.setAttribute("data-theme", dark ? "dark" : "light");
    r.style.colorScheme = dark ? "dark" : "light";
  } catch (e) {}
})();
