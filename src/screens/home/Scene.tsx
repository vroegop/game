import { SCENES, type Shot } from '../../app/scenes';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { useLinger } from '../../ui/hooks';

/** As long as the way out in CSS. */
const LEAVE_MS = 400;

/** The words of a scene, over the world. A tap anywhere ends it. */
export function Scene() {
  const scene = useGame((s) => s.scene);
  const endScene = useGame((s) => s.endScene);
  const { shown, leaving } = useLinger(scene, LEAVE_MS);
  if (!shown) return null;
  const shots: readonly Shot[] = SCENES[shown.id];
  const text = shots.slice(0, shown.shot + 1).findLast((shot) => shot.text)?.text;
  return (
    <Button
      look="plain"
      cue={null}
      className={`scene ${leaving ? 'scene--leaving' : ''}`}
      aria-label="Skip"
      onClick={endScene}
    >
      <span className={`scene__dark ${shown.dark ? 'scene__dark--on' : ''}`} />
      <span key={text} className="scene__text" role="status">
        {text}
      </span>
      <small>Tap to skip</small>
    </Button>
  );
}
