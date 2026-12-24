import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDamage, canAttack, createFighter, formatTime, levelFromXp, moveFighter, registerAttack } from '../src/logic.js';

test('moveFighter normalise les entrées et respecte les limites', () => {
  const fighter = createFighter('p', 'Nova', '#fff', 8, 0);
  moveFighter(fighter, 1, 0, 1);
  assert.equal(fighter.x, 9);
  assert.equal(fighter.y, 0);
});

test('applyDamage ne descend jamais sous zéro', () => {
  const fighter = createFighter('p', 'Nova', '#fff', 0, 0);
  assert.equal(applyDamage(fighter, 140), 100);
  assert.equal(fighter.health, 0);
  assert.equal(fighter.alive, false);
});

test('registerAttack active le temps de recharge', () => {
  const fighter = createFighter('p', 'Nova', '#fff', 0, 0);
  assert.equal(canAttack(fighter), true);
  registerAttack(fighter);
  assert.equal(canAttack(fighter), false);
});

test('formatTime affiche un compte à rebours lisible', () => {
  assert.equal(formatTime(120), '02:00');
  assert.equal(formatTime(0), '00:00');
});

test('levelFromXp calcule les niveaux', () => {
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(200), 2);
});
