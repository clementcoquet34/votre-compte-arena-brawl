export const FIGHTERS = [
  { id: 'novara', name: 'NOVARA', title: 'L’étincelle', style: 'Équilibré', color: '#7257ff', accent: '#42e8ff', health: 100, speed: 5.2, damage: 14, attackRate: 0.5, specialRate: 6, range: 2.2, special: 'blast', unlockLevel: 1, description: 'Une onde d’énergie qui frappe tous les adversaires proches.' },
  { id: 'rexor', name: 'REXOR', title: 'Le rempart', style: 'Tank', color: '#ff6b4a', accent: '#ffd166', health: 145, speed: 4.3, damage: 17, attackRate: 0.75, specialRate: 7, range: 2.1, special: 'shield', unlockLevel: 1, description: 'Un garde-corps solide qui absorbe les dégâts pendant quelques secondes.' },
  { id: 'lyrix', name: 'LYRIX', title: 'La prisme', style: 'Tireur', color: '#42e8ff', accent: '#7257ff', health: 85, speed: 5.1, damage: 12, attackRate: 0.65, specialRate: 6, range: 8, special: 'volley', unlockLevel: 1, description: 'Une salve radiale de projectiles pour contrôler l’arène.' },
  { id: 'bolta', name: 'BOLTA', title: 'L’éclair', style: 'Rapide', color: '#b8ff5a', accent: '#42e8ff', health: 90, speed: 6.3, damage: 11, attackRate: 0.35, specialRate: 5, range: 1.8, special: 'dash', unlockLevel: 2, description: 'Une dash fulgurante qui traverse l’arène en frappant.' },
  { id: 'mirelle', name: 'MIRELLE', title: 'La source', style: 'Soin', color: '#ff8fd8', accent: '#b8ff5a', health: 95, speed: 5, damage: 10, attackRate: 0.6, specialRate: 7, range: 2, special: 'heal', unlockLevel: 3, description: 'Rend de la vie à son équipe et regagne ses forces.' },
  { id: 'orokan', name: 'OROKAN', title: 'La masse', style: 'Lourd', color: '#f28c52', accent: '#ff4f9a', health: 165, speed: 3.8, damage: 23, attackRate: 0.9, specialRate: 8, range: 2.3, special: 'bomb', unlockLevel: 4, description: 'Une bombe massive qui détruit les obstacles et surprend.' },
  { id: 'vael', name: 'VAEL', title: 'L’ombre vive', style: 'Assassin', color: '#5d5fef', accent: '#ff4f9a', health: 85, speed: 6, damage: 19, attackRate: 0.4, specialRate: 5, range: 1.8, special: 'dash', unlockLevel: 5, description: 'Une attaque rapide et une dash pour éliminer les cibles isolées.' },
  { id: 'kiro', name: 'KIRO', title: 'Le circuit', style: 'Tech', color: '#42e8a0', accent: '#42e8ff', health: 100, speed: 5.1, damage: 13, attackRate: 0.55, specialRate: 6, range: 7, special: 'volley', unlockLevel: 6, description: 'Un tir précis et une salve haute technologie.' },
  { id: 'noxis', name: 'NOXIS', title: 'Le silence', style: 'Ombre', color: '#3d3563', accent: '#b46bff', health: 90, speed: 5.8, damage: 15, attackRate: 0.45, specialRate: 7, range: 2, special: 'freeze', unlockLevel: 7, description: 'Ralentit les adversaires dans une zone glaciale.' },
  { id: 'astral', name: 'ASTRAL', title: 'Le cosmique', style: 'Mage', color: '#9b8cff', accent: '#fff7ae', health: 90, speed: 4.8, damage: 16, attackRate: 0.65, specialRate: 7, range: 7, special: 'nova', unlockLevel: 8, description: 'Déclenche une nova cosmique autour de lui.' },
  { id: 'terran', name: 'TERRAN', title: 'La roche', style: 'Gardien', color: '#a87452', accent: '#ffd166', health: 155, speed: 4.2, damage: 14, attackRate: 0.8, specialRate: 8, range: 2.1, special: 'shield', unlockLevel: 9, description: 'Une barrière minérale pour tenir la ligne.' },
  { id: 'echora', name: 'ECHORA', title: 'La résonance', style: 'Support', color: '#ff9f68', accent: '#42e8ff', health: 100, speed: 5, damage: 11, attackRate: 0.6, specialRate: 7, range: 2, special: 'heal', unlockLevel: 10, description: 'Soigne son équipe avec une onde sonore bienveillante.' },
  { id: 'sabline', name: 'SABLINE', title: 'La ruse', style: 'Voleuse', color: '#c86bff', accent: '#ff4f9a', health: 95, speed: 5.7, damage: 14, attackRate: 0.45, specialRate: 6, range: 2, special: 'pull', unlockLevel: 11, description: 'Attire les adversaires vers elle pour mieux les vaincre.' },
  { id: 'cometa', name: 'COMETA', title: 'La comète', style: 'Projectiles', color: '#ff4f9a', accent: '#fff7ae', health: 85, speed: 5, damage: 12, attackRate: 0.55, specialRate: 6, range: 8, special: 'volley', unlockLevel: 12, description: 'Une pluie de projectiles colorés et rapides.' },
  { id: 'runix', name: 'RUNIX', title: 'Le sortilège', style: 'Contrôle', color: '#42a5ff', accent: '#b46bff', health: 100, speed: 4.9, damage: 12, attackRate: 0.6, specialRate: 7, range: 6, special: 'freeze', unlockLevel: 13, description: 'Gèle les mouvements ennemis avec une rune glacée.' },
  { id: 'flintex', name: 'FLINTEX', title: 'L’étincelle', style: 'Bombe', color: '#ff7043', accent: '#ffd166', health: 110, speed: 4.6, damage: 18, attackRate: 0.75, specialRate: 7, range: 2.2, special: 'bomb', unlockLevel: 14, description: 'Une charge explosive qui fait trembler l’arène.' },
  { id: 'lyris', name: 'LYRIS', title: 'L’harmonie', style: 'Sonique', color: '#ff8fd8', accent: '#9b8cff', health: 90, speed: 5.4, damage: 13, attackRate: 0.5, specialRate: 6, range: 6, special: 'nova', unlockLevel: 15, description: 'Une vague sonore qui frappe toutes les directions.' },
  { id: 'onyxar', name: 'ONYXAR', title: 'La forteresse', style: 'Tank', color: '#282c4f', accent: '#42e8ff', health: 175, speed: 3.9, damage: 20, attackRate: 0.85, specialRate: 8, range: 2.2, special: 'shield', unlockLevel: 16, description: 'Un bloc de défense avec une barrière imprenable.' },
  { id: 'zephyra', name: 'ZEPHYRA', title: 'La tempête', style: 'Vent', color: '#72f1c4', accent: '#42e8ff', health: 95, speed: 6.1, damage: 12, attackRate: 0.4, specialRate: 5, range: 1.9, special: 'dash', unlockLevel: 17, description: 'Se déplace comme un ouragan et frappe en passant.' },
  { id: 'royalis', name: 'ROYALIS', title: 'Le couronné', style: 'Champion', color: '#ffd166', accent: '#ff4f9a', health: 135, speed: 5.3, damage: 18, attackRate: 0.5, specialRate: 6, range: 2.3, special: 'nova', unlockLevel: 18, description: 'Le champion complet avec une nova royale dévastatrice.' }
];

export const SKINS = [
  { id: 'classic', name: 'Classique', price: 0, color: null, accent: null },
  { id: 'neon', name: 'Néon', price: 250, color: '#42e8ff', accent: '#ff4f9a' },
  { id: 'gold', name: 'Or céleste', price: 600, color: '#ffd166', accent: '#fff7ae' }
];

export const MODE_INFO = {
  survival: { name: 'Survie', description: 'Soyez le dernier combattant restant.', duration: 120 },
  team: { name: 'Équipe', description: 'Deux équipes de 3 combattants. Premier à 15 éliminations.', duration: 150 },
  collection: { name: 'Collecte', description: 'Rassemblez les cristaux et marquez des points.', duration: 150 },
  football: { name: 'Football', description: 'Poussez le ballon dans le but adverse. Premier à 3 buts.', duration: 150 },
  boss: { name: 'Boss', description: 'Affrontez le géant contrôlé par l’IA.', duration: 180 }
};

export function getFighter(id) {
  return FIGHTERS.find((fighter) => fighter.id === id) || FIGHTERS[0];
}

export function getSkin(id) {
  return SKINS.find((skin) => skin.id === id) || SKINS[0];
}
