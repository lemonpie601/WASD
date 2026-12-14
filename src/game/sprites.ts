export type SpriteName =
  | 'soli'
  | 'tree_oak'
  | 'tree_pine'
  | 'tent'
  | 'signpost'
  | 'coin'
  | 'prop_desert'
  | 'prop_ice'
  | 'prop_volcano'
  | 'prop_space';

const SPRITE_URLS: Record<SpriteName, string> = {
  soli: '/assets/soli.png',
  tree_oak: '/assets/tree_oak.png',
  tree_pine: '/assets/tree_pine.png',
  tent: '/assets/tent.png',
  signpost: '/assets/signpost.png',
  coin: '/assets/coin.png',
  prop_desert: '/assets/prop_desert.png',
  prop_ice: '/assets/prop_ice.png',
  prop_volcano: '/assets/prop_volcano.png',
  prop_space: '/assets/prop_space.png',
};

const cache: Partial<Record<SpriteName, HTMLImageElement>> = {};
const loaded: Partial<Record<SpriteName, boolean>> = {};
let initialized = false;

export function preloadSprites(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  (Object.keys(SPRITE_URLS) as SpriteName[]).forEach((name) => {
    const img = new Image();
    img.onload = () => {
      loaded[name] = true;
    };
    img.onerror = () => {
      loaded[name] = false;
    };
    img.src = SPRITE_URLS[name];
    cache[name] = img;
  });
}

export function getSprite(name: SpriteName): HTMLImageElement | null {
  if (!initialized) preloadSprites();
  const img = cache[name];
  if (img && loaded[name] && img.naturalWidth > 0) {
    return img;
  }
  return null;
}
