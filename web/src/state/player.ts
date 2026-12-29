import { getBlob } from '../api/client';
import { change } from './detail';
import { stopPlaying } from './edit';
import { fail, setStatus } from './status';
import { useApp, type Player } from './store';
import { artistOf, rowByKey, trackRows, visibleRows } from './tree';

let audio: HTMLAudioElement | null = null;

export function holdAudio(element: HTMLAudioElement | null): void {
  audio = element;
}

export function pauseMusic(): void {
  audio?.pause();
}

export function pauseOrResume(): void {
  if (audio === null || audio.currentSrc === '') {
    return;
  }
  if (audio.paused) {
    stopPlaying();
    audio.play().catch(fail);
  } else {
    pauseMusic();
  }
}

export function seekTo(seconds: number): void {
  if (audio !== null) {
    audio.currentTime = seconds;
  }
}

export function seekBy(seconds: number): void {
  seekTo((audio?.currentTime ?? 0) + seconds);
}

async function start(player: Player): Promise<void> {
  const track = player.tracks[player.at];
  if (track === undefined) {
    return;
  }
  stopPlaying();
  useApp.setState({ player });
  try {
    const blob = await getBlob(`/api/tracks/${encodeURIComponent(track.id)}/audio`);
    if (useApp.getState().player === player) {
      useApp.setState({ player: { ...player, src: URL.createObjectURL(blob) } });
    }
  } catch (err) {
    if (useApp.getState().player === player) {
      stopMusic();
      fail(err);
    }
  }
}

export function stopMusic(): void {
  useApp.setState({ player: null });
}

export function refuseTrack(title: string): void {
  stopMusic();
  setStatus(`“${title}” cannot be played`, 'bad');
}

function followTo(from: string | undefined, to: string): void {
  const state = useApp.getState();
  if (state.focus !== 'tree' || state.overlay !== null) {
    return;
  }
  const row = rowByKey(state.lib, state.cursor);
  const next = visibleRows(state).find((other) => other.trackId === to && other.parent === row?.parent);
  if (row?.trackId === from && next !== undefined) {
    change({ cursor: next.key });
  }
}

export function skip(step: 1 | -1): void {
  const { player } = useApp.getState();
  if (player === null) {
    return;
  }
  const { tracks, list, from } = player;
  const at = player.at + step;
  if (at < 0) {
    seekTo(0);
    return;
  }
  const next = tracks[at];
  if (next === undefined) {
    stopMusic();
    return;
  }
  void start({ tracks, list, from, at });
  followTo(tracks[player.at]?.id, next.id);
}

export function play(): void {
  const { lib, cursor, player } = useApp.getState();
  const row = rowByKey(lib, cursor);
  if (lib === null || row === undefined) {
    return;
  }
  if (player !== null && (row.key === player.list || row.trackId === player.tracks[player.at]?.id)) {
    pauseOrResume();
    return;
  }
  const { rows, sort } = lib.view;
  const list = row.kind === 'track' ? rowByKey(lib, row.parent ?? null) : row;
  const tracks = trackRows(rows, row);
  void start({
    tracks: tracks.map((track) => ({ id: track.trackId ?? '', title: track.label, artist: artistOf(rows, track) })),
    at: Math.max(0, tracks.indexOf(row)),
    list: list?.key ?? '',
    from: list?.label ?? sort.title,
  });
}

useApp.subscribe((state, previous) => {
  const src = previous.player?.src;
  if (src !== undefined && state.player?.src !== src) {
    URL.revokeObjectURL(src);
  }
});
