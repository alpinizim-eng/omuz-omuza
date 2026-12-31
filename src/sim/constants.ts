/** Simülasyon hızı. Ekranın yenileme hızından bağımsızdır. */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

export const TILE = 40;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export const PLAYER_W = 28;
export const PLAYER_H = 36;

// Hızlar px/sn, ivmeler px/sn².
export const RUN_SPEED = 260;
export const GROUND_ACCEL = 2400;
export const GROUND_FRICTION = 2800;
export const AIR_ACCEL = 1600;
export const AIR_FRICTION = 900;

/**
 * Zıplama yaklaşık 103 px (2,5 karo) yükseltir: tek başına 2 karo çıkılır,
 * 3 karo için bir arkadaşın omzuna basmak gerekir. Bölümler buna göre tasarlanır.
 */
export const GRAVITY = 2000;
export const JUMP_SPEED = 660;
export const MAX_FALL_SPEED = 900;

/** Kenardan düştükten sonra hâlâ zıplanabilen tick sayısı (0,1 sn). */
export const COYOTE_TICKS = 6;
/** Yere değmeden önce basılan zıplamanın hatırlandığı tick sayısı (0,1 sn). */
export const JUMP_BUFFER_TICKS = 6;
