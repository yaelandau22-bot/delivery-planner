// Data layer — all persistence via localStorage

const DB = {
  get drivers()     { try { return JSON.parse(localStorage.getItem('dp_drivers')   || '[]'); }   catch(e) { return []; } },
  set drivers(v)    { localStorage.setItem('dp_drivers',   JSON.stringify(v)); },

  get boxTypes()    { try { return JSON.parse(localStorage.getItem('dp_boxtypes')  || '[]'); }   catch(e) { return []; } },
  set boxTypes(v)   { localStorage.setItem('dp_boxtypes',  JSON.stringify(v)); },

  get deliveries()  { try { return JSON.parse(localStorage.getItem('dp_deliveries')|| '[]'); }   catch(e) { return []; } },
  set deliveries(v) { localStorage.setItem('dp_deliveries', JSON.stringify(v)); },

  get config()      { try { return JSON.parse(localStorage.getItem('dp_config')    || '{"maxPerDriver":10}'); } catch(e) { return {maxPerDriver:10}; } },
  set config(v)     { localStorage.setItem('dp_config',    JSON.stringify(v)); },

  get assignments() { try { return JSON.parse(localStorage.getItem('dp_assignments')); } catch(e) { return null; } },
  set assignments(v){ localStorage.setItem('dp_assignments', JSON.stringify(v)); },

  clearAll() {
    ['dp_drivers','dp_boxtypes','dp_deliveries','dp_config','dp_assignments']
      .forEach(k => localStorage.removeItem(k));
  }
};

// Generate a short unique id
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Stable color palette for drivers
const DRIVER_COLORS = [
  '#3b82f6','#ef4444','#22c55e','#f59e0b',
  '#8b5cf6','#ec4899','#14b8a6','#f97316',
  '#06b6d4','#a855f7','#84cc16','#e11d48',
];

function getDriverColor(index) {
  return DRIVER_COLORS[index % DRIVER_COLORS.length];
}

function escHtml(s) {
  return String(s)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

function escAttr(s) {
  return String(s).replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
