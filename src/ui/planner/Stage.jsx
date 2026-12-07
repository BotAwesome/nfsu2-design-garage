import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/react.js';
import { materialOf } from '../../planner/game/gameShader.js';
import { canPickFolder } from '../../planner/game/files.js';
import { bounds, createView } from '../../planner/game/view.js';
import { groupLook, lookOf } from '../../planner/look.js';
import { download } from '../download.js';
import Glyph from '../Glyph.jsx';
import { carPicture } from '../pictures.js';
import { onBackdrop, SHOT_SIZE } from './shot.js';

/** Camera places: azimuth, elevation, distance, point looked at. x forward, y left, z up. */
const SHOTS = {
  hero: [0.72, 0.2, 9.6, [0.1, 0, 0.35]],
  front: [0.45, 0.13, 7.8, [0.9, 0, 0.35]],
  rear: [2.65, 0.16, 7.8, [-0.9, 0, 0.35]],
  spoiler: [2.45, 0.36, 7.4, [-1.1, 0, 0.6]],
  side: [1.5708, 0.09, 9.4, [0, 0, 0.35]],
  hood: [0.3, 0.62, 7.2, [0.9, 0, 0.55]],
  top: [0.7, 0.62, 8.4, [0, 0, 0.7]],
  mirror: [0.62, 0.22, 5.6, [0.5, 0.4, 0.65]],
  lamp: [0.22, 0.1, 5.8, [1.6, 0.2, 0.45]],
  tail: [2.92, 0.13, 5.8, [-1.6, 0.2, 0.55]],
  pipe: [2.7, 0.1, 5, [-1.7, 0.2, 0.25]],
  wheel: [1.35, 0.07, 4.4, [1.3, 0.7, 0.15]],
  right: [-1.5708, 0.09, 9.4, [0, 0, 0.35]],
  windscreen: [0.2, 0.5, 6.2, [0.4, 0, 0.85]],
  rearScreen: [2.94, 0.5, 6.2, [-0.7, 0, 0.85]],
  trunk: [2.85, 0.42, 6.6, [-1.4, 0, 0.7]],
  engine: [0.35, 0.62, 6.6, [1.2, 0, 0.6]],
  doors: [1.05, 0.25, 9.2, [0, 0, 0.5]],
  neon: [0.8, 0.07, 9.2, [0.1, 0, 0.22]],
};
const SHOT_FOR = {
  frontBumper: 'front', rearBumper: 'rear', skirt: 'side', hood: 'hood', spoiler: 'spoiler', roofScoop: 'top', mirrors: 'mirror',
  headlights: 'lamp', headlightColour: 'lamp', taillights: 'tail', exhaust: 'pipe', exhaustPaint: 'pipe', rims: 'wheel', rimPaint: 'wheel',
  brakes: 'wheel', caliperPaint: 'wheel', neon: 'neon', neonEngine: 'engine', neonTrunk: 'trunk', neonCabin: 'doors', neonFrame: 'doors',
  engine: 'engine', enginePaint: 'engine', audioPaint: 'trunk', doorStyle: 'doors', hydraulics: 'side', tint: 'side', spoilerPaint: 'spoiler',
  mirrorPaint: 'mirror', roofPaint: 'top', carbonHood: 'hood', carbonTrunk: 'spoiler', vinyls: 'side',
  'decal-hood': 'hood', 'decal-windshield': 'windscreen', 'decal-rearWindow': 'rearScreen', 'decal-doorLeft': 'side',
  'decal-quarterLeft': 'side', 'decal-doorRight': 'right', 'decal-quarterRight': 'right',
};
const shotFor = (focus) => SHOT_FOR[focus] ?? (focus?.startsWith('audio') ? 'trunk' : null);

/** How the car poses for a choice, as the game shows it: the trunk open for the audio, the lights out for neon. */
function poseFor(focus = '') {
  return {
    trunk: focus.startsWith('audio') || focus === 'neonTrunk',
    hood: ['engine', 'enginePaint', 'neonEngine'].includes(focus),
    doors: ['doorStyle', 'neonCabin', 'neonFrame'].includes(focus),
    dark: focus.startsWith('neon'),
    bounce: focus === 'hydraulics',
  };
}
const POSES = [['doors', 'planner.view.doors'], ['hood', 'planner.view.hood'], ['trunk', 'planner.view.trunk']];

const PRESETS = [['hero', 'planner.view.angle'], ['front', 'planner.view.front'], ['side', 'planner.view.side'], ['rear', 'planner.view.rear'], ['top', 'planner.view.top']];

const LIGHT = 'nfsu2-stage-light';
const SHADER = 'nfsu2-stage-shader';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const canCopyPictures = () => typeof window.ClipboardItem === 'function' && !!navigator.clipboard?.write;

function Car3d({ car3d, planner, keys, custom, focus, shot, garage, own, pose, onPick, onFail }) {
  const { t } = useI18n();
  const canvas = useRef(null);
  const view = useRef(null);
  const look = useRef(null);
  const tween = useRef(0);
  const press = useRef(null); // where the pointer went down, to tell a click from a turn
  const stay = useRef(null); // the focus a click asked for: the camera stays where the player looks
  const [busy, setBusy] = useState(true);
  const [said, setSaid] = useState(null); // what became of the last picture

  /** How a group is drawn; with the game's shader also by which of its materials. */
  const dress = (group) => {
    const { colours, planned, game } = look.current;
    const style = groupLook(colours, group);
    if (!game) return style;
    return { ...style, ...materialOf(game, planner, planned, group) };
  };
  const draw = () => view.current?.render(dress);
  useEffect(() => {
    if (!said) return undefined;
    const timer = setTimeout(() => setSaid(null), 4000);
    return () => clearTimeout(timer);
  }, [said]);

  /** The car as it stands, as a file of the asked kind. */
  const picture = (type, quality) => new Promise((resolve, reject) => {
    view.current.render(dress, SHOT_SIZE);
    const flat = onBackdrop(canvas.current, garage);
    draw();
    flat.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(type))), type, quality);
  });
  const copy = async () => {
    try {
      // The clipboard takes the promise, so nothing is awaited between the click and the call.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture('image/png') })]);
      setSaid('planner.imageCopied');
    } catch {
      setSaid('planner.imageFailed');
    }
  };
  const save = async () => {
    try {
      const blob = await picture('image/webp', 0.92);
      // A browser that cannot write WebP hands out PNG.
      download(blob, `design-garage-${planner.carId}.${blob.type.split('/')[1]}`);
    } catch {
      setSaid('planner.imageFailed');
    }
  };

  useEffect(() => {
    try {
      view.current = createView(canvas.current);
    } catch (error) {
      onFail(error);
      return undefined;
    }
    const watch = new ResizeObserver(() => look.current && draw());
    watch.observe(canvas.current);
    // Zooming keeps the page where it is, so this listener must be allowed to stop the scroll.
    const zoom = (event) => {
      event.preventDefault();
      const camera = view.current.camera;
      camera.distance = Math.min(16, Math.max(3, camera.distance * Math.exp(event.deltaY * 0.001)));
      draw();
    };
    const element = canvas.current;
    element.addEventListener('wheel', zoom, { passive: false });
    return () => {
      cancelAnimationFrame(tween.current);
      watch.disconnect();
      element.removeEventListener('wheel', zoom);
      const old = view.current;
      old.setGroups([]);
      old.setFloor(null);
      old.setSkin(null);
      old.setRoom(null);
      // Browsers allow only a few WebGL canvases: give this one back once it has left the page.
      setTimeout(() => { if (!element.isConnected) old.destroy(); });
      view.current = null;
      look.current = null;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setBusy(true);
    Promise.all([car3d.scene(planner, keys, null, pose), car3d.skin(planner, keys, custom)])
      .then(([groups, skin]) => {
        if (!alive || !view.current) return;
        let game = own ? null : car3d.game;
        try {
          view.current.setGame(game);
        } catch (error) {
          // A browser that cannot build it draws with our own.
          console.warn(error);
          game = null;
        }
        look.current = { colours: lookOf(planner, keys, custom), planned: keys, game };
        view.current.setSkin(skin);
        view.current.setGroups(groups);
        view.current.scene.garage = garage;
        view.current.setRoom(garage ? car3d.room : null, bounds(groups));
        view.current.setFloor(bounds(groups), look.current.colours.neon);
        const { neons, headlight } = look.current.colours;
        view.current.scene.neon = neons.neon;
        view.current.scene.lampTint = headlight ? headlight.map((v) => (v / 255) * 1.5 + 0.04) : [0.6, 0.63, 0.74];
        draw();
        setBusy(false);
      })
      .catch((error) => { if (alive) onFail(error); });
    return () => { alive = false; };
  }, [car3d, keys.join(), JSON.stringify(custom), garage, own, pose.doors, pose.hood, pose.trunk]);

  // Lights out and the hydraulics need no new car, only a new picture.
  useEffect(() => {
    if (!view.current) return;
    Object.assign(view.current.scene, { dark: pose.dark, bounce: pose.bounce });
    if (look.current) draw();
  }, [pose.dark, pose.bounce]);

  // Spinners turn, neon pulses and hydraulics bounce while the picture is on screen, unless motion is unwanted.
  useEffect(() => {
    if (busy || calm()) return undefined;
    let frame = 0;
    const step = (now) => {
      if (view.current?.moving() && look.current) {
        view.current.scene.time = now / 1000;
        draw();
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [busy]);

  // The camera glides to the part being chosen.
  useEffect(() => {
    if (!view.current) return;
    const clicked = !shot.name && stay.current === focus;
    if (!clicked) stay.current = null;
    if (clicked) return;
    const [azimuth, elevation, distance, centre] = SHOTS[shot.name ?? shotFor(focus) ?? 'hero'];
    const camera = view.current.camera;
    const from = { azimuth: camera.azimuth, elevation: camera.elevation, distance: camera.distance, centre: [...camera.centre] };
    // The short way round.
    const turn = ((azimuth - from.azimuth + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const start = performance.now();
    cancelAnimationFrame(tween.current);
    const step = (now) => {
      const k = calm() ? 1 : Math.min(1, (now - start) / 450);
      const e = 1 - (1 - k) ** 3;
      camera.azimuth = from.azimuth + turn * e;
      camera.elevation = from.elevation + (elevation - from.elevation) * e;
      camera.distance = from.distance + (distance - from.distance) * e;
      camera.centre = from.centre.map((v, i) => v + (centre[i] - v) * e);
      if (look.current) draw();
      if (k < 1) tween.current = requestAnimationFrame(step);
    };
    tween.current = requestAnimationFrame(step);
  }, [focus, shot]);

  const turnBy = (dx, dy) => {
    cancelAnimationFrame(tween.current);
    const camera = view.current.camera;
    camera.azimuth -= dx;
    camera.elevation = Math.min(1.3, Math.max(-0.06, camera.elevation + dy));
    draw();
  };
  const onPointerMove = (event) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) turnBy(event.movementX * 0.008, event.movementY * 0.006);
  };
  const onPointerUp = (event) => {
    const from = press.current;
    press.current = null;
    if (!from || busy || Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 6) return;
    const box = event.currentTarget.getBoundingClientRect();
    const group = view.current?.pick(event.clientX - box.left, event.clientY - box.top);
    if (group) stay.current = onPick(group);
  };
  const onKeyDown = (event) => {
    const step = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[event.key];
    const zoom = { '+': 0.9, '-': 1.1 }[event.key];
    if (!step && !zoom) return;
    event.preventDefault();
    if (step) turnBy(...step);
    else {
      view.current.camera.distance *= zoom;
      draw();
    }
  };

  return (
    <>
      <canvas
        ref={canvas}
        className="stage-canvas"
        tabIndex={0}
        role="img"
        aria-label={t('planner.canvas')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current = e.button === 0 ? [e.clientX, e.clientY] : null;
        }}
        onPointerUp={onPointerUp}
        onPointerMove={onPointerMove}
        onKeyDown={onKeyDown}
      />
      <div className="stage-tools">
        {canCopyPictures() && <button type="button" className="stage-button" disabled={busy} title={t('planner.copyImage')} onClick={copy}><Glyph name="copy" /> <span>{t('planner.copyImage')}</span></button>}
        <button type="button" className="stage-button" disabled={busy} title={t('planner.saveImage')} onClick={save}><Glyph name="save" /> <span>{t('planner.saveImage')}</span></button>
      </div>
      {busy && <p className="stage-busy" role="status">{t('planner.loading')}</p>}
      {said && !busy && <p className="stage-busy" role="status">{t(said)}</p>}
    </>
  );
}

/** What stands in the middle: the planned car in 3D, or its picture while the models are not there. */
export default function Stage({ state, custom, car3d, keys, focus, error, onPick, onFail }) {
  const { t } = useI18n();
  const input = useRef(null);
  const [shot, setShot] = useState({ name: null });
  const [garage, setGarage] = useState(() => localStorage.getItem(LIGHT) !== 'studio');
  const [own, setOwn] = useState(() => localStorage.getItem(SHADER) === 'own');
  const shade = () => {
    localStorage.setItem(SHADER, own ? 'game' : 'own');
    setOwn(!own);
  };
  const light = () => {
    localStorage.setItem(LIGHT, garage ? 'studio' : 'garage');
    setGarage(!garage);
  };
  // Each choice poses the car anew; the buttons change the pose until the next choice.
  const [pose, setPose] = useState(() => poseFor(focus));
  useEffect(() => {
    setShot((s) => (s.name ? { name: null } : s));
    setPose(poseFor(focus));
  }, [focus]);
  const flip = (part) => setPose((p) => ({ ...p, [part]: !p[part] }));
  const hydraulics = state.planner.current(state.planner.item('hydraulics'), keys);
  const bounces = !!hydraulics?.level;
  const pick = () => (canPickFolder() ? state.pickFolder() : input.current.click());
  const shown = error ? null : car3d;

  return (
    <div className={`stage ${shown && garage ? 'stage-garage' : ''}`}>
      {shown ? (
        <>
          <Car3d key={shown.carId} car3d={shown} planner={state.planner} keys={keys} custom={custom} focus={focus} shot={shot} garage={garage} own={own} pose={pose} onPick={onPick} onFail={onFail} />
          <div className="stage-views" role="group" aria-label={t('planner.view.label')}>
            {PRESETS.map(([name, label]) => <button type="button" key={name} className="stage-button" onClick={() => setShot({ name })}>{t(label)}</button>)}
            <button type="button" className="stage-button" aria-pressed={garage} onClick={light}>{t('planner.view.garage')}</button>
            {shown.game && <button type="button" className="stage-button" aria-pressed={!own} onClick={shade}>{t('planner.view.gameShader')}</button>}
            {POSES.map(([part, label]) => <button type="button" key={part} className="stage-button" aria-pressed={pose[part]} onClick={() => flip(part)}>{t(label)}</button>)}
            {garage && <button type="button" className="stage-button" aria-pressed={pose.dark} onClick={() => flip('dark')}>{t('planner.view.lightsOff')}</button>}
            {bounces && <button type="button" className="stage-button" aria-pressed={pose.bounce} onClick={() => flip('bounce')}>{t('planner.view.bounce')}</button>}
          </div>
          <div className="stage-tools stage-folder">
            <button type="button" className="stage-button" title={t('planner.closeFolder')} onClick={state.closeFolder}><Glyph name="folder" /> <span>{t('planner.closeFolder')}</span></button>
          </div>
        </>
      ) : (
        <div className="stage-still">
          <img src={carPicture(state.carId)} alt="" />
          <div className="stage-offer">
            {state.folder && !error && <p className="stage-note" role="status">{t('planner.loading')}</p>}
            {state.folder && error && <button type="button" className="gbtn" onClick={pick}><Glyph name="folder" /> {t('planner.otherFolder')}</button>}
            {!state.folder && (
              <>
                {state.remembered && <button type="button" className="gbtn gbtn-run" onClick={state.reconnect}><Glyph name="cube" /> {t('planner.reconnect', { folder: state.remembered.name })}</button>}
                <button type="button" className={`gbtn ${state.remembered ? '' : 'gbtn-run'}`} onClick={pick}><Glyph name="folder" /> {t('planner.openFolder')}</button>
              </>
            )}
            <p className="stage-note stage-hint">{t('planner.folderHint')}</p>
            {(state.folderError || error) && <p className="stage-note text-amber" role="alert">{t(error ? 'planner.failed3d' : 'planner.wrongFolder')}</p>}
          </div>
        </div>
      )}
      <input ref={input} type="file" webkitdirectory="" className="sr-only" tabIndex={-1} aria-label={t('planner.openFolder')} onChange={(e) => { if (e.target.files.length) state.pickFiles(e.target.files); }} />
    </div>
  );
}
