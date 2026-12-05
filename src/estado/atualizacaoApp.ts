// Atualização pelo ar: o app confere ao abrir (sozinho) e ao voltar do segundo plano (aqui).
// Quando a versão nova já foi baixada, a tela Hoje mostra um card "Toque para atualizar",
// que reinicia o app na hora com a versão nova (sem precisar fechar e abrir duas vezes).

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
import { Appearance, AppState } from 'react-native';

let buscando = false;
/** Procura versão nova pelo ar e baixa (o card aparece quando terminar) */
export async function buscarNova() {
  if (!Updates.isEnabled || buscando) return;
  buscando = true;
  try {
    const r = await Updates.checkForUpdateAsync();
    if (r.isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // sem internet ou servidor fora: tenta de novo na próxima vez
  } finally {
    buscando = false;
  }
}

/** true quando há versão nova baixada, esperando o reinício */
export function useAtualizacaoPronta(): boolean {
  const { isUpdatePending } = Updates.useUpdates();
  const ultima = useRef(0);
  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => {
      // no máximo a cada 10 minutos
      if (st === 'active' && Date.now() - ultima.current > 10 * 60_000) {
        ultima.current = Date.now();
        buscarNova();
      }
    });
    return () => s.remove();
  }, []);
  return Updates.isEnabled && isUpdatePending;
}

/** Tela do reinício: a cor da tela de abertura (clara ou escura) com o indicador dourado, em vez do branco padrão */
export const telaDeRecarga = () => ({
  reloadScreenOptions: {
    backgroundColor: Appearance.getColorScheme() === 'dark' ? '#0C1124' : '#F7F2E8',
    spinner: { enabled: true, color: '#BC8C44', size: 'medium' as const },
    fade: true,
  },
});

export const aplicarAtualizacao = () => Updates.reloadAsync(telaDeRecarga()).catch(() => {});

const TENTADA = 'pf.ota.primeiraAbertura';
/**
 * Primeira abertura de uma build (app recém-instalado ou build nova): o código que vem dentro da build pode ser
 * antigo (a build é de outubro e o app mudou muito pelo ar). Se houver versão nova pelo ar, baixa e reinicia ainda
 * na tela de abertura, para a pessoa já começar na cara atual do app. No máximo `limite` ms; passando disso, segue
 * com o que tem e o card "nova versão" aparece depois, como sempre. Cada versão é tentada uma vez só (se a nova
 * falhar ao abrir, o expo-updates volta para a da build e não fica reiniciando). Devolve true se vai reiniciar.
 */
export async function aplicarNaPrimeiraAbertura(limite = 6000): Promise<boolean> {
  if (!Updates.isEnabled || !Updates.isEmbeddedLaunch) return false;
  const tentativa = (async () => {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return false;
    const id = (r.manifest as { id?: string } | undefined)?.id ?? '';
    if (id && (await AsyncStorage.getItem(TENTADA).catch(() => null)) === id) return false;
    await Updates.fetchUpdateAsync();
    if (id) await AsyncStorage.setItem(TENTADA, id).catch(() => {});
    return true;
  })().catch(() => false);
  const pronta = await Promise.race([tentativa, new Promise<boolean>((ok) => setTimeout(() => ok(false), limite))]);
  if (!pronta) return false;
  try {
    await Updates.reloadAsync(telaDeRecarga());
    return true;
  } catch {
    return false;
  }
}
