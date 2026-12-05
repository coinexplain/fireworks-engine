import test from 'node:test';
import assert from 'node:assert/strict';
import { createFireworksEngine } from '../src/index.js';
import { resolveBurstLine } from '../src/burstSpawn.js';
import { fixture, seeded } from './fixture.js';

// Particles stand still, so their positions are the spawn positions even after a frame.
const still = {
    rocketTailEmbers: { enabled: false },
    burstCenterFlash: { enabled: false },
    burstTwinkleCloud: { enabled: false },
    burstForms: {
        enabled: true, shape: 'square', count: 20, speedMin: 0, speedMax: 0, gravity: 0,
        wobble: 0, spin: 0, lifeMin: 5, lifeMax: 5,
    },
    burstSparks: { enabled: false },
};
const immediate = { enableBurstQueueThrottling: false };
const queued = { enableBurstQueueThrottling: true };

function setup({ performance = immediate, burstForms, burstSparks, ...rest } = {}) {
    return fixture(createFireworksEngine, {
        ...still,
        ...rest,
        performance,
        burstForms: { ...still.burstForms, ...burstForms },
        burstSparks: { ...still.burstSparks, ...burstSparks },
    });
}

const START = { x: 10, y: 20 };
const LINE = { toX: 10, toY: 260 };
const LENGTH = LINE.toY - START.y;

function ofType(f, type) {
    return f.engine.particles.filter((particle) => particle.type === type);
}

// Share of the segment for a particle on the vertical test line, asserting it lies on it.
function shareOnLine(particle) {
    assert.ok(Math.abs(particle.x - START.x) < 1e-6, `x ${particle.x} is off the line`);
    const t = (particle.y - START.y) / LENGTH;
    assert.ok(t >= 0 && t < 1, `t ${t} is outside [0, 1)`);
    return t;
}

function maxGap(shares) {
    const sorted = [...shares].sort((a, b) => a - b);
    let gap = Math.max(sorted[0], 1 - sorted[sorted.length - 1]);
    for (let i = 1; i < sorted.length; i += 1) gap = Math.max(gap, sorted[i] - sorted[i - 1]);
    return gap;
}

test('FR-2: resolveBurstLine accepts only finite end points and a non-degenerate segment', () => {
    assert.deepEqual(resolveBurstLine(10, 20, { toX: 30, toY: 60 }), { x: 10, y: 20, dx: 20, dy: 40 });
    for (const line of [undefined, null, 'x', 5, [], {}, { toX: NaN, toY: 0 }, { toX: 0 }, { toX: Infinity, toY: 0 }]) {
        assert.equal(resolveBurstLine(10, 20, line), null, JSON.stringify(line));
    }
    assert.equal(resolveBurstLine(10, 20, { toX: 10, toY: 20 }), null);
});

class LineLike {
    constructor() { this.toX = 30; this.toY = 60; }
}

test('FR-2: only plain objects are lines; class instances and other objects are point bursts', () => {
    const nullProto = Object.assign(Object.create(null), { toX: 30, toY: 60 });
    assert.deepEqual(resolveBurstLine(10, 20, nullProto), { x: 10, y: 20, dx: 20, dy: 40 });
    const dated = Object.assign(new Date(0), { toX: 30, toY: 60 });
    for (const line of [new LineLike(), dated, Object.assign(new Map(), { toX: 30, toY: 60 })]) {
        assert.equal(resolveBurstLine(10, 20, line), null, line.constructor.name);
    }

    const f = setup({ burstCenterFlash: { enabled: true } });
    f.engine.burst(START.x, START.y, { line: new LineLike() });
    const forms = ofType(f, 'form');
    assert.equal(forms.length, 20);
    assert.ok(forms.every((p) => p.x === START.x && p.y === START.y));
    assert.equal(f.engine.flashes.length, 1, 'point burst keeps its flash');
    f.engine.destroy();
});

test('FR-1/FR-4: every form lies on the segment', () => {
    const f = setup();
    f.engine.burst(START.x, START.y, { line: LINE });
    const forms = ofType(f, 'form');
    assert.equal(forms.length, 20);
    forms.forEach(shareOnLine);
    f.engine.destroy();
});

test('FR-4: 60 forms fill all ten bins of the segment', () => {
    const f = setup({ burstForms: { count: 60 } });
    f.engine.burst(START.x, START.y, { line: LINE });
    const bins = new Array(10).fill(0);
    for (const particle of ofType(f, 'form')) bins[Math.floor(shareOnLine(particle) * 10)] += 1;
    assert.ok(bins.every((n) => n > 0), `bins ${bins}`);
    f.engine.destroy();
});

test('FR-4: the first throttled frame (12 forms) already spans the whole segment', () => {
    const f = setup({ performance: queued, burstForms: { count: 60 } });
    f.engine.burst(0, 0, { burstForms: { count: 1 } });
    f.step();
    f.engine.particles.length = 0;
    f.engine.burst(START.x, START.y, { line: LINE });
    assert.equal(ofType(f, 'form').length, 0, 'queued, nothing spawned before the frame');
    f.step();
    const shares = ofType(f, 'form').map(shareOnLine);
    assert.equal(shares.length, 12);
    assert.ok(maxGap(shares) <= 0.2, `max gap ${maxGap(shares)}`);
    f.engine.destroy();
});

test('FR-4: sparks follow the segment too', () => {
    const f = setup({
        burstForms: { enabled: false },
        burstSparks: { enabled: true, count: 15, speedMin: 0, speedMax: 0, gravity: 0 },
    });
    f.engine.burst(START.x, START.y, { line: LINE });
    const sparks = ofType(f, 'burstSpark');
    assert.equal(sparks.length, 15);
    sparks.forEach(shareOnLine);
    f.engine.destroy();
});

test('FR-3: count is the total for the whole segment', () => {
    const f = setup({ burstForms: { count: 37 } });
    f.engine.burst(START.x, START.y, { line: LINE });
    assert.equal(ofType(f, 'form').length, 37);
    f.engine.destroy();
});

test('FR-2: invalid line values fall back to a point burst', () => {
    for (const line of [null, {}, { toX: NaN, toY: 0 }, 'x']) {
        const f = setup({ burstCenterFlash: { enabled: true } });
        f.engine.burst(START.x, START.y, { line });
        const forms = ofType(f, 'form');
        assert.equal(forms.length, 20);
        assert.ok(forms.every((p) => p.x === START.x && p.y === START.y), JSON.stringify(line));
        assert.equal(f.engine.flashes.length, 1, 'point burst keeps its flash');
        f.engine.destroy();
    }
});

test('FR-2/FR-5: a degenerate segment is a point burst with its flash', () => {
    const f = setup({ burstCenterFlash: { enabled: true } });
    f.engine.burst(START.x, START.y, { line: { toX: START.x, toY: START.y } });
    assert.ok(ofType(f, 'form').every((p) => p.x === START.x && p.y === START.y));
    assert.equal(f.engine.flashes.length, 1);
    f.engine.destroy();
});

test('FR-5: a line burst spawns no center flash and no twinkle cloud, queued and immediate', () => {
    for (const performance of [immediate, queued]) {
        const f = setup({ performance, burstCenterFlash: { enabled: true }, burstTwinkleCloud: { enabled: true } });
        f.engine.burst(START.x, START.y, { line: LINE });
        for (let i = 0; i < 3; i += 1) f.step();
        assert.ok(ofType(f, 'form').length > 0);
        assert.equal(f.engine.flashes.length, 0, 'flash');
        assert.equal(f.engine.twinkleClouds.length, 0, 'twinkle cloud');
        f.engine.destroy();
    }
});

test('FR-5: a line burst with no particles spawns no point extras either', () => {
    for (const performance of [immediate, queued]) {
        // A launch count of 0 is raised to one particle by the engine; disabling the layers is the
        // way to get a burst that creates no requests at all.
        const f = setup({ performance, burstCenterFlash: { enabled: true }, burstTwinkleCloud: { enabled: true } });
        f.engine.burst(0, 0, { burstForms: { count: 1 } });
        f.step();
        const flashesBefore = f.engine.flashes.length;
        const cloudsBefore = f.engine.twinkleClouds.length;
        const particlesBefore = f.engine.particles.length;
        f.engine.burst(START.x, START.y, { line: LINE, burstForms: { enabled: false }, burstSparks: { enabled: false } });
        f.step();
        assert.equal(f.engine.particles.length, particlesBefore, 'no particles');
        assert.equal(f.engine.flashes.length, flashesBefore, 'no flash');
        assert.equal(f.engine.twinkleClouds.length, cloudsBefore, 'no twinkle cloud');
        f.engine.destroy();
    }
});

test('FR-6: onBurst fires once, with the segment start', () => {
    const events = [];
    const f = fixture(createFireworksEngine, {
        ...still, performance: queued, onBurst: (event) => events.push(event),
    });
    f.engine.burst(START.x, START.y, { line: LINE });
    for (let i = 0; i < 5; i += 1) f.step();
    assert.deepEqual(events, [{ x: START.x, y: START.y }]);
    f.engine.destroy();
});

test('FR-6: an empty line burst does not notify, queued and immediate, even with flash enabled', () => {
    for (const performance of [immediate, queued]) {
        const events = [];
        const f = fixture(createFireworksEngine, {
            ...still,
            performance,
            burstCenterFlash: { enabled: true },
            burstTwinkleCloud: { enabled: true },
            onBurst: (event) => events.push(event),
        });
        f.engine.burst(0, 0, { burstForms: { count: 1 } });
        for (let i = 0; i < 3; i += 1) f.step();
        assert.equal(events.length, 1, 'priming point burst notifies');
        f.engine.burst(START.x, START.y, { line: LINE, burstForms: { enabled: false }, burstSparks: { enabled: false } });
        for (let i = 0; i < 3; i += 1) f.step();
        assert.equal(events.length, 1, 'empty line burst adds no event');
        // The same empty settings as a point burst notify through the flash: the line differs on purpose.
        f.engine.burst(START.x, START.y, { burstForms: { enabled: false }, burstSparks: { enabled: false } });
        for (let i = 0; i < 3; i += 1) f.step();
        assert.equal(events.length, 2, 'empty point burst with a flash notifies');
        f.engine.destroy();
    }
});

test('FR-7: all three launch paths place particles on the segment', () => {
    // 1. Stopped engine: burst() goes through the explicit rocket target, which clamps
    // a point target to the canvas. An off-screen line keeps its own start.
    const stopped = setup();
    assert.equal(stopped.engine.running, false);
    stopped.engine.burst(-8, START.y, { line: { toX: -8, toY: LINE.toY } });
    const fromStopped = ofType(stopped, 'form');
    assert.equal(fromStopped.length, 20);
    assert.ok(fromStopped.every((p) => p.x === -8 && p.y >= START.y && p.y < LINE.toY));
    stopped.engine.destroy();

    // 2 and 3. Running engine, immediate and queued.
    for (const performance of [immediate, queued]) {
        const f = setup({ performance });
        f.engine.burst(0, 0, { burstForms: { count: 1 } });
        f.step();
        assert.equal(f.engine.running, true);
        f.engine.particles.length = 0;
        f.engine.burst(START.x, START.y, { line: LINE });
        for (let i = 0; i < 3; i += 1) f.step();
        const forms = ofType(f, 'form');
        assert.equal(forms.length, 20);
        forms.forEach(shareOnLine);
        f.engine.destroy();
    }
});

test('FR-1: confetti() honours a launch line; engine-level line has no effect', () => {
    const f = setup();
    f.engine.confetti(START.x, START.y, { line: LINE, burstForms: { count: 20, speedMin: 0, speedMax: 0 } });
    ofType(f, 'form').forEach(shareOnLine);
    f.engine.destroy();

    const created = fixture(createFireworksEngine, { ...still, performance: immediate, line: LINE });
    created.engine.updateOptions({ line: LINE });
    created.engine.burst(START.x, START.y);
    assert.ok(ofType(created, 'form').every((p) => p.x === START.x && p.y === START.y));
    created.engine.confetti(START.x, START.y, { burstForms: { speedMin: 0, speedMax: 0, gravity: 0, wobble: 0 } });
    const confetti = ofType(created, 'form').slice(20);
    assert.ok(confetti.length > 0);
    assert.ok(confetti.every((p) => p.x === START.x && p.y === START.y));
    created.engine.destroy();
});

test('random stream: point bursts are unchanged, a line draws one offset per request', () => {
    const launch = (options) => seeded(() => {
        let calls = 0;
        const random = Math.random;
        Math.random = () => { calls += 1; return random(); };
        try {
            const f = setup({ burstSparks: { enabled: true, count: 5 } });
            f.engine.burst(START.x, START.y, options);
            const snapshot = f.engine.particles.map(({ x, y, vx, vy }) => [x, y, vx, vy]);
            f.engine.destroy();
            return { calls, snapshot };
        } finally {
            Math.random = random;
        }
    });
    const point = launch(undefined);
    assert.deepEqual(launch({ line: null }), point);
    const line = launch({ line: LINE });
    assert.equal(line.calls, point.calls + 2, 'one offset for forms, one for sparks');
});
