import type { PlayerInput } from '../sim/world';

const STICK_DEADZONE = 0.35;
// "Standard Gamepad" düzenindeki tuş sıraları.
const BUTTON_JUMP = 0;
const BUTTON_DPAD_LEFT = 14;
const BUTTON_DPAD_RIGHT = 15;

type PadLike = Pick<Gamepad, 'axes' | 'connected'> & {
  readonly buttons: readonly Pick<GamepadButton, 'pressed'>[];
};

/** İlk bağlı gamepad'i okur; hiçbiri bağlı değilse `null`. */
export function readGamepad(pads: readonly (PadLike | null)[]): PlayerInput | null {
  const pad = pads.find((p) => p?.connected);
  if (!pad) return null;
  const stick = pad.axes[0] ?? 0;
  const pressed = (button: number): boolean => pad.buttons[button]?.pressed ?? false;
  return {
    left: stick < -STICK_DEADZONE || pressed(BUTTON_DPAD_LEFT),
    right: stick > STICK_DEADZONE || pressed(BUTTON_DPAD_RIGHT),
    jump: pressed(BUTTON_JUMP),
  };
}
