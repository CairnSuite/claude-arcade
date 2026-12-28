// Settings: four switches a driver can throw. Each says what it is, shows whether it is on in words and in shape, and works at once.
export function optionsNode({ el, btn, close, save, change, muteBtn }) {
  const node = el('<div class="scr options" role="dialog" aria-label="Settings"><div class="top"><i data-back></i><h1 class="blade">Settings</h1></div><div class="switches"></div></div>');
  const back = btn('plate white icon', '', 'back', close, { aria: 'Back', sound: 'uiBack' }); node.querySelector('[data-back]').replaceWith(back);
  const row = (name, get, set, icon) => {
    const b = btn('plate white switch', '', icon, () => { set(!get()); paint(); change(); }, { quick: true });
    b.append(el(`<span>${name}</span>`), el('<i class="throw" aria-hidden="true"><i></i></i>'), el('<b class="state"></b>')); b.setAttribute('role', 'switch');
    const paint = () => { const v = !!get(); b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v)); b.querySelector('.state').textContent = v ? 'On' : 'Off'; }; paint(); b.paint = paint; return b;
  };
  const o = save.opts, opt = (k) => [() => o[k], (v) => { o[k] = v; }];
  node.querySelector('.switches').append(
    row('Sound', () => !save.muted, () => muteBtn(), 'sound'), row('Vibration', ...opt('buzz'), 'hand'), row('Left-handed', ...opt('left'), 'toss'), row('Calm motion', ...opt('calm'), 'moon'));
  node.first = node.querySelector('.switch'); return node;
}
