import { type AudioPlayer, setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useEffect, useRef } from 'react';

/**
 * `countdown` ticks through the last 3, 2, 1 seconds of a get-ready countdown, all in one sound.
 * `done` ends a hold; `finished` ends the last hold, and so the whole session.
 */
export type WorkoutCue = 'countdown' | 'tenSeconds' | 'switchSides' | 'done' | 'finished' | 'timeoutOver';

/** A cue to play. `fromMs` starts the countdown sound partway in, e.g. after resuming within it. */
export type Cue = { type: WorkoutCue; fromMs?: number };

/**
 * Plays `cue` whenever a new cue object arrives. Pass a fresh object for every cue, so the same
 * kind of cue twice in a row still plays twice.
 *
 * `countdown` names the get-ready countdown that's running, and is undefined while none is (paused,
 * on a timeout, holding). The countdown sound stops when it changes, so pausing, skipping or
 * starting over doesn't leave it ticking.
 *
 * With `celebrate`, finishing plays a flourish rather than the ding that ends every other hold.
 */
export function useWorkoutCues(
  cue: Cue | undefined,
  { celebrate = false, countdown }: { celebrate?: boolean; countdown?: number } = {}
) {
  const players = {
    countdown: useAudioPlayer(require('@/assets/sounds/countdown.wav')),
    tenSeconds: useAudioPlayer(require('@/assets/sounds/ten-seconds-1.m4a')),
    switchSides: useAudioPlayer(require('@/assets/sounds/switch-sides-1.m4a')),
    done: useAudioPlayer(require('@/assets/sounds/ding.wav')),
    complete: useAudioPlayer(require('@/assets/sounds/workout-complete.wav')),
    timeoutOver: useAudioPlayer(require('@/assets/sounds/timeout-over.wav')),
  };

  useEffect(() => {
    // Lower music/podcasts while a cue plays rather than mixing over them at full volume.
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
  }, []);

  // The countdown the countdown sound is playing for, if it is.
  const soundingFor = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (soundingFor.current === undefined || soundingFor.current === countdown) return;
    soundingFor.current = undefined;
    players.countdown.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of countdown should stop it
  }, [countdown]);

  useEffect(() => {
    if (!cue) return;
    if (cue.type === 'countdown') {
      const startedFor = countdown;
      soundingFor.current = startedFor;
      // Stopped while seeking (a pause right after the cue), it mustn't start after all.
      replay(players.countdown, cue.fromMs, () => soundingFor.current === startedFor);
      return;
    }
    if (cue.type === 'finished') {
      replay(celebrate ? players.complete : players.done);
      return;
    }
    if (cue.type !== 'switchSides') {
      replay(players[cue.type]);
      return;
    }
    // The ding first marks the end of the side, then the voice says what to do next.
    replay(players.done);
    const timer = setTimeout(() => replay(players.switchSides), SWITCH_SIDES_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new cue should trigger playback
  }, [cue]);
}

/** How long after the ding starts the "switch sides" voice comes in, once the ding has rung out. */
const SWITCH_SIDES_DELAY_MS = 900;

function replay(player: AudioPlayer, fromMs = 0, stillWanted = () => true) {
  player.seekTo(Math.max(fromMs, 0) / 1000).then(() => {
    if (stillWanted()) player.play();
  });
}
