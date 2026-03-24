// Delivery assignment algorithm
// Uses k-means++ clustering + nearest-neighbor route ordering

function toRad(d) { return d * Math.PI / 180; }

function haversine(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat/2)**2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function centroid(pts) {
  if (!pts.length) return null;
  return {
    lat: pts.reduce((s,p) => s + p.lat, 0) / pts.length,
    lng: pts.reduce((s,p) => s + p.lng, 0) / pts.length,
  };
}

// K-means++ initialisation
function kmeansInit(pts, k) {
  const chosen = [Math.floor(Math.random() * pts.length)];
  while (chosen.length < k && chosen.length < pts.length) {
    const dists = pts.map(p =>
      Math.min(...chosen.map(i => haversine(p, pts[i])))
    );
    const total = dists.reduce((s,d) => s + d*d, 0);
    if (total === 0) { chosen.push((chosen[chosen.length-1]+1) % pts.length); continue; }
    let r = Math.random() * total;
    let next = chosen[0];
    for (let i = 0; i < pts.length; i++) {
      r -= dists[i] * dists[i];
      if (r <= 0) { next = i; break; }
    }
    if (!chosen.includes(next)) chosen.push(next);
    else {
      // Pick any unchosen point
      const unchosen = pts.map((_,i)=>i).filter(i => !chosen.includes(i));
      if (unchosen.length) chosen.push(unchosen[0]);
    }
  }
  return chosen.map(i => ({ lat: pts[i].lat, lng: pts[i].lng }));
}

function kmeans(pts, k, maxIter = 80) {
  if (!pts.length || k <= 0) return { assignments: [], centers: [] };
  k = Math.min(k, pts.length);

  let centers = kmeansInit(pts, k);
  let assignments = new Array(pts.length).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < pts.length; i++) {
      let best = 0, bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = haversine(pts[i], centers[c]);
        if (d < bestD) { bestD = d; best = c; }
      }
      if (assignments[i] !== best) { assignments[i] = best; changed = true; }
    }
    if (!changed) break;
    centers = centers.map((_, ci) => {
      const cluster = pts.filter((_, pi) => assignments[pi] === ci);
      return cluster.length ? centroid(cluster) : centers[ci];
    });
  }

  return { assignments, centers };
}

// Rebalance clusters so none exceeds maxPerCluster
function balance(pts, assignments, k, maxPerCluster) {
  assignments = [...assignments];

  const counts = () => {
    const c = new Array(k).fill(0);
    assignments.forEach(a => { if (a >= 0 && a < k) c[a]++; });
    return c;
  };

  // Repeat until all clusters within limit or no progress
  for (let pass = 0; pass < pts.length * 3; pass++) {
    const c = counts();
    // Find the most overloaded cluster
    let overCI = -1, overCount = 0;
    c.forEach((n, i) => { if (n > maxPerCluster && n > overCount) { overCount = n; overCI = i; } });
    if (overCI < 0) break; // All balanced

    // Points in overloaded cluster sorted by distance from centroid (furthest first → move those)
    const idxs = assignments.map((a,i) => a === overCI ? i : -1).filter(i => i >= 0);
    const cen = centroid(idxs.map(i => pts[i]));
    idxs.sort((a,b) => haversine(pts[b], cen) - haversine(pts[a], cen));

    let moved = false;
    for (const pi of idxs) {
      if (counts()[overCI] <= maxPerCluster) break;
      // Find nearest underloaded cluster
      let best = -1, bestD = Infinity;
      const cc = counts();
      for (let cj = 0; cj < k; cj++) {
        if (cj === overCI || cc[cj] >= maxPerCluster) continue;
        const cjIdxs = assignments.map((a,i) => a === cj ? i : -1).filter(i => i >= 0);
        const cjCen = cjIdxs.length ? centroid(cjIdxs.map(i => pts[i])) : pts[pi];
        const d = haversine(pts[pi], cjCen);
        if (d < bestD) { bestD = d; best = cj; }
      }
      if (best >= 0) {
        assignments[pi] = best;
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }

  return assignments;
}

// Nearest-neighbor TSP heuristic starting from the point closest to the centroid
function nearestNeighbor(pts) {
  if (!pts.length) return [];
  if (pts.length === 1) return [0];

  const cen = centroid(pts);
  let start = 0, minD = Infinity;
  pts.forEach((p,i) => { const d = haversine(p, cen); if (d < minD) { minD = d; start = i; } });

  const visited = new Set([start]);
  const route = [start];

  while (route.length < pts.length) {
    const last = route[route.length - 1];
    let nearest = -1, nearestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (visited.has(i)) continue;
      const d = haversine(pts[last], pts[i]);
      if (d < nearestD) { nearestD = d; nearest = i; }
    }
    if (nearest < 0) break;
    route.push(nearest);
    visited.add(nearest);
  }

  return route;
}

/**
 * Main entry point.
 * @param {Array} deliveries  — array of {id, address, lat, lng, boxTypeId, notes, ...}
 * @param {Array} drivers     — array of {id, name}
 * @param {number} maxPerDriver
 * @returns {Array} [{driverId, deliveries: [{...delivery, stop}]}]
 */
function assignDeliveries(deliveries, drivers, maxPerDriver) {
  if (!deliveries.length || !drivers.length) {
    return drivers.map(d => ({ driverId: d.id, deliveries: [] }));
  }

  const k = Math.min(drivers.length, deliveries.length);
  const pts = deliveries.map(d => ({ lat: +d.lat, lng: +d.lng }));

  // Run k-means 5 times, pick best (lowest total intra-cluster distance)
  let best = null, bestScore = Infinity;
  for (let run = 0; run < 5; run++) {
    const { assignments, centers } = kmeans(pts, k);
    const score = assignments.reduce((s, ci, i) => s + haversine(pts[i], centers[ci]), 0);
    if (score < bestScore) { bestScore = score; best = assignments; }
  }

  const balanced = balance(pts, best, k, maxPerDriver);

  return drivers.map((driver, di) => {
    if (di >= k) return { driverId: driver.id, deliveries: [] };

    const indices = balanced.map((a,i) => a === di ? i : -1).filter(i => i >= 0);
    if (!indices.length) return { driverId: driver.id, deliveries: [] };

    const dPts  = indices.map(i => pts[i]);
    const order = nearestNeighbor(dPts);

    const ordered = order.map((oi, stopNum) => ({
      ...deliveries[indices[oi]],
      stop: stopNum + 1,
    }));

    return { driverId: driver.id, deliveries: ordered };
  });
}
