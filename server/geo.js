'use strict';
// Distance in metres between two { lat, lon }. Flat earth is enough for a town.
const DEGREE = 111320;

function metres(a, b) {
  const east = (a.lon - b.lon) * DEGREE * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(east, (a.lat - b.lat) * DEGREE);
}

module.exports = { metres };
