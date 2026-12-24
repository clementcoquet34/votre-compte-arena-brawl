export const ARENA_RADIUS = 14;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createFighter(id, name, color, x, y, isPlayer = false, definition = {}) {
  const maxHealth = definition.health || 100;
  return {
    id,
    name,
    color,
    x,
    y,
    facingX: 0,
    facingY: 1,
    health: maxHealth,
    maxHealth,
    speed: definition.speed || 5.2,
    damage: definition.damage || 14,
    attackRate: definition.attackRate || 0.55,
    specialRate: definition.specialRate || 6,
    range: definition.range || 2.2,
    special: definition.special || 'blast',
    attackCooldown: 0,
    specialCooldown: 0,
    shield: 0,
    shieldTime: 0,
    slowTime: 0,
    hasteTime: 0,
    respawnTimer: 0,
    alive: true,
    isPlayer,
    isBoss: false,
    team: definition.team || 0,
    kills: 0,
    score: 0
  };
}

export function moveFighter(fighter, inputX, inputY, delta, radius = ARENA_RADIUS) {
  if (!fighter.alive) return;
  const magnitude = Math.hypot(inputX, inputY);
  if (magnitude < 0.08) return;
  const normalizedX = inputX / Math.max(1, magnitude);
  const normalizedY = inputY / Math.max(1, magnitude);
  const slow = fighter.slowTime > 0 ? 0.55 : 1;
  const haste = fighter.hasteTime > 0 ? 1.35 : 1;
  const speed = fighter.speed * slow * haste;
  fighter.x = clamp(fighter.x + normalizedX * speed * delta, -radius, radius);
  fighter.y = clamp(fighter.y + normalizedY * speed * delta, -radius, radius);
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
    fighter.shieldTime = Math.max(0, (fighter.shieldTime || 0) - delta);
    fighter.slowTime = Math.max(0, (fighter.slowTime || 0) - delta);
    fighter.hasteTime = Math.max(0, (fighter.hasteTime || 0) - delta);
    if (fighter.shieldTime === 0) fighter.shield = 0;
  }
}

export function applyDamage(target, amount) {
  if (!target.alive) return 0;
  let remaining = Math.max(0, amount);
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  const actual = Math.min(target.health, remaining);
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

export function computeReward({ won = false, kills = 0, mode = 'survival' }) {
  const modeBonus = { survival: 100, team: 120, collection: 110, football: 130, boss: 180 }[mode] || 100;
  return 40 + kills * 15 + (won ? modeBonus : 20);
}

export function canUnlockFighter(fighter, profile, level) {
  return level >= fighter.unlockLevel && !profile.unlockedFighters.includes(fighter.id);
}

export function dailyRewardKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
