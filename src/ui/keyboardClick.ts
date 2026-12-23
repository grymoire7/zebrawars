/**
 * A click made with Enter or Space, or by a screen reader, not with a pointer. Focus follows only
 * these: after a pointer click, Enter should still end the turn.
 */
export const byKeyboard = (e: MouseEvent): boolean => e.detail === 0;
