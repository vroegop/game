import { pictureUrl, type PictureId } from '../assets/pictures';

/** A picture of something in the game. Decorative, unless `label` says what it stands for. */
export function Picture({ id, label = '' }: { id: PictureId; label?: string }) {
  return <img src={pictureUrl(id)} alt={label} draggable={false} />;
}
