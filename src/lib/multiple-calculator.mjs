// Treble and Lucky 15 calculator: the sums (tested in tests/multiple-calculator.test.mjs) and the page behaviour.
// The form is written by tissue-hub.mjs with the day's picks already in it.

/** "11/4", "Evens" or a decimal such as "3.75" as decimal odds; null when it is not a price. */
export function decimalOdds(text) {
  const value = String(text ?? '').trim().toLowerCase();
  if (/^(evens?|evs)$/.test(value)) return 2;
  const fraction = value.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fraction) return Number(fraction[2]) > 0 && Number(fraction[1]) > 0 ? 1 + fraction[1] / fraction[2] : null;
  return /^\d+(\.\d+)?$/.test(value) && Number(value) > 1 ? Number(value) : null;
}

/**
 * legs: [{ odds (decimal), result: 'won' | 'placed' | 'lost' | 'nr' }]. bet: 'treble' (one line) or
 * 'lucky-15' (every single, double, treble and the fourfold). A non-runner counts as odds of 1.
 */
export function settle(legs, { bet, stake, eachWay = false, placeTerms = 0.2 }) {
  const all = (1 << legs.length) - 1;
  const lines = bet === 'treble' ? [all] : Array.from({ length: all }, (_, i) => i + 1);
  const win = (leg) => (leg.result === 'won' ? leg.odds : leg.result === 'nr' ? 1 : 0);
  const place = (leg) => (leg.result === 'nr' ? 1 : leg.result === 'lost' ? 0 : 1 + (leg.odds - 1) * placeTerms);
  const pay = (line, part) => legs.reduce((total, leg, i) => (line & (1 << i) ? total * part(leg) : total), stake);
  const winPart = lines.reduce((sum, line) => sum + pay(line, win), 0);
  const placePart = eachWay ? lines.reduce((sum, line) => sum + pay(line, place), 0) : 0;
  const returns = winPart + placePart;
  const staked = lines.length * stake * (eachWay ? 2 : 1);
  return { bets: lines.length * (eachWay ? 2 : 1), staked, winPart, placePart, returns, profit: returns - staked };
}

/**
 * Betfred "Multiply Your Odds": a Lucky 15 with exactly one winner is paid at 3 times that horse's odds, when
 * every horse runs. The bonus is on winnings, not stakes. Betfred does not say how the place part of an each
 * way bet is treated, so it is left alone here. Returns the extra paid, or 0 when the offer does not apply.
 */
export function oneWinnerBonus(legs, stake, multiplier = 3) {
  const winners = legs.filter((leg) => leg.result === 'won');
  if (legs.length !== 4 || winners.length !== 1 || legs.some((leg) => leg.result === 'nr')) return 0;
  return (winners[0].odds - 1) * (multiplier - 1) * stake;
}

export function initMultipleCalculator(form) {
  const money = (n) => `${n < 0 ? '-' : ''}£${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const out = (name) => form.querySelector(`[data-out="${name}"]`);
  const update = () => {
    const legs = [...form.querySelectorAll('[data-leg]')].map((row) => {
      const input = row.querySelector('input');
      const odds = decimalOdds(input.value);
      input.setAttribute('aria-invalid', String(odds === null));
      return { odds, result: row.querySelector('select').value };
    });
    const stake = Number(form.elements.stake.value);
    const eachWay = form.elements.eachway.checked;
    form.elements.terms.disabled = !eachWay;
    const ok = stake > 0 && legs.every((leg) => leg.odds !== null);
    out('error').hidden = ok;
    const bet = ok ? settle(legs, { bet: form.dataset.betCalc, stake, eachWay, placeTerms: Number(form.elements.terms.value) }) : null;
    const parts = out('parts');
    parts.hidden = !(bet && eachWay);
    if (bet && eachWay) parts.textContent = `Win part: ${money(bet.winPart)} from ${money(bet.staked / 2)} staked. Place part: ${money(bet.placePart)} from ${money(bet.staked / 2)} staked.`;
    const option = form.elements.onewinner;
    if (option) {
      const extra = bet ? oneWinnerBonus(legs, stake) : 0;
      if (option.checked && extra) { bet.returns += extra; bet.profit += extra; }
      out('onewinner').textContent = !extra ? 'Set one horse to Won and the rest to Lost or Placed to see it.'
        : option.checked ? `Includes ${money(extra)} extra from Betfred’s 3x odds.` : `Betfred’s 3x odds would add ${money(extra)}.`;
    }
    for (const name of ['staked', 'returns', 'profit']) out(name).textContent = bet ? money(bet[name]) : '-';
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (event) => event.preventDefault());
  update();
}
