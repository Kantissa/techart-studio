/* ═══════════════════════════════════════════════════════════════
   TechArt Studio — Branding & affiches : un visuel par arrêt
   - Section épinglée (pin) ; chaque étape de défilement amène le
     visuel suivant au centre, et le snap s'arrête sur lui (labels).
   - Ordinateur : la rangée glisse à l'horizontale.
   - Mobile (≤ 768 px) : même comportement, à la verticale.
   - « Réduire les animations » : pas de snap, défilement direct.
   Sans GSAP, la rangée reste défilable avec scroll-snap CSS.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  const section = document.getElementById("branding");
  if (!section || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const viewport = section.querySelector(".br-viewport");
  const track = section.querySelector(".br-track");
  const slides = Array.from(track.children);
  const count = slides.length;
  const current = section.querySelector("[data-br-current]");
  const total = section.querySelector("[data-br-total]");
  if (count < 2) return;

  const MOBILE_QUERY = "(max-width: 768px)";
  const STEP = 0.8; // hauteur d'écran de défilement par visuel
  const pad = (n) => String(n).padStart(2, "0");

  total.textContent = pad(count);
  section.classList.add("br-pinned");

  let active = -1;
  function setActive(i) {
    if (i === active) return;
    active = i;
    slides.forEach((s, k) => s.classList.toggle("is-active", k === i));
    current.textContent = pad(i + 1);
  }
  setActive(0);

  // Charge toutes les images un peu avant l'arrivée de la section.
  ScrollTrigger.create({
    trigger: section,
    start: "top 250%",
    once: true,
    onEnter: () => slides.forEach((s) => s.querySelector("img").setAttribute("loading", "eager")),
  });

  let reel = null;
  const mm = gsap.matchMedia();

  mm.add(
    {
      mobile: MOBILE_QUERY,
      desktop: "(min-width: 769px)",
      reduce: "(prefers-reduced-motion: reduce)",
    },
    (ctx) => {
      const { mobile, reduce } = ctx.conditions;
      const prop = mobile ? "y" : "x";

      // Décalage de la rangée qui place le centre du visuel i au centre de la fenêtre.
      const offset = (i) => {
        const s = slides[i];
        return mobile
          ? viewport.clientHeight / 2 - (s.offsetTop + s.offsetHeight / 2)
          : viewport.clientWidth / 2 - (s.offsetLeft + s.offsetWidth / 2);
      };

      reel = gsap.timeline({
        defaults: { ease: "none", duration: 1 },
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: () => "+=" + window.innerHeight * STEP * (count - 1),
          pin: true,
          scrub: reduce ? true : 0.3,
          snap: reduce
            ? false
            : // inertia: false — un saut rapide (molette, clavier) ne fait pas filer plusieurs visuels.
              { snapTo: "labels", inertia: false, duration: 0.4, delay: 0.05, ease: "power2.inOut" },
          invalidateOnRefresh: true,
          onUpdate: (self) => setActive(Math.round(self.progress * (count - 1))),
        },
      });

      reel.addLabel("v1", 0);
      reel.fromTo(track, { [prop]: () => offset(0) }, { [prop]: () => offset(1) });
      reel.addLabel("v2");
      for (let i = 2; i < count; i++) {
        reel.to(track, { [prop]: () => offset(i) });
        reel.addLabel("v" + (i + 1));
      }

      return () => {
        reel = null;
        gsap.set(track, { clearProps: "transform" });
      };
    },
  );

  // Clavier : un lien qui prend le focus amène la page sur son arrêt.
  track.addEventListener("focusin", (e) => {
    const i = slides.findIndex((s) => s.contains(e.target));
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
    if (i < 0 || !reel || !reel.scrollTrigger) return;
    window.scrollTo(0, reel.scrollTrigger.labelToScroll("v" + (i + 1)));
  });
})();
