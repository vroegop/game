import { useMessages } from '../app/messages';
import { Picture } from './Picture';

const out = (leaving: boolean) => (leaving ? 'leaving' : '');

/** One short message at a time, and big moments. */
export function Messages() {
  const { banner, cheer } = useMessages();
  return (
    <div className="messages" role="status">
      {banner && (
        <div key={banner.id} className={`banner ${banner.bad ? 'banner--bad' : ''} ${out(banner.leaving)}`}>
          {banner.picture && <Picture id={banner.picture} />}
          <div>
            <b>{banner.title}</b>
            {banner.text && <span>{banner.text}</span>}
          </div>
        </div>
      )}
      {cheer && (
        <div key={cheer.id} className={`cheer ${out(cheer.leaving)}`}>
          <div className="cheer__rays" />
          <Picture id={cheer.picture} />
          <b>{cheer.title}</b>
          <span>{cheer.text}</span>
        </div>
      )}
    </div>
  );
}

/** What was just picked up, under the backpack. */
export function Feed({ low }: { low: boolean }) {
  const feed = useMessages((s) => s.feed);
  return (
    <div className={`feed ${low ? 'feed--low' : ''}`} aria-live="polite">
      {feed.map(({ id, picture, text, n, leaving }) => (
        <p key={id} className={out(leaving)}>
          <Picture id={picture} />
          {n > 0 ? (
            <>
              <b key={n}>+{n}</b> {text}
            </>
          ) : (
            <b>{text}</b>
          )}
        </p>
      ))}
    </div>
  );
}
