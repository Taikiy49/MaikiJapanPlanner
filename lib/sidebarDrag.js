// A sidebar follows only deliberate horizontal movement. Pixels and velocity
// describe the gesture, never the current animation's interpolated width.
export const SIDEBAR_DRAG_INTENT = 8;

export function sidebarDragIntent(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 'pending';
  const x = Math.abs(dx), y = Math.abs(dy);
  if (y >= SIDEBAR_DRAG_INTENT && y > x * 1.1) return 'vertical';
  if (x >= SIDEBAR_DRAG_INTENT && x > y * 1.25) return 'horizontal';
  return 'pending';
}

export function sidebarDragOffset(open, displacement, span) {
  if (!Number.isFinite(displacement) || !Number.isFinite(span) || span <= 0) return 0;
  return open ? Math.max(-span, Math.min(0, displacement)) : Math.max(0, Math.min(span, displacement));
}

export function sidebarDragDestination({ open, displacement, velocity = 0, span }) {
  if (!Number.isFinite(displacement) || !Number.isFinite(velocity) || !Number.isFinite(span) || span <= 0) return Boolean(open);
  const direction = open ? -1 : 1;
  const distance = Math.max(0, direction * displacement);
  const threshold = Math.min(span, Math.max(48, span * 0.3));
  const flick = distance >= Math.min(24, span) && direction * velocity >= 0.5;
  return distance >= threshold || flick ? !open : Boolean(open);
}
