import { skillFocusAreas, slopFocusAreas, dimensionGuidelineCounts } from '../data.js';
import { foundationAnimations } from './foundation-animations.js';

// Renders the seven-discipline grid. The container picks its data source via
// `data-source="foundation"` (the original "loaded on every command" copy) or
// `data-source="slop"` (the slop-tells-we-prevent copy used on /catch-the-slop).
// Both share the icon + plinth + card chrome so we get the elegant magazine
// rail twice without two parallel components.
export function initFoundationGrid() {
	const containers = document.querySelectorAll('.foundation-grid');
	if (!containers.length) return;

	containers.forEach((container) => {
		const source = container.dataset.source || 'foundation';
		const data = source === 'slop' ? slopFocusAreas['impeccable'] : skillFocusAreas['impeccable'];
		if (!data) return;
		const showCount = source !== 'slop';

		// Staircase drift amplitudes: each column scrolls at its own rate so
		// the rail reads as objects at different depths (parallax.js binds
		// these on wide pointers; the attributes are inert everywhere else).
		const drift = [14, 30, 18, 34, 12, 26, 20];

		container.innerHTML = data.map((dim, i) => `
			<div class="foundation-column" data-plx data-plx-mobile="off" data-plx-y="${drift[i % drift.length]}px,-${drift[i % drift.length]}px">
				<div class="foundation-card">
					<div class="foundation-card-viz">
						${foundationAnimations[dim.area] || ''}
					</div>
					<div class="foundation-card-header">
						<span class="foundation-card-label">${dim.area}</span>
						${showCount ? `<span class="foundation-card-count">${dimensionGuidelineCounts[dim.area] || ''}</span>` : ''}
					</div>
					<p class="foundation-card-detail">${dim.detail}</p>
				</div>
				<div class="foundation-plinth plinth-${i + 1}"></div>
			</div>
		`).join('');
	});
}
