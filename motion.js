(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarsePointer = window.matchMedia("(pointer: coarse)").matches;

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  function heroBits() {
    return [
      ".hero-mark",
      ".hero-stage",
      ".hero-art",
      ".aqi-mark",
      ".hero-explain",
      ".hero .kicker",
      ".hero h1",
      ".hero .ticker",
      ".hero .lead",
      ".hero blockquote",
      ".hero .actions",
      ".hero .wallet-list",
      ".hero .stats",
      ".hero-actions",
      ".hero .wallet-line",
    ]
      .map(function (selector) {
        return Array.prototype.slice.call(document.querySelectorAll(selector));
      })
      .reduce(function (all, nodes) {
        return all.concat(nodes);
      }, [])
      .filter(function (node, index, list) {
        return list.indexOf(node) === index;
      });
  }

  function revealTargets() {
    return Array.prototype.slice.call(
      document.querySelectorAll(
        "main .panel, .wrap > .panel, .card, .link-grid a, .nft-card, .stat, .year, .newsletter-frame, .marquee, .name-card"
      )
    );
  }

  function bindMagnetic() {
    if (reduceMotion || coarsePointer || !window.gsap) return;
    var active = null;

    function reset(el) {
      if (!el) return;
      window.gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.35,
        ease: "power3.out",
        overwrite: "auto",
      });
      el.classList.remove("is-hot");
    }

    document.addEventListener(
      "pointermove",
      function (event) {
        var el = event.target.closest(".btn, .wallet-choice, .card, .nft-card, .link-grid a, .newsletter-frame");
        if (active && active !== el) {
          reset(active);
          active = null;
        }
        if (!el || el.disabled) return;
        active = el;
        el.classList.add("is-hot");
        var rect = el.getBoundingClientRect();
        var dx = event.clientX - (rect.left + rect.width / 2);
        var dy = event.clientY - (rect.top + rect.height / 2);
        var pull = el.classList.contains("btn") || el.classList.contains("wallet-choice") ? 0.18 : 0.08;
        window.gsap.to(el, {
          x: dx * pull,
          y: dy * pull,
          duration: 0.28,
          ease: "power3.out",
          overwrite: "auto",
        });
      },
      { passive: true }
    );

    document.addEventListener(
      "pointerleave",
      function () {
        reset(active);
        active = null;
      },
      true
    );
  }

  function start() {
    if (!window.gsap) return;
    if (window.ScrollTrigger) window.gsap.registerPlugin(window.ScrollTrigger);

    if (reduceMotion) {
      document.documentElement.classList.add("motion-reduced");
      return;
    }

    var hero = heroBits();
    if (hero.length) {
      window.gsap.set(hero, { opacity: 0, y: 22 });
      window.gsap.to(hero, {
        opacity: 1,
        y: 0,
        duration: 0.85,
        stagger: 0.08,
        ease: "power3.out",
        delay: 0.08,
        clearProps: "transform",
      });
    }

    var reveals = revealTargets();
    if (reveals.length && window.ScrollTrigger) {
      reveals.forEach(function (node) {
        window.gsap.fromTo(
          node,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: "power2.out",
            immediateRender: false,
            clearProps: "transform",
            scrollTrigger: {
              trigger: node,
              start: "top 88%",
              toggleActions: "play none none none",
            },
          }
        );
      });
    }

    bindMagnetic();
  }

  ready(start);
})();
