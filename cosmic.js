import * as THREE from "three";

(function () {
  var canvasId = "cosmic-bg";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isMobile = window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;

  function webglAvailable() {
    try {
      var probe = document.createElement("canvas");
      return Boolean(
        probe.getContext("webgl2") ||
          probe.getContext("webgl") ||
          probe.getContext("experimental-webgl")
      );
    } catch (error) {
      return false;
    }
  }

  function makeCanvas() {
    var existing = document.getElementById(canvasId);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    var canvas = document.createElement("canvas");
    canvas.id = canvasId;
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("role", "presentation");
    document.body.insertBefore(canvas, document.body.firstChild);
    return canvas;
  }

  function start() {
    if (!webglAvailable()) {
      document.documentElement.classList.add("cosmic-fallback");
      return;
    }

    var canvas = makeCanvas();
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: !isMobile,
        alpha: true,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: false,
      });
    } catch (error) {
      document.documentElement.classList.add("cosmic-fallback");
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      return;
    }

    if (!renderer.getContext()) {
      document.documentElement.classList.add("cosmic-fallback");
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 120);
    camera.position.z = 18;

    var starCount = isMobile ? 700 : 1400;
    var nebulaCount = isMobile ? 90 : 180;

    function circleTexture() {
      var sprite = document.createElement("canvas");
      sprite.width = 64;
      sprite.height = 64;
      var ctx = sprite.getContext("2d");
      var gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.35, "rgba(255,255,255,0.7)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(sprite);
    }

    var pointMap = circleTexture();

    function makePoints(count, options) {
      var positions = new Float32Array(count * 3);
      var colors = new Float32Array(count * 3);
      var color = new THREE.Color();
      for (var i = 0; i < count; i += 1) {
        var radius = options.radiusMin + Math.random() * (options.radiusMax - options.radiusMin);
        var theta = Math.random() * Math.PI * 2;
        var phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.72;
        positions[i * 3 + 2] = radius * Math.cos(phi) * 0.55 - 4;
        color.set(options.palette[Math.floor(Math.random() * options.palette.length)]);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }
      var geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      var material = new THREE.PointsMaterial({
        size: options.size,
        map: pointMap,
        vertexColors: true,
        transparent: true,
        opacity: options.opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });
      return new THREE.Points(geometry, material);
    }

    var stars = makePoints(starCount, {
      radiusMin: 8,
      radiusMax: 42,
      size: isMobile ? 0.045 : 0.055,
      opacity: 0.9,
      palette: ["#ffffff", "#d7f7ff", "#9be7ff", "#f4d7ff"],
    });
    var nebula = makePoints(nebulaCount, {
      radiusMin: 3.5,
      radiusMax: 16,
      size: isMobile ? 0.22 : 0.28,
      opacity: 0.42,
      palette: ["#67f3ff", "#00e5ff", "#a78bfa", "#c084fc", "#ff5adf"],
    });
    scene.add(stars);
    scene.add(nebula);

    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(isMobile ? 4.4 : 5.4, 0.035, 8, isMobile ? 64 : 96),
      new THREE.MeshBasicMaterial({
        color: 0x67f3ff,
        wireframe: true,
        transparent: true,
        opacity: isMobile ? 0.26 : 0.38,
      })
    );
    ring.rotation.x = 1.12;
    ring.position.set(isMobile ? 0 : 3.4, isMobile ? -8.2 : 0.4, -2.2);
    scene.add(ring);

    var innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(isMobile ? 3.1 : 3.8, 0.02, 6, isMobile ? 48 : 72),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        wireframe: true,
        transparent: true,
        opacity: isMobile ? 0.18 : 0.28,
      })
    );
    innerRing.rotation.x = 1.18;
    innerRing.position.copy(ring.position);
    scene.add(innerRing);

    var pointer = { x: 0, y: 0 };
    var target = { x: 0, y: 0 };
    var scrollY = window.scrollY || 0;
    var running = true;
    var frame = 0;

    function onPointer(event) {
      target.x = event.clientX / window.innerWidth - 0.5;
      target.y = event.clientY / window.innerHeight - 0.5;
    }

    function onScroll() {
      scrollY = window.scrollY || 0;
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    }

    function renderFrame(time) {
      pointer.x += (target.x - pointer.x) * 0.045;
      pointer.y += (target.y - pointer.y) * 0.045;
      var t = time * 0.00018;
      var scrollShift = scrollY * 0.00035;

      stars.rotation.y = t * 0.35 + pointer.x * 0.18;
      stars.rotation.x = pointer.y * 0.12 + scrollShift * 0.2;
      nebula.rotation.y = -t * 0.22 + pointer.x * 0.28;
      nebula.rotation.x = 0.12 + pointer.y * 0.16;
      ring.rotation.z = t * 1.4;
      ring.rotation.y = pointer.x * 0.35;
      ring.position.y = (isMobile ? -8.2 : 0.4) + pointer.y * 0.45 - scrollShift * 1.8;
      innerRing.rotation.z = -t * 1.8;
      innerRing.rotation.y = -pointer.x * 0.28;
      innerRing.position.copy(ring.position);

      camera.position.x = pointer.x * 0.7;
      camera.position.y = -pointer.y * 0.45;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    }

    function loop(time) {
      if (!running) return;
      frame = window.requestAnimationFrame(loop);
      renderFrame(time);
    }

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    if (!reduceMotion && !isMobile) {
      window.addEventListener("pointermove", onPointer, { passive: true });
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        running = false;
        if (frame) window.cancelAnimationFrame(frame);
      } else if (!reduceMotion) {
        running = true;
        frame = window.requestAnimationFrame(loop);
      }
    });

    renderFrame(0);
    if (!reduceMotion) {
      frame = window.requestAnimationFrame(loop);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
