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

// Mekanikler. Tick süreleri 60 tick = 1 sn.
/** Ağır blok, yeterince iten varken bu hızla kayar (px/sn). */
export const PUSH_SPEED = 90;
/** İten oyuncunun bloğa (ya da öndeki itene) değiyor sayıldığı en büyük aralık (px). */
export const PUSH_CONTACT = 0.5;
export const PLATFORM_THICKNESS = TILE / 2;
export const PLATFORM_SPEED = 100;
/** Kendi kendine gidip gelen platformun uçlarda bekleme süresi. */
export const PLATFORM_WAIT_TICKS = 45;
/** Binen sayısı kısa süre azalsa da (biri zıplasa) asansör bu kadar tick yoluna devam eder. */
export const ELEVATOR_GRACE_TICKS = 45;
/** Yukarı varan asansör, inmeye başlayanları bekler; geride kalan aşağı sürüklenmesin. */
export const ELEVATOR_UNLOAD_TICKS = 180;
export const GATE_SPEED = 240;
export const BUTTON_H = 8;
export const KEY_SIZE = 24;
/** Anahtar el değiştirdikten sonra yeniden geçebilmesi için gereken süre. */
export const KEY_PASS_TICKS = 30;
/** Hapşıran anahtar bu aralıkla başka bir oyuncuya uçar. */
export const SNEEZE_EVERY_TICKS = 180;
/** Biri ölünce bölüm bu kadar tick sonra baştan başlar; ölenin tepkisi görülecek kadar uzun. */
export const RESTART_TICKS = 45;
/** Bölüm bitince sonuçlar en çok bu kadar tick durur, sonra sıradaki bölüm başlar. */
export const COMPLETE_TICKS = 600;
/** Sonuçlar bu kadar tick göründükten sonra zıplayan herkesi sıradaki bölüme geçirir. */
export const RESULTS_MIN_TICKS = 90;

// Sonsuz Mod.
export const ENDLESS_LIVES = 3;
/** Rendenin ilk etaptaki hızı, etap başına artışı ve üst sınırı (px/sn). */
export const CHASE_SPEED_START = 50;
export const CHASE_SPEED_STEP = 6;
export const CHASE_SPEED_MAX = 110;
/** Rende bu kadar tick bekler, sonra bu konumdan yola çıkar. */
export const CHASE_DELAY_TICKS = 90;
export const CHASE_START_X = -160;
/** Etap bitince sonrakine geçmeden önceki soluk. */
export const STAGE_CLEAR_TICKS = 50;
/** Her bu kadar etapta bir can geri gelir. */
export const STAGES_PER_LIFE = 4;

// Savaş Modu.
export const WINS_FOR_MATCH = 3;
/** Tur başında herkes bu kadar tick yerinde bekler. */
export const COUNTDOWN_TICKS = 180;
/** Tur sonucu bu kadar tick durur. */
export const ROUND_RESULT_TICKS = 270;
/** Süre dolunca önde olan kazanır. */
export const ROUND_LIMIT_TICKS = 45 * TICK_RATE;
/** Anahtar kapmacada kazanmak için anahtarla geçirilecek süre. */
export const KEY_HOLD_GOAL = 10 * TICK_RATE;
export const DROP_GOAL = 8;
export const DROP_COUNT = 2;
export const DROP_SIZE = 26;
/** Basılan zemin bu kadar tick sonra düşer. */
export const CRUMBLE_TICKS = 32;
/** Bu süreden sonra basılmayan zeminler de tek tek düşmeye başlar. */
export const CRUMBLE_STORM_TICKS = 25 * TICK_RATE;
export const CRUMBLE_STORM_EVERY = 14;
