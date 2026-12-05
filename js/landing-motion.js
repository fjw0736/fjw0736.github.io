(() => {
  const hero = document.querySelector('#page-header.full_page');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const trailSpacing = 16;
  const maxWireframes = 22;
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const activeWireframes = new Set();
  const overlay = document.createElement('div');
  overlay.className = 'pointer-trail';
  overlay.setAttribute('aria-hidden', 'true');
  document.body.append(overlay);
  let pointer;
  let frame;
  let trail;

  function resetTilt() {
    hero?.style.removeProperty('--hero-pitch');
    hero?.style.removeProperty('--hero-yaw');
  }

  function reset() {
    window.cancelAnimationFrame(frame);
    pointer = frame = trail = undefined;
    resetTilt();
  }

  function tilt() {
    frame = undefined;
    const bounds = hero.getBoundingClientRect();
    if (pointer.x < bounds.left || pointer.x > bounds.right ||
        pointer.y < bounds.top || pointer.y > bounds.bottom) {
      resetTilt();
      return;
    }
    const horizontal = Math.max(-1, Math.min(1, (pointer.x - bounds.left) / bounds.width * 2 - 1));
    const vertical = Math.max(-1, Math.min(1, (pointer.y - bounds.top) / bounds.height * 2 - 1));
    hero.style.setProperty('--hero-pitch', `${-vertical * 4}deg`);
    hero.style.setProperty('--hero-yaw', `${horizontal * 5.5}deg`);
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function removeWireframe(wireframe) {
    activeWireframes.delete(wireframe);
    wireframe.remove();
  }

  function showWireframe(position, momentum) {
    const wireframe = document.createElementNS(svgNamespace, 'svg');
    wireframe.setAttribute('class', 'pointer-trail-wireframe');
    wireframe.setAttribute('viewBox', '-16 -16 32 32');
    wireframe.style.left = `${position.x}px`;
    wireframe.style.top = `${position.y}px`;
    const lineCount = Math.floor(randomBetween(2, 6));
    const fadeStart = randomBetween(130, 285);
    if (activeWireframes.size >= maxWireframes) {
      removeWireframe(activeWireframes.values().next().value);
    }
    activeWireframes.add(wireframe);
    overlay.append(wireframe);

    let junction;
    const animations = Array.from({ length: lineCount }, (_, index) => {
      const angle = randomBetween(0, Math.PI * 2);
      const length = randomBetween(3, 14);
      const dx = Math.cos(angle) * length / 2;
      const dy = Math.sin(angle) * length / 2;
      const [startX, startY] = junction && Math.random() < .45
        ? junction : [randomBetween(-5, 5) - dx, randomBetween(-5, 5) - dy];
      const endX = startX + dx * 2;
      const endY = startY + dy * 2;
      junction = Math.hypot(endX, endY) < 5 ? [endX, endY] : undefined;
      const outline = document.createElementNS(svgNamespace, 'path');
      outline.setAttribute('d', `M${startX} ${startY} L${endX} ${endY}`);
      outline.setAttribute('pathLength', '100');
      wireframe.append(outline);

      const delay = index * 28 + randomBetween(0, 48);
      const drawTime = Math.max(70, fadeStart - delay + randomBetween(-80, 80));
      const fadeTime = randomBetween(260, 510);
      const duration = drawTime + fadeTime;
      const reach = Math.min(100, drawTime / randomBetween(150, 290) * 100);
      const opacity = randomBetween(.24, .56);
      const direction = Math.atan2(startY + endY, startX + endX) + randomBetween(-.45, .45);
      const drift = randomBetween(1, 4);
      const spreadX = Math.cos(direction) * drift;
      const spreadY = Math.sin(direction) * drift;

      return outline.animate([
        { strokeDashoffset: 100, opacity: 0, transform: 'translate(0, 0)', offset: 0 },
        { strokeDashoffset: 100 - reach, opacity, transform: 'translate(0, 0)', offset: drawTime / duration },
        {
          strokeDashoffset: 112 - reach, opacity: 0,
          transform: `translate(${spreadX}px, ${spreadY}px)`, offset: 1
        }
      ], { delay, duration, fill: 'both', easing: 'ease-out' }).finished;
    });
    const { x: driftX, y: driftY } = momentum;
    animations.push(wireframe.animate([
      { transform: 'translate(0, 0) rotate(0deg)' },
      { transform: `translate(${driftX}px, ${driftY}px) rotate(${driftX * .7}deg)` }
    ], { duration: 850, fill: 'forwards', easing: 'cubic-bezier(.16, .65, .36, 1)' }).finished);
    Promise.allSettled(animations).then(() => removeWireframe(wireframe));
  }

  function continueTrail(event) {
    if (!trail || event.timeStamp - trail.time > 160) {
      trail = { previous: pointer, sample: pointer, time: event.timeStamp, velocityX: 0, velocityY: 0 };
      return;
    }
    const elapsed = Math.max(8, event.timeStamp - trail.time);
    trail.velocityX = trail.velocityX * .35 + (pointer.x - trail.previous.x) / elapsed * .65;
    trail.velocityY = trail.velocityY * .35 + (pointer.y - trail.previous.y) / elapsed * .65;
    trail.previous = pointer;
    trail.time = event.timeStamp;

    const offsetX = pointer.x - trail.sample.x;
    const offsetY = pointer.y - trail.sample.y;
    const distance = Math.hypot(offsetX, offsetY);
    const count = Math.min(4, Math.floor(distance / trailSpacing));
    if (!count) return;

    const speed = Math.hypot(trail.velocityX, trail.velocityY);
    const factor = Math.min(32, 27 / Math.max(speed, .01));
    const momentum = { x: trail.velocityX * factor, y: trail.velocityY * factor };
    const spacing = Math.max(trailSpacing, distance / 4);
    const start = trail.sample;
    for (let step = 1; step <= count; step++) {
      const progress = step * spacing / distance;
      trail.sample = { x: start.x + offsetX * progress, y: start.y + offsetY * progress };
      showWireframe(trail.sample, momentum);
    }
  }

  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;

    pointer = { x: event.clientX, y: event.clientY };
    if (hero) frame ??= window.requestAnimationFrame(tilt);
    continueTrail(event);
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', reset);
  window.addEventListener('pointercancel', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('scroll', () => {
    if (hero && pointer) frame ??= window.requestAnimationFrame(tilt);
  }, { passive: true });
  reducedMotion.addEventListener('change', () => {
    reset();
    activeWireframes.forEach(removeWireframe);
  });
})();
