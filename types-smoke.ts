import FireworksEngineDefault, {
    FireworksEngine,
    createFireworksEngine,
    resolveFireworksEnginePreset,
    type FireworksEngineOptions,
    type FireworksEngineCreationOptions,
    type FireworksBurstCallback,
    type FireworksBurstEvent,
    type FireworksBurstLaunchOptions,
    type FireworksBurstLine,
    type FireworksBurstRequest,
    type FireworksEnginePresetName,
    type FireworksLaunchPresetName,
} from 'fireworks-engine';

const container = document.createElement('div');

const trackedVictory = createFireworksEngine({
    onBurst(event) {
        if (event.sequence) {
            const identity: symbol = event.sequence.id;
            const index: number = event.sequence.index;
            const boundary: boolean = event.sequence.isFirst || event.sequence.isLast;
            void [identity, index, boundary];
        }
    },
});
trackedVictory.launchPresetAt('victory-finale', 100, 100, {
    trackBurstSequence: true, sizeScale: 1.05, timeScale: 0.95,
});

const options: FireworksEngineOptions = {
    canvas: {
        appendTarget: container,
        maxDevicePixelRatio: 2,
        zIndex: 10,
    },
    runtime: {
        root: document.body,
        document,
        window,
        prefersReducedMotion: () => false,
        now: () => performance.now(),
    },
    mode: 'rocket',
    rocketCount: 2,
    rocketDelay: 180,
    totalDuration: 2200,
    timeScale: 1,
    sizeScale: 1,
    performance: {
        enableBurstQueueThrottling: true,
        maxBurstParticlesPerFrame: 120,
    },
    rocket: {
        enabled: true,
        colorMode: 'palette',
        palette: ['#ffd166', '#74c0fc'],
        cascade: {
            mode: 'rocket',
            bursts: 2,
            childBursts: 1,
            burst: {
                burstForms: {
                    shape: 'circle|square',
                    count: 24,
                },
            },
        },
    },
    rocketTailEmbers: {
        enabled: true,
        count: 8,
    },
    burstForms: {
        enabled: true,
        shape: 'glyph',
        glyph: '*',
        colorMode: 'single',
        singleColor: '#ffffff',
        spin: 0.4,
        spinCoverage: 0.5,
        spinDuration: 2,
        spinPause: 1.5,
        highlight: 0.25,
        highlightAngleDeg: 0,
        highlightWidth: 0.2,
    },
    burstSparks: {
        enabled: true,
        shape: 'fade',
        tailScale: 1.4,
    },
    burstCenterFlash: {
        enabled: true,
        colorMode: 'rgb',
    },
    burstTwinkleCloud: {
        enabled: true,
        count: 80,
    },
    onStart: (engine) => {
        engine.updateOptions({ timeScale: 1.1 });
    },
};

const engine = createFireworksEngine(options);
const explicitEngine = new FireworksEngine(options);
const defaultEngine = new FireworksEngineDefault(options);

const onBurst: FireworksBurstCallback = (event: FireworksBurstEvent) => {
    const position: [number, number] = [event.x, event.y];
    void position;
};
const creationOptions: FireworksEngineCreationOptions = { ...options, onBurst };
new FireworksEngine(creationOptions);
new FireworksEngineDefault({ onBurst });
createFireworksEngine({ onBurst });
// @ts-expect-error onBurst is constructor-only
engine.start({ onBurst });
// @ts-expect-error onBurst is constructor-only
engine.updateOptions({ onBurst });
// @ts-expect-error onBurst is constructor-only
engine.burst(10, 20, { onBurst });

const enginePresetName: FireworksEnginePresetName = 'finale';
const launchPresetName: FireworksLaunchPresetName = 'confetti-pop';

engine.start(resolveFireworksEnginePreset(enginePresetName));
engine.startPreset('base');
engine.launchRocket({ count: 2 });
engine.boom(120, 160);
engine.burst(120, 160, { rocket: { enabled: false } });
engine.confetti(120, 160);
const burstLine: FireworksBurstLine = { toX: -8, toY: 600 };
const lineLaunch: FireworksBurstLaunchOptions = { line: burstLine, burstForms: { count: 50 } };
engine.burst(-8, 0, lineLaunch);
engine.confetti(-8, 0, { line: { toX: -8, toY: 600 }, burstForms: { directionDeg: 60, coneDeg: 40 } });
// @ts-expect-error line is a per-launch option of burst()/confetti() only
createFireworksEngine({ line: { toX: 0, toY: 0 } });
// @ts-expect-error line is a per-launch option of burst()/confetti() only
engine.updateOptions({ line: { toX: 0, toY: 0 } });
// @ts-expect-error line is a per-launch option of burst()/confetti() only
engine.boom(10, 20, { line: { toX: 0, toY: 0 } });
// 1.4.0 compatibility: a request shaped as before (no line) is still a FireworksBurstRequest.
declare const requestBefore140: Omit<FireworksBurstRequest, 'line'>;
const requestNow: FireworksBurstRequest = requestBefore140;
void requestNow;
engine.launchPresetAt(launchPresetName, 120, 160);
engine.launchRocketAt(120, 160);
engine.launchRocketFromTo(20, 400, 120, 160);
const atlasImage = new Image();
engine.burst(80, 80, {
    burstForms: {
        shape: 'image|circle',
        shapeWeights: { image: 3, circle: 1 },
        images: [{ source: atlasImage, x: 0, y: 0, width: 128, height: 128 }],
    },
});
engine.stop(false);
engine.destroy();
explicitEngine.destroy();
defaultEngine.destroy();
