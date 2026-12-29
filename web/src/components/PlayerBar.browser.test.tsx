import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { App } from '../App';
import { pointRow } from '../state/actions';
import { useApp } from '../state/store';
import { ancestorKeys, rowByKey } from '../state/tree';
import { FakeEventSource, fieldView, infoView, jsonResponse, sampleLibrary, silentMp3, stubServer, type StubRoute } from '../testing/fakes';

const sep = '\u001f';
const keys = {
  lateNight: `playlist${sep}Late night`,
  kindOfBlue: `album${sep}Miles Davis${sep}Kind of Blue`,
  soWhat: `track${sep}sowhat`,
  blue: `track${sep}blue`,
  watani: `track${sep}watani`,
};

let seconds: Record<string, number>;

const songs: StubRoute = ({ url }) => {
  const id = /^\/api\/tracks\/([^/]+)\/audio$/.exec(url.pathname)?.[1];
  return id === undefined ? undefined : new Response(silentMp3(seconds[id] ?? 30), { headers: { 'Content-Type': 'audio/mpeg' } });
};

const bar = () => page.getByRole('region', { name: 'Player' });

async function select(key: string): Promise<void> {
  await vi.waitFor(() => {
    expect(rowByKey(useApp.getState().lib, key)).toBeDefined();
  });
  const { lib } = useApp.getState();
  const row = rowByKey(lib, key);
  if (lib === null || row === undefined) {
    throw new Error(`there is no row ${key}`);
  }
  useApp.setState({ expanded: new Set(ancestorKeys(lib.view.rows, row)) });
  pointRow(key);
}

beforeEach(async () => {
  localStorage.clear();
  useApp.setState(useApp.getInitialState(), true);
  FakeEventSource.instances = [];
  seconds = {};
  stubServer(infoView(), sampleLibrary(), { route: songs });
  await render(<App />);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('playing a song', () => {
  test('x plays the selected song, and the bar says which one, whose, and where in its album it is', async () => {
    await select(keys.blue);

    await userEvent.keyboard('x');

    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.element(bar()).toHaveTextContent('Blue in Green · Miles Davis');
    await expect.element(bar()).toHaveTextContent('Kind of Blue · 2 of 2');
    await expect.element(bar()).toHaveTextContent('0:30');
  });

  test('x again pauses the song where it is, and once more goes on', async () => {
    await select(keys.blue);
    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();

    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Play' })).toBeVisible();
    await expect.element(bar()).toHaveTextContent('Blue in Green');

    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
  });

  test('the button pauses too', async () => {
    await select(keys.blue);
    await userEvent.keyboard('x');

    await bar().getByRole('button', { name: 'Pause' }).click();

    await expect.element(bar().getByRole('button', { name: 'Play' })).toBeVisible();
  });

  test('when a song ends the next one of the album plays, and the selection goes along', async () => {
    seconds = { sowhat: 1 };
    await select(keys.soWhat);

    await userEvent.keyboard('x');

    await expect.element(bar()).toHaveTextContent('Blue in Green · Miles Davis');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(useApp.getState().cursor).toBe(keys.blue);
  });

  test('after the last song the bar is gone', async () => {
    seconds = { blue: 1 };
    await select(keys.blue);

    await userEvent.keyboard('x');

    await expect.element(bar()).toHaveTextContent('2 of 2');
    await expect.element(bar()).not.toBeInTheDocument();
  });

  test('b goes to the next song and z back to the one before', async () => {
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await expect.element(bar()).toHaveTextContent('So What · Miles Davis');

    await userEvent.keyboard('b');
    await expect.element(bar()).toHaveTextContent('Blue in Green · Miles Davis');

    await userEvent.keyboard('z');
    await expect.element(bar()).toHaveTextContent('So What · Miles Davis');
    expect(useApp.getState().cursor).toBe(keys.soWhat);
  });

  test('. and , go 10 seconds on and back, and z on the first song starts it again', async () => {
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
    await userEvent.keyboard('x');

    await userEvent.keyboard('..');
    await expect.element(bar()).toHaveTextContent('0:20');

    await userEvent.keyboard(',');
    await expect.element(bar()).toHaveTextContent('0:10');

    await userEvent.keyboard('z');
    await expect.element(bar()).toHaveTextContent('0:00');
  });

  test('a click on the line jumps there, and the keys still work after it', async () => {
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
    await userEvent.keyboard('x');

    await bar().getByRole('slider', { name: 'Position' }).click();
    await expect.element(bar()).toHaveTextContent('0:15');

    await userEvent.keyboard('.');
    await expect.element(bar()).toHaveTextContent('0:25');
  });

  test('x on a playlist plays it from its first song, and x again pauses it', async () => {
    await select(keys.lateNight);

    await userEvent.keyboard('x');
    await expect.element(bar()).toHaveTextContent('Blue in Green · Miles Davis');
    await expect.element(bar()).toHaveTextContent('Late night · 1 of 1');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();

    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Play' })).toBeVisible();
  });

  test('a selection that was moved elsewhere stays there when the next song starts', async () => {
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await expect.element(bar()).toHaveTextContent('So What');

    await select(keys.watani);
    await userEvent.keyboard('b');

    await expect.element(bar()).toHaveTextContent('Blue in Green');
    expect(useApp.getState().cursor).toBe(keys.watani);
  });

  test('the next song does not take the fields away from under the hands', async () => {
    seconds = { sowhat: 1 };
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await userEvent.keyboard('{Enter}');

    await expect.element(bar()).toHaveTextContent('Blue in Green');

    expect(useApp.getState()).toMatchObject({ cursor: keys.soWhat, focus: 'inspector' });
  });

  test('the next song does not move the selection behind an open question', async () => {
    seconds = { sowhat: 1 };
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await userEvent.keyboard('d');

    await expect.element(bar()).toHaveTextContent('Blue in Green');

    expect(useApp.getState().cursor).toBe(keys.soWhat);
    await expect.element(page.getByRole('dialog')).toHaveTextContent('So What');
  });

  test('esc stops the music once there is nothing else to leave', async () => {
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await userEvent.keyboard('{Enter}');
    await expect.element(bar()).toBeVisible();

    await userEvent.keyboard('{Escape}');
    expect(useApp.getState().focus).toBe('tree');
    await expect.element(bar()).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await expect.element(bar()).not.toBeInTheDocument();
  });

  test('a song that cannot be had is said in the status line', async () => {
    stubServer(infoView(), sampleLibrary(), {
      route: ({ url }) => (url.pathname.endsWith('/audio') ? jsonResponse({ error: 'the stored audio is missing' }, 404) : undefined),
    });
    await select(keys.soWhat);

    await userEvent.keyboard('x');

    await expect.element(page.getByRole('status')).toHaveTextContent('the stored audio is missing');
    await expect.element(bar()).not.toBeInTheDocument();
  });

  test('a file that is no audio is said in the status line', async () => {
    stubServer(infoView(), sampleLibrary(), {
      route: ({ url }) => (url.pathname.endsWith('/audio') ? new Response('no audio', { headers: { 'Content-Type': 'audio/mpeg' } }) : undefined),
    });
    await select(keys.soWhat);

    await userEvent.keyboard('x');

    await expect.element(page.getByRole('status')).toHaveTextContent('“So What” cannot be played');
    await expect.element(bar()).not.toBeInTheDocument();
  });

  test('hearing a cut pauses the song, and going on with the song stops the cut', async () => {
    const audioTab = { id: 'audio', name: 'Audio', fields: [fieldView('cutStart', { label: 'Cut start', text: '0:00' })] };
    stubServer(infoView(), sampleLibrary(), {
      route: (request) => {
        if (request.url.pathname === '/api/tracks/sowhat') {
          return jsonResponse({ id: 'sowhat', title: 'So What', identified: true, tabs: [audioTab], path: '', dates: '', about: '', reveal: [] });
        }
        return request.url.pathname.endsWith('/preview') ? new Response(silentMp3(8), { headers: { 'Content-Type': 'audio/mpeg' } }) : songs(request);
      },
    });
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByTestId('value-cutStart')).toBeVisible();

    await userEvent.keyboard(' ');
    await expect.element(page.getByRole('status')).toHaveTextContent('Playing');
    await expect.element(bar().getByRole('button', { name: 'Play' })).toBeVisible();

    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(useApp.getState().playing).toBeNull();
  });

  test('a track started from another list silences the old one at once, while it is still loading', async () => {
    stubServer(infoView(), sampleLibrary(), {
      route: (request) => (request.url.pathname === '/api/tracks/watani/audio' ? new Promise<Response>(() => undefined) : songs(request)),
    });
    await select(keys.soWhat);
    await userEvent.keyboard('x');
    await expect.element(bar().getByRole('button', { name: 'Pause' })).toBeVisible();

    await select(keys.watani);
    await userEvent.keyboard('x');

    await expect.element(bar()).toHaveTextContent('Songs · 1 of 1');
    await expect.element(bar().getByRole('button', { name: 'Play' })).toBeVisible();
    await expect.element(bar()).toHaveTextContent('0:000:00');
  });
});
