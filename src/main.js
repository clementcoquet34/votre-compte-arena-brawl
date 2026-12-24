import * as THREE from 'three';
import './style.css';
import { AudioManager } from './audio.js';
import {
  applyDamage,
  canAttack,
  createFighter,
  formatTime,
  levelFromXp,
  moveFighter,
  registerAttack,
  updateCooldowns
} from './logic.js';

const $ = (selector) => document.querySelector(selector);
const ui = {
  menu: $('#menu-screen'),
  hud: $('#hud'),
  results: $('#results-screen'),
  settings: $('#settings-screen'),
  pause: $('#pause-screen'),
  timer: $('#hud-timer'),
  alive: $('#hud-alive'),
  healthFill: $('#hud-health-fill'),
  healthText: $('#hud-health-text'),
  specialFill: $('#hud-special-fill'),
  specialCooldown: $('#special-cooldown'),
  joystick: $('#joystick'),
  joystickKnob: $('#joystick-knob'),
  toast: $('#toast')
};

const defaultProfile = { xp: 0, coins: 100, selectedFighter: 'nova' };
const defaultSettings = { sound: true, quality: 'high' };

function loadStored(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') };
  } catch {
    return { ...fallback };
  }
}

const profile = loadStored('arena-brawl-profile', defaultProfile);
const settings = loadStored('arena-brawl-settings', defaultSettings);
const audio = new AudioManager();
audio.setEnabled(settings.sound);

let renderer;
let scene;
let camera;
let game = null;
let lastFrame = performance.now();
let toastTimer;
let joystickPointer = null;
const joystick = { x: 0, y: 0 };
const keys = new Set();

function saveProfile() {
  localStorage.setItem('arena-brawl-profile', JSON.stringify(profile));
}

function saveSettings() {
  localStorage.setItem('arena-brawl-settings', JSON.stringify(settings));
}

function updateMenuProfile() {
  $('#menu-level').textContent = `Niv. ${levelFromXp(profile.xp)}`;
  $('#menu-coins').textContent = profile.coins;
}

function showToast(message) {
  clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.classList.add('visible');
  toastTimer = setTimeout(() => ui.toast.classList.remove('visible'), 2200);
}

function initRenderer() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.quality === 'low' ? 1 : 2));
  renderer.shadowMap.enabled = settings.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('#game-container').appendChild(renderer.domElement);
  window.addEventListener('resize', resize);
}

function resize() {
  if (!renderer || !camera) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const aspect = width / Math.max(1, height);
  const frustum = 15;
  camera.left = -frustum * aspect / 2;
  camera.right = frustum * aspect / 2;
  camera.top = frustum / 2;
  camera.bottom = -frustum / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function disposeScene() {
  if (!scene) return;
  scene.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
}

function createScene() {
  disposeScene();
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#171c3d');
  scene.fog = new THREE.Fog('#171c3d', 24, 42);
  camera = new THREE.OrthographicCamera(-10, 10, 8, -8, 0.1, 100);
  camera.position.set(14, 18, 14);
  camera.lookAt(0, 0, 0);
  const hemisphere = new THREE.HemisphereLight('#b9e8ff', '#292044', 2.2);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight('#fff3cf', 3.2);
  sun.position.set(-8, 18, 10);
  sun.castShadow = settings.quality !== 'low';
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -14;
  sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 14;
  sun.shadow.camera.bottom = -14;
  scene.add(sun);
  resize();
}

function standardMaterial(color, emissive = '#000000') {
  return new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.72, metalness: 0.08, flatShading: true });
}

function createArena() {
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 0.5, 64), standardMaterial('#30386d'));
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  scene.add(floor);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 0.08, 64), standardMaterial('#3d4788'));
  inner.position.y = 0.04;
  inner.receiveShadow = true;
  scene.add(inner);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(9.35, 0.13, 8, 64), standardMaterial('#42e8ff', '#1b7f99'));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  scene.add(ring);
  const grid = new THREE.GridHelper(18, 18, '#7182d8', '#4b5799');
  grid.position.y = 0.1;
  grid.material.transparent = true;
  grid.material.opacity = 0.35;
  scene.add(grid);
  const center = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.05, 40), standardMaterial('#554a9a', '#251b58'));
  center.position.y = 0.12;
  scene.add(center);
  [[-4.5, -3.5, 'box'], [4.5, 3.5, 'crystal'], [-4.5, 4, 'crystal'], [4.5, -4, 'box'], [0, -1.8, 'box']].forEach(([x, z, type]) => createObstacle(x, z, type));
  for (let index = 0; index < 12; index += 1) {
    const angle = index / 12 * Math.PI * 2;
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), standardMaterial(index % 2 ? '#ff4f9a' : '#42e8ff', index % 2 ? '#6d163e' : '#17667a'));
    light.position.set(Math.cos(angle) * 10.4, 0.35, Math.sin(angle) * 10.4);
    light.rotation.y = -angle;
    scene.add(light);
  }
}

function createObstacle(x, z, type) {
  const group = new THREE.Group();
  const geometry = type === 'crystal' ? new THREE.ConeGeometry(0.75, 1.8, 5) : new THREE.BoxGeometry(1.35, 1.35, 1.35);
  const mesh = new THREE.Mesh(geometry, standardMaterial(type === 'crystal' ? '#ff4f9a' : '#f28c52', type === 'crystal' ? '#6d163e' : '#6b2d18'));
  mesh.position.y = type === 'crystal' ? 0.9 : 0.68;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: '#171c3d' }));
  edges.position.copy(mesh.position);
  group.add(edges);
  group.position.set(x, 0, z);
  scene.add(group);
  game.obstacles.push({ mesh: group, x, z, health: 45, destroyed: false, radius: type === 'crystal' ? 0.72 : 0.9 });
}

function makeHealthBar(color) {
  const background = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#11152f', depthTest: false }));
  const foreground = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false }));
  background.center.set(0, 0.5);
  foreground.center.set(0, 0.5);
  background.scale.set(1.35, 0.14, 1);
  foreground.scale.set(1.35, 0.14, 1);
  background.renderOrder = 20;
  foreground.renderOrder = 21;
  scene.add(background, foreground);
  return { background, foreground };
}

function createFighterMesh(fighter) {
  const group = new THREE.Group();
  const colorMaterial = standardMaterial(fighter.color, '#151535');
  const darkMaterial = standardMaterial('#242a55');
  const skinMaterial = standardMaterial('#ffd7b0');
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.43, 0.65, 4, 10), colorMaterial);
  body.position.y = 1.02;
  body.castShadow = true;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), skinMaterial);
  head.position.y = 1.82;
  head.castShadow = true;
  group.add(head);
  const eyeWhiteMaterial = standardMaterial('#ffffff');
  const pupilMaterial = standardMaterial('#171c3d');
  [-0.14, 0.14].forEach((x) => {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), eyeWhiteMaterial);
    white.position.set(x, 1.88, 0.32);
    group.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), pupilMaterial);
    pupil.position.set(x, 1.88, 0.405);
    group.add(pupil);
  });
  const arms = [];
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.5, 3, 8), colorMaterial);
    arm.position.set(side * 0.55, 1.08, 0);
    arm.rotation.z = side * 0.35;
    arm.castShadow = true;
    group.add(arm);
    arms.push(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.35, 3, 8), darkMaterial);
    leg.position.set(side * 0.23, 0.35, 0);
    group.add(leg);
  });
  const weapon = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 6), standardMaterial('#fff7ae', '#8a6d16'));
  weapon.position.set(0.72, 1.25, 0.18);
  weapon.rotation.z = -0.8;
  group.add(weapon);
  group.position.set(fighter.x, 0, fighter.y);
  scene.add(group);
  fighter.mesh = group;
  fighter.body = body;
  fighter.head = head;
  fighter.arms = arms;
  fighter.healthBar = makeHealthBar(fighter.color);
  updateHealthBar(fighter);
}

function spawnFighters() {
  const definitions = [
    { name: 'NOVA', color: '#7257ff', x: 0, y: 5.5, player: true },
    { name: 'REX', color: '#ff6b4a', x: -5.5, y: -4.5 },
    { name: 'LYRA', color: '#42e8ff', x: 5.5, y: -4.5 },
    { name: 'BOLT', color: '#b8ff5a', x: 0, y: -6.5 }
  ];
  definitions.forEach((definition, index) => {
    const fighter = createFighter(index === 0 ? 'player' : `bot-${index}`, definition.name, definition.color, definition.x, definition.y, definition.player);
    if (index > 0) fighter.damage = 10 + index;
    createFighterMesh(fighter);
    game.fighters.push(fighter);
  });
}

function updateHealthBar(fighter) {
  if (!fighter.healthBar) return;
  const ratio = fighter.health / fighter.maxHealth;
  fighter.healthBar.foreground.scale.x = 1.35 * ratio;
  fighter.healthBar.foreground.material.color.set(ratio > 0.45 ? fighter.color : '#ff4f4f');
  fighter.healthBar.background.position.set(fighter.x - 0.675, 2.55, fighter.y);
  fighter.healthBar.foreground.position.set(fighter.x - 0.675, 2.55, fighter.y);
  fighter.healthBar.background.visible = fighter.alive;
  fighter.healthBar.foreground.visible = fighter.alive;
}

function updateFighterMesh(fighter, time) {
  if (!fighter.mesh) return;
  fighter.mesh.position.set(fighter.x, fighter.alive ? Math.sin(time * 5 + fighter.x) * 0.035 : 0, fighter.y);
  fighter.mesh.rotation.y = Math.atan2(fighter.facingX, fighter.facingY);
  if (!fighter.alive) fighter.mesh.rotation.z = Math.PI / 2;
  if (fighter.arms) {
    const swing = fighter.alive ? Math.sin(time * 8 + fighter.y) * 0.12 : 0;
    fighter.arms[0].rotation.x = swing;
    fighter.arms[1].rotation.x = -swing;
  }
  updateHealthBar(fighter);
}

function nearestTarget(fighter) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const candidate of game.fighters) {
    if (candidate === fighter || !candidate.alive) continue;
    const currentDistance = Math.hypot(candidate.x - fighter.x, candidate.y - fighter.y);
    if (currentDistance < nearestDistance) {
      nearest = candidate;
      nearestDistance = currentDistance;
    }
  }
  return nearest ? { fighter: nearest, distance: nearestDistance } : null;
}

function spawnParticles(x, z, color, count = 10, power = 1) {
  for (let index = 0; index < count; index += 1) {
    const geometry = new THREE.TetrahedronGeometry(0.07 + Math.random() * 0.12);
    const material = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, 0.8 + Math.random(), z);
    scene.add(mesh);
    const angle = Math.random() * Math.PI * 2;
    const speed = (2 + Math.random() * 4) * power;
    game.particles.push({
      mesh,
      velocity: new THREE.Vector3(Math.cos(angle) * speed, 3 + Math.random() * 4 * power, Math.sin(angle) * speed),
      life: 0.45 + Math.random() * 0.45
    });
  }
}

function removeParticle(particle) {
  scene.remove(particle.mesh);
  particle.mesh.geometry.dispose();
  particle.mesh.material.dispose();
}

function damageObstacle(obstacle, amount) {
  if (obstacle.destroyed) return;
  obstacle.health -= amount;
  obstacle.mesh.scale.setScalar(Math.max(0.65, obstacle.health / 45));
  if (obstacle.health <= 0) {
    obstacle.destroyed = true;
    scene.remove(obstacle.mesh);
    spawnParticles(obstacle.x, obstacle.z, '#ffb36b', 18, 1.3);
    audio.explosion();
  }
}

function damageFighter(target, amount, source) {
  const actual = applyDamage(target, amount);
  if (!actual) return;
  audio.hit();
  spawnParticles(target.x, target.y, target.color, 7);
  if (!target.alive) {
    spawnParticles(target.x, target.y, target.color, 20, 1.4);
    audio.explosion();
    if (source) {
      source.kills += 1;
      if (source.isPlayer) game.kills += 1;
    }
  }
}

function fireProjectile(owner, directionX, directionY, damage, color = owner.color) {
  const length = Math.hypot(directionX, directionY) || 1;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color }));
  mesh.position.set(owner.x, 1.05, owner.y);
  scene.add(mesh);
  game.projectiles.push({
    mesh,
    ownerId: owner.id,
    damage,
    life: 1.5,
    velocity: new THREE.Vector3(directionX / length * 11, 0, directionY / length * 11)
  });
}

function playerAttack() {
  if (!game || game.paused || game.over) return;
  const player = game.fighters[0];
  if (!canAttack(player)) return;
  registerAttack(player, 0.5);
  audio.attack();
  const target = nearestTarget(player);
  if (target && target.distance < 2.25) {
    player.facingX = (target.fighter.x - player.x) / target.distance;
    player.facingY = (target.fighter.y - player.y) / target.distance;
    damageFighter(target.fighter, player.damage, player);
  } else {
    let directionX = player.facingX;
    let directionY = player.facingY;
    if (target) {
      directionX = (target.fighter.x - player.x) / target.distance;
      directionY = (target.fighter.y - player.y) / target.distance;
      player.facingX = directionX;
      player.facingY = directionY;
    }
    fireProjectile(player, directionX, directionY, player.damage);
  }
}

function playerSpecial() {
  if (!game || game.paused || game.over) return;
  const player = game.fighters[0];
  if (!player.alive || player.specialCooldown > 0) return;
  player.specialCooldown = 6;
  audio.explosion();
  spawnParticles(player.x, player.y, '#42e8ff', 28, 1.8);
  for (const fighter of game.fighters) {
    if (fighter !== player && fighter.alive && Math.hypot(fighter.x - player.x, fighter.y - player.y) < 3.6) damageFighter(fighter, 28, player);
  }
  for (const obstacle of game.obstacles) {
    if (!obstacle.destroyed && Math.hypot(obstacle.x - player.x, obstacle.z - player.y) < 3.6) damageObstacle(obstacle, 60);
  }
}

function updateProjectiles(delta) {
  for (let index = game.projectiles.length - 1; index >= 0; index -= 1) {
    const projectile = game.projectiles[index];
    projectile.life -= delta;
    projectile.mesh.position.addScaledVector(projectile.velocity, delta);
    let remove = projectile.life <= 0 || Math.abs(projectile.mesh.position.x) > 12 || Math.abs(projectile.mesh.position.z) > 12;
    if (!remove) {
      for (const obstacle of game.obstacles) {
        if (!obstacle.destroyed && Math.hypot(projectile.mesh.position.x - obstacle.x, projectile.mesh.position.z - obstacle.z) < obstacle.radius) {
          damageObstacle(obstacle, projectile.damage);
          remove = true;
          break;
        }
      }
    }
    if (!remove) {
      for (const fighter of game.fighters) {
        if (fighter.id === projectile.ownerId || !fighter.alive) continue;
        if (Math.hypot(projectile.mesh.position.x - fighter.x, projectile.mesh.position.z - fighter.y) < 0.65) {
          const owner = game.fighters.find((candidate) => candidate.id === projectile.ownerId);
          damageFighter(fighter, projectile.damage, owner);
          remove = true;
          break;
        }
      }
    }
    if (remove) {
      spawnParticles(projectile.mesh.position.x, projectile.mesh.position.z, projectile.mesh.material.color, 5);
      scene.remove(projectile.mesh);
      projectile.mesh.geometry.dispose();
      projectile.mesh.material.dispose();
      game.projectiles.splice(index, 1);
    }
  }
}

function updateParticles(delta) {
  for (let index = game.particles.length - 1; index >= 0; index -= 1) {
    const particle = game.particles[index];
    particle.life -= delta;
    particle.velocity.y -= 9 * delta;
    particle.mesh.position.addScaledVector(particle.velocity, delta);
    particle.mesh.rotation.x += delta * 5;
    particle.mesh.rotation.y += delta * 7;
    particle.mesh.scale.setScalar(Math.max(0.01, particle.life * 2));
    if (particle.life <= 0) {
      removeParticle(particle);
      game.particles.splice(index, 1);
    }
  }
}

function updateAI(delta) {
  for (const fighter of game.fighters) {
    if (fighter.isPlayer || !fighter.alive) continue;
    const target = nearestTarget(fighter);
    if (!target) continue;
    const dx = (target.fighter.x - fighter.x) / Math.max(0.001, target.distance);
    const dy = (target.fighter.y - fighter.y) / Math.max(0.001, target.distance);
    fighter.facingX = dx;
    fighter.facingY = dy;
    if (target.distance > 1.65) moveFighter(fighter, dx, dy, delta);
    else if (canAttack(fighter)) {
      registerAttack(fighter, 0.85);
      damageFighter(target.fighter, fighter.damage, fighter);
    }
  }
}

function updateHUD() {
  const player = game.fighters[0];
  ui.timer.textContent = formatTime(game.timeLeft);
  ui.alive.textContent = game.fighters.filter((fighter) => fighter.alive).length;
  ui.healthFill.style.width = `${player.health / player.maxHealth * 100}%`;
  ui.healthText.textContent = Math.ceil(player.health);
  ui.specialFill.style.width = `${(1 - player.specialCooldown / 6) * 100}%`;
  ui.specialCooldown.textContent = player.specialCooldown > 0 ? player.specialCooldown.toFixed(1) : 'PRÊT';
}

function updateGame(delta) {
  game.elapsed += delta;
  game.timeLeft -= delta;
  if (game.timeLeft <= 0) {
    endGame(game.fighters[0].alive);
    return;
  }
  updateCooldowns(game.fighters, delta);
  let inputX = joystick.x;
  let inputY = joystick.y;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) inputX -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) inputX += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) inputY -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) inputY += 1;
  moveFighter(game.fighters[0], inputX, inputY, delta);
  updateAI(delta);
  updateProjectiles(delta);
  updateParticles(delta);
  game.fighters.forEach((fighter) => updateFighterMesh(fighter, game.elapsed));
  game.obstacles = game.obstacles.filter((obstacle) => !obstacle.destroyed);
  updateHUD();
  if (!game.fighters[0].alive) endGame(false);
  else if (game.fighters.filter((fighter) => fighter.alive).length <= 1) endGame(true);
}

function startGame(mode = 'survival') {
  audio.ensure();
  audio.ui();
  initRenderer();
  game = {
    mode,
    timeLeft: 120,
    elapsed: 0,
    fighters: [],
    projectiles: [],
    particles: [],
    obstacles: [],
    kills: 0,
    paused: false,
    over: false
  };
  joystick.x = 0;
  joystick.y = 0;
  ui.joystickKnob.style.transform = 'translate(0, 0)';
  createScene();
  createArena();
  spawnFighters();
  ui.menu.classList.remove('active');
  ui.results.classList.remove('active');
  ui.pause.classList.remove('active');
  ui.hud.classList.remove('hidden');
  $('#hud-mode').textContent = mode.toUpperCase();
  $('#hud-fighter-name').textContent = 'NOVA';
  audio.startMusic();
  updateHUD();
  lastFrame = performance.now();
}

function endGame(won) {
  if (!game || game.over) return;
  game.over = true;
  audio.stopMusic();
  const reward = 40 + game.kills * 15 + (won ? 100 : 20);
  const xp = 60 + game.kills * 20 + (won ? 100 : 30);
  profile.coins += reward;
  profile.xp += xp;
  saveProfile();
  updateMenuProfile();
  $('#result-title').textContent = won ? 'VICTOIRE' : 'DÉFAITE';
  $('#result-subtitle').textContent = won ? 'L’arène vous appartient.' : 'Reprenez de plus belle.';
  $('#result-kills').textContent = game.kills;
  $('#result-time').textContent = formatTime(game.elapsed);
  $('#result-reward').textContent = `+${reward}`;
  ui.hud.classList.add('hidden');
  ui.results.classList.add('active');
  audio.reward();
}

function showMenu() {
  audio.stopMusic();
  game = null;
  joystick.x = 0;
  joystick.y = 0;
  ui.hud.classList.add('hidden');
  ui.results.classList.remove('active');
  ui.pause.classList.remove('active');
  ui.settings.classList.remove('active');
  ui.menu.classList.add('active');
  updateMenuProfile();
}

function togglePause(force) {
  if (!game || game.over) return;
  game.paused = typeof force === 'boolean' ? force : !game.paused;
  ui.pause.classList.toggle('active', game.paused);
  if (game.paused) audio.stopMusic();
  else audio.startMusic();
}

function updateJoystick(event) {
  const rect = ui.joystick.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const max = rect.width * 0.34;
  const dx = Math.max(-max, Math.min(max, event.clientX - centerX));
  const dy = Math.max(-max, Math.min(max, event.clientY - centerY));
  joystick.x = dx / max;
  joystick.y = dy / max;
  ui.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function resetJoystick() {
  joystickPointer = null;
  joystick.x = 0;
  joystick.y = 0;
  ui.joystickKnob.style.transform = 'translate(0, 0)';
}

ui.joystick.addEventListener('pointerdown', (event) => {
  joystickPointer = event.pointerId;
  ui.joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});
ui.joystick.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointer) updateJoystick(event);
});
ui.joystick.addEventListener('pointerup', resetJoystick);
ui.joystick.addEventListener('pointercancel', resetJoystick);
$('#attack-button').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  playerAttack();
});
$('#special-button').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  playerSpecial();
});
$('#pause-button').addEventListener('click', () => togglePause());
$('#resume-button').addEventListener('click', () => togglePause(false));
$('#quit-button').addEventListener('click', showMenu);
$('#replay-button').addEventListener('click', () => startGame(game?.mode || 'survival'));
$('#menu-button').addEventListener('click', showMenu);
$('#close-settings').addEventListener('click', () => ui.settings.classList.remove('active'));

document.querySelectorAll('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.mode === 'survival') startGame('survival');
    else showToast('Ce mode arrive dans la version complète hors ligne.');
  });
});

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    audio.ui();
    if (button.dataset.action === 'settings') ui.settings.classList.add('active');
    else showToast('Cette section sera enrichie dans la version complète.');
  });
});

$('#sound-toggle').checked = settings.sound;
$('#quality-select').value = settings.quality;
$('#sound-toggle').addEventListener('change', (event) => {
  settings.sound = event.target.checked;
  audio.setEnabled(settings.sound);
  saveSettings();
});
$('#quality-select').addEventListener('change', (event) => {
  settings.quality = event.target.value;
  saveSettings();
  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.quality === 'low' ? 1 : 2));
    renderer.shadowMap.enabled = settings.quality !== 'low';
  }
});

window.addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  if (event.code === 'Space') playerAttack();
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') playerSpecial();
  if (event.code === 'Escape') togglePause();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (game && !game.paused && !game.over) updateGame(delta);
  if (renderer && scene && camera) renderer.render(scene, camera);
}

updateMenuProfile();
requestAnimationFrame(animate);

if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}
