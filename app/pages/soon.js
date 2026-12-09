import { el, icon } from "../ui/dom.js";

// "Coming soon..." placeholder page (Games, Movies): big shimmering blue italic text over the scene.
export function soonPage(title, iconName) {
  return {
    mount(container) {
      const page = el("div", "soon", { "data-page": title.toLowerCase() });
      const badge = el("span", "soon-badge");
      badge.append(icon(iconName, 22));
      page.append(badge, el("h1", "soon-text", { text: "Coming soon..." }), el("p", "soon-sub", { text: title }));
      container.append(page);
      return { title, unmount() { page.remove(); } };
    },
  };
}
