import { useState } from 'react';
import { say } from '../../app/messages';
import { reportDetails, useDraft } from '../../app/report';
import { REPORT_KINDS, reportText, type ReportKind } from '../../app/reportText';
import { shareText } from '../../platform/share';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

const QUESTIONS: Record<ReportKind, string> = {
  broken: 'What went wrong, and what did you do just before?',
  unclear: 'What did you not understand?',
  idea: 'What would make the game better?',
};

export function FeedbackSheet({ leaving, onClose }: SheetProps) {
  const { kind, words } = useDraft();
  const [sending, setSending] = useState(false);
  // From the moment the player opened this, before the keyboard changed the size of the page.
  const [details] = useState(reportDetails);

  const send = async () => {
    setSending(true);
    const result = await shareText('Campfire Isles feedback', reportText(kind, words, details));
    setSending(false);
    if (result === 'cancelled') return;
    if (result === 'failed')
      return say('That did not work', 'Your words are still here. Try again.', { bad: true });
    // Copied words still have to be pasted, so they stay in case that goes wrong.
    if (result === 'shared') useDraft.setState({ words: '' });
    onClose();
    if (result === 'shared') say('Thank you!', 'This makes the game better.');
    else say('Copied', 'Paste it in a message to the person who invited you.');
  };

  return (
    <Sheet title="Feedback" leaving={leaving} onClose={onClose}>
      <div className="tabs" role="radiogroup" aria-label="What is it about?">
        {(Object.keys(REPORT_KINDS) as ReportKind[]).map((id) => (
          <Button
            key={id}
            look="plain"
            cue="toggle"
            role="radio"
            aria-checked={id === kind}
            onClick={() => useDraft.setState({ kind: id })}
          >
            {REPORT_KINDS[id]}
          </Button>
        ))}
      </div>
      <textarea
        className="feedback__words"
        aria-label={QUESTIONS[kind]}
        placeholder={QUESTIONS[kind]}
        rows={5}
        maxLength={2000}
        value={words}
        onChange={(e) => useDraft.setState({ words: e.target.value })}
      />
      <Button className="btn--wide" disabled={!words.trim() || sending} onClick={() => void send()}>
        Send
      </Button>
      <p className="note feedback__how">
        Pick a chat or your mail, and send it to the person who invited you. A screenshot helps too.
      </p>
      <details className="feedback__details">
        <summary>What goes along</summary>
        <ul>
          {details.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </Sheet>
  );
}
