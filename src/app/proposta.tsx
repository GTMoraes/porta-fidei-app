// Proposta de oração da semana (Material de Oração Pessoal enviado às segundas)

import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { diaDaSecao, propostaHtml, semana } from '@/comunidade/html';
import { lerPrevia } from '@/comunidade/previa';
import { useAjustes } from '@/estado/ajustes';
import { useHoje } from '@/estado/hoje';
import { alternarFavorito, ehFavorito, itemComunidade, registrarRecente, useSalvos } from '@/estado/favoritos';
import { urlPdfProposta, useServidor } from '@/servidor/api';
import { usePaleta } from '@/tema';
import { BotaoCabecalho } from '@/ui/base';
import { Leitor } from '@/ui/Leitor';

export default function TelaProposta() {
  // `data`: aberta pelo Rezar noutro dia (a folhinha); sem ela, hoje
  const { id, data } = useLocalSearchParams<{ id?: string; data?: string }>();
  const hoje = useHoje();
  const srv = useServidor();
  const router = useRouter();
  const c = usePaleta();
  const com = srv.comunidade;
  const aj = useAjustes();
  const p = lerPrevia(id) ?? com?.propostas.find((x) => x.id === (id || com.atual)) ?? null;
  const corpo = useMemo(
    () =>
      p
        ? propostaHtml(p, aj.pularInstrucoes, hoje)
        : '<p class="c" style="margin-top:24px"><span class="lacuna">Nenhuma proposta de oração publicada ainda. Puxe para atualizar a tela Hoje.</span></p>',
    [p, aj.pularInstrucoes, hoje],
  );
  // Proposta por dia (desde o Advento 2026): abre já no dia (o escolhido no Rezar ou hoje), se ele estiver nela
  const dia = data && /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hoje;
  const ancora = p?.secoes.some((s) => diaDaSecao(s, p) === dia) ? `#pf-dia-${dia}` : undefined;
  const anteriores = (com?.propostas ?? []).filter((x) => x.id !== p?.id);
  // favorito e recentes: a proposta publicada que está na tela (prévia e rascunho, não)
  const salvos = useSalvos();
  const item = p && p.publicada && !lerPrevia(id) ? itemComunidade('proposta', p.id, p.titulo) : null;
  useEffect(() => {
    if (item) registrarRecente(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.arquivo]);
  const nav = useNavigation();

  // "PDF original": a proposta com a arte da Comissão, como foi enviada (some junto com os controles da leitura)
  const [controles, setControles] = useState(true);
  useEffect(() => {
    nav.setOptions({
      headerRight: p?.temPdf && controles
        ? () => <BotaoCabecalho icone="doc.richtext" texto="PDF original" onPress={() => router.push({ pathname: '/pdf', params: { url: urlPdfProposta(p.id), titulo: p.titulo } })} />
        : undefined,
    });
  }, [nav, p?.id, p?.temPdf, p?.titulo, router, c.destaque, controles]);

  // Propostas anteriores: um botão discreto na barra do leitor (relógio com seta), entre o índice e a lupa
  const extra = anteriores.length ? { icone: 'clock.arrow.circlepath', onPress: () => router.push('/propostas') } : undefined;

  return (
    <Leitor
      corpo={corpo}
      titulo={p?.titulo ?? 'Proposta de oração'}
      subtitulo={p ? `Proposta de oração${p.inicio ? ` · ${semana(p)}` : ''}${p.publicada ? '' : ' · rascunho'}` : undefined}
      extra={extra}
      aoMudarControles={setControles}
      ancora={ancora}
      favorito={item ? { ativo: ehFavorito(salvos, item), alternar: () => alternarFavorito(item) } : undefined}
    />
  );
}
