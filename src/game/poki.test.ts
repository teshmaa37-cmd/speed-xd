import test from 'node:test';
import assert from 'node:assert/strict';
import { createPortalController } from './poki';

test('portal controller deduplicates gameplayStart and gameplayStop events', () => {
  const calls: string[] = [];
  const portal = createPortalController(() => ({
    gameLoadingFinished: () => calls.push('loaded'),
    gameplayStart: () => calls.push('start'),
    gameplayStop: () => calls.push('stop'),
  }));

  portal.gameLoadingFinished();
  portal.gameLoadingFinished();
  portal.gameplayStart();
  portal.gameplayStart();
  portal.gameplayStop();
  portal.gameplayStop();

  assert.deepEqual(calls, ['loaded', 'start', 'stop']);
});

test('commercialBreak pauses and resumes game even when SDK rejects or is blocked', async () => {
  const events: string[] = [];
  const portal = createPortalController(() => ({
    gameplayStop: () => events.push('stop'),
    commercialBreak: async (onStart) => {
      onStart?.();
      events.push('ad_shown');
      throw new Error('adblocker');
    },
  }));

  portal.gameplayStart();
  await portal.runCommercialBreak({
    onPauseForAd: () => events.push('pause'),
    onResumeAfterAd: () => events.push('resume'),
  });

  assert.equal(portal.isAdActive(), false);
  assert.equal(portal.isGameplayActive(), false);
  assert.ok(events.includes('stop'));
  assert.ok(events.includes('pause'));
  assert.ok(events.includes('ad_shown'));
  assert.equal(events[events.length - 1], 'resume');
});

test('portal controller works safely when PokiSDK is completely missing', async () => {
  let resumed = false;
  let paused = false;
  const portal = createPortalController(() => undefined);

  portal.gameLoadingFinished();
  portal.gameplayStart();
  await portal.runCommercialBreak({
    onPauseForAd: () => { paused = true; },
    onResumeAfterAd: () => { resumed = true; },
  });

  assert.equal(paused, true);
  assert.equal(resumed, true);
  assert.equal(portal.isAdActive(), false);
});
