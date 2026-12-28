// Truck paints. One for each month, one gold, and 'factory', which leaves every truck in its own colours.
// swatch: [bodywork, trim]. dark: arches, bed and engine cover. blade: only where yellow would get lost beside the bodywork.
const P = (id, name, from, body, trim, dark, blade) => ({ id, name, from, swatch: [body, trim], dark, blade });
export const PAINTS = [
  P('factory', 'Factory', null, '#ff5a3c', '#fff0d8'),
  P('lantern', 'Lantern Glow', 0, '#ff9440', '#ffe9b4', '#b84a2c', '#fff0c4'),
  P('loveletter', 'Love Letter', 1, '#ff86a6', '#fff4ee', '#c23a66', '#ffc93c'),
  P('firstthaw', 'Snowdrift', 2, '#93d4ff', '#ffffff', '#3d7cc0'),
  P('crocus', 'Crocus', 3, '#ab87f5', '#ffe382', '#6a49b8'),
  P('flatwhite', 'Flat White', 4, '#f6e3c6', '#fffaf0', '#94614a'),
  P('blueberry', 'Blueberry', 5, '#6680f8', '#e6e2ff', '#3a4bb0'),
  P('southernlights', 'Southern Lights', 6, '#3cd6b4', '#dcffe8', '#6a55c8'),
  P('mintcocoa', 'Mint Cocoa', 7, '#b2efce', '#fff3de', '#855440'),
  P('wattle', 'Golden Wattle', 8, '#ffe05a', '#fffbe6', '#4f9560', '#ff6a45'),
  P('rosella', 'Rosella', 9, '#f8483f', '#ffe066', '#3468d6', '#ffc93c'),
  P('cranberry', 'Cranberry', 10, '#e23f68', '#ffe6d6', '#8a264e', '#ffc93c'),
  P('evergreen', 'Evergreen', 11, '#36b070', '#fff6e4', '#c23c40'),
  P('goldenhour', 'Golden Hour', 'gold', '#ffc93e', '#fff6d8', '#c07c1e', '#fff3d0'),
];
export const paintOf = id => PAINTS.find(p => p.id === id) || PAINTS[0];
/** The paint for a month (0..11) or for 'gold'. */
export const paintFrom = from => PAINTS.find(p => p.from === from) || PAINTS[0];
