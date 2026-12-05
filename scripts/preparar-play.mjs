// Ajusta o app.json para a versão da Play Store (usado pelo build-aab.yml, antes do expo prebuild):
//   - versionCode (1000 + número da execução, sempre acima dos APKs);
//   - chave do Google Maps e chave do conteúdo (dos Secrets, pelo ambiente MAPA e PF_CHAVE);
//   - sem a permissão de instalar apps (a Play recusa) e sem a do ID de publicidade (o app não usa);
//   - extra.distribuicao = "play" (o app não mostra o card do APK; src/estado/distribuicao.ts).
// Uso: node scripts/preparar-play.mjs <versionCode>

import fs from 'node:fs';

const n = Number(process.argv[2]);
if (!Number.isInteger(n) || n < 1000) {
  console.error('::error::versionCode inválido');
  process.exit(1);
}
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const a = j.expo.android;
a.versionCode = n;
a.config = { ...(a.config || {}), googleMaps: { apiKey: process.env.MAPA || '' } };
const tirar = ['android.permission.REQUEST_INSTALL_PACKAGES', 'com.google.android.gms.permission.AD_ID'];
a.permissions = (a.permissions || []).filter((p) => !tirar.includes(p));
a.blockedPermissions = [...new Set([...(a.blockedPermissions || []), ...tirar])];
j.expo.extra = { ...(j.expo.extra || {}), chaveConteudo: process.env.PF_CHAVE || '', distribuicao: 'play' };
fs.writeFileSync('app.json', JSON.stringify(j, null, 2));
console.log('versão', j.expo.version, 'versionCode', n);
console.log('permissões', a.permissions, 'bloqueadas', a.blockedPermissions);
