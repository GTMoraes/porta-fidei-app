// Conteúdo litúrgico sem a pessoa precisar entender o pacote: o app baixa sozinho quando não tem (primeira abertura)
// e atualiza sozinho quando sai uma versão nova no CDN. Confere ao abrir e ao voltar do segundo plano (sem pacote, a
// cada minuto; com pacote, a cada 6 horas). A primeira instalação aparece na Hoje com o progresso; a atualização é
// silenciosa (só aparece o card se ela falhar). A tela Conteúdo litúrgico usa o mesmo download (`baixarAgora`).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { pacoteAtual, removerPacote } from './pacote';
import { baixarConteudo, infoRemota, temDownloadDireto, type InfoRemota } from './remoto';

export type Situacao =
  | { fase: 'baixando' | 'instalando'; feito: number; total: number; primeira: boolean }
  | { fase: 'erro'; mensagem: string; primeira: boolean }
  | null;

interface Estado {
  situacao: Situacao;
  remoto: InfoRemota | null; // o que está no CDN (null: ainda não conferiu ou sem internet)
}

let estado: Estado = { situacao: null, remoto: null };
const ouvintes = new Set<() => void>();
const mudar = (parte: Partial<Estado>) => {
  estado = { ...estado, ...parte };
  ouvintes.forEach((f) => f());
};

export function useConteudoAutomatico(): Estado {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => estado,
  );
}

let emAndamento: Promise<void> | null = null;

// quem apaga o conteúdo de propósito (Conteúdo litúrgico › Apagar) não quer que ele volte sozinho
const SEM_AUTOMATICO = 'pf.conteudo.apagado';
let apagado: boolean | null = null;
const estaApagado = async () => (apagado ??= (await AsyncStorage.getItem(SEM_AUTOMATICO).catch(() => null)) === '1');

/** Apaga o pacote e para o download automático até a pessoa baixar de novo */
export async function apagarConteudo() {
  apagado = true;
  await AsyncStorage.setItem(SEM_AUTOMATICO, '1').catch(() => {});
  await removerPacote();
  mudar({ situacao: null });
}

/** Baixa e instala a versão do CDN agora (a tela Conteúdo litúrgico usa esta; lança o erro) */
export function baixarAgora(): Promise<void> {
  if (emAndamento) return emAndamento;
  if (apagado) {
    apagado = false;
    AsyncStorage.removeItem(SEM_AUTOMATICO).catch(() => {});
  }
  const primeira = !pacoteAtual().manifest;
  mudar({ situacao: { fase: 'baixando', feito: 0, total: 1, primeira } });
  emAndamento = baixarConteudo((fase, feito, total) => mudar({ situacao: { fase: fase === 'Baixando' ? 'baixando' : 'instalando', feito, total, primeira } }))
    .then(() => mudar({ situacao: null }))
    .catch((e: any) => {
      mudar({ situacao: { fase: 'erro', mensagem: String(e?.message ?? e), primeira } });
      throw e;
    })
    .finally(() => {
      emAndamento = null;
    });
  return emAndamento;
}

let ultima = 0;
let conferindo = false;

/** Confere o CDN e, se faltar o pacote ou houver versão nova, baixa sozinho. Nunca lança erro. */
export async function conferirConteudo(forcar = false) {
  if (conferindo || emAndamento || !temDownloadDireto()) return;
  const tem = !!pacoteAtual().manifest;
  if (!forcar && Date.now() - ultima < (tem ? 6 * 3600_000 : 60_000)) return;
  conferindo = true;
  try {
    if (!tem && (await estaApagado())) return;
    ultima = Date.now();
    const remoto = await infoRemota();
    if (remoto) mudar({ remoto });
    if (!remoto) return; // sem internet ou CDN fora: tenta de novo na próxima vez
    const m = pacoteAtual().manifest;
    if (m && m.gerado === remoto.gerado) {
      if (estado.situacao?.fase === 'erro') mudar({ situacao: null });
      return;
    }
    await baixarAgora().catch(() => {
      ultima = 0; // falhou: tenta de novo na próxima volta ao app
    });
  } finally {
    conferindo = false;
  }
}

let ligado = false;
/** Chamada uma vez, depois que a chave e o pacote foram lidos do disco (app/_layout.tsx) */
export function ligarConteudoAutomatico() {
  if (ligado) return;
  ligado = true;
  conferirConteudo(true);
  AppState.addEventListener('change', (st) => st === 'active' && conferirConteudo());
}
