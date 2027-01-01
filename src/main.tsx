import '@fontsource/lilita-one/latin-400.css';
import '@fontsource-variable/nunito/index.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/home.css';
import './styles/quick.css';
import './styles/messages.css';
import './styles/builder.css';
import './styles/dungeon.css';
import './styles/hunt.css';
import './styles/things.css';
import './styles/quests.css';
import './styles/gear.css';
import './styles/sheets.css';
import './styles/feedback.css';
import './styles/title.css';
import './styles/wipe.css';
import './styles/hand.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { bootstrap } from './app/bootstrap';
import { fitInterface } from './app/scale';

fitInterface();
await bootstrap();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
