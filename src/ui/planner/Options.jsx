import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/react.js';
import { colourOf, rgbOf } from '../../planner/look.js';
import { DISC_PRESETS, discPreset, FLAME_COLOURS, flagOf, fromHex, presetOf, toHex } from '../../planner/own.js';
import { DISC_SLOT, FLAME_SLOT } from '../../save/web.js';
import Glyph from '../Glyph.jsx';
import { useRevived } from '../version.js';
import { itemLabel, optionLabel } from './names.js';
import { ANGLES } from './thumbs.js';

const PAGE = 48;

export const swatch = (hex) => (hex ? `rgb(${rgbOf(hex).join(' ')})` : undefined);
const pictureKind = (item) => (item.source?.vinyl ? 'vinyl' : ANGLES[item.id] ? item.id : null);

function useSeen(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver((entries) => setSeen(entries.at(-1).isIntersecting), { rootMargin: '200px' });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return seen;
}

/** A decal's own picture, read when the card comes into view. */
function DecalPicture({ item, option, thumbs }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const url = seen && option.entry ? thumbs.decal(option, /^decal-(windshield|rearWindow)/.test(item.id)) : null;
  return <span ref={ref} className="pick-picture pick-flat">{url && <img src={url} alt="" />}</span>;
}

/** The picture of one choice, drawn from the game folder when the card comes into view. */
function Picture({ planner, keys, item, option, thumbs }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const [picture, setPicture] = useState(null);
  const only = pictureKind(item);
  let shown = planner.choose(item, keys, option.key);
  if (only === 'vinyl') {
    // The vinyl alone, in the colours of its layer.
    for (const other of planner.categories.find((c) => c.id === 'vinyls').items) if (other.id !== item.id) shown = planner.choose(other, shown, 0);
  }
  const colours = [colourOf(planner, keys, 'paint'), ...(item.colours?.map((c) => colourOf(planner, keys, c.id)) ?? []), colourOf(planner, keys, 'rimPaint')];
  const id = `${planner.carId}|${only}|${item.id}|${option.key}|${colours.join()}`;

  useEffect(() => {
    if (!seen) return undefined;
    let alive = true;
    thumbs.get(id, { planner, keys: shown, only }, () => alive).then((url) => { if (alive) setPicture({ id, url }); });
    return () => { alive = false; };
    // `id` names everything the picture depends on.
  }, [id, seen, thumbs]);

  return <span ref={ref} className="pick-picture">{picture?.url && <img src={picture.url} alt="" />}</span>;
}

/** A row of filters; one of them is on. */
export function Filters({ name, label, values, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="chips">
      {values.map(([id, text]) => (
        <label key={id} className="chip">
          <input type="radio" className="sr-only" name={name} checked={value === id} onChange={() => onChange(id)} />
          {text}
        </label>
      ))}
    </div>
  );
}

/** The own colours of the car on screen by part slot and colour key: those of its savegame (nfsu2.xyz) with the planner's own on top. */
export const CustomPaint = createContext(null);
/** What the colour pickers need: `set(slot, key, own)` (undefined takes it back, null hides one of the savegame), `fromSave`, `customCar`. */
export const OwnColours = createContext(null);

/** A colour picker that passes on its value a moment after the last change, so dragging does not rebuild the car all the time. */
function ColourInput({ value, onCommit, label }) {
  const [draft, setDraft] = useState(value);
  const timer = useRef(null);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (hex) => {
    setDraft(hex);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onCommit(hex), 120);
  };
  return <input type="color" aria-label={label} title={label} value={draft} onChange={(e) => change(e.target.value)} className="h-9 w-14 cursor-pointer rounded border border-soft bg-transparent p-0.5" />;
}

const OWN_NEONS = ['neon', 'neonEngine', 'neonTrunk'];

/** Under a paint: its own colour (Revived), any colour with an optional shimmer, replacing the chosen one on this car. */
function CustomNote({ planner, keys, item }) {
  const { t } = useI18n();
  const revived = useRevived();
  const colours = useContext(CustomPaint);
  const edit = useContext(OwnColours);
  const option = planner.current(item, keys);
  // Neons of the underglow, engine and trunk take an own colour on top of the chosen one (pulse or not), without shimmer.
  const neon = OWN_NEONS.includes(item.id);
  const paintable = neon || ['PAINT', 'RIM_PAINT', 'CALIPER_PAINT'].includes(item.source?.shared);
  if (!revived || !paintable || !option?.rgb || !option.key || (neon && option.name?.startsWith('NO ')) || !edit) return null;
  const slot = item.slots[0];
  const own = colours?.[slot]?.[option.key] ?? null;
  const stockColour = rgbOf(option.rgb);
  const set = (change) => edit.set(slot, option.key, { colour: own?.colour ?? stockColour, shimmer: own?.shimmer ?? null, flag: own?.flag ?? flagOf(option.name), ...change });
  const kept = !!edit.fromSave?.[slot]?.[option.key];
  return (
    <div className="mb-3 grid gap-2 rounded-lg border border-soft p-2 text-sm">
      <p className="m-0 font-semibold italic">{t('planner.ownColour')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-soft italic">{t('planner.customBase')}
          <ColourInput label={t('planner.customBase')} value={toHex(own?.colour ?? stockColour)} onCommit={(hex) => set({ colour: fromHex(hex) })} />
        </label>
        {!neon && <label className="slot-check">
          <input type="checkbox" checked={!!own?.shimmer} onChange={(e) => set({ shimmer: e.target.checked ? (own?.shimmer ?? own?.colour ?? stockColour) : null })} />
          <span>{t('planner.customShimmer')}</span>
        </label>}
        {own?.shimmer && <ColourInput label={t('planner.customShimmer')} value={toHex(own.shimmer)} onCommit={(hex) => set({ shimmer: fromHex(hex) })} />}
        {own && <button type="button" className="gbtn" onClick={() => edit.set(slot, option.key, kept ? null : undefined)}>{t('planner.ownReset')}</button>}
      </div>
      <p className="m-0 text-xs text-soft italic">{t('planner.ownHint')}{edit.customCar && <> {t('planner.ownCustomCar')}</>}</p>
    </div>
  );
}

/**
 * Under the brakes: the brake discs (Revived, Paint Shop > Brake Discs), one of the eight finishes or an own colour,
 * kept as an own colour of slot 0xff.
 */
function DiscNote({ item }) {
  const { t } = useI18n();
  const revived = useRevived();
  const colours = useContext(CustomPaint);
  const edit = useContext(OwnColours);
  if (!revived || !edit || item.id !== 'brakes') return null;
  const own = colours?.[DISC_SLOT]?.[0] ?? null;
  const kept = !!edit.fromSave?.[DISC_SLOT]?.[0];
  const label = t('planner.discColour');
  return (
    <div className="mb-3 grid gap-2 rounded-lg border border-soft p-2 text-sm">
      <p className="m-0 font-semibold italic">{label}</p>
      <fieldset className="swatches">
        <legend className="sr-only">{label}</legend>
        {DISC_PRESETS.map((rgb, i) => (
          <label key={i} className="swatch swatch-metal" style={{ '--colour': toHex(rgb) }} title={`${label} ${i + 1}`}>
            <input type="radio" className="sr-only" name="disc-finish" checked={own?.preset === i + 1} onChange={() => edit.set(DISC_SLOT, 0, discPreset(i + 1))} />
            <span className="sr-only">{`${label} ${i + 1}`}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-soft italic">{t('planner.ownColour')}
          <ColourInput label={t('planner.ownColour')} value={toHex(own && !own.preset ? own.colour : [128, 128, 128])} onCommit={(hex) => edit.set(DISC_SLOT, 0, { colour: fromHex(hex), shimmer: null, flag: 1 })} />
        </label>
        {own && <button type="button" className="gbtn" onClick={() => edit.set(DISC_SLOT, 0, kept ? null : undefined)}>{t('planner.ownReset')}</button>}
      </div>
      {edit.customCar && <p className="m-0 text-xs text-soft italic">{t('planner.ownCustomCar')}</p>}
    </div>
  );
}

/** Under the nitrous purge: the colour of the nitrous flame (Revived, Car Specialties > Nitrous Flame), one of nine. */
function FlameNote({ item }) {
  const { t } = useI18n();
  const revived = useRevived();
  const colours = useContext(CustomPaint);
  const edit = useContext(OwnColours);
  if (!revived || !edit || item.id !== 'nosPurge') return null;
  const own = colours?.[FLAME_SLOT]?.[0] ?? null;
  const kept = !!edit.fromSave?.[FLAME_SLOT]?.[0];
  const label = t('planner.flameColour');
  return (
    <div className="mb-3 grid gap-2 rounded-lg border border-soft p-2 text-sm">
      <p className="m-0 font-semibold italic">{label}</p>
      <fieldset className="swatches">
        <legend className="sr-only">{label}</legend>
        {FLAME_COLOURS.map((rgb, i) => (
          <label key={i} className="swatch swatch-plain" style={{ '--colour': toHex(rgb) }} title={`${label} ${i + 1}`}>
            <input type="radio" className="sr-only" name="flame-colour" checked={own?.preset === i + 1} onChange={() => edit.set(FLAME_SLOT, 0, presetOf(FLAME_SLOT, i + 1))} />
            <span className="sr-only">{`${label} ${i + 1}`}</span>
          </label>
        ))}
      </fieldset>
      {own && <button type="button" className="gbtn justify-self-start" onClick={() => edit.set(FLAME_SLOT, 0, kept ? null : undefined)}>{t('planner.ownReset')}</button>}
      {edit.customCar && <p className="m-0 text-xs text-soft italic">{t('planner.ownCustomCar')}</p>}
    </div>
  );
}

function Swatches({ planner, keys, item, options, current, onChoose }) {
  const { t } = useI18n();
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  const [group, setGroup] = useState(() => (current?.group ?? '') || groups[0] || '');
  const shown = groups.length > 1 ? group : groups[0];
  return (
    <>
      {groups.length > 1 && (
        <Filters
          name={`finish-${item.id}`}
          label={itemLabel(t, item)}
          value={group}
          onChange={setGroup}
          values={groups.map((g) => [g, g ? t(`planner.finish.${g}`) : itemLabel(t, item)])}
        />
      )}
      <CustomNote planner={planner} keys={keys} item={item} />
      <fieldset className="swatches">
        <legend className="sr-only">{itemLabel(t, item)}</legend>
        {options.filter((o) => (o.group ?? '') === shown).map((o) => {
          const label = optionLabel(t, planner, item, o);
          return (
            <label key={o.key} className={`swatch ${o.rgb ? `swatch-${o.group ?? 'plain'}` : 'swatch-text'}`} style={{ '--colour': swatch(o.rgb) }} title={label}>
              <input type="radio" className="sr-only" name={`pick-${item.id}`} checked={current === o} onChange={() => onChoose(o.key)} />
              {o.rgb ? <span className="sr-only">{label}</span> : <span>{label}</span>}
            </label>
          );
        })}
      </fieldset>
    </>
  );
}

/** All choices of one item as cards or colour swatches, with search and filters for the long lists. */
export default function Options({ planner, keys, item, thumbs, onChoose }) {
  const { t, num } = useI18n();
  const options = planner.options(item);
  const current = planner.current(item, keys);
  const value = keys[item.slots[0]];
  const carbonOn = current?.carbon !== undefined && value === current.carbon;
  const size = current?.sizes?.find((s) => s.key === value)?.size;

  const groupOf = item.source?.vinyl ? (o) => o.group : item.source?.rims ? (o) => o.brand : null;
  const groups = groupOf ? [...new Set(options.map(groupOf).filter(Boolean))] : [];
  if (item.source?.rims) groups.sort();
  const [group, setGroup] = useState(() => (current && groupOf?.(current)) || '');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const choose = (option) => {
    const sized = option.sizes?.find((s) => s.size === size)?.key;
    onChoose(carbonOn && option.carbon !== undefined ? option.carbon : sized ?? option.key);
  };

  if (item.colour) return <Swatches planner={planner} keys={keys} item={item} options={options} current={current} onChoose={onChoose} />;

  const words = query.trim().toLowerCase();
  const found = options.filter((o) => (!group || !groupOf || o.name === null || groupOf(o) === group)
    && (!words || `${o.brand ?? ''} ${optionLabel(t, planner, item, o)}`.toLowerCase().includes(words)));
  // The chosen card stays on the first page.
  const at = found.indexOf(current);
  const shown = found.slice(0, Math.max(limit, at + 1));
  const flat = !!item.source?.decal;
  const pictures = thumbs && (flat || pictureKind(item));

  return (
    <div className="grid gap-2">
      <DiscNote item={item} />
      <FlameNote item={item} />
      {options.length > 12 && (
        <input type="search" className="search" aria-label={t('planner.search')} placeholder={t('planner.search')} value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
      )}
      {groups.length > 1 && (
        <Filters
          name={`group-${item.id}`}
          label={t('planner.filter')}
          value={group}
          onChange={(g) => { setGroup(g); setLimit(PAGE); }}
          values={[['', t('planner.all')], ...groups.map((g) => [g, item.source.vinyl ? t(`planner.vinyl.${g}`) : g])]}
        />
      )}
      {current?.carbon !== undefined && (
        <button type="button" className="gbtn justify-self-start" aria-pressed={carbonOn} onClick={() => onChoose(carbonOn ? current.key : current.carbon)}>{t('planner.carbon')}</button>
      )}
      {current?.sizes?.length > 1 && (
        <Filters name={`size-${item.id}`} label={t('planner.size')} value={size} onChange={(s) => onChoose(current.sizes.find((x) => x.size === s).key)} values={current.sizes.map((s) => [s.size, `${s.size}″`])} />
      )}
      <div role="radiogroup" aria-label={itemLabel(t, item)} className={`picks ${pictures ? '' : 'picks-text'}`}>
        {shown.map((o) => (
          <label key={`${o.brand}|${o.key}`} className="pick">
            <input type="radio" className="sr-only" name={`pick-${item.id}`} checked={current === o} onChange={() => choose(o)} />
            {pictures && (flat
              ? <DecalPicture item={item} option={o} thumbs={thumbs} />
              : <Picture planner={planner} keys={keys} item={item} option={o} thumbs={thumbs} />)}
            <span className="pick-name">{optionLabel(t, planner, item, o)}</span>
            {(o.brand || o.level > 0) && (
              <span className="pick-note">
                {o.brand}
                {o.level > 0 && <span className="tag text-amber" title={t('planner.levelHint', { n: o.level })}>{t('planner.level', { n: o.level })}</span>}
              </span>
            )}
            <span className="pick-check" aria-hidden="true"><Glyph name="check" /></span>
          </label>
        ))}
      </div>
      {!found.length && <p className="m-0 text-center text-soft italic">{t('planner.noHits')}</p>}
      {found.length > shown.length && (
        <button type="button" className="gbtn" onClick={() => setLimit((n) => n + PAGE * 2)}>{t('planner.more', { n: num(found.length - shown.length, 0) })}</button>
      )}
    </div>
  );
}
