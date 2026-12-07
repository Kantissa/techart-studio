/* ═══════════════════════════════════════════════════════════════
   TechArt Studio — Hero vidéo au défilement (accueil)
   Images WebP dessinées dans un <canvas>, pilotées par GSAP ScrollTrigger.
   - Ordinateur : section épinglée (pin), scrub lissé (1 s) sur 9 hauteurs d'écran.
   - Mobile : canvas pleine largeur sans pin ; une image sur deux ;
     image fixe si la connexion est lente ou le chargement trop long.
   - prefers-reduced-motion : image fixe uniquement.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  const hero = document.getElementById("hero");
  const canvas = document.getElementById("scroll-canvas");
  if (!hero || !canvas) return;

  const COUNT = parseInt(canvas.dataset.frames, 10) || 1;
  const MOBILE_QUERY = "(max-width: 768px)";
  const MOBILE_TIMEOUT_MS = 6000;
  const PARALLEL_LOADS = 6;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia(MOBILE_QUERY).matches;
  const conn = navigator.connection || {};
  const slowNetwork = !!conn.saveData || /2g|3g/.test(conn.effectiveType || "");

  function goStatic() {
    hero.classList.add("is-static");
  }

  if (reduce || !window.gsap || !window.ScrollTrigger || (isMobile && slowNetwork)) {
    goStatic();
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  const frameSrc = (i) => `assets/scroll/frame_${String(i + 1).padStart(3, "0")}.webp`;
  const ctx = canvas.getContext("2d");
  const frames = new Array(COUNT);
  let current = 0;
  let drawn = null;
  let aborted = false;

  /* ── Dessin ──────────────────────────────────────────────────── */
  function nearestLoaded(i) {
    for (let d = 0; d < COUNT; d++) {
      if (frames[i - d]) return frames[i - d];
      if (frames[i + d]) return frames[i + d];
    }
    return null;
  }

  function draw(i, force) {
    const img = nearestLoaded(i);
    if (!img || (img === drawn && !force)) return;
    drawn = img;
    const cw = canvas.width;
    const ch = canvas.height;
    const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    ctx.imageSmoothingQuality = "high";
    draw(current, true);
    placeLinks();
  }

  /* ── Zones cliquables sur la vidéo ────────────────────────────
     En pixels de l'image 1280×720 : [x, y, largeur, hauteur].
     Clé = index de l'image en partant de 0 (frame_066 = 65).
     Position k du tableau = k-ième lien .sh-link du HTML :
     0 et 1 = les 2 sites (images 66 à 68), 2 = bouton « Écrivez-nous » (images 84 à 90). */
  const FRAME_W = 1280;
  const FRAME_H = 720;
  const SITE_SPOTS = {
    65: [[139, 242, 547, 326], [726, 242, 547, 326]],
    66: [[57, 242, 546, 326], [643, 242, 547, 326]],
    67: [[46, 240, 547, 326], [633, 240, 547, 326]],
  };
  const CTA_BOX = [510, 383, 259, 68];
  for (let i = 83; i < COUNT; i++) SITE_SPOTS[i] = [null, null, CTA_BOX];
  const siteLinks = Array.from(hero.querySelectorAll(".sh-link"));

  function placeLinks() {
    const spots = SITE_SPOTS[current];
    const r = canvas.getBoundingClientRect();
    const s = Math.max(r.width / FRAME_W, r.height / FRAME_H);
    const ox = (r.width - FRAME_W * s) / 2;
    const oy = (r.height - FRAME_H * s) / 2;
    siteLinks.forEach((a, k) => {
      const box = spots && spots[k];
      a.classList.toggle("is-on", !!box);
      if (!box) return;
      a.style.left = `${ox + box[0] * s}px`;
      a.style.top = `${oy + box[1] * s}px`;
      a.style.width = `${box[2] * s}px`;
      a.style.height = `${box[3] * s}px`;
    });
  }

  /* ── Chargement : 1re image d'abord, puis le reste du grossier au fin ── */
  function loadImage(i) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const ready = img.decode ? img.decode().catch(() => {}) : Promise.resolve();
        ready.then(() => {
          frames[i] = img;
          resolve(true);
        });
      };
      img.onerror = () => resolve(false);
      img.src = frameSrc(i);
    });
  }

  // Mobile : une image sur deux (la dernière est toujours gardée).
  const step = isMobile ? 2 : 1;
  const wanted = [];
  for (let i = 0; i < COUNT; i += step) wanted.push(i);
  if (wanted[wanted.length - 1] !== COUNT - 1) wanted.push(COUNT - 1);

  // Ordre 0, 16, 32… puis 8, 24… : un défilement rapide trouve vite une image proche.
  function coarseToFine(list) {
    const seen = new Set();
    const out = [];
    for (let s = 16; s >= 1; s >>= 1) {
      for (let k = 0; k < list.length; k += s) {
        if (!seen.has(k)) {
          seen.add(k);
          out.push(list[k]);
        }
      }
    }
    return out;
  }

  function loadQueue(list) {
    return new Promise((resolve) => {
      let next = 0;
      let active = 0;
      let done = 0;
      if (!list.length) return resolve();
      const pump = () => {
        while (!aborted && active < PARALLEL_LOADS && next < list.length) {
          const i = list[next++];
          active++;
          loadImage(i).then(() => {
            active--;
            done++;
            draw(current);
            if (done === list.length) resolve();
            else pump();
          });
        }
      };
      pump();
    });
  }

  /* ── ScrollTrigger (créé tout de suite pour garder l'ordre de la page) ── */
  const state = { f: 0 };
  const render = () => {
    current = Math.round(state.f);
    draw(current);
    placeLinks();
  };
  const mm = gsap.matchMedia();

  mm.add("(min-width: 769px)", () => {
    gsap
      .timeline({
        scrollTrigger: {
          trigger: hero,
          start: "top top",
          // 9 hauteurs d'écran (« +=900% ») : 3 fois plus lent qu'avant.
          end: () => "+=" + window.innerHeight * 9,
          pin: true,
          scrub: 1,
          refreshPriority: 1,
          invalidateOnRefresh: true,
        },
      })
      .to(state, { f: COUNT - 1, ease: "none", duration: 1, onUpdate: render }, 0)
      .to(".hero-overlay", { autoAlpha: 0, y: -40, ease: "none", duration: 0.12 }, 0)
      .to(".scroll-hint", { autoAlpha: 0, ease: "none", duration: 0.05 }, 0);
  });

  mm.add(MOBILE_QUERY, () => {
    gsap.to(state, {
      f: COUNT - 1,
      ease: "none",
      onUpdate: render,
      // Du haut de page jusqu'à la sortie du canvas : toute la vidéo défile tant qu'il est visible.
      scrollTrigger: { trigger: canvas, start: 0, end: "bottom top", scrub: true },
    });
  });

  let resizeRaf = 0;
  window.addEventListener(
    "resize",
    () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    },
    { passive: true },
  );

  let mobileTimer = 0;
  if (isMobile) {
    mobileTimer = setTimeout(() => {
      aborted = true;
      mm.revert();
      goStatic();
      ScrollTrigger.refresh();
    }, MOBILE_TIMEOUT_MS);
  }

  loadImage(0).then(() => {
    resize();
    hero.classList.add("is-ready");
    const rest = coarseToFine(wanted).filter((i) => i !== 0);
    loadQueue(rest).then(() => {
      if (!aborted) clearTimeout(mobileTimer);
    });
  });
})();
