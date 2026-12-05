// Versão extra do app (0.7.7). Quem tem a tarefa "Testador de versões" (Administração › Pessoas; o administrador
// também) troca, pelo balão flutuante (ui/BalaoTestes.tsx), entre a versão geral, a de todos, e a extra, publicada
// pelo ramo "extra" do GitHub. A escolha vai ao servidor no cabeçalho Expo-Extra-Params (Updates.setExtraParamAsync,
// que o próprio expo-updates guarda entre aberturas); o servidor responde com o manifest do canal e o filtro
// canal="..." (servidor/ota.js), e o expo-updates não mistura as duas versões. Trocar baixa a do outro canal e
// reinicia o app. Quem deixa de ser testador (ou sai da conta) volta sozinho para a geral.

import * as Updates from 'expo-updates';

import { telaDeRecarga } from '@/estado/atualizacaoApp';

export type Canal = 'geral' | 'extra';

/** O canal da versão que está rodando agora (a da build, sem canal, conta como geral) */
export function canalRodando(): Canal {
  const m = Updates.manifest as { metadata?: { canal?: string } } | undefined;
  return m?.metadata?.canal === 'extra' ? 'extra' : 'geral';
}

export type ResultadoTroca = 'reiniciando' | 'ja-esta' | 'sem-extra' | 'erro';

/** Troca de canal: baixa a versão do outro canal e reinicia o app. Devolve o que aconteceu (sem lançar erro). */
export async function trocarCanal(novo: Canal): Promise<ResultadoTroca> {
  if (!Updates.isEnabled) return 'erro';
  try {
    await Updates.setExtraParamAsync('canal', novo === 'extra' ? 'extra' : null);
    const r = await Updates.checkForUpdateAsync();
    const canalDoServidor = (r.manifest as { metadata?: { canal?: string } } | undefined)?.metadata?.canal;
    if (!r.isAvailable) {
      if (novo === 'extra' && canalRodando() !== 'extra') {
        await Updates.setExtraParamAsync('canal', null);
        return 'sem-extra';
      }
      return 'ja-esta';
    }
    // pediu a extra e o servidor mandou a geral: não há versão extra publicada para esta build
    if (novo === 'extra' && canalDoServidor !== 'extra') {
      await Updates.setExtraParamAsync('canal', null);
      return 'sem-extra';
    }
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync(telaDeRecarga());
    return 'reiniciando';
  } catch {
    return 'erro';
  }
}
