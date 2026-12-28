const primary = {
  50: '#f3faec', 100: '#e4f6d5', 200: '#cdefb3', 300: '#b0e58c', 400: '#a0df76', 500: '#8fd663', 600: '#2c7a47', 700: '#1b603c', 800: '#164e32', 900: '#123f2a', 950: '#0d2e1f',
};

export default {
  // Neutrals carry a little of the brand green, so black text and green belong together.
  gray: {
    50: '#f7f9f6', 100: '#eef2ec', 200: '#dfe5dc', 300: '#c3ccc1', 400: '#8d998e', 500: '#5e6c62',
    600: '#48574d', 700: '#34443a', 800: '#20312a', 900: '#12241c', 950: '#0b1a14',
  },
  primary,
  green: primary, // "approved" and "free" use the brand green too

  // What each colour is for. Pages use these names, so the look changes here only.
  brand: '#a6e67d', // big coloured areas
  onbrand: '#123f2a',
  action: { DEFAULT: '#123f2a', hover: '#1d5a3d' }, // buttons and counters
  onaction: '#ffffff',
  chosen: '#123f2a', // the selected filter
  onchosen: '#ffffff',
  pop: { DEFAULT: '#123f2a', hover: '#1d5a3d' }, // the button on a brand area
  onpop: '#ffffff',
  mark: '#123f2a', // logo
  onmark: '#a6e67d',
};
