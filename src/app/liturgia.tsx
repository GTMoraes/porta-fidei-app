// Liturgia Diária: leituras da CNBB (API do site oficial, buscada numa página invisível do próprio site)
// com as orações do Missal intercaladas como na Missa. Guarda os próximos 30 dias no aparelho.
// A data fica no cabeçalho, entre a seta de voltar e o botão da página da CNBB; o toque abre o calendário (0.7.0).

import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { useHoje } from '@/estado/hoje';
import { montarArquivo } from '@/conteudo/montar';
import { existe } from '@/conteudo/pacote';
import { diaLiturgico, somaDias } from '@/liturgia/calendario';
import { DIAS_ADIANTE, faltando, guardarDiaCNBB, jsBaixar, lerDiaCNBB, limparAntigos, URL_CNBB, type DiaCNBB } from '@/liturgia/cnbb';
import { missalDoDia } from '@/liturgia/missal';
import { BotaoCabecalho, toque } from '@/ui/base';
import { PilulaData, SeletorDataLiturgica } from '@/ui/CalendarioLiturgico';
import { Leitor } from '@/ui/Leitor';

/** Separa o próprio do Missal em: antes das leituras (entrada, coleta) e depois (oferendas, comunhão) */
function dividirMissal(html: string): [string, string] {
  const i = html.search(/<span class="r">\s*(Sobre as oferendas|Oração sobre as oferendas)/);
  if (i < 0) return [html, ''];
  return [html.slice(0, i), html.slice(i)];
}

export default function LiturgiaDiaria() {
  const p = useLocalSearchParams<{ data?: string }>();
  const nav = useNavigation();
  const router = useRouter();
  const hoje = useHoje();
  const [data, setData] = useState(p.data || hoje);
  const [escolhendoDia, setEscolhendoDia] = useState(false); // calendário aberto (tocar na data)
  const dia = useMemo(() => diaLiturgico(data), [data]);
  const [cnbb, setCnbb] = useState<DiaCNBB | null | undefined>(undefined); // undefined = procurando
  const [missal, setMissal] = useState<string>('');
  // memórias facultativas do dia com antífonas e orações no Missal: vão no fim, como opção (as leituras não mudam)
  const [memorias, setMemorias] = useState<{ nome: string; html: string }[]>([]);
  const [baixar, setBaixar] = useState<string[]>([]); // datas que a página invisível vai buscar
  const [baixando, setBaixando] = useState(false);
  const dataAtual = useRef(data);
  dataAtual.current = data;
  const tentadas = useRef(new Set<string>()); // datas já pedidas à CNBB nesta abertura da tela

  const pedir = (datas: string[]) => {
    datas.forEach((d) => tentadas.current.add(d));
    setBaixar(datas);
    setBaixando(true);
  };

  // a data e o botão da CNBB somem junto com os controles (toque no texto); a seta de voltar fica
  const [controles, setControles] = useState(true);
  useEffect(() => {
    nav.setOptions({
      title: '',
      headerTitleAlign: 'center',
      headerRight: () =>
        controles ? <BotaoCabecalho icone="safari" rotulo="Abrir a Liturgia Diária no site da CNBB" onPress={() => WebBrowser.openBrowserAsync(URL_CNBB)} /> : null,
      headerTitle: () =>
        controles ? (
          <PilulaData
            data={data}
            dica="Abre o calendário para escolher o dia"
            onPress={() => {
              toque();
              setEscolhendoDia(true);
            }}
          />
        ) : null,
    });
  }, [nav, data, controles]);

  // ao abrir: completa o que falta de hoje até +30 dias (e o dia escolhido, se estiver fora disso)
  useEffect(() => {
    limparAntigos(hoje);
    const datas = Array.from({ length: DIAS_ADIANTE + 1 }, (_, i) => somaDias(hoje, i));
    faltando(datas).then((f) => {
      if (f.length) pedir(f);
    });
  }, [hoje]);

  // dia mostrado
  useEffect(() => {
    let vivo = true;
    setCnbb(undefined);
    lerDiaCNBB(data).then((d) => {
      if (!vivo) return;
      if (d) setCnbb(d);
      else {
        const naJanela = data >= hoje && data <= somaDias(hoje, DIAS_ADIANTE);
        const jaTentou = tentadas.current.has(data) && !baixando;
        if (naJanela && !jaTentou) return; // vem com a busca dos próximos 30 dias (aberta junto com a tela)
        if (tentadas.current.has(data) && !baixando) setCnbb(null);
        else if (!baixando) pedir([data]); // fora da janela: busca só este dia
      }
    });
    const arq = missalDoDia(dia, existe);
    setMissal('');
    if (arq) montarArquivo(arq).then((m) => vivo && setMissal(m.corpo));
    setMemorias([]);
    const opcionais = dia.facultativas.filter((f) => f.slug && existe(`missal/proprio/proprio/${f.slug}`));
    Promise.all(opcionais.map((f) => montarArquivo(`missal/proprio/proprio/${f.slug}`).then((m) => ({ nome: f.nome, html: m.corpo }))))
      .then((l) => vivo && setMemorias(l))
      .catch(() => {});
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dia]);

  const corpo = useMemo(() => {
    if (cnbb === undefined) return null;
    const [antes, depois] = dividirMissal(missal);
    const partes: string[] = [];
    partes.push('<section class="parte cnbb">');
    if (cnbb?.celebracao) partes.push(`<p class="cel">${cnbb.celebracao}</p>`);
    if (cnbb?.nota) partes.push(`<p class="nota">${cnbb.nota}</p>`);
    if (antes) partes.push(`<div class="missa">${antes}</div>`);
    if (cnbb) partes.push(cnbb.html);
    else
      partes.push(
        '<p class="c" style="margin-top:24px"><span class="lacuna">Não foi possível carregar as leituras deste dia (sem internet ou o site da CNBB não respondeu). Os dias já abertos ficam guardados no aparelho.</span></p>',
      );
    if (depois) partes.push(`<div class="missa" style="margin-top:1.6em">${depois}</div>`);
    for (const m of memorias) {
      partes.push(`<hr/><div class="faixa">Memória facultativa</div><p class="mem-nome">${m.nome}</p>`);
      partes.push('<p class="mem-nota">Se for celebrada a memória, as antífonas e as orações são estas. As leituras continuam as do dia.</p>');
      partes.push(`<div class="missa">${m.html}</div>`);
    }
    if (cnbb) partes.push('<p class="fonte">Leituras: Liturgia Diária, Edições CNBB</p>');
    partes.push('</section>');
    return partes.join('');
  }, [cnbb, missal, memorias, baixando]);

  const abrirComentario = () => {
    const arq = cnbb?.arquivo ? `comentarios/${cnbb.arquivo}` : '';
    if (arq && existe(arq)) router.push({ pathname: '/texto', params: { arquivo: arq, titulo: 'Comentário' } });
    else Alert.alert('Comentários', 'Não há comentário no pacote de conteúdo para as leituras deste dia.');
  };

  // atalhos do Missal: menu discreto na barra do leitor (são mais usados por ministros e acólitos)
  const temComentario = !!cnbb?.arquivo && existe(`comentarios/${cnbb.arquivo}`);
  const acoes = [
    { rotulo: 'Ordinário da Missa', onPress: () => router.push({ pathname: '/lista', params: { tipo: 'ordinario' } }) },
    { rotulo: 'Prefácios', onPress: () => router.push({ pathname: '/lista', params: { tipo: 'prefacios', data } }) },
    { rotulo: 'Orações Eucarísticas', onPress: () => router.push({ pathname: '/lista', params: { tipo: 'eucaristicas' } }) },
    ...(temComentario ? [{ rotulo: 'Comentário das leituras', onPress: abrirComentario }] : []),
  ];

  return (
    <View style={{ flex: 1 }}>
      <Leitor corpo={corpo} titulo="Liturgia Diária" subtitulo={cnbb?.celebracao ? undefined : dia.celebracao.nome} aoMudarControles={setControles} acoes={acoes} iconeAcoes="text.book.closed" tituloAcoes="Missal" />
      <SeletorDataLiturgica
        visivel={escolhendoDia}
        data={data}
        aoEscolher={(d) => {
          setEscolhendoDia(false);
          setData(d);
        }}
        aoFechar={() => setEscolhendoDia(false)}
      />
      {baixando && baixar.length ? (
        <View style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }} pointerEvents="none">
          <WebView
            key={baixar.join(',')}
            source={{ uri: URL_CNBB }}
            injectedJavaScript={jsBaixar(baixar)}
            onMessage={(e) => {
              let m: any;
              try {
                m = JSON.parse(e.nativeEvent.data);
              } catch {
                return;
              }
              if (m.tipo === 'dia' && m.html) {
                const d: DiaCNBB = { data: m.data, html: m.html, arquivo: m.arquivo ?? '', celebracao: m.celebracao ?? '', nota: m.nota ?? '' };
                guardarDiaCNBB(d);
                if (m.data === dataAtual.current) setCnbb(d);
              } else if (m.tipo === 'erro' && m.data === dataAtual.current) {
                setCnbb(null);
              } else if (m.tipo === 'fim') {
                setBaixando(false);
                setBaixar([]);
                const atual = dataAtual.current;
                lerDiaCNBB(atual).then((d) => {
                  if (d) setCnbb(d);
                  else if (tentadas.current.has(atual)) setCnbb(null);
                  else pedir([atual]);
                });
              }
            }}
            onError={() => {
              setBaixando(false);
              setBaixar([]);
              setCnbb((v) => (v === undefined ? null : v));
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
