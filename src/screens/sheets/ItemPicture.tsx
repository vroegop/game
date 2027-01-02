import { itemPicture } from '../../app/names';
import { GRADES, stoneName } from '../../core/data';
import type { Copy } from '../../core/rules/items';
import { Picture } from '../../ui/Picture';

/** What a copy looks like, with the precious stone that is set in it and the mark of a good smith. */
export function ItemPicture({ copy: { id, stone, grade } }: { copy: Copy }) {
  return (
    <>
      <Picture id={itemPicture(id)} />
      {grade && (
        <i className={`smiths-mark smiths-mark--${grade}`} role="img" aria-label={GRADES[grade].name}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 2l2.9 6.4 7 .8-5.2 4.7 1.4 6.9L12 17.3l-6.1 3.5 1.4-6.9L2.1 9.2l7-.8z" />
          </svg>
        </i>
      )}
      {stone && (
        <i className={`set-stone set-stone--${stone.size}`}>
          <Picture id={stone.id} label={stoneName(stone)} />
        </i>
      )}
    </>
  );
}
