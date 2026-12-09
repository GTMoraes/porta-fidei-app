// Ajuste das imagens do dia e da vida do santo (0.7.13). Só administrador: ele liga em "Ligar os ajustes de imagem",
// no balão dos testes (ui/BalaoTestes.tsx), e o cartão do dia (Hoje e Rezar) e a vida do santo ganham
// "Ajustar imagem" (app/ajustar-imagem.tsx): arrastar o recorte, trocar por uma foto ou voltar à original. O ajuste é
// por celebração (vale nos anos seguintes) e para todos: fica no servidor (imagens.js) e chega em /api/comunidade.
// A chave liga e desliga só neste aparelho (fica guardada nele).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { SERVIDOR, useServidor, type Comunidade, type TipoImagem } from '@/servidor/api';

const CHAVE = 'pf.ajusteImagens';
let ligado = false;
const ouvintes = new Set<() => void>();
const emitir = () => ouvintes.forEach((f) => f());
AsyncStorage.getItem(CHAVE)
  .then((v) => {
    ligado = v === '1';
    emitir();
  })
  .catch(() => {});

export function alternarAjusteImagens() {
  ligado = !ligado;
  emitir();
  AsyncStorage.setItem(CHAVE, ligado ? '1' : '0').catch(() => {});
}

/** A chave do balão (sem olhar a conta) */
export function useAjusteLigado(): boolean {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => ligado,
  );
}

/** Mostrar "Ajustar imagem": chave ligada e a pessoa é administradora.
 *  Os dois hooks sempre, nesta ordem: com `l && useServidor()...` o segundo só rodava com a chave ligada, o número de
 *  hooks mudava ao ligar e desligar e o React derrubava o app (0.7.12; corrigido na 0.7.13). */
export function useAjustandoImagens(): boolean {
  const l = useAjusteLigado();
  const admin = !!useServidor().conta?.admin;
  return l && admin;
}

/** Recorte padrão: perto do alto, onde ficam rosto e cabeça (as pinturas são todas em pé) */
export const FOCO_PADRAO = 20;

export interface ImagemAjustada {
  /** imagem trocada pelo administrador (no servidor); sem ela, vale a do pacote */
  uri?: string;
  /** 0 = alto da imagem, 100 = pé */
  foco: number;
  ajustada: boolean;
}

export function ajusteDe(com: Comunidade | undefined, tipo: TipoImagem, slug?: string | null): ImagemAjustada {
  const a = slug ? com?.imagens?.[`${tipo}:${slug}`] : undefined;
  return { uri: a?.arquivo ? `${SERVIDOR}/imagens/${a.arquivo}` : undefined, foco: a?.foco ?? FOCO_PADRAO, ajustada: !!a };
}

export function useImagemAjustada(tipo: TipoImagem, slug?: string | null): ImagemAjustada {
  return ajusteDe(useServidor().comunidade, tipo, slug);
}
