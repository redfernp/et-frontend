import test from 'node:test';
import assert from 'node:assert/strict';
import { signupBoxPages, signupBoxHtml, withSignupBox } from '../src/lib/signup-box.mjs';

const anchors = {
  '/templegates-tips.html': '<h2 class="hub-day">ET Daily Top Rated</h2>',
  '/itv-racing-tips.html': '<h2><strong>Meet the Stars Behind ITV</strong></h2>',
  '/nap-of-the-day.html': '<section class="home-ladder post-ladder">',
  '/lucky-15-tips.html': '<section class="racecourse-history">',
};
test('the box sits straight after today’s tips on each page, once', () => {
  for (const [uri, anchor] of Object.entries(anchors)) {
    const html = withSignupBox(uri, `<p>Tips</p>${anchor}<p>More</p>`);
    assert.equal(html.split('data-signup-box').length, 2, uri);
    assert.ok(html.includes(`</form></section>${anchor}`), uri);
  }
});
test('on Templegate the box stays above the line that introduces our own tips', () => {
  const line = '<p><strong>TODAY’S TIPS FROM EVERYTIP TEAM</strong></p>';
  assert.ok(withSignupBox('/templegates-tips.html', `<p>Tips</p>${line}<h2 class="hub-day">x</h2>`).includes(`</section>${line}<h2`));
});
test('it goes to the end when the usual place is missing, and other pages are untouched', () => {
  assert.match(withSignupBox('/nap-of-the-day.html', '<p>Tips</p>'), /^<p>Tips<\/p><section class="signup-box"[\s\S]*<\/section>$/);
  assert.equal(withSignupBox('/other.html', '<p>Tips</p>'), '<p>Tips</p>');
});
test('the consent tick is required, starts unticked and links to the privacy policy', () => {
  for (const page of Object.values(signupBoxPages)) {
    const html = signupBoxHtml(page);
    assert.match(html, /<input type="checkbox" required>/);
    assert.match(html, /href="\/privacy-policy"/);
    assert.ok(page.source.length <= 20, 'AWeber cuts ad tracking at 20 characters');
  }
});
