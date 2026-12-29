import { useGame } from '../app/store';
import { Button } from '../ui/Button';

export function TitleScreen() {
  const go = useGame((s) => s.go);
  const openSettings = useGame((s) => s.openSettings);
  return (
    <div className="screen title">
      <h1 className="logo">Ember</h1>
      <div className="title__actions">
        <Button onClick={() => go('camp')}>Play</Button>
        <Button look="secondary" onClick={() => openSettings(true)}>
          Settings
        </Button>
      </div>
    </div>
  );
}
