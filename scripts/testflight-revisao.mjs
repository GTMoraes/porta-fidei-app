// Depois que a build sobe para o TestFlight: espera a Apple processar, escreve o "O que testar", põe a build no
// grupo externo e envia para a revisão beta. Sem isso a build fica só com os testadores internos (foi o que
// aconteceu com a 112: o grupo "Comunidade" continuou na 110).
// Usa a chave da API da App Store Connect dos Secrets (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8). A chave precisa do
// papel App Manager ou Admin para mexer em grupos e enviar para revisão.
//
// Variáveis: BUNDLE_ID, BUILD_N (número da build), GRUPO (nome do grupo externo), O_QUE_TESTAR (texto opcional).

import { createSign } from 'node:crypto';
import { appendFileSync } from 'node:fs';

const API = process.env.ASC_API || 'https://api.appstoreconnect.apple.com/v1'; // ASC_API: só para teste
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, BUNDLE_ID, BUILD_N } = process.env;
const GRUPO = process.env.GRUPO || 'Comunidade';
const O_QUE_TESTAR = (process.env.O_QUE_TESTAR || '').trim();

const falta = ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8', 'BUNDLE_ID', 'BUILD_N'].filter((n) => !process.env[n]);
if (falta.length) {
  console.log(`::error::Faltam as variáveis: ${falta.join(', ')}`);
  process.exit(1);
}

const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

// a ficha da API vale no máximo 20 minutos: uma nova a cada pedido (a espera pelo processamento passa disso)
function ficha() {
  const agora = Math.floor(Date.now() / 1000);
  const cab = b64url(JSON.stringify({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' }));
  const corpo = b64url(JSON.stringify({ iss: ASC_ISSUER_ID, iat: agora, exp: agora + 15 * 60, aud: 'appstoreconnect-v1' }));
  const s = createSign('SHA256');
  s.update(`${cab}.${corpo}`);
  const assinatura = s.sign({ key: ASC_KEY_P8.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' });
  return `${cab}.${corpo}.${b64url(assinatura)}`;
}

async function api(metodo, caminho, corpo) {
  const r = await fetch(caminho.startsWith('http') ? caminho : API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${ficha()}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {}
  return { status: r.status, ok: r.ok, json, texto };
}

const erroDe = (r) => (r.json?.errors ?? []).map((e) => `${e.status} ${e.code}: ${e.detail ?? e.title}`).join(' | ') || `${r.status} ${r.texto.slice(0, 300)}`;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const resumo = (linha) => {
  console.log(linha);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, linha + '\n');
};

// 1. o app
const rApp = await api('GET', `/apps?filter[bundleId]=${encodeURIComponent(BUNDLE_ID)}&limit=1`);
const app = rApp.json?.data?.[0];
if (!app) {
  console.log(`::error::App ${BUNDLE_ID} não encontrado na App Store Connect: ${erroDe(rApp)}`);
  process.exit(1);
}
console.log(`App: ${app.attributes?.name} (${app.id})`);

// 2. espera a build aparecer e ficar pronta (a Apple leva de 5 a 30 minutos)
let build = null;
const limite = Date.now() + 45 * 60_000;
while (Date.now() < limite) {
  const r = await api('GET', `/builds?filter[app]=${app.id}&filter[version]=${encodeURIComponent(BUILD_N)}&limit=1`);
  build = r.json?.data?.[0] ?? null;
  const estado = build?.attributes?.processingState;
  console.log(`${new Date().toISOString().slice(11, 19)} build ${BUILD_N}: ${estado ?? (r.ok ? 'ainda não apareceu' : erroDe(r))}`);
  if (estado === 'VALID') break;
  if (estado === 'FAILED' || estado === 'INVALID') {
    console.log(`::error::A Apple recusou a build ${BUILD_N} no processamento (${estado}).`);
    process.exit(1);
  }
  await dormir(30_000);
}
if (build?.attributes?.processingState !== 'VALID') {
  console.log(`::error::A build ${BUILD_N} não ficou pronta em 45 minutos. Termine à mão no App Store Connect (TestFlight › ${GRUPO}).`);
  process.exit(1);
}

// 3. criptografia: o app.json já diz que não usa (ITSAppUsesNonExemptEncryption); se a Apple ainda perguntar, responde
if (build.attributes.usesNonExemptEncryption == null) {
  const r = await api('PATCH', `/builds/${build.id}`, { data: { type: 'builds', id: build.id, attributes: { usesNonExemptEncryption: false } } });
  console.log(r.ok ? 'Criptografia: respondido "não usa".' : `Aviso: não deu para responder a criptografia: ${erroDe(r)}`);
}

// 4. "O que testar" (em português)
if (O_QUE_TESTAR) {
  const r = await api('GET', `/builds/${build.id}/betaBuildLocalizations`);
  const loc = (r.json?.data ?? []).find((l) => /^pt/i.test(l.attributes?.locale ?? '')) ?? (r.json?.data ?? [])[0];
  const w = loc
    ? await api('PATCH', `/betaBuildLocalizations/${loc.id}`, { data: { type: 'betaBuildLocalizations', id: loc.id, attributes: { whatsNew: O_QUE_TESTAR } } })
    : await api('POST', '/betaBuildLocalizations', {
        data: { type: 'betaBuildLocalizations', attributes: { locale: 'pt-BR', whatsNew: O_QUE_TESTAR }, relationships: { build: { data: { type: 'builds', id: build.id } } } },
      });
  console.log(w.ok ? `O que testar: "${O_QUE_TESTAR}"` : `Aviso: não deu para gravar o "O que testar": ${erroDe(w)}`);
}

// 5. o grupo externo
const rG = await api('GET', `/betaGroups?filter[app]=${app.id}&filter[name]=${encodeURIComponent(GRUPO)}&limit=5`);
const grupo = (rG.json?.data ?? []).find((g) => g.attributes?.name === GRUPO);
if (!grupo) {
  console.log(`::error::Grupo "${GRUPO}" não encontrado: ${erroDe(rG)}`);
  process.exit(1);
}
const rAdd = await api('POST', `/betaGroups/${grupo.id}/relationships/builds`, { data: [{ type: 'builds', id: build.id }] });
if (!rAdd.ok) {
  console.log(`::error::Não deu para pôr a build no grupo "${GRUPO}": ${erroDe(rAdd)}`);
  if (rAdd.status === 403) console.log('::error::A chave da API precisa do papel App Manager ou Admin (App Store Connect › Usuários e acesso › Integrações).');
  process.exit(1);
}
console.log(`Build ${BUILD_N} no grupo "${GRUPO}".`);

// 6. revisão beta (sem ela, os testadores externos não recebem a build)
if (grupo.attributes?.isInternalGroup) {
  resumo(`### Build ${BUILD_N} no grupo interno "${GRUPO}" (grupo interno não passa por revisão)`);
} else {
  const rRev = await api('POST', '/betaAppReviewSubmissions', { data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: build.id } } } } });
  if (rRev.ok) console.log('Enviada para a revisão beta da Apple.');
  else if (rRev.status === 409) console.log(`Revisão beta: ${erroDe(rRev)} (provavelmente já enviada ou já aprovada).`);
  else {
    console.log(`::error::Não deu para enviar para a revisão beta: ${erroDe(rRev)}`);
    process.exit(1);
  }
  await dormir(5_000);
  const rD = await api('GET', `/builds/${build.id}/buildBetaDetail`);
  const externo = rD.json?.data?.attributes?.externalBuildState ?? '?';
  resumo(`### Build ${BUILD_N}: no grupo "${GRUPO}", revisão beta: ${externo}`);
  resumo('WAITING_FOR_BETA_REVIEW = esperando a Apple; IN_BETA_TESTING ou BETA_APPROVED = já liberada para os testadores.');
}
