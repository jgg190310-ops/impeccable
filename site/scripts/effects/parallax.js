// Scroll choreography for the homepage: layered parallax driven by
// data-plx-* attributes, a pointer-depth scene in the hero, and the kintsugi
// spine (a fixed crack of gold that draws itself as you travel the page).
//
// Everything here is depth-of-material motion in the neo-kinpaku language:
// gold seams sit at different depths in the lacquer, dust floats nearest the
// viewer, and the spine is the repair line the visit traces. No element here
// carries content; it all stays aria-hidden and dies cleanly under
// prefers-reduced-motion (the engine simply never binds).
//
// Declarative API (any element):
//   data-plx                  opt-in marker
//   data-plx-y="0%,18%"       translateY from,to (% of own height or px)
//   data-plx-scale="1,1.12"   scale from,to
//   data-plx-opacity="1,0"    opacity from,to
//   data-plx-anchor           "traverse" (default, while it crosses the
//                             viewport), "exit" (pinned start, scrubs while
//                             the target scrolls away), "enter"
//   data-plx-target="#hero"   selector for the element that defines the
//                             scroll range (defaults to the element itself)
//   data-plx-mobile="off"     skip the binding below 1024px
//
// Pointer depth:
//   data-depth-scene          on the container that tracks the pointer
//   data-depth="0.4"          on layers; sign flips direction, magnitude is
//                             how near the layer feels

import { animate, scroll } from 'motion';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileQuery = window.matchMedia('(max-width: 1023px)');

/** Cleanup registry: el -> array of teardown fns. */
const bindings = new Map();
let spineCleanup = null;
let sceneCleanups = [];

function parsePair(value) {
	if (!value) return null;
	const parts = value.split(',').map((p) => p.trim());
	return parts.length === 2 ? parts : null;
}

function offsetsFor(anchor) {
	switch (anchor) {
		case 'exit':
			return ['start start', 'end start'];
		case 'enter':
			// Settles at 78% of the viewport so elements near the page end
			// (which may never reach center) still finish their approach.
			return ['start end', 'start 0.78'];
		default:
			return ['start end', 'end start'];
	}
}

function bindOne(el) {
	if (bindings.has(el)) return;
	if (el.dataset.plxMobile === 'off' && mobileQuery.matches) return;

	const y = parsePair(el.dataset.plxY);
	const s = parsePair(el.dataset.plxScale);
	const o = parsePair(el.dataset.plxOpacity);
	if (!y && !s && !o) return;

	const target = el.dataset.plxTarget
		? document.querySelector(el.dataset.plxTarget)
		: el;
	if (!target) return;

	const keyframes = {};
	if (y || s) {
		keyframes.transform = [0, 1].map(
			(i) =>
				`translate3d(0, ${y ? y[i] : '0px'}, 0)${s ? ` scale(${s[i]})` : ''}`,
		);
	}
	if (o) keyframes.opacity = o.map(Number);

	const animation = animate(el, keyframes, { ease: 'linear' });
	const stopScroll = scroll(animation, {
		target,
		offset: offsetsFor(el.dataset.plxAnchor || 'traverse'),
	});

	bindings.set(el, [
		() => stopScroll?.(),
		() => animation.cancel?.(),
		() => {
			el.style.transform = '';
			el.style.opacity = '';
		},
	]);
}

/** Scan a root for parallax elements. Safe to call again after async renders. */
export function bindParallax(root = document) {
	if (reduceMotion.matches) return;
	root.querySelectorAll('[data-plx]').forEach(bindOne);
}

function teardownAll() {
	bindings.forEach((fns) => fns.forEach((fn) => fn()));
	bindings.clear();
	sceneCleanups.forEach((fn) => fn());
	sceneCleanups = [];
	if (spineCleanup) {
		spineCleanup();
		spineCleanup = null;
	}
}

/* ============================================================
   Pointer depth scenes (hero). Lerped, paused offscreen, skipped
   for coarse pointers; layers move opposite or with the pointer
   based on the sign of data-depth.
   ============================================================ */
function initDepthScene(scene) {
	if (window.matchMedia('(pointer: coarse)').matches) return;
	const layers = Array.from(scene.querySelectorAll('[data-depth]'));
	if (!layers.length) return;

	const AMP_X = 16;
	const AMP_Y = 11;
	let targetX = 0;
	let targetY = 0;
	let curX = 0;
	let curY = 0;
	let rafId = null;
	let inView = false;

	const step = () => {
		curX += (targetX - curX) * 0.055;
		curY += (targetY - curY) * 0.055;
		for (const layer of layers) {
			const d = parseFloat(layer.dataset.depth || '0');
			layer.style.transform = `translate3d(${(curX * d * AMP_X).toFixed(2)}px, ${(curY * d * AMP_Y).toFixed(2)}px, 0)`;
		}
		const settled =
			Math.abs(targetX - curX) < 0.001 && Math.abs(targetY - curY) < 0.001;
		rafId = inView && !settled ? requestAnimationFrame(step) : null;
		if (!inView) rafId = null;
	};

	const wake = () => {
		if (rafId === null && inView) rafId = requestAnimationFrame(step);
	};

	const onMove = (e) => {
		targetX = (e.clientX / window.innerWidth) * 2 - 1;
		targetY = (e.clientY / window.innerHeight) * 2 - 1;
		wake();
	};
	const onLeave = () => {
		targetX = 0;
		targetY = 0;
		wake();
	};

	const io = new IntersectionObserver(
		([entry]) => {
			inView = entry.isIntersecting;
			if (inView) {
				window.addEventListener('pointermove', onMove, { passive: true });
				document.documentElement.addEventListener('pointerleave', onLeave);
				wake();
			} else {
				window.removeEventListener('pointermove', onMove);
				document.documentElement.removeEventListener('pointerleave', onLeave);
				if (rafId !== null) cancelAnimationFrame(rafId);
				rafId = null;
			}
		},
		{ threshold: 0 },
	);
	io.observe(scene);

	sceneCleanups.push(() => {
		io.disconnect();
		window.removeEventListener('pointermove', onMove);
		document.documentElement.removeEventListener('pointerleave', onLeave);
		if (rafId !== null) cancelAnimationFrame(rafId);
		layers.forEach((layer) => {
			layer.style.transform = '';
		});
	});
}

/* ============================================================
   Kintsugi spine: a fixed, viewport-height crack on the left
   edge that draws in gold as the page progresses. Ghost track at
   low opacity, drawn path on top, tip dot + halo as positioned
   divs (the SVG is non-uniformly scaled, so circles inside it
   would distort).
   ============================================================ */
function buildSpine() {
	if (window.matchMedia('(max-width: 1279px)').matches) return;
	if (document.querySelector('.kintsugi-spine')) return;

	const W = 44;
	const H = 1000;
	let seed = 7;
	const rnd = () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
	let d = `M ${W / 2} 0`;
	let y = 0;
	while (y < H) {
		const stepLen = 70 + rnd() * 120;
		const midY = Math.min(H, y + stepLen / 2);
		y = Math.min(H, y + stepLen);
		const midX = 8 + rnd() * (W - 16);
		const nextX = 8 + rnd() * (W - 16);
		d += ` L ${midX.toFixed(1)} ${midY.toFixed(1)} L ${nextX.toFixed(1)} ${y.toFixed(1)}`;
	}

	const wrap = document.createElement('div');
	wrap.className = 'kintsugi-spine';
	wrap.setAttribute('aria-hidden', 'true');
	wrap.innerHTML =
		`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">` +
		`<path class="kintsugi-spine-ghost" d="${d}" pathLength="1" vector-effect="non-scaling-stroke"/>` +
		`<path class="kintsugi-spine-draw" d="${d}" pathLength="1" vector-effect="non-scaling-stroke"/>` +
		`</svg>` +
		`<div class="kintsugi-spine-halo"></div>` +
		`<div class="kintsugi-spine-tip"></div>`;
	document.body.appendChild(wrap);

	const svg = wrap.querySelector('svg');
	const drawPath = wrap.querySelector('.kintsugi-spine-draw');
	const tip = wrap.querySelector('.kintsugi-spine-tip');
	const halo = wrap.querySelector('.kintsugi-spine-halo');
	const totalLen = drawPath.getTotalLength();

	drawPath.style.strokeDasharray = '1 1';
	drawPath.style.strokeDashoffset = '1';

	let ticking = false;
	const apply = () => {
		ticking = false;
		const doc = document.documentElement;
		const max = doc.scrollHeight - window.innerHeight;
		const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
		drawPath.style.strokeDashoffset = String(1 - p);
		const pt = drawPath.getPointAtLength(p * totalLen);
		const box = svg.getBoundingClientRect();
		const px = (pt.x / W) * box.width;
		const py = (pt.y / H) * box.height;
		tip.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
		halo.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
	};
	const onScroll = () => {
		if (!ticking) {
			ticking = true;
			requestAnimationFrame(apply);
		}
	};
	apply();
	window.addEventListener('scroll', onScroll, { passive: true });
	window.addEventListener('resize', onScroll, { passive: true });

	spineCleanup = () => {
		window.removeEventListener('scroll', onScroll);
		window.removeEventListener('resize', onScroll);
		wrap.remove();
	};
}

/* ============================================================
   Entry. Rebinds across the 1024px boundary on resize so tiles
   opt out cleanly, and tears everything down if the user flips
   to reduced motion mid-session.
   ============================================================ */
export function initParallax() {
	if (reduceMotion.matches) return;

	buildSpine();
	document.querySelectorAll('[data-depth-scene]').forEach(initDepthScene);
	bindParallax(document);

	let wasMobile = mobileQuery.matches;
	let resizeTimer = null;
	window.addEventListener('resize', () => {
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(() => {
			if (mobileQuery.matches !== wasMobile) {
				wasMobile = mobileQuery.matches;
				bindings.forEach((fns) => fns.forEach((fn) => fn()));
				bindings.clear();
				bindParallax(document);
			}
		}, 250);
	});

	reduceMotion.addEventListener?.('change', (e) => {
		if (e.matches) teardownAll();
	});
}
