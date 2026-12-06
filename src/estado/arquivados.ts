// Avisos arquivados por esta pessoa: no aparelho e, com conta, também na conta (estado/sincronia.ts, desde a 0.7.11).
// A chave inclui a data da última edição: se a coordenação corrigir o aviso, ele volta a aparecer.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { Aviso } from '@/servidor/api';

import { mudouLocal } from './sincroniaFila';

const CHAVE = 'pf.avisos.arquivados.v1';
let lista = new Set<string>();
let carregado = false;
let carregando: Promise<void> = Promise.resolve();
const ouvintes = new Set<() => void>();
const emitir = () => ouvintes.forEach((f) => f());
const normalizarLista = (v: unknown) => new Set((Array.isArray(v) ? v : []).filter((k): k is string => typeof k === 'string' && k.length < 200));

function carregar() {
  if (carregado) return carregando;
  carregado = true;
  carregando = (async () => {
    try {
      const b = await AsyncStorage.getItem(CHAVE);
      if (b) lista = normalizarLista(JSON.parse(b));
    } catch {}
    emitir();
  })();
  return carregando;
}

// ---------------- sincronia com a conta (estado/sincronia.ts)
export const carregarArquivados = () => carregar();
export const lerArquivados = (): string[] => [...lista].sort();
/** Troca pelo que veio da conta (não avisa a sincronia) */
export function substituirArquivados(v: unknown) {
  lista = normalizarLista(v);
  emitir();
  AsyncStorage.setItem(CHAVE, JSON.stringify([...lista])).catch(() => {});
}
/** Junta aparelho e conta: o que foi arquivado, removido ou dispensado em qualquer um dos dois */
export const juntarArquivados = (local: unknown, conta: unknown): string[] => [...new Set([...normalizarLista(conta), ...normalizarLista(local)])].sort();

export const chaveAviso = (a: Aviso) => `${a.id}@${a.atualizado ?? a.criado}`;
/** Removido deste aparelho: some de vez (mesmo se for corrigido depois) */
export const removido = (l: Set<string>, a: Aviso) => l.has(`x:${a.id}`);
export const arquivado = (l: Set<string>, a: Aviso) => !removido(l, a) && l.has(chaveAviso(a));
export const visivel = (l: Set<string>, a: Aviso) => !removido(l, a) && !l.has(chaveAviso(a));

/** Card fixado do topo da tela Hoje dispensado (só some de lá; o aviso continua em Avisos).
 *  Se o aviso for corrigido, o card volta. */
export const dispensado = (l: Set<string>, a: Aviso) => l.has(`d:${chaveAviso(a)}`);
export function dispensar(a: Aviso) {
  const n = new Set(lista);
  n.add(`d:${chaveAviso(a)}`);
  lista = n;
  emitir();
  AsyncStorage.setItem(CHAVE, JSON.stringify([...n])).catch(() => {});
  mudouLocal('arquivados');
}

export function remover(a: Aviso) {
  const n = new Set(lista);
  for (const k of n) if (k.startsWith(a.id + '@')) n.delete(k);
  n.add(`x:${a.id}`);
  lista = n;
  emitir();
  AsyncStorage.setItem(CHAVE, JSON.stringify([...n])).catch(() => {});
  mudouLocal('arquivados');
}

export function useArquivados(): Set<string> {
  carregar();
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => lista,
  );
}

export function arquivar(a: Aviso, sim: boolean, existentes?: Aviso[]) {
  const n = new Set(lista);
  if (sim) n.add(chaveAviso(a));
  else for (const k of n) if (k.startsWith(a.id + '@')) n.delete(k);
  // esquece avisos que não existem mais no servidor
  if (existentes) {
    const vivos = new Set(existentes.map(chaveAviso));
    const ids = new Set(existentes.map((x) => x.id));
    for (const k of n) {
      if (k.startsWith('x:')) {
        if (!ids.has(k.slice(2))) n.delete(k);
      } else if (k.startsWith('d:')) {
        if (!vivos.has(k.slice(2))) n.delete(k);
      } else if (!vivos.has(k) && k !== chaveAviso(a)) n.delete(k);
    }
  }
  lista = n;
  emitir();
  AsyncStorage.setItem(CHAVE, JSON.stringify([...n])).catch(() => {});
  mudouLocal('arquivados');
}
