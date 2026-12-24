export const ARENA_RADIUS = 9;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createFighter(id, name, color, x, y, isPlayer = false) {
  return {
    id,
    name,
    color,
    x,
    y,
    facingX: 0,
    facingY: 1,
    health: 100,
    maxHealth: 100,
    speed: 5.2,
    damage: 14,
    attackCooldown: 0,
    specialCooldown: 0,
    alive: true,
    isPlayer,
    kills: 0
  };
}

export function moveFighter(fighter, inputX, inputY, delta, radius = ARENA_RADIUS) {
  if (!fighter.alive) return;
  const magnitude = Math.hypot(inputX, inputY);
  if (magnitude < 0.08) return;
  const normalizedX = inputX / Math.max(1, magnitude);
  const normalizedY = inputY / Math.max(1, magnitude);
  fighter.x = clamp(fighter.x + normalizedX * fighter.speed * delta, -radius, radius);
  fighter.y = clamp(fighter.y + normalizedY * fighter.speed * delta, -radius, radius);
  const length = Math.hypot(fighter.x, fighter.y);
  if (length > radius) {
    fighter.x = fighter.x / length * radius;
    fighter.y = fighter.y / length * radius;
  }
  fighter.facingX = normalizedX;
  fighter.facingY = normalizedY;
}

export function updateCooldowns(fighters, delta) {
  for (const fighter of fighters) {
    fighter.attackCooldown = Math.max(0, fighter.attackCooldown - delta);
    fighter.specialCooldown = Math.max(0, fighter.specialCooldown - delta);
  }
}

export function applyDamage(target, amount) {
  if (!target.alive) return 0;
  const actual = Math.min(target.health, Math.max(0, amount));
  target.health = Math.max(0, target.health - actual);
  if (target.health === 0) target.alive = false;
  return actual;
}

export function canAttack(fighter) {
  return fighter.alive && fighter.attackCooldown <= 0;
}

export function registerAttack(fighter, cooldown = 0.55) {
  fighter.attackCooldown = cooldown;
}

export function aliveFighters(fighters) {
  return fighters.filter((fighter) => fighter.alive);
}

export function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function levelFromXp(xp) {
  return Math.floor(Math.max(0, xp) / 200) + 1;
}
