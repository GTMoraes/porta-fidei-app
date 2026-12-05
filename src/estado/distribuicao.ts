// De onde veio o app no Android: 'play' (Play Store, teste fechado; a build da ação "Play Store" põe
// extra.distribuicao = 'play') ou 'apk' (o instalador da página). Na versão da Play, quem atualiza o app é a própria
// Play Store: o card "Atualize o app" do APK não aparece (e ela nem tem a permissão de instalar apps).
// As atualizações pelo ar não trazem o extra da build, então o valor da build é guardado quando o app roda o código
// que veio dentro dela (Updates.isEmbeddedLaunch), como a chave do conteúdo (conteudo/remoto.ts).

import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

const GUARDADA = 'pf.distribuicao';
let valor: 'play' | 'apk' = 'apk';

export async function carregarDistribuicao() {
  if (Platform.OS !== 'android') return;
  try {
    if (!Updates.isEnabled || Updates.isEmbeddedLaunch) {
      const daBuild = (Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.distribuicao === 'play' ? 'play' : 'apk';
      valor = daBuild;
      if ((await AsyncStorage.getItem(GUARDADA)) !== daBuild) await AsyncStorage.setItem(GUARDADA, daBuild);
    } else {
      valor = (await AsyncStorage.getItem(GUARDADA)) === 'play' ? 'play' : 'apk';
    }
  } catch {}
}

/** true na versão instalada pela Play Store */
export const daPlay = () => valor === 'play';
