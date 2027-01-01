import { useState } from 'react';
import { useLive } from '../../app/live';
import { capePicture } from '../../app/names';
import { useGame } from '../../app/store';
import { CAPE_STARS, GREAT_CAPES, isGreatCape, SKILL_IDS, SKILLS, type CapeId } from '../../core/data';
import type { Player } from '../../core/player';
import { capeName, capeTitle } from '../../core/rules/mastery';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { SheetFoot } from '../../ui/Sheet';

const CAPES: readonly CapeId[] = [...SKILL_IDS, 'collector', 'keeper'];
const isMasterOf = ({ mastery }: Player, id: CapeId) => isGreatCape(id) || mastery.isMaster(id);

export function CapeSlot({ picked, onPick }: { picked: boolean; onPick: () => void }) {
  const cape = useLive((g) => g.player.cape);
  const isNew = useLive(({ player }) => !player.cape && player.mastery.capes.length > 0);
  return (
    <Button
      look="plain"
      className={`gear__slot ${cape ? '' : 'gear__slot--empty'}`}
      aria-pressed={picked}
      aria-label={`Cape: ${cape ? capeName(cape.id, cape.isMaster) : 'nothing'}`}
      onClick={onPick}
    >
      <Picture id={cape ? capePicture(cape.id, cape.isMaster) : capePicture('collector')} />
      {isNew && <i className="dot" />}
    </Button>
  );
}

/** Every cape that there is. They only show what somebody is good at, so the ones to come are here too. */
export function Capes() {
  const player = useLive((g) => g.player);
  const showMenu = useGame((s) => s.showMenu);
  const worn = player.cape?.id;
  const [chosen, setChosen] = useState<CapeId>(
    () => worn ?? player.mastery.capes[0] ?? player.mastery.closest ?? 'keeper',
  );
  const has = player.hasCape(chosen);
  const isMaster = isMasterOf(player, chosen);
  return (
    <>
      <SheetFoot label="Cape">
        <div className="foot__head">
          <span className={`foot__plate ${has ? '' : 'foot__plate--closed'}`}>
            <Picture id={capePicture(chosen, isMaster)} />
          </span>
          <p className="foot__name">
            <b>{capeName(chosen, has ? isMaster : isGreatCape(chosen))}</b>
            <small>
              {has ? capeTitle(chosen, isMaster) || 'Five stars put gold on it' : howTo(player, chosen)}
            </small>
          </p>
          {has ? (
            <Button
              look={worn === chosen ? 'sand' : 'gold'}
              cue={null}
              onClick={() => player.wearCape(worn === chosen ? null : chosen)}
            >
              {worn === chosen ? 'Take off' : 'Wear it'}
            </Button>
          ) : (
            <Button
              look="sand"
              onClick={() =>
                showMenu(
                  chosen === 'collector'
                    ? { tab: 'book' }
                    : isGreatCape(chosen)
                      ? { tab: 'skills' }
                      : { tab: 'skills', skill: chosen },
                )
              }
            >
              Show me how
            </Button>
          )}
        </div>
      </SheetFoot>
      <div className="capes">
        {CAPES.map((id) => {
          const isOpen = player.hasCape(id);
          return (
            <Button
              key={id}
              look="plain"
              className={isOpen ? 'cape' : 'cape cape--closed'}
              aria-pressed={id === chosen}
              aria-label={`${capeName(id, isMasterOf(player, id))}, ${isOpen ? 'yours' : 'not won yet'}`}
              onClick={() => setChosen(id)}
            >
              <Picture id={capePicture(id, isMasterOf(player, id))} />
              {id === worn && <Icon name="check" />}
            </Button>
          );
        })}
      </div>
    </>
  );
}

function howTo({ mastery }: Player, id: CapeId): string {
  if (isGreatCape(id)) return GREAT_CAPES[id].how;
  return `For ${CAPE_STARS} stars in ${SKILLS[id].name.toLowerCase()}. You have ${mastery.stars(id)}`;
}
