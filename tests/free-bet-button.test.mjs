import test from 'node:test';
import assert from 'node:assert/strict';
import { freeBetButtonPages, freeBetButtonHtml as button, withFreeBetButton } from '../src/lib/free-bet-button.mjs';

test('the button sits straight above the tips heading, once', () => {
  for (const uri of Object.keys(freeBetButtonPages)) {
    const html = withFreeBetButton(uri, '<p>Intro</p><h2>Tips</h2><p>x</p><h2>More</h2>');
    assert.equal(html, `<p>Intro</p>${button}<h2>Tips</h2><p>x</p><h2>More</h2>`, uri);
  }
});
test('on the Premier League page it goes above the line that introduces the table', () => {
  const line = '<p><strong>Over 1.5 Goals Acca Bet Bankers</strong></p>';
  assert.equal(withFreeBetButton('/english-premier-league-betting-tips.html', `${line}<section>tips</section><h2>Offers</h2>`), `${button}${line}<section>tips</section><h2>Offers</h2>`);
});
test('it is not doubled up, and other pages are untouched', () => {
  for (const above of [button, '<section class="home-ladder post-ladder"></section>']) {
    const body = `${above}<h2>Tips</h2>`;
    assert.equal(withFreeBetButton('/nap-of-the-day.html', body), body);
  }
  assert.equal(withFreeBetButton('/itv-racing-tips.html', '<h2>Tips</h2>'), '<h2>Tips</h2>');
});
test('it links to our own page, not a bookmaker', () => assert.doesNotMatch(button, /\/go\/|https?:/));
