const AVATAR_GRADIENTS = [
  'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  'bg-violet-500/20 text-violet-400 border-violet-500/30',
  'bg-amber-500/20 text-amber-400 border-amber-500/30',
  'bg-rose-500/20 text-rose-400 border-rose-500/30',
  'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  'bg-fuchsia-500/20 text-fuchsia-400 border-fuchsia-500/30',
  'bg-orange-500/20 text-orange-400 border-orange-500/30',
  'bg-teal-500/20 text-teal-400 border-teal-500/30',
  'bg-lime-500/20 text-lime-400 border-lime-500/30',
  'bg-pink-500/20 text-pink-400 border-pink-500/30',
];

export function getAvatarColor(seed?: string | null): string {
  if (!seed) return AVATAR_GRADIENTS[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[index];
}