import { itemPicture } from '../../app/names';
import { stoneName } from '../../core/data';
import type { Copy } from '../../core/rules/items';
import { Picture } from '../../ui/Picture';

/** What a copy looks like, with the precious stone that is set in it. */
export function ItemPicture({ copy: { id, stone } }: { copy: Copy }) {
  return (
    <>
      <Picture id={itemPicture(id)} />
      {stone && (
        <i className={`set-stone set-stone--${stone.size}`}>
          <Picture id={stone.id} label={stoneName(stone)} />
        </i>
      )}
    </>
  );
}
