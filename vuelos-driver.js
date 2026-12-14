/* A tiro — barrido de la matriz de precios de Iberia. Se carga en una pestaña de iberia.com/flights/
   y se arranca con window.__vInicia(plan). El plan lo genera leer-vuelos.py. */
window.__vInicia = function (P) {
const mas = (iso, n) => new Date(new Date(iso + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
P.trabajos = [];
P.rutas.forEach(([o, d, ancla, paso, cuantas, n]) => { for (let k = 0; k < cuantas; k++) { const a = mas(ancla, paso * k);
  P.trabajos.push({r: o + '-' + d, o, d, a, v: mas(a, 25), n}); } });
const K = 'atiroVuelos';
let S = null; try { S = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) {}
if (!S || S.id !== P.id) S = {id: P.id, i: 0, rutas: {}, log: [], fase: 'barrido', fin: [], fi: 0, finRes: [], alto: null};
S.alto = null;
const guarda = () => localStorage.setItem(K, JSON.stringify(S));
const tok = () => (sessionStorage.getItem('ib-booking-app.anonymousToken') || '').replace(/^"|"$/g, '');
const dias = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const espera = ms => new Promise(r => setTimeout(r, ms));
async function cal(o, d, a, v, n) {
  const body = {isPetFlight: false, slices: [{origin: o, destination: d, date: a, daysBefore: n, daysAfter: n},
    {origin: d, destination: o, date: v, daysBefore: n, daysAfter: n}], passengers: [{passengerType: 'ADULT', count: String(P.pasajeros)}],
    marketCode: 'ES', preferredCabin: 'ECONOMY'};
  try {
    const r = await fetch(window.env.services + '/sse-avm/rs/v2/calendar', {method: 'POST', headers: {'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + tok(), 'Accept': 'application/json'}, body: JSON.stringify(body)});
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    if (!r.ok || !j || !j.calendarGrid) return {st: r.status, err: j && j.errors ? j.errors.map(e => e.code).join('+') : 'sin-json', c: []};
    const g = j.calendarGrid, cols = g.columns.map(c => c.inboundDate), c = [];
    g.rows.forEach(row => row.cells.forEach((x, i) => { if (x && x.available && x.totalPrice && x.totalPrice.total)
      c.push({dep: row.outboundDate, ret: cols[i], e: dias(row.outboundDate, cols[i]), t: x.totalPrice.total, f: x.totalPrice.fare, x: x.totalPrice.tax, b: !!x.bestPrice}); }));
    return {st: 200, c};
  } catch (e) { return {st: 0, err: 'red', c: []}; }
}
function eligeFinalistas() {
  const fin = [];
  Object.keys(S.rutas).forEach(r => {
    const [o, d] = r.split('-'), ord = Object.entries(S.rutas[r]).map(([dep, v]) => ({dep, e: v[0], t: v[1]})).sort((a, b) => a.t - b.t), el = [];
    for (const c of ord) { if (el.length >= P.finalistas) break; if (el.every(x => Math.abs(dias(x.dep, c.dep)) >= 10)) el.push(c); }
    el.forEach(c => { const ret = new Date(new Date(c.dep).getTime() + c.e * 864e5).toISOString().slice(0, 10); fin.push({r, o, d, dep: c.dep, ret, t0: c.t}); });
  });
  return fin;
}
async function paso() {
  if (S.fase === 'barrido') {
    if (S.i >= P.trabajos.length) { S.fin = eligeFinalistas(); S.fase = 'finalistas'; guarda(); return true; }
    const t = P.trabajos[S.i]; let r = await cal(t.o, t.d, t.a, t.v, t.n);
    if (r.st === 0) { await espera(3000); r = await cal(t.o, t.d, t.a, t.v, t.n); }
    if (r.st === 401) { S.alto = 'token'; guarda(); return false; }
    if (r.st === 403) { S.alto = 'bloqueo'; guarda(); return false; }
    const R = S.rutas[t.r] = S.rutas[t.r] || {}; let n = 0;
    r.c.forEach(c => { if (c.e >= P.banda[0] && c.e <= P.banda[1]) { n++; const cur = R[c.dep]; if (!cur || c.t < cur[1]) R[c.dep] = [c.e, c.t]; } });
    S.log.push([S.i, r.st, n, r.err || '']); S.i++; guarda(); return true;
  }
  if (S.fase === 'finalistas') {
    if (S.fi >= S.fin.length) { S.fase = 'hecho'; guarda(); return false; }
    const f = S.fin[S.fi]; let r = await cal(f.o, f.d, f.dep, f.ret, P.ventanas[f.d]);
    if (r.st === 0) { await espera(3000); r = await cal(f.o, f.d, f.dep, f.ret, P.ventanas[f.d]); }
    if (r.st === 401) { S.alto = 'token'; guarda(); return false; }
    if (r.st === 403) { S.alto = 'bloqueo'; guarda(); return false; }
    const c = r.c.find(x => x.dep === f.dep && x.ret === f.ret);
    S.finRes.push(Object.assign({}, f, {st: r.st, ok: !!c, t: c ? c.t : 0, f: c ? c.f : 0, x: c ? c.x : 0, b: c ? c.b : false})); S.fi++; guarda(); return true;
  }
  return false;
}
async function corre() { if (window.__vCorre) return; window.__vCorre = true; try { while (await paso()) await espera(P.pausa); } finally { window.__vCorre = false; } }
const suma = s => { let a = 0; for (let i = 0; i < s.length; i++) a = (a * 31 + s.charCodeAt(i)) % 9973; return a; };
function lineas() {
  const L = ['M|' + P.id + '|' + P.trabajos.length + '|' + S.i + '|' + S.fin.length + '|' + S.fi + '|' + S.fase];
  S.log.forEach(l => L.push('L|' + l.join('|')));
  Object.keys(S.rutas).sort().forEach(r => {
    const fechas = Object.keys(S.rutas[r]).sort(); if (!fechas.length) return;
    let d = new Date(fechas[0]); const fin = new Date(fechas[fechas.length - 1]);
    while (d <= fin) { const ini = d.toISOString().slice(0, 10), tk = [];
      for (let k = 0; k < 45 && d <= fin; k++) { const v = S.rutas[r][d.toISOString().slice(0, 10)]; tk.push(v ? v[0] + ':' + Math.round(v[1]) : '-'); d = new Date(d.getTime() + 864e5); }
      L.push('R|' + r + '|' + ini + '|' + tk.join(',')); }
  });
  S.finRes.forEach(f => L.push(['F', f.r, f.dep, f.ret, f.st, f.ok ? 1 : 0, f.t, f.f, f.x, f.b ? 1 : 0, f.t0].join('|')));
  return L.map(l => l + '|c' + suma(l));
}
window.__v = {
  estado: () => ({fase: S.fase, hechos: S.i, de: P.trabajos.length, finalistas: S.fi + '/' + S.fin.length, alto: S.alto, corriendo: !!window.__vCorre,
    fallos: S.log.filter(l => l[1] !== 200).map(l => l[0] + ':' + l[1] + ':' + l[3]).join(' ')}),
  sigue: () => { corre(); return window.__v.estado(); },
  trozos: () => Math.ceil(lineas().length / P.porTrozo),
  trozo: k => lineas().slice(k * P.porTrozo, (k + 1) * P.porTrozo).join('\n'),
};
if (!tok()) return {error: 'sin token: abre https://www.iberia.com/flights/ y vuelve a ejecutar esto'};
corre();
return window.__v.estado();
};
