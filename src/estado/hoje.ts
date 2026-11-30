// O dia de hoje (AAAA-MM-DD) para as telas, que se redesenham quando ele muda: à meia-noite com o app aberto e ao
// voltar para o app noutro dia. Com o React Compiler ligado, chamar `hojeIso()` direto no corpo de um componente
// guarda o valor da primeira vez (o compilador trata a chamada como pura) e a tela fica no dia anterior; por isso as
// telas que ficam abertas de um dia para o outro (abas, calendário) leem o dia por aqui.

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { hojeIso } from '@/liturgia/calendario';

let dia = hojeIso();
const ouvintes = new Set<() => void>();
let relogio: ReturnType<typeof setTimeout> | null = null;

/** Confere o dia; se mudou, avisa as telas. Agenda a próxima conferência para logo depois da meia-noite. */
function conferir() {
  const agora = hojeIso();
  if (agora !== dia) {
    dia = agora;
    ouvintes.forEach((f) => f());
  }
  if (relogio) clearTimeout(relogio);
  const amanha = new Date();
  amanha.setHours(24, 0, 2, 0);
  // no máximo uma hora de espera: relógio do aparelho mudado ou o sistema segurando o timer
  relogio = setTimeout(conferir, Math.min(amanha.getTime() - Date.now(), 60 * 60_000));
}

AppState.addEventListener('change', (st) => st === 'active' && conferir());

function assinar(f: () => void) {
  if (!ouvintes.size) conferir();
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
    if (!ouvintes.size && relogio) {
      clearTimeout(relogio);
      relogio = null;
    }
  };
}

// lido na hora: se o dia já virou e o relógio ainda não avisou, avisa as outras telas logo em seguida
function ler() {
  const agora = hojeIso();
  if (agora !== dia) queueMicrotask(conferir);
  return agora;
}

/** O dia de hoje; a tela se redesenha quando ele muda */
export function useHoje(): string {
  return useSyncExternalStore(assinar, ler);
}

