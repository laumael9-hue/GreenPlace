import L from 'leaflet';
import palette from '../../palette.js';

const pin = (fill, dot, width) => L.divIcon({
  className: '',
  html: `<svg viewBox="0 0 30 40" width="${width}" height="${(width * 4) / 3}" style="display:block;filter:drop-shadow(0 3px 4px rgb(13 46 31 / .35))"><path d="M15 39S28.5 25 28.5 14.500a13.5 13.5 0 0 0-27 0C1.5 25 15 39 15 39Z" fill="${fill}" stroke="${dot}" stroke-width="2"/><circle cx="15" cy="14.5" r="5" fill="${dot}"/></svg>`,
  iconSize: [width, (width * 4) / 3],
  iconAnchor: [width / 2, (width * 4) / 3],
  popupAnchor: [0, -width],
});

export const placePin = pin(palette.primary[900], '#fff', 30);
export const chosenPin = pin(palette.brand, palette.primary[900], 40);

// "You are here"
export const youPin = L.divIcon({
  className: '',
  html: `<span style="display:block;width:20px;height:20px;border-radius:50%;background:${palette.primary[600]};border:3px solid #fff;box-shadow:0 0 0 6px rgb(44 122 71 / .25)"></span>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
  popupAnchor: [0, -12],
});
