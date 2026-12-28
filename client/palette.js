const primary = {
  50: '#f2f8ec', 100: '#e2f2d5', 200: '#cbe8b5', 300: '#a9d98c', 400: '#8acb67', 500: '#5fae45', 600: '#2f7d4c', 700: '#1c6241', 800: '#155036', 900: '#103e2b', 950: '#0b2c1f',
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
  brand: '#103e2b', // big coloured areas
  onbrand: '#f3faec',
  action: { DEFAULT: '#b4ec6b', hover: '#a4e054' }, // buttons and counters
  onaction: '#103e2b',
  chosen: '#103e2b', // the selected filter
  onchosen: '#ffffff',
  pop: { DEFAULT: '#b4ec6b', hover: '#c4f382' }, // the button on a brand area
  onpop: '#103e2b',
  mark: '#103e2b', // logo
  onmark: '#b4ec6b',
};
