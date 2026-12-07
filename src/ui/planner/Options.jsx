import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/react.js';
import { colourOf, rgbOf } from '../../planner/look.js';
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

/** The own colours of the open savegame's car by part slot and colour key (from nfsu2.xyz), or null. */
export const CustomPaint = createContext(null);

/** Under the body paint always: own colours exist only on Revived; under any colour, the car's own one when it has it. */
function CustomNote({ planner, keys, item }) {
  const { t } = useI18n();
  const revived = useRevived();
  const own = useContext(CustomPaint)?.[item.slots[0]]?.[planner.current(item, keys)?.key];
  const dot = (rgb, label) => <span className="inline-block h-4 w-4 rounded-full border border-soft align-middle" style={{ background: `rgb(${rgb.join(' ')})` }} title={label} />;
  // The hint that own colours exist only on nfsu2.xyz sits under the body paint; the car's own colours under any colour.
  const hint = item.id === 'paint';
  if (!revived || (!own && !hint)) return null;
  return (
    <div className="mt-3 grid gap-1 rounded-lg border border-soft p-2 text-sm italic text-soft">
      {own && (
        <p className="m-0 text-white">
          {t('planner.customOwn')} {dot(own.colour, t('planner.customBase'))} {t('planner.customBase')}
          {own.shimmer && <> {dot(own.shimmer, t('planner.customShimmer'))} {t('planner.customShimmer')}</>}
        </p>
      )}
      {hint && <p className="m-0">{t('planner.customOnly')}</p>}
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
      <CustomNote planner={planner} keys={keys} item={item} />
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
