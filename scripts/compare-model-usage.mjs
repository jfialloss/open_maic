/**
 * Compara el consumo de IA por curso y modelo a partir de `usage_logs` (solo lectura).
 *
 * Uso:
 *   node scripts/compare-model-usage.mjs 2026-12-16T00:00:00Z [2026-12-17T00:00:00Z]
 *
 * Credenciales: FIREBASE_SERVICE_ACCOUNT_KEY de .env.local o, si no está, las
 * credenciales por defecto de Google (gcloud auth application-default login).
 * No imprime correos ni uid: solo stageId (id del curso), modelo y totales.
 */
import admin from 'firebase-admin';
import fs from 'fs';

const [from, to] = process.argv.slice(2);
if (!from) {
  console.error('Uso: node scripts/compare-model-usage.mjs <desde ISO> [hasta ISO]');
  process.exit(1);
}

let saKey = '';
if (fs.existsSync('.env.local')) {
  const m = fs.readFileSync('.env.local', 'utf-8').match(/FIREBASE_SERVICE_ACCOUNT_KEY=(['"]?)(.*?)\1\r?\n/s);
  saKey = m ? m[2] : '';
}
admin.initializeApp(
  saKey
    ? { credential: admin.credential.cert(JSON.parse(saKey)) }
    : { projectId: 'newman-maic-2026' },
);

let q = admin
  .firestore()
  .collection('usage_logs')
  .where('createdAt', '>=', new Date(from));
if (to) q = q.where('createdAt', '<', new Date(to));
const snap = await q.select('stageId', 'model', 'source', 'promptTokens', 'completionTokens', 'cost', 'createdAt').get();

const courses = new Map();
for (const doc of snap.docs) {
  const d = doc.data();
  if (d.source === 'tts' || d.source === 'image') continue; // solo LLM
  const key = d.stageId || '(sin curso)';
  const c = courses.get(key) ?? { models: new Set(), calls: 0, tokIn: 0, tokOut: 0, cost: 0, first: null, last: null };
  const t = d.createdAt?.toDate?.() ?? null;
  c.models.add(d.model);
  c.calls++;
  c.tokIn += d.promptTokens || 0;
  c.tokOut += d.completionTokens || 0;
  c.cost += d.cost || 0;
  if (t && (!c.first || t < c.first)) c.first = t;
  if (t && (!c.last || t > c.last)) c.last = t;
  courses.set(key, c);
}

const rows = [...courses.entries()]
  .sort((a, b) => (a[1].first ?? 0) - (b[1].first ?? 0))
  .map(([stageId, c]) => ({
    curso: stageId,
    modelo: [...c.models].join(', '),
    llamadas: c.calls,
    tokEntrada: c.tokIn,
    tokSalida: c.tokOut,
    costoUSD: +c.cost.toFixed(4),
    minutos: c.first && c.last ? +((c.last - c.first) / 60000).toFixed(1) : null,
  }));
console.table(rows);

const byModel = {};
for (const r of rows) {
  const m = (byModel[r.modelo] ??= { cursos: 0, costoUSD: 0, tokSalida: 0 });
  m.cursos++;
  m.costoUSD += r.costoUSD;
  m.tokSalida += r.tokSalida;
}
for (const m of Object.values(byModel)) {
  m.costoPorCurso = +(m.costoUSD / m.cursos).toFixed(4);
  m.costoUSD = +m.costoUSD.toFixed(4);
}
console.log('\nPromedio por modelo:');
console.table(byModel);
