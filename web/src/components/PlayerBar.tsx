import { useState } from 'react';
import { holdAudio, pauseOrResume, refuseTrack, seekTo, skip } from '../state/player';
import { useApp, type Player } from '../state/store';

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, '0')}`;
}

function Playing({ player }: { player: Player }) {
  const [paused, setPaused] = useState(true);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const track = player.tracks[player.at];
  return (
    <section className="player" aria-label="Player">
      <button type="button" className="chip plain" aria-label={paused ? 'Play' : 'Pause'} onClick={pauseOrResume}>
        {paused ? '▶' : '⏸'}
      </button>
      <span className="player-track">
        <bdi>{track?.title}</bdi> · <bdi>{track?.artist}</bdi>
      </span>
      <span>{clock(time)}</span>
      <input
        type="range"
        aria-label="Position"
        tabIndex={-1}
        max={length}
        step="any"
        value={time}
        onChange={(e) => {
          seekTo(e.currentTarget.valueAsNumber);
        }}
        onPointerUp={(e) => {
          e.currentTarget.blur();
        }}
      />
      <span>{clock(length)}</span>
      <span className="dim">
        <bdi>{player.from}</bdi>
        {` · ${String(player.at + 1)} of ${String(player.tracks.length)}`}
      </span>
      <audio
        ref={holdAudio}
        src={player.src}
        autoPlay
        onPlay={() => {
          setPaused(false);
        }}
        onPause={() => {
          setPaused(true);
        }}
        onEnded={() => {
          skip(1);
        }}
        onError={() => {
          refuseTrack(track?.title ?? '');
        }}
        onTimeUpdate={(e) => {
          setTime(e.currentTarget.currentTime);
        }}
        onDurationChange={(e) => {
          setLength(e.currentTarget.duration);
        }}
      />
    </section>
  );
}

export function PlayerBar() {
  const player = useApp((s) => s.player);
  return player === null ? null : <Playing key={`${String(player.at)} ${player.tracks[player.at]?.id ?? ''}`} player={player} />;
}
