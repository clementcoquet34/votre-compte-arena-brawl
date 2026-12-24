import * as THREE from 'three';
import './style.css';
import { AudioManager } from './audio.js';
import { FIGHTERS, MODE_INFO, getFighter, getSkin } from './content.js';
import {
  applyDamage,
  canAttack,
  computeReward,
  createFighter,
  dailyRewardKey,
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
  fighters: $('#fighters-screen'),
  shop: $('#shop-screen'),
  settings: $('#settings-screen'),
  pause: $('#pause-screen'),
  timer: $('#hud-timer'),
  score: $('#hud-score'),
  healthFill: $('#hud-health-fill'),
  healthText: $('#hud-health-text'),
  specialFill: $('#hud-special-fill'),
  specialCooldown: $('#special-cooldown'),
  joystick: $('#joystick'),
  joystickKnob: $('#joystick-knob'),
  aimJoystick: $('#aim-joystick'),
  aimJoystickKnob: $('#aim-joystick-knob'),
  toast: $('#toast'),
  fightersGrid: $('#fighters-grid'),
  shopGrid: $('#shop-grid'),
  shopFighterSelect: $('#shop-fighter-select')
};

const defaultProfile = {
  xp: 0,
  coins: 150,
  selectedFighter: 'novara',
  unlockedFighters: ['novara', 'rexor', 'lyrix'],
  ownedSkins: {},
  equippedSkins: {},
  dailyClaim: '',
  totalMatches: 0
};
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
profile.unlockedFighters ||= ['novara', 'rexor', 'lyrix'];
profile.ownedSkins ||= {};
profile.equippedSkins ||= {};
for (const fighter of FIGHTERS) {
  profile.ownedSkins[fighter.id] ||= ['classic'];
  if (!profile.ownedSkins[fighter.id].includes('classic')) profile.ownedSkins[fighter.id].push('classic');
  profile.equippedSkins[fighter.id] ||= 'classic';
}
if (!profile.unlockedFighters.includes(profile.selectedFighter)) profile.selectedFighter = 'novara';
const audio = new AudioManager();
audio.setEnabled(settings.sound);

let renderer;
let scene;
let camera;
let game = null;
let lastFrame = performance.now();
let toastTimer;
let joystickPointer = null;
let aimPointer = null;
const joystick = { x: 0, y: 0 };
const aimJoystick = { x: 0, y: 0 };
const keys = new Set();
let landscapePause = false;
const respawnModes = new Set(['team', 'collection', 'football']);

function saveProfile() {
  localStorage.setItem('arena-brawl-profile', JSON.stringify(profile));
}

function saveSettings() {
  localStorage.setItem('arena-brawl-settings', JSON.stringify(settings));
}

function refreshUnlocks() {
  const level = levelFromXp(profile.xp);
  let changed = false;
  for (const fighter of FIGHTERS) {
    if (fighter.unlockLevel <= level && !profile.unlockedFighters.includes(fighter.id)) {
      profile.unlockedFighters.push(fighter.id);
      changed = true;
    }
  }
  if (changed) saveProfile();
}

function equippedSkin(fighterId) {
  return getSkin(profile.equippedSkins[fighterId] || 'classic');
}

function fighterColors(definition, skin = getSkin('classic')) {
  return { color: skin.color || definition.color, accent: skin.accent || definition.accent };
}

function updateMenuProfile() {
  $('#menu-level').textContent = `Niv. ${levelFromXp(profile.xp)}`;
  $('#menu-coins').textContent = profile.coins;
  $('#menu-fighter').textContent = getFighter(profile.selectedFighter).name;
  const claimed = profile.dailyClaim === dailyRewardKey();
  $('#daily-button').textContent = claimed ? 'Récompense quotidienne récupérée ✓' : 'Récompense quotidienne · +50';
  $('#daily-button').disabled = claimed;
}

function showToast(message) {
  clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.classList.add('visible');
  toastTimer = setTimeout(() => ui.toast.classList.remove('visible'), 2200);
}

function enforceLandscape() {
  const portrait = window.innerHeight > window.innerWidth;
  $('#rotate-screen').classList.toggle('active', portrait);
  if (portrait && game && !game.over && !game.paused) {
    togglePause(true);
    landscapePause = true;
  }
  if (!portrait && landscapePause && game && !game.over) {
    togglePause(false);
    landscapePause = false;
  }
}

function renderFighters() {
  ui.fightersGrid.innerHTML = FIGHTERS.map((fighter) => {
    const unlocked = profile.unlockedFighters.includes(fighter.id);
    const selected = profile.selectedFighter === fighter.id;
    const buttonLabel = !unlocked ? `Niv. ${fighter.unlockLevel}` : selected ? 'Sélectionné' : 'Choisir';
    return `
      <article class="fighter-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}">
        <div class="fighter-avatar" style="--fighter-color:${fighter.color};--fighter-accent:${fighter.accent}">${fighter.name.slice(0, 1)}</div>
        <h3>${fighter.name}</h3>
        <p>${fighter.style} · ${fighter.title}</p>
        <div class="stat-line"><span>VIE</span><div class="stat-track"><span style="width:${fighter.health / 175 * 100}%"></span></div></div>
        <div class="stat-line"><span>VITE</span><div class="stat-track"><span style="width:${fighter.speed / 6.3 * 100}%"></span></div></div>
        <div class="stat-line"><span>ATK</span><div class="stat-track"><span style="width:${fighter.damage / 23 * 100}%"></span></div></div>
        <button class="card-button ${selected ? 'equipped' : ''}" data-select="${fighter.id}" ${unlocked ? '' : 'disabled'}>${buttonLabel}</button>
      </article>`;
  }).join('');
}

function renderShop() {
  const unlocked = FIGHTERS.filter((fighter) => profile.unlockedFighters.includes(fighter.id));
  if (!unlocked.some((fighter) => fighter.id === profile.selectedFighter)) profile.selectedFighter = unlocked[0].id;
  ui.shopFighterSelect.innerHTML = unlocked.map((fighter) => `<option value="${fighter.id}" ${fighter.id === profile.selectedFighter ? 'selected' : ''}>${fighter.name}</option>`).join('');
  const definition = getFighter(profile.selectedFighter);
  const owned = profile.ownedSkins[definition.id] || ['classic'];
  const equipped = profile.equippedSkins[definition.id] || 'classic';
  ui.shopGrid.innerHTML = ['classic', 'neon', 'gold'].map((skinId) => {
    const skin = getSkin(skinId);
    const colors = fighterColors(definition, skin);
    const isOwned = owned.includes(skinId);
    const isEquipped = equipped === skinId;
    const label = isEquipped ? 'Équipé' : isOwned ? 'Équiper' : `${skin.price} pièces`;
    return `
      <article class="skin-card ${isEquipped ? 'equipped' : ''}">
        <div class="skin-preview" style="--skin-color:${colors.color};--skin-accent:${colors.accent}"></div>
        <h3>${skin.name}</h3>
        <p>${definition.name} · skin original</p>
        <button class="card-button ${isEquipped ? 'equipped' : ''}" data-skin="${skinId}">${label}</button>
      </article>`;
  }).join('');
}

function selectFighter(id) {
  if (!profile.unlockedFighters.includes(id)) {
    showToast(`Atteignez le niveau ${getFighter(id).unlockLevel} pour débloquer ${getFighter(id).name}.`);
    return;
  }
  profile.selectedFighter = id;
  saveProfile();
  audio.ui();
  renderFighters();
  renderShop();
  updateMenuProfile();
}

function buyOrEquipSkin(skinId) {
  const definition = getFighter(profile.selectedFighter);
  const skin = getSkin(skinId);
  const owned = profile.ownedSkins[definition.id] || ['classic'];
  if (!owned.includes(skinId)) {
    if (profile.coins < skin.price) {
      showToast(`Il vous manque ${skin.price - profile.coins} pièces pour ce skin.`);
      return;
    }
    profile.coins -= skin.price;
    owned.push(skinId);
    profile.ownedSkins[definition.id] = owned;
    audio.reward();
  } else audio.ui();
  profile.equippedSkins[definition.id] = skinId;
  saveProfile();
  renderShop();
  updateMenuProfile();
}

function claimDaily() {
  const key = dailyRewardKey();
  if (profile.dailyClaim === key) {
    showToast('Revenez demain pour une nouvelle récompense.');
    return;
  }
  profile.coins += 50;
  profile.dailyClaim = key;
  saveProfile();
  audio.reward();
  updateMenuProfile();
  showToast('Récompense quotidienne récupérée : +50 pièces.');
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
  const frustum = 26;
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
  scene.background = new THREE.Color(game?.mode === 'boss' ? '#2b1738' : '#171c3d');
  scene.fog = new THREE.Fog(scene.background, 35, 60);
  camera = new THREE.OrthographicCamera(-10, 10, 8, -8, 0.1, 100);
  camera.position.set(12, 22, 12);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight('#b9e8ff', '#292044', 2.2));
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
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 0.5, 64), standardMaterial(game.mode === 'football' ? '#285b68' : '#30386d'));
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  scene.add(floor);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(13.8, 13.8, 0.08, 64), standardMaterial(game.mode === 'football' ? '#348b83' : '#3d4788'));
  inner.position.y = 0.04;
  inner.receiveShadow = true;
  scene.add(inner);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(14.35, 0.13, 8, 64), standardMaterial(game.mode === 'boss' ? '#ff4f4f' : '#42e8ff', '#1b7f99'));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  scene.add(ring);
  const grid = new THREE.GridHelper(28, 28, '#7182d8', '#4b5799');
  grid.position.y = 0.1;
  grid.material.transparent = true;
  grid.material.opacity = 0.35;
  scene.add(grid);
  const center = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.05, 40), standardMaterial('#554a9a', '#251b58'));
  center.position.y = 0.12;
  scene.add(center);
  if (game.mode !== 'football') {
    [[-7, -5, 'box'], [7, 5, 'crystal'], [-7, 6, 'crystal'], [7, -6, 'box'], [0, -3, 'box'], [-10, 0, 'crystal'], [10, 0, 'box'], [0, 8, 'crystal'], [0, -9, 'box'], [5, 9, 'crystal']].forEach(([x, z, type]) => createObstacle(x, z, type));
    createBushes();
  }
  for (let index = 0; index < 12; index += 1) {
    const angle = index / 12 * Math.PI * 2;
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), standardMaterial(index % 2 ? '#ff4f9a' : '#42e8ff', index % 2 ? '#6d163e' : '#17667a'));
    light.position.set(Math.cos(angle) * 15.4, 0.35, Math.sin(angle) * 15.4);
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

function createBushes() {
  [[-6, -2], [6, 2], [-3, 7], [4, -7], [9, -4], [-9, 4]].forEach(([x, z]) => {
    const group = new THREE.Group();
    for (let index = 0; index < 5; index += 1) {
      const angle = index / 5 * Math.PI * 2;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 + (index % 2) * 0.15, 0), standardMaterial(index % 2 ? '#3d9b62' : '#42a56b', '#123d2a'));
      bush.position.set(Math.cos(angle) * 0.55, 0.45 + (index % 2) * 0.2, Math.sin(angle) * 0.55);
      bush.castShadow = true;
      group.add(bush);
    }
    group.position.set(x, 0, z);
    scene.add(group);
    game.bushes.push({ mesh: group, x, z, radius: 1.5 });
  });
}

function updateBushes() {
  for (const fighter of game.fighters) {
    fighter.hidden = fighter.alive && game.bushes.some((bush) => Math.hypot(fighter.x - bush.x, fighter.y - bush.z) < bush.radius);
  }
}

function makeHealthBar(color, width = 1.35) {
  const background = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#11152f', depthTest: false }));
  const foreground = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false }));
  background.center.set(0, 0.5);
  foreground.center.set(0, 0.5);
  background.scale.set(width, 0.14, 1);
  foreground.scale.set(width, 0.14, 1);
  background.renderOrder = 20;
  foreground.renderOrder = 21;
  scene.add(background, foreground);
  return { background, foreground, width };
}

function createFighterMesh(fighter) {
  const group = new THREE.Group();
  const colorMaterial = standardMaterial(fighter.color, '#151535');
  const darkMaterial = standardMaterial('#242a55');
  const skinMaterial = standardMaterial(fighter.isBoss ? '#b46bff' : '#ffd7b0');
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.55, 4, 10), colorMaterial);
  body.position.y = 0.95;
  body.castShadow = true;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), skinMaterial);
  head.position.y = 1.72;
  head.castShadow = true;
  group.add(head);
  const eyeWhiteMaterial = standardMaterial('#ffffff');
  const pupilMaterial = standardMaterial('#171c3d');
  [-0.17, 0.17].forEach((x) => {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeWhiteMaterial);
    white.position.set(x, 1.78, 0.40);
    group.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), pupilMaterial);
    pupil.position.set(x, 1.78, 0.49);
    group.add(pupil);
  });
  const arms = [];
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.45, 3, 8), colorMaterial);
    arm.position.set(side * 0.48, 0.98, 0);
    arm.rotation.z = side * 0.35;
    arm.castShadow = true;
    group.add(arm);
    arms.push(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.30, 3, 8), darkMaterial);
    leg.position.set(side * 0.20, 0.30, 0);
    group.add(leg);
  });
  const weapon = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.60, 6), standardMaterial(fighter.accent || '#fff7ae', '#8a6d16'));
  weapon.position.set(0.62, 1.12, 0.18);
  weapon.rotation.z = -0.8;
  group.add(weapon);
  if (!fighter.isBoss) {
    const accessoryType = [...fighter.id].reduce((total, char) => total + char.charCodeAt(0), 0) % 3;
    if (accessoryType === 0) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.50, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), standardMaterial(fighter.accent || '#42e8ff'));
      cap.position.y = 1.82;
      group.add(cap);
    } else if (accessoryType === 1) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 20), standardMaterial(fighter.accent || '#ff4f9a'));
      band.position.y = 1.72;
      band.rotation.x = Math.PI / 2;
      group.add(band);
    } else {
      [-1, 1].forEach((side) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.35, 6), standardMaterial(fighter.accent || '#fff7ae'));
        horn.position.set(side * 0.28, 2.08, 0);
        horn.rotation.z = side * -0.35;
        group.add(horn);
      });
    }
  }
  if (fighter.isBoss) {
    group.scale.setScalar(2.1);
    const hornGeometry = new THREE.ConeGeometry(0.16, 0.65, 6);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeometry, standardMaterial('#ff4f4f', '#6d163e'));
      horn.position.set(side * 0.28, 2.2, 0);
      horn.rotation.z = side * -0.45;
      group.add(horn);
    });
  }
  group.position.set(fighter.x, 0, fighter.y);
  scene.add(group);
  fighter.mesh = group;
  fighter.body = body;
  fighter.head = head;
  fighter.arms = arms;
  fighter.healthBar = makeHealthBar(fighter.color, fighter.isBoss ? 2.8 : 1.35);
  updateHealthBar(fighter);
}

function spawnPosition(index, total, team = 0) {
  if (game.mode === 'football') {
    const direction = team === 0 ? 1 : -1;
    return { x: (index - (total - 1) / 2) * 2.4, y: direction * 7 };
  }
  const angle = (index / Math.max(1, total)) * Math.PI * 2;
  const radius = 7 + (index % 3) * 1.5;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

function addFighter(definition, id, x, y, isPlayer, team, skin = getSkin('classic')) {
  const colors = fighterColors(definition, skin);
  const fighter = createFighter(id, definition.name, colors.color, x, y, isPlayer, { ...definition, team });
  fighter.accent = colors.accent;
  fighter.definition = definition;
  fighter.isBoss = definition.id === 'boss';
  createFighterMesh(fighter);
  game.fighters.push(fighter);
  return fighter;
}

function spawnFighters() {
  const playerDefinition = getFighter(profile.selectedFighter);
  const playerSkin = equippedSkin(playerDefinition.id);
  if (game.mode === 'boss') {
    addFighter(playerDefinition, 'player', 0, 5.5, true, 0, playerSkin);
    const bossDefinition = { id: 'boss', name: 'GÉANT DE BRUME', color: '#ff4f4f', accent: '#ffd166', health: 600, speed: 3.1, damage: 25, attackRate: 1, specialRate: 5, range: 2.8, special: 'boss' };
    addFighter(bossDefinition, 'boss', 0, -5, false, 1);
    return;
  }
  const pool = FIGHTERS.filter((fighter) => fighter.id !== playerDefinition.id);
  if (game.mode === 'survival') {
    const playerPosition = spawnPosition(0, 10, 0);
    addFighter(playerDefinition, 'player', playerPosition.x, playerPosition.y, true, 0, playerSkin);
    for (let index = 0; index < 9; index += 1) {
      const definition = pool[index % pool.length];
      const position = spawnPosition(index + 1, 10, 1);
      addFighter(definition, `bot-${index}`, position.x, position.y, false, index + 1);
    }
    return;
  }
  const allies = Array.from({ length: 4 }, (_, index) => pool[(index + 3) % pool.length]);
  const enemies = Array.from({ length: 5 }, (_, index) => pool[(index + 8) % pool.length]);
  const participants = [playerDefinition, ...allies, ...enemies];
  participants.forEach((definition, index) => {
    const team = index < 5 ? 0 : 1;
    const teamIndex = index % 5;
    const position = game.mode === 'football' ? spawnPosition(teamIndex, 5, team) : spawnPosition(index, 10, team);
    addFighter(definition, index === 0 ? 'player' : `${team === 0 ? 'ally' : 'enemy'}-${index}`, position.x, position.y, index === 0, team, index === 0 ? playerSkin : getSkin('classic'));
  });
}

function updateHealthBar(fighter) {
  if (!fighter.healthBar) return;
  const ratio = fighter.health / fighter.maxHealth;
  const bar = fighter.healthBar;
  bar.foreground.scale.x = bar.width * ratio;
  bar.foreground.material.color.set(ratio > 0.45 ? fighter.color : '#ff4f4f');
  const height = fighter.isBoss ? 5.1 : 2.55;
  bar.background.position.set(fighter.x - bar.width / 2, height, fighter.y);
  bar.foreground.position.set(fighter.x - bar.width / 2, height, fighter.y);
  const visible = fighter.alive && (!fighter.hidden || fighter.isPlayer);
  bar.background.visible = visible;
  bar.foreground.visible = visible;
}

function updateFighterMesh(fighter, time) {
  if (!fighter.mesh) return;
  fighter.mesh.position.set(fighter.x, fighter.alive ? Math.sin(time * 5 + fighter.x) * 0.035 : 0, fighter.y);
  fighter.mesh.visible = !fighter.alive || !fighter.hidden || fighter.isPlayer;
  fighter.mesh.rotation.y = Math.atan2(fighter.facingX, fighter.facingY);
  fighter.mesh.rotation.z = fighter.alive ? 0 : Math.PI / 2;
  if (fighter.arms) {
    const swing = fighter.alive ? Math.sin(time * 8 + fighter.y) * 0.12 : 0;
    fighter.arms[0].rotation.x = swing;
    fighter.arms[1].rotation.x = -swing;
  }
  updateHealthBar(fighter);
}

function isEnemy(a, b) {
  if (!a || !b || a === b) return false;
  if (game.mode === 'survival') return true;
  return a.team !== b.team;
}

function nearestTarget(fighter) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const candidate of game.fighters) {
    if (!isEnemy(fighter, candidate) || !candidate.alive) continue;
    const currentDistance = Math.hypot(candidate.x - fighter.x, candidate.y - fighter.y);
    if (candidate.hidden && currentDistance > 2.2) continue;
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
      if (game.mode === 'team') game.scores[source.team] += 1;
    }
    if (respawnModes.has(game.mode)) target.respawnTimer = 3;
  }
}

function fireProjectile(owner, directionX, directionY, damage, color = owner.color) {
  const length = Math.hypot(directionX, directionY) || 1;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(owner.isBoss ? 0.32 : 0.2, 10, 8), new THREE.MeshBasicMaterial({ color }));
  mesh.position.set(owner.x, owner.isBoss ? 1.8 : 1.05, owner.y);
  scene.add(mesh);
  game.projectiles.push({
    mesh,
    ownerId: owner.id,
    damage,
    life: 1.5,
    velocity: new THREE.Vector3(directionX / length * (owner.isBoss ? 8 : 11), 0, directionY / length * (owner.isBoss ? 8 : 11))
  });
}

function useSpecial(fighter) {
  if (!fighter.alive || fighter.specialCooldown > 0 || !game || game.over) return;
  fighter.specialCooldown = fighter.specialRate;
  const targets = game.fighters.filter((target) => isEnemy(fighter, target) && target.alive);
  const near = (target, radius) => Math.hypot(target.x - fighter.x, target.y - fighter.y) <= radius;
  if (fighter.special === 'shield') {
    fighter.shield = 45;
    fighter.shieldTime = 5;
    spawnParticles(fighter.x, fighter.y, '#42e8ff', 16);
  } else if (fighter.special === 'heal') {
    fighter.health = Math.min(fighter.maxHealth, fighter.health + 30);
    game.fighters.filter((target) => target.team === fighter.team && target.alive && near(target, 4)).forEach((target) => {
      target.health = Math.min(target.maxHealth, target.health + 20);
    });
    spawnParticles(fighter.x, fighter.y, '#b8ff5a', 18);
  } else if (fighter.special === 'freeze') {
    targets.filter((target) => near(target, 4.2)).forEach((target) => {
      target.slowTime = 3;
      damageFighter(target, 8, fighter);
    });
    spawnParticles(fighter.x, fighter.y, '#42a5ff', 22, 1.4);
  } else if (fighter.special === 'volley') {
    for (let index = 0; index < 8; index += 1) {
      const angle = index / 8 * Math.PI * 2;
      fireProjectile(fighter, Math.cos(angle), Math.sin(angle), fighter.damage * 0.8, fighter.accent);
    }
  } else if (fighter.special === 'dash') {
    moveFighter(fighter, fighter.facingX, fighter.facingY, 0.55);
    targets.filter((target) => near(target, 1.8)).forEach((target) => damageFighter(target, 22, fighter));
    spawnParticles(fighter.x, fighter.y, fighter.accent, 16);
  } else if (fighter.special === 'pull') {
    targets.filter((target) => near(target, 4)).forEach((target) => {
      target.x += (fighter.x - target.x) * 0.35;
      target.y += (fighter.y - target.y) * 0.35;
      damageFighter(target, 10, fighter);
    });
    spawnParticles(fighter.x, fighter.y, '#c86bff', 18);
  } else if (fighter.special === 'bomb') {
    const target = nearestTarget(fighter)?.fighter;
    const x = target?.x ?? fighter.x;
    const y = target?.y ?? fighter.y;
    targets.filter((candidate) => Math.hypot(candidate.x - x, candidate.y - y) < 2.8).forEach((candidate) => damageFighter(candidate, 30, fighter));
    spawnParticles(x, y, '#ff7043', 28, 1.8);
  } else {
    const radius = fighter.special === 'boss' ? 4.8 : fighter.special === 'nova' ? 4.2 : 3.6;
    targets.filter((target) => near(target, radius)).forEach((target) => damageFighter(target, fighter.special === 'boss' ? 34 : 28, fighter));
    for (const obstacle of game.obstacles) {
      if (!obstacle.destroyed && Math.hypot(obstacle.x - fighter.x, obstacle.z - fighter.y) <= radius) damageObstacle(obstacle, 60);
    }
    spawnParticles(fighter.x, fighter.y, fighter.special === 'boss' ? '#ff4f4f' : '#42e8ff', fighter.special === 'boss' ? 34 : 26, 1.8);
    if (fighter.special === 'boss') {
      for (let index = 0; index < 10; index += 1) {
        const angle = index / 10 * Math.PI * 2;
        fireProjectile(fighter, Math.cos(angle), Math.sin(angle), 14, '#ff4f4f');
      }
    }
  }
  if (fighter.isPlayer || fighter.isBoss) audio.explosion();
}

function playerAttack(manualAim = false) {
  if (!game || game.paused || game.over) return;
  const player = game.fighters[0];
  if (!canAttack(player)) return;
  if (game.mode === 'football' && game.ball && Math.hypot(game.ball.mesh.position.x - player.x, game.ball.mesh.position.z - player.y) < 2.2) {
    registerAttack(player, player.attackRate);
    kickBall(player);
    audio.attack();
    return;
  }
  registerAttack(player, player.attackRate);
  audio.attack();
  const aimMagnitude = Math.hypot(aimJoystick.x, aimJoystick.y);
  if (manualAim && aimMagnitude > 0.08) {
    const directionX = aimJoystick.x / aimMagnitude;
    const directionY = aimJoystick.y / aimMagnitude;
    player.facingX = directionX;
    player.facingY = directionY;
    fireProjectile(player, directionX, directionY, player.damage);
    return;
  }
  const target = nearestTarget(player);
  if (target && target.distance <= player.range && player.range <= 4) {
    player.facingX = (target.fighter.x - player.x) / Math.max(0.001, target.distance);
    player.facingY = (target.fighter.y - player.y) / Math.max(0.001, target.distance);
    damageFighter(target.fighter, player.damage, player);
  } else {
    let directionX = player.facingX;
    let directionY = player.facingY;
    if (target) {
      directionX = (target.fighter.x - player.x) / Math.max(0.001, target.distance);
      directionY = (target.fighter.y - player.y) / Math.max(0.001, target.distance);
      player.facingX = directionX;
      player.facingY = directionY;
    }
    fireProjectile(player, directionX, directionY, player.damage);
  }
}

function playerSpecial() {
  if (!game || game.paused || game.over) return;
  useSpecial(game.fighters[0]);
}

function updateProjectiles(delta) {
  for (let index = game.projectiles.length - 1; index >= 0; index -= 1) {
    const projectile = game.projectiles[index];
    projectile.life -= delta;
    projectile.mesh.position.addScaledVector(projectile.velocity, delta);
    let remove = projectile.life <= 0 || Math.abs(projectile.mesh.position.x) > 12 || Math.abs(projectile.mesh.position.z) > 12;
    const owner = game.fighters.find((candidate) => candidate.id === projectile.ownerId);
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
        if (!owner || !isEnemy(owner, fighter) || !fighter.alive) continue;
        if (Math.hypot(projectile.mesh.position.x - fighter.x, projectile.mesh.position.z - fighter.y) < (fighter.isBoss ? 1.1 : 0.65)) {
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

function resetFighter(fighter) {
  fighter.health = fighter.maxHealth;
  fighter.alive = true;
  fighter.shield = 0;
  fighter.shieldTime = 0;
  fighter.slowTime = 0;
  fighter.respawnTimer = 0;
  const position = spawnPosition(game.fighters.indexOf(fighter), game.fighters.length, fighter.team);
  fighter.x = position.x;
  fighter.y = position.y;
  if (fighter.mesh) fighter.mesh.rotation.z = 0;
  updateHealthBar(fighter);
}

function updateRespawns(delta) {
  for (const fighter of game.fighters) {
    if (fighter.alive || fighter.respawnTimer <= 0) continue;
    fighter.respawnTimer -= delta;
    if (fighter.respawnTimer <= 0) resetFighter(fighter);
  }
}

function nearestCrystal(fighter) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const crystal of game.crystals) {
    if (!crystal.active) continue;
    const currentDistance = Math.hypot(crystal.x - fighter.x, crystal.z - fighter.y);
    if (currentDistance < nearestDistance) {
      nearest = crystal;
      nearestDistance = currentDistance;
    }
  }
  return nearest ? { crystal: nearest, distance: nearestDistance } : null;
}

function updateCrystals(delta) {
  for (const crystal of game.crystals) {
    if (!crystal.active) {
      crystal.respawnTimer -= delta;
      if (crystal.respawnTimer <= 0) {
        crystal.active = true;
        crystal.mesh.visible = true;
      }
      continue;
    }
    crystal.mesh.rotation.y += delta * 2;
    crystal.mesh.position.y = 0.65 + Math.sin(game.elapsed * 3 + crystal.x) * 0.15;
    for (const fighter of game.fighters) {
      if (!fighter.alive) continue;
      if (Math.hypot(fighter.x - crystal.x, fighter.y - crystal.z) < 0.8) {
        crystal.active = false;
        crystal.mesh.visible = false;
        crystal.respawnTimer = 4;
        fighter.score += 1;
        game.scores[fighter.team] += 1;
        spawnParticles(crystal.x, crystal.z, '#42e8ff', 8);
        if (fighter.isPlayer) audio.ui();
        break;
      }
    }
  }
}

function createCrystals() {
  for (let index = 0; index < 12; index += 1) {
    const angle = index / 12 * Math.PI * 2;
    const x = Math.cos(angle) * (8 + index % 3);
    const z = Math.sin(angle) * (8 + index % 3);
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), standardMaterial(index % 2 ? '#ff4f9a' : '#42e8ff', '#1b7f99'));
    mesh.position.set(x, 0.65, z);
    scene.add(mesh);
    game.crystals.push({ mesh, x, z, active: true, respawnTimer: 0 });
  }
}

function createFootball() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), standardMaterial('#fff7ae', '#8a6d16'));
  mesh.position.set(0, 0.45, 0);
  mesh.castShadow = true;
  scene.add(mesh);
  game.ball = { mesh, velocity: new THREE.Vector3() };
  [-1, 1].forEach((side) => {
    const z = side * 13.2;
    const color = side === -1 ? '#42e8ff' : '#ff4f9a';
    const goal = new THREE.Group();
    [-2.2, 2.2].forEach((x) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), standardMaterial(color, color));
      post.position.set(x, 1.1, z);
      goal.add(post);
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 0.18), standardMaterial(color, color));
    bar.position.set(0, 2.2, z);
    goal.add(bar);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide }));
    field.position.set(0, 1.1, z);
    goal.add(field);
    scene.add(goal);
  });
}

function kickBall(fighter) {
  if (!game.ball) return;
  const direction = fighter.team === 0 ? -1 : 1;
  const ball = game.ball;
  ball.velocity.set(-ball.mesh.position.x * 0.35, 0, direction * 10);
  registerAttack(fighter, 0.7);
  audio.attack();
}

function scoreGoal(team) {
  if (game.over) return;
  game.scores[team] += 1;
  audio.reward();
  showToast(team === 0 ? 'But de votre équipe !' : 'But adverse !');
  game.ball.mesh.position.set(0, 0.45, 0);
  game.ball.velocity.set(0, 0, 0);
}

function updateBall(delta) {
  if (!game.ball) return;
  const ball = game.ball;
  ball.mesh.position.addScaledVector(ball.velocity, delta);
  ball.velocity.multiplyScalar(Math.pow(0.985, delta * 60));
  ball.mesh.rotation.x += ball.velocity.z * delta;
  ball.mesh.rotation.z -= ball.velocity.x * delta;
  const position = ball.mesh.position;
  if (Math.abs(position.x) > 12.4) {
    position.x = Math.sign(position.x) * 12.4;
    ball.velocity.x *= -0.75;
  }
  if (position.z < -12.7) {
    if (Math.abs(position.x) < 2.4) scoreGoal(0);
    else {
      position.z = -12.7;
      ball.velocity.z *= -0.75;
    }
  } else if (position.z > 12.7) {
    if (Math.abs(position.x) < 2.4) scoreGoal(1);
    else {
      position.z = 12.7;
      ball.velocity.z *= -0.75;
    }
  }
  for (const fighter of game.fighters) {
    if (!fighter.alive) continue;
    const dx = position.x - fighter.x;
    const dz = position.z - fighter.y;
    const currentDistance = Math.hypot(dx, dz);
    if (currentDistance < (fighter.isBoss ? 1.4 : 0.85)) {
      const length = Math.max(0.001, currentDistance);
      ball.velocity.x = dx / length * 6;
      ball.velocity.z = dz / length * 6 + (fighter.team === 0 ? -2 : 2);
    }
  }
}

function updateFootballAI(fighter, delta) {
  if (!game.ball) return;
  const ball = game.ball;
  const dx = ball.mesh.position.x - fighter.x;
  const dz = ball.mesh.position.z - fighter.y;
  const currentDistance = Math.hypot(dx, dz);
  fighter.facingX = dx / Math.max(0.001, currentDistance);
  fighter.facingY = dz / Math.max(0.001, currentDistance);
  if (currentDistance > 0.8) moveFighter(fighter, fighter.facingX, fighter.facingY, delta);
  else if (canAttack(fighter)) kickBall(fighter);
  const target = nearestTarget(fighter);
  if (target && target.distance < 1.7 && canAttack(fighter)) {
    registerAttack(fighter, fighter.attackRate);
    damageFighter(target.fighter, fighter.damage * 0.6, fighter);
  }
}

function updateAI(delta) {
  for (const fighter of game.fighters) {
    if (fighter.isPlayer || !fighter.alive) continue;
    if (game.mode === 'football') {
      updateFootballAI(fighter, delta);
      continue;
    }
    if (game.mode === 'collection') {
      const crystal = nearestCrystal(fighter);
      if (crystal && crystal.distance > 0.7) {
        const dx = (crystal.crystal.x - fighter.x) / crystal.distance;
        const dy = (crystal.crystal.z - fighter.y) / crystal.distance;
        fighter.facingX = dx;
        fighter.facingY = dy;
        moveFighter(fighter, dx, dy, delta);
        continue;
      }
    }
    const target = nearestTarget(fighter);
    if (!target) continue;
    const dx = (target.fighter.x - fighter.x) / Math.max(0.001, target.distance);
    const dy = (target.fighter.y - fighter.y) / Math.max(0.001, target.distance);
    fighter.facingX = dx;
    fighter.facingY = dy;
    if (target.distance > Math.max(1.4, fighter.range * 0.75)) moveFighter(fighter, dx, dy, delta);
    else if (canAttack(fighter)) {
      registerAttack(fighter, fighter.attackRate);
      if (fighter.range > 4) fireProjectile(fighter, dx, dy, fighter.damage);
      else damageFighter(target.fighter, fighter.damage, fighter);
    }
    if (fighter.specialCooldown <= 0 && target.distance < 4.5 && Math.random() < delta * 0.9) useSpecial(fighter);
  }
}

function updateHUD() {
  const player = game.fighters[0];
  ui.timer.textContent = formatTime(game.timeLeft);
  if (game.mode === 'survival') ui.score.textContent = `${game.fighters.filter((fighter) => fighter.alive).length} vivants`;
  else if (game.mode === 'boss') ui.score.textContent = `Boss ${Math.ceil(game.fighters[1]?.health || 0)} PV`;
  else if (game.mode === 'football') ui.score.textContent = `Buts ${game.scores[0]} : ${game.scores[1]}`;
  else if (game.mode === 'collection') ui.score.textContent = `Cristaux ${game.scores[0]} : ${game.scores[1]}`;
  else ui.score.textContent = `Équipe ${game.scores[0]} : ${game.scores[1]}`;
  ui.healthFill.style.width = `${player.health / player.maxHealth * 100}%`;
  ui.healthText.textContent = Math.ceil(player.health);
  ui.specialFill.style.width = `${(1 - player.specialCooldown / player.specialRate) * 100}%`;
  ui.specialCooldown.textContent = player.specialCooldown > 0 ? player.specialCooldown.toFixed(1) : 'PRÊT';
}

function finishByTime() {
  const player = game.fighters[0];
  if (game.mode === 'survival') endGame(player.alive);
  else if (game.mode === 'boss') endGame(!game.fighters[1]?.alive);
  else endGame(game.scores[0] > game.scores[1]);
}

function checkEndConditions() {
  if (game.over) return;
  if (game.mode === 'survival') {
    if (!game.fighters[0].alive) endGame(false);
    else if (game.fighters.filter((fighter) => fighter.alive).length <= 1) endGame(true);
    return;
  }
  if (game.mode === 'boss') {
    if (!game.fighters[1]?.alive) endGame(true);
    else if (!game.fighters[0].alive) endGame(false);
    return;
  }
  const target = game.mode === 'football' ? 3 : 15;
  if (game.scores[0] >= target || game.scores[1] >= target) endGame(game.scores[0] > game.scores[1]);
}

function updateGame(delta) {
  game.elapsed += delta;
  game.timeLeft -= delta;
  if (game.timeLeft <= 0) {
    finishByTime();
    return;
  }
  updateCooldowns(game.fighters, delta);
  updateRespawns(delta);
  let inputX = joystick.x;
  let inputY = joystick.y;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) inputX -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) inputX += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) inputY -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) inputY += 1;
  const player = game.fighters[0];
  moveFighter(player, inputX, inputY, delta);
  updateBushes();
  const aimMagnitude = Math.hypot(aimJoystick.x, aimJoystick.y);
  if (aimMagnitude > 0.08) {
    player.facingX = aimJoystick.x / aimMagnitude;
    player.facingY = aimJoystick.y / aimMagnitude;
  }
  if (aimMagnitude > 0.25) playerAttack(true);
  updateAI(delta);
  if (game.mode === 'football') updateBall(delta);
  if (game.mode === 'collection') updateCrystals(delta);
  updateProjectiles(delta);
  updateParticles(delta);
  game.fighters.forEach((fighter) => updateFighterMesh(fighter, game.elapsed));
  game.obstacles = game.obstacles.filter((obstacle) => !obstacle.destroyed);
  updateHUD();
  checkEndConditions();
}

function startGame(mode = 'survival') {
  if (!MODE_INFO[mode]) mode = 'survival';
  audio.ensure();
  audio.ui();
  initRenderer();
  game = {
    mode,
    timeLeft: MODE_INFO[mode].duration,
    elapsed: 0,
    fighters: [],
    projectiles: [],
    particles: [],
    obstacles: [],
    bushes: [],
    crystals: [],
    ball: null,
    kills: 0,
    scores: [0, 0],
    paused: false,
    over: false
  };
  joystick.x = 0;
  joystick.y = 0;
  aimJoystick.x = 0;
  aimJoystick.y = 0;
  ui.joystickKnob.style.transform = 'translate(0, 0)';
  ui.aimJoystickKnob.style.transform = 'translate(0, 0)';
  createScene();
  createArena();
  if (game.mode === 'collection') createCrystals();
  if (game.mode === 'football') createFootball();
  spawnFighters();
  ui.menu.classList.remove('active');
  ui.results.classList.remove('active');
  ui.pause.classList.remove('active');
  ui.fighters.classList.remove('active');
  ui.shop.classList.remove('active');
  ui.hud.classList.remove('hidden');
  $('#hud-mode').textContent = MODE_INFO[mode].name.toUpperCase();
  $('#hud-fighter-name').textContent = getFighter(profile.selectedFighter).name;
  audio.startMusic();
  updateHUD();
  lastFrame = performance.now();
}

function endGame(won) {
  if (!game || game.over) return;
  game.over = true;
  audio.stopMusic();
  const reward = computeReward({ won, kills: game.kills, mode: game.mode });
  const xp = 60 + game.kills * 20 + (won ? 100 : 30) + (game.mode === 'boss' ? 50 : 0);
  profile.coins += reward;
  profile.xp += xp;
  profile.totalMatches += 1;
  refreshUnlocks();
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
  ui.fighters.classList.remove('active');
  ui.shop.classList.remove('active');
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
  aimJoystick.x = 0;
  aimJoystick.y = 0;
  ui.joystickKnob.style.transform = 'translate(0, 0)';
  ui.aimJoystickKnob.style.transform = 'translate(0, 0)';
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

function updateAimJoystick(event) {
  const rect = ui.aimJoystick.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const max = rect.width * 0.34;
  const dx = Math.max(-max, Math.min(max, event.clientX - centerX));
  const dy = Math.max(-max, Math.min(max, event.clientY - centerY));
  aimJoystick.x = dx / max;
  aimJoystick.y = dy / max;
  ui.aimJoystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function resetAimJoystick() {
  aimPointer = null;
  aimJoystick.x = 0;
  aimJoystick.y = 0;
  ui.aimJoystickKnob.style.transform = 'translate(0, 0)';
}

ui.aimJoystick.addEventListener('pointerdown', (event) => {
  aimPointer = event.pointerId;
  ui.aimJoystick.setPointerCapture(event.pointerId);
  updateAimJoystick(event);
});
ui.aimJoystick.addEventListener('pointermove', (event) => {
  if (event.pointerId === aimPointer) updateAimJoystick(event);
});
ui.aimJoystick.addEventListener('pointerup', resetAimJoystick);
ui.aimJoystick.addEventListener('pointercancel', resetAimJoystick);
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
$('#daily-button').addEventListener('click', claimDaily);
$('#close-fighters').addEventListener('click', () => ui.fighters.classList.remove('active'));
$('#close-shop').addEventListener('click', () => ui.shop.classList.remove('active'));
$('#close-settings').addEventListener('click', () => ui.settings.classList.remove('active'));

ui.fightersGrid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-select]');
  if (button) selectFighter(button.dataset.select);
});
ui.shopGrid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-skin]');
  if (button) buyOrEquipSkin(button.dataset.skin);
});
ui.shopFighterSelect.addEventListener('change', (event) => {
  profile.selectedFighter = event.target.value;
  saveProfile();
  renderShop();
  updateMenuProfile();
});

document.querySelectorAll('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => startGame(button.dataset.mode));
});

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    audio.ui();
    if (button.dataset.action === 'settings') ui.settings.classList.add('active');
    if (button.dataset.action === 'fighters') {
      renderFighters();
      ui.fighters.classList.add('active');
    }
    if (button.dataset.action === 'shop') {
      renderShop();
      ui.shop.classList.add('active');
    }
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
window.addEventListener('blur', () => {
  keys.clear();
  resetJoystick();
  resetAimJoystick();
});

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (game && !game.paused && !game.over) updateGame(delta);
  if (renderer && scene && camera) renderer.render(scene, camera);
}

refreshUnlocks();
updateMenuProfile();
window.addEventListener('resize', enforceLandscape);
window.addEventListener('orientationchange', enforceLandscape);
enforceLandscape();
requestAnimationFrame(animate);

if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}
