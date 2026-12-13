export const AVATARS = [1, 2, 3, 4, 5].map(id => ({
  id,
  image: `assets/avatars/grumpi-${id}.svg`
}));

export function getAvatarImagePath(id: number | null | undefined): string {
  return AVATARS.find(avatar => avatar.id === id)?.image ?? 'assets/avatars/predefinido.png';
}
