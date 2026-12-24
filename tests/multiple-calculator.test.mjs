import test from 'node:test';
import assert from 'node:assert/strict';
import { decimalOdds, oneWinnerBonus, settle } from '../src/lib/multiple-calculator.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const legs = (results, odds = 3) => results.map((result) => ({ odds, result }));

test('reads fractional, evens and decimal odds', () => {
  assert.equal(decimalOdds('11/4'), 3.75); assert.equal(decimalOdds('Evens'), 2); assert.equal(decimalOdds('6.5'), 6.5);
  for (const bad of ['', 'SP', '5/0', '1', '0/1']) assert.equal(decimalOdds(bad), null);
});
test('treble is one line', () => {
  const bet = settle(legs(['won', 'won', 'won']), { bet: 'treble', stake: 1 });
  near(bet.staked, 1); near(bet.returns, 27);
  near(settle(legs(['won', 'won', 'lost']), { bet: 'treble', stake: 1 }).returns, 0);
  near(settle(legs(['won', 'won', 'nr']), { bet: 'treble', stake: 1 }).returns, 9);
});
test('Lucky 15 is 15 lines', () => {
  const bet = settle(legs(['won', 'won', 'won', 'won']), { bet: 'lucky-15', stake: 1 });
  near(bet.staked, 15); near(bet.returns, 4 ** 4 - 1); // (1+3)^4 - 1
  near(settle(legs(['won', 'lost', 'lost', 'lost']), { bet: 'lucky-15', stake: 1 }).returns, 3);
});
test('each way doubles the stake and pays the place part', () => {
  const bet = settle(legs(['placed', 'lost', 'lost', 'lost'], 6), { bet: 'lucky-15', stake: 1, eachWay: true, placeTerms: 0.2 });
  near(bet.staked, 30); near(bet.returns, 2);
  near(settle(legs(['won', 'won', 'won'], 6), { bet: 'treble', stake: 1, eachWay: true, placeTerms: 0.25 }).returns, 216 + 2.25 ** 3);
});
test('win and place parts match every bet worked out one by one', () => {
  const picks = [7, 9, 6, 6].map((odds) => ({ odds, result: 'won' }));
  const bet = settle(picks, { bet: 'lucky-15', stake: 0.1, eachWay: true, placeTerms: 0.2 });
  assert.equal(bet.winPart.toFixed(2), '391.90'); assert.equal(bet.placePart.toFixed(2), '10.27'); assert.equal(bet.staked.toFixed(2), '3.00');
});
test('Betfred 3x odds: one winner only, all run, on winnings not stake', () => {
  near(oneWinnerBonus(legs(['won', 'lost', 'placed', 'lost'], 7), 1), 12); // 6/1 pays as 18/1
  for (const no of [['won', 'won', 'lost', 'lost'], ['won', 'nr', 'lost', 'lost'], ['placed', 'lost', 'lost', 'lost'], ['won', 'lost', 'lost']]) assert.equal(oneWinnerBonus(legs(no, 7), 1), 0);
});
